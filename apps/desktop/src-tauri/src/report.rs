//! 문제 제보: 앱 → 중계 Worker(`deploy/report-relay`) → 전용 Discord 채널.
//!
//! - 화면의 "문제 알리기"가 [`prepare_report`]에 상황(어느 화면, 마지막 오류·Tip, 시청 통계 줄)을 넘긴다. 여기서 진단 묶음
//!   (앱·Windows·GPU·인코더, 방송 상태와 통계, 서버 연결, 로그 끝부분)을 만들어 가리고([`redact`]) 그 글자 그대로 돌려준다.
//!   화면은 그것을 미리 보기로 보이고, 백엔드는 같은 묶음을 토큰과 함께 들고 있다(보내는 내용 = 미리 보기 + 사용자 설명).
//! - [`send_report`]는 그 묶음에 사용자 설명만 붙여 중계로 보내고 제보 번호를 돌려준다. 보내지 못하면(오프라인, 횟수 제한,
//!   중계 주소 없음 등) 다운로드 폴더에 파일로 저장하고 그 경로를 돌려준다. [`save_report`]는 바로 파일로 저장한다.
//!   저장 파일의 머리(상태·시각·앱·상황 + 설명 전체)는 중계가 Discord 첨부 파일에 붙이는 머리와 같은 꼴이다.
//! - 중계 주소는 [`REPORT_ENDPOINT`](배포 뒤 채움) 또는 시험용 `DONGSI_REPORT_ENDPOINT`(`paths.rs`). 배포 빌드는 https만 쓴다.
//! - 가리는 것: IP(종류만), 서버 이름·호스트 이름, 창 제목, 다른 사람과 내 닉네임, PC·Windows 사용자 이름, 사용자 폴더,
//!   설치 ID, 초대 코드(`redact.rs`). 사용자가 쓴 설명은 그대로 보낸다(화면에 보인다).

mod redact;
mod system;
#[cfg(test)]
mod tests;

use std::collections::{HashSet, VecDeque};
use std::fs;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use dongsi_core::Host;
use dongsi_core::proto::PROTOCOL_VERSION;
use dongsi_media::SourceKind;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Url};
use tracing::{info, warn};

pub use redact::{Kind, Redactor};

use crate::broadcast::Broadcaster;
use crate::commands::AppState;
use crate::error::{CmdError, CmdResult};
use crate::hub::{HOST_KEY, Hub};
use crate::logfile::{LOG_FILE, OLD_LOG_FILE};
use crate::paths::{AppEnv, log_dir};

/// 배포한 중계 주소(`deploy/report-relay/README.md` "배포", Worker `dongsi-report`). 개발 빌드도 이 주소로 보내므로
/// 시험할 때는 `DONGSI_REPORT_ENDPOINT`로 로컬 중계(`wrangler dev`)를 쓴다. 비어 있으면 보내지 않고 파일로만 저장한다.
pub const REPORT_ENDPOINT: &str = "https://dongsi-report.dongsi-report-relay.workers.dev/v1/report";

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
/// 사용자 설명 상한(문자). 중계도 같은 값으로 검사한다.
pub const MAX_DESCRIPTION_CHARS: usize = 1000;
/// 이번 실행 로그(`dongsi.log`)에서 넣는 끝부분.
pub const CURRENT_LOG_BYTES: usize = 192 * 1024;
/// 직전 실행 로그(`dongsi.old.log`)에서 넣는 끝부분(앱이 죽은 뒤 다시 켜서 제보하는 경우).
pub const OLD_LOG_BYTES: usize = 64 * 1024;
/// 화면이 넘기는 글 한 칸과 줄 수 상한.
const MAX_CONTEXT_CHARS: usize = 2000;
const MAX_CONTEXT_LINES: usize = 80;
/// 들고 있는 묶음 수(창마다 하나씩 열 수 있다). 넘으면 오래된 것부터 버린다.
const MAX_DRAFTS: usize = 4;
/// 보낸 뒤 이만큼은 다시 보내지 않는다(중복 방지).
pub const COOLDOWN: Duration = Duration::from_secs(30);
const SEND_TIMEOUT: Duration = Duration::from_secs(30);
/// 저장 파일 이름 앞부분(`dongsi-report-20261129-060000.txt`).
pub const FILE_PREFIX: &str = "dongsi-report-";

/// 제보를 연 곳(중계의 `situation`, `deploy/report-relay/src/report.ts`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Situation {
    WatchError,
    Watching,
    BroadcastStart,
    Broadcasting,
    Server,
    Settings,
}

impl Situation {
    pub fn label(self) -> &'static str {
        match self {
            Situation::WatchError => "시청 오류",
            Situation::Watching => "시청 중",
            Situation::BroadcastStart => "방송 시작 실패",
            Situation::Broadcasting => "방송 중",
            Situation::Server => "서버 연결",
            Situation::Settings => "설정",
        }
    }
}

/// 화면이 넘기는 상황(`src/lib/types.ts`의 `ReportContext`).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportContext {
    pub situation: Situation,
    #[serde(default)]
    pub error_code: Option<String>,
    #[serde(default)]
    pub error_message: Option<String>,
    #[serde(default)]
    pub tip: Option<String>,
    /// 화면이 가진 값(시청 통계 등) 한 줄씩.
    #[serde(default)]
    pub lines: Vec<String>,
}

/// 중계의 `summary`(embed 칸). 칸마다 상한이 있다(`SUMMARY_LIMITS`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub os: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gpu: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub encoder: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
}

/// 중계의 칸 상한(문자): os, gpu, encoder, errorCode, errorMessage.
const SUMMARY_LIMITS: [usize; 5] = [200, 500, 200, 100, 2000];

/// 방송 상태 절.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BroadcastPart {
    Idle,
    /// 방송을 시작하는 중(상태를 읽지 못함).
    Starting,
    /// `BroadcastSnapshot` JSON.
    Live(String),
}

/// 열린 서버 연결 하나(이름·주소 없이).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConnLine {
    pub kind: &'static str,
    pub closed: bool,
    pub broadcasts: usize,
    pub can_publish: bool,
}

/// 로그 파일 끝부분.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tail {
    pub text: String,
    /// 앞부분을 잘랐다.
    pub cut: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Logs {
    /// 개발 빌드는 로그 파일을 남기지 않는다(`logfile.rs`).
    Dev,
    Files {
        current: Option<Tail>,
        old: Option<Tail>,
    },
}

/// 진단 묶음의 재료.
#[derive(Debug, Clone)]
pub struct Facts {
    pub profile: bool,
    pub os: String,
    pub gpus: Vec<String>,
    pub encoders: Vec<String>,
    pub preferred: Option<String>,
    pub broadcast: BroadcastPart,
    pub saved_servers: usize,
    pub connections: Vec<ConnLine>,
    pub logs: Logs,
}

/// `max`자를 넘으면 자르고 "…"를 붙인다.
pub fn clip_chars(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.to_owned();
    }
    let mut out: String = text.chars().take(max.saturating_sub(1)).collect();
    out.push('…');
    out
}

/// 유닉스 초 → (년, 월, 일, 시, 분, 초) UTC.
pub fn utc_parts(secs: u64) -> (i64, u32, u32, u32, u32, u32) {
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    // Howard Hinnant의 civil_from_days.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let month = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let year = yoe + era * 400 + i64::from(month <= 2);
    (
        year,
        month,
        day,
        (rem / 3600) as u32,
        (rem % 3600 / 60) as u32,
        (rem % 60) as u32,
    )
}

/// "2026-11-29T06:00:00Z"
pub fn iso_utc(secs: u64) -> String {
    let (y, mo, d, h, mi, s) = utc_parts(secs);
    format!("{y:04}-{mo:02}-{d:02}T{h:02}:{mi:02}:{s:02}Z")
}

/// 파일 이름용 "20261129-060000"(UTC).
pub fn file_stamp(secs: u64) -> String {
    let (y, mo, d, h, mi, s) = utc_parts(secs);
    format!("{y:04}{mo:02}{d:02}-{h:02}{mi:02}{s:02}")
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// 끝 `max`바이트를 남긴다. 자르면 첫 줄(잘린 줄)도 버린다.
pub fn keep_tail(text: &str, max: usize) -> (String, bool) {
    if text.len() <= max {
        return (text.to_owned(), false);
    }
    let mut start = text.len() - max;
    while !text.is_char_boundary(start) {
        start += 1;
    }
    let rest = &text[start..];
    let rest = rest.find('\n').map_or(rest, |nl| &rest[nl + 1..]);
    (rest.to_owned(), true)
}

/// 파일의 끝 `max`바이트(줄 경계에서 자름). 파일이 없으면 `None`.
pub fn read_tail(path: &Path, max: usize) -> io::Result<Option<Tail>> {
    let mut file = match fs::File::open(path) {
        Ok(f) => f,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e),
    };
    let len = file.metadata()?.len();
    let start = len.saturating_sub(max as u64);
    file.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::with_capacity((len - start) as usize);
    file.read_to_end(&mut bytes)?;
    let mut text = String::from_utf8_lossy(&bytes).into_owned();
    let cut = start > 0;
    if cut {
        text = text
            .find('\n')
            .map_or(String::new(), |nl| text[nl + 1..].to_owned());
    }
    Ok(Some(Tail { text, cut }))
}

/// 로그 폴더의 두 로그 끝부분. 개발 빌드(`dev`)는 로그 파일을 남기지 않는다.
pub fn read_logs(dir: Option<&Path>, dev: bool) -> Logs {
    if dev {
        return Logs::Dev;
    }
    let read = |name: &str, max: usize| {
        let path = dir?.join(name);
        read_tail(&path, max)
            .inspect_err(|e| warn!("제보: 로그를 읽지 못했습니다: {e}"))
            .ok()
            .flatten()
    };
    Logs::Files {
        current: read(LOG_FILE, CURRENT_LOG_BYTES),
        old: read(OLD_LOG_FILE, OLD_LOG_BYTES),
    }
}

fn push_line(out: &mut String, line: impl AsRef<str>) {
    out.push_str(line.as_ref());
    out.push('\n');
}

/// 진단 텍스트(미리 보기 그대로). 시스템 절은 레지스트리 값이라 가리지 않고, 나머지는 가린다.
pub fn compose(ctx: &ReportContext, facts: &Facts, now: u64, redactor: &Redactor) -> String {
    let mut situation = String::new();
    push_line(&mut situation, "=== 상황 ===");
    push_line(&mut situation, format!("화면: {}", ctx.situation.label()));
    let field = |out: &mut String, name: &str, value: &Option<String>| {
        if let Some(v) = value.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
            push_line(out, format!("{name}: {}", clip_chars(v, MAX_CONTEXT_CHARS)));
        }
    };
    field(&mut situation, "오류 코드", &ctx.error_code);
    field(&mut situation, "오류", &ctx.error_message);
    field(&mut situation, "Tip", &ctx.tip);
    for line in ctx.lines.iter().take(MAX_CONTEXT_LINES) {
        push_line(
            &mut situation,
            clip_chars(line.trim_end(), MAX_CONTEXT_CHARS),
        );
    }
    push_line(&mut situation, "");

    let mut system = String::new();
    push_line(&mut system, "=== 앱 ===");
    let build = if cfg!(debug_assertions) {
        "개발 빌드"
    } else {
        "배포 빌드"
    };
    push_line(
        &mut system,
        format!("버전: {VERSION} (프로토콜 {PROTOCOL_VERSION}, {build})"),
    );
    push_line(
        &mut system,
        format!("프로필: {}", if facts.profile { "씀" } else { "안 씀" }),
    );
    push_line(&mut system, format!("만든 시각: {} (UTC)", iso_utc(now)));
    push_line(&mut system, "");
    push_line(&mut system, "=== 시스템 ===");
    push_line(&mut system, format!("Windows: {}", facts.os));
    if facts.gpus.is_empty() {
        push_line(&mut system, "GPU: (알 수 없음)");
    }
    for gpu in &facts.gpus {
        push_line(&mut system, format!("GPU: {gpu}"));
    }
    push_line(&mut system, format!("인코더: {}", encoder_line(facts)));
    push_line(&mut system, "");

    let mut state = String::new();
    push_line(&mut state, "=== 방송 ===");
    match &facts.broadcast {
        BroadcastPart::Idle => push_line(&mut state, "방송 중 아님"),
        BroadcastPart::Starting => push_line(&mut state, "방송을 시작하는 중(상태를 읽지 못함)"),
        BroadcastPart::Live(json) => push_line(&mut state, json),
    }
    push_line(&mut state, "");
    push_line(&mut state, "=== 서버 연결 ===");
    push_line(
        &mut state,
        format!(
            "저장한 서버 {}개, 열린 연결 {}개",
            facts.saved_servers,
            facts.connections.len()
        ),
    );
    for c in &facts.connections {
        push_line(
            &mut state,
            format!(
                "- {}: {}, 방송 {}개{}",
                c.kind,
                if c.closed { "끊김" } else { "연결됨" },
                c.broadcasts,
                if c.can_publish { ", 방송 가능" } else { "" }
            ),
        );
    }
    push_line(&mut state, "");

    let mut out = redactor.redact(&situation);
    out.push_str(&system);
    out.push_str(&redactor.redact(&state));
    match &facts.logs {
        Logs::Dev => {
            push_line(&mut out, "=== 로그 ===");
            push_line(&mut out, "(개발 빌드는 로그 파일을 남기지 않습니다)");
        }
        Logs::Files { current, old } => {
            log_section(
                &mut out,
                "이번 실행",
                current.as_ref(),
                CURRENT_LOG_BYTES,
                redactor,
            );
            log_section(&mut out, "직전 실행", old.as_ref(), OLD_LOG_BYTES, redactor);
        }
    }
    out
}

fn encoder_line(facts: &Facts) -> String {
    match &facts.preferred {
        Some(p) => format!("{p} (쓸 수 있는 것: {})", facts.encoders.join(", ")),
        None => "없음(하드웨어 H.264 인코더를 찾지 못함)".to_owned(),
    }
}

fn log_section(
    out: &mut String,
    title: &str,
    tail: Option<&Tail>,
    max: usize,
    redactor: &Redactor,
) {
    push_line(
        out,
        format!("=== 로그: {title} (끝 {}KB까지) ===", max / 1024),
    );
    let Some(tail) = tail else {
        push_line(out, "(없음)");
        push_line(out, "");
        return;
    };
    // 가리면 조금 길어질 수 있어 가린 뒤에 다시 자른다.
    let (text, cut) = keep_tail(&redactor.redact(&tail.text), max);
    if tail.cut || cut {
        push_line(out, "(앞부분 생략)");
    }
    out.push_str(&text);
    if !text.ends_with('\n') {
        out.push('\n');
    }
    push_line(out, "");
}

/// 중계의 `summary`(가리고 칸마다 자른다).
pub fn summary_of(ctx: &ReportContext, facts: &Facts, redactor: &Redactor) -> Summary {
    let [os, gpu, encoder, code, message] = SUMMARY_LIMITS;
    let clean = |v: &Option<String>, max: usize| {
        v.as_deref()
            .map(str::trim)
            .filter(|v| !v.is_empty())
            .map(|v| clip_chars(&redactor.redact(v), max))
    };
    Summary {
        os: Some(clip_chars(&facts.os, os)),
        gpu: (!facts.gpus.is_empty()).then(|| clip_chars(&facts.gpus.join("; "), gpu)),
        encoder: Some(clip_chars(&encoder_line(facts), encoder)),
        error_code: clean(&ctx.error_code, code),
        error_message: clean(&ctx.error_message, message),
    }
}

/// 들고 있는 진단 묶음.
#[derive(Debug, Clone)]
pub struct Draft {
    pub token: u64,
    pub situation: Situation,
    pub summary: Summary,
    pub diagnostics: String,
}

#[derive(Default)]
struct Inner {
    next: u64,
    drafts: VecDeque<Draft>,
    last_sent: Option<Instant>,
    sending: bool,
}

/// 진단 묶음과 보내기 상태(managed state).
#[derive(Default)]
pub struct Reports(Mutex<Inner>);

impl Reports {
    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// 묶음을 넣고 토큰을 돌려준다. [`MAX_DRAFTS`]를 넘으면 오래된 것을 버린다.
    pub fn insert(&self, situation: Situation, summary: Summary, diagnostics: String) -> u64 {
        let mut inner = self.lock();
        inner.next += 1;
        let token = inner.next;
        inner.drafts.push_back(Draft {
            token,
            situation,
            summary,
            diagnostics,
        });
        while inner.drafts.len() > MAX_DRAFTS {
            inner.drafts.pop_front();
        }
        token
    }

    pub fn get(&self, token: u64) -> Option<Draft> {
        self.lock()
            .drafts
            .iter()
            .find(|d| d.token == token)
            .cloned()
    }

    pub fn remove(&self, token: u64) {
        self.lock().drafts.retain(|d| d.token != token);
    }

    /// 보내기를 시작해도 되면 표시한다. 보내는 중이거나 방금 보냈으면 오류.
    pub fn begin_send(&self, now: Instant) -> CmdResult<()> {
        let mut inner = self.lock();
        if inner.sending {
            return Err(CmdError::coded(
                "reportBusy",
                "A report is already being sent.",
            ));
        }
        if inner
            .last_sent
            .is_some_and(|t| now.saturating_duration_since(t) < COOLDOWN)
        {
            return Err(CmdError::coded(
                "reportCooldown",
                "A report was just sent. Try again in a moment.",
            ));
        }
        inner.sending = true;
        Ok(())
    }

    pub fn end_send(&self, sent: bool, now: Instant) {
        let mut inner = self.lock();
        inner.sending = false;
        if sent {
            inner.last_sent = Some(now);
        }
    }
}

/// 보내지 못한 이유(`src/lib/types.ts`의 `ReportFailure`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Failure {
    /// 중계 주소가 없다(아직 배포 전 빌드).
    NoEndpoint,
    /// 중계에 닿지 못했다(오프라인, 시간 초과).
    Offline,
    RateLimited,
    TooLarge,
    /// 중계가 요청을 받지 않았다(형식·버전).
    Rejected,
    /// 중계나 Discord가 지금 받지 못한다.
    Unavailable,
}

/// [`send_report`]의 결과(`src/lib/types.ts`의 `ReportOutcome`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "outcome", rename_all = "camelCase")]
pub enum ReportOutcome {
    Sent { id: String },
    Saved { reason: Failure, path: String },
}

/// [`prepare_report`]의 결과(`src/lib/types.ts`의 `ReportDraft`).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportDraftView {
    token: u64,
    /// 보낼 진단 텍스트 그대로(미리 보기).
    text: String,
    bytes: usize,
    /// 중계 주소가 있어 보낼 수 있다. 없으면 파일로만 저장한다.
    can_send: bool,
}

#[derive(Serialize)]
struct RelayApp {
    version: &'static str,
    protocol: u32,
}

#[derive(Serialize)]
struct RelayRequest<'a> {
    schema: u8,
    app: RelayApp,
    situation: Situation,
    summary: &'a Summary,
    description: &'a str,
    diagnostics: &'a str,
}

/// 중계에 보내는 JSON 본문(`deploy/report-relay/src/report.ts`의 `Report`).
pub fn relay_body(draft: &Draft, description: &str) -> Vec<u8> {
    serde_json::to_vec(&RelayRequest {
        schema: 1,
        app: RelayApp {
            version: VERSION,
            protocol: PROTOCOL_VERSION,
        },
        situation: draft.situation,
        summary: &draft.summary,
        description,
        diagnostics: &draft.diagnostics,
    })
    .expect("문자열과 숫자만 있어 직렬화는 실패하지 않는다")
}

/// 중계 응답을 읽는다. 성공이면 제보 번호.
pub fn classify(status: u16, body: &[u8]) -> Result<String, Failure> {
    #[derive(Deserialize)]
    struct Reply {
        id: Option<String>,
        error: Option<String>,
    }
    let reply: Option<Reply> = serde_json::from_slice(body).ok();
    if status == 200 {
        return reply
            .and_then(|r| r.id)
            .filter(|id| {
                (1..=16).contains(&id.len()) && id.bytes().all(|c| c.is_ascii_alphanumeric())
            })
            .ok_or(Failure::Rejected);
    }
    let code = reply.and_then(|r| r.error);
    Err(match (status, code.as_deref()) {
        (_, Some("rateLimited")) | (429, _) => Failure::RateLimited,
        (_, Some("tooLarge")) | (413, _) => Failure::TooLarge,
        (_, Some("unavailable" | "upstream")) | (500..=599, _) => Failure::Unavailable,
        _ => Failure::Rejected,
    })
}

/// 중계로 보낸다. 성공하면 제보 번호.
pub async fn post_report(url: &str, body: Vec<u8>, timeout: Duration) -> Result<String, Failure> {
    // reqwest의 rustls에는 암호 공급자가 없으므로 정해 둔다(update.rs와 같음). 이미 정해져 있으면 그대로 둔다.
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
    let client = reqwest::Client::builder()
        .timeout(timeout)
        .user_agent(format!("dongsi/{VERSION}"))
        .build()
        .map_err(|e| {
            warn!("제보: HTTP 클라이언트를 만들지 못했습니다: {e}");
            Failure::Offline
        })?;
    let res = client
        .post(url)
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .body(body)
        .send()
        .await
        .map_err(|e| {
            warn!("제보: 중계에 닿지 못했습니다: {e}");
            Failure::Offline
        })?;
    let status = res.status().as_u16();
    let bytes = res.bytes().await.unwrap_or_default();
    classify(status, &bytes)
}

/// 쓸 중계 주소: 환경 변수, 없으면 상수. 배포 빌드(`release`)는 https만.
pub fn pick_endpoint(env: Option<&Url>, constant: &str, release: bool) -> Option<Url> {
    let url = match env {
        Some(url) => url.clone(),
        None => Url::parse(constant).ok()?,
    };
    if release && url.scheme() != "https" {
        warn!("제보: 배포 빌드는 https 중계 주소만 씁니다");
        return None;
    }
    matches!(url.scheme(), "http" | "https").then_some(url)
}

fn endpoint(app: &AppHandle) -> Option<Url> {
    let env = app.state::<AppEnv>().report_endpoint.clone();
    pick_endpoint(env.as_ref(), REPORT_ENDPOINT, !cfg!(debug_assertions))
}

/// 저장 파일 머리의 상태.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FileKind {
    /// 보내려다 실패했다.
    NotSent,
    /// 사용자가 파일로 저장했다.
    Saved,
}

/// 저장 파일 내용: 머리(상태·시각·앱·상황) + 사용자 설명 전체 + 진단 텍스트. 중계가 Discord에 올리는 첨부 파일과 같은 꼴이다.
pub fn file_text(draft: &Draft, description: &str, kind: FileKind, now: u64) -> String {
    let state = match kind {
        FileKind::NotSent => "보내지 못함",
        FileKind::Saved => "파일로 저장",
    };
    let description = description.trim();
    [
        format!("dongsi 제보 ({state})"),
        format!("저장 시각: {} (UTC)", iso_utc(now)),
        format!(
            "앱: {VERSION} (프로토콜 {PROTOCOL_VERSION}) · 상황: {}",
            draft.situation.label()
        ),
        String::new(),
        "=== 사용자 설명 ===".to_owned(),
        if description.is_empty() {
            "(없음)".to_owned()
        } else {
            description.to_owned()
        },
        String::new(),
        draft.diagnostics.clone(),
    ]
    .join("\n")
}

/// `dir`에 `dongsi-report-<시각>.txt`로 쓴다. 같은 이름이 있으면 `-2`, `-3`…을 붙인다.
pub fn write_report_file(dir: &Path, now: u64, text: &str) -> io::Result<PathBuf> {
    fs::create_dir_all(dir)?;
    let stamp = file_stamp(now);
    for n in 1..100 {
        let name = if n == 1 {
            format!("{FILE_PREFIX}{stamp}.txt")
        } else {
            format!("{FILE_PREFIX}{stamp}-{n}.txt")
        };
        let path = dir.join(name);
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
        {
            Ok(mut file) => {
                io::Write::write_all(&mut file, text.as_bytes())?;
                return Ok(path);
            }
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    Err(io::Error::other("저장할 파일 이름을 고르지 못했습니다"))
}

/// 저장 폴더: 다운로드 폴더, 없으면 앱 로컬 데이터의 `reports`.
fn reports_dir(app: &AppHandle) -> CmdResult<PathBuf> {
    if let Ok(dir) = app.path().download_dir() {
        return Ok(dir);
    }
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| {
            CmdError::wrap(
                "reportNoFolder",
                "Could not find a folder to save to",
                e.into(),
            )
        })?
        .join("reports"))
}

fn save(app: &AppHandle, draft: &Draft, description: &str, kind: FileKind) -> CmdResult<String> {
    let now = unix_now();
    let dir = reports_dir(app)?;
    let path =
        write_report_file(&dir, now, &file_text(draft, description, kind, now)).map_err(|e| {
            CmdError::wrap(
                "reportSaveFailed",
                "Could not save the diagnostics file",
                e.into(),
            )
        })?;
    info!("제보를 파일로 저장했습니다");
    Ok(path.display().to_string())
}

/// 진단 재료를 모으고, 가릴 값을 담은 [`Redactor`]를 만든다.
async fn collect(app: &AppHandle) -> CmdResult<(Facts, Redactor)> {
    let mut redactor = Redactor::default();
    let (saved_ids, saved_servers) = {
        let state = app.state::<AppState>();
        let store = state.lock();
        let s = store.state();
        redactor.add(Kind::Me, &s.display_name);
        redactor.add(Kind::InstallId, &s.install_id.to_string());
        let mut ids = HashSet::new();
        for server in s.servers.iter() {
            ids.insert(server.id.to_string());
            redactor.add(Kind::Server, &server.name);
            for addr in &server.addrs {
                if let Host::Domain(domain) = addr.host() {
                    redactor.add(Kind::Host, domain);
                }
            }
        }
        let count = ids.len();
        (ids, count)
    };
    for (kind, var) in [
        (Kind::Pc, "COMPUTERNAME"),
        (Kind::User, "USERNAME"),
        (Kind::Profile, "USERPROFILE"),
    ] {
        if let Ok(value) = std::env::var(var) {
            redactor.add(kind, &value);
        }
    }

    let hub = app.state::<Hub>();
    let mut connections = Vec::new();
    for key in hub.connected_keys() {
        let Some(conn) = hub.get(&key).await else {
            continue;
        };
        redactor.add(Kind::Server, &conn.server_name);
        let broadcasts = conn.broadcasts();
        for b in &broadcasts {
            redactor.add(Kind::Name, &b.name);
        }
        for v in conn.viewers() {
            redactor.add(Kind::Name, &v.name);
        }
        connections.push(ConnLine {
            kind: if key == HOST_KEY {
                "내장 서버(내 방송)"
            } else if saved_ids.contains(&key) {
                "저장한 서버"
            } else {
                "로컬 감지 서버"
            },
            closed: conn.is_closed(),
            broadcasts: broadcasts.len(),
            can_publish: conn.can_publish,
        });
    }

    let broadcaster = app.state::<Broadcaster>();
    let broadcast = match broadcaster.snapshot().await {
        Some(snap) => {
            redactor.add(Kind::Window, &snap.source_name);
            redactor.add(Kind::Server, &snap.server_name);
            for name in &snap.viewer_names {
                redactor.add(Kind::Name, name);
            }
            BroadcastPart::Live(serde_json::to_string_pretty(&snap).unwrap_or_default())
        }
        None if broadcaster.is_broadcasting() => BroadcastPart::Starting,
        None => BroadcastPart::Idle,
    };

    let env = app.state::<AppEnv>();
    let profile = env.profile.clone();
    let dir = app
        .path()
        .app_local_data_dir()
        .ok()
        .map(|local| log_dir(&local, profile.as_deref()));
    let (titles, encoders, preferred, os, gpus, logs) =
        tauri::async_runtime::spawn_blocking(move || {
            let titles: Vec<String> = dongsi_media::list_sources()
                .map(|list| {
                    list.into_iter()
                        .filter(|s| s.kind == SourceKind::Window)
                        .map(|s| s.name)
                        .collect()
                })
                .unwrap_or_default();
            let encoders: Vec<String> = dongsi_media::available_encoders()
                .into_iter()
                .map(|e| e.name)
                .collect();
            let preferred = dongsi_media::preferred_encoder().map(|e| e.name);
            let logs = read_logs(dir.as_deref(), cfg!(debug_assertions));
            (
                titles,
                encoders,
                preferred,
                system::windows_label(),
                system::gpus(),
                logs,
            )
        })
        .await
        .map_err(|e| CmdError::new(e.to_string()))?;
    for title in &titles {
        redactor.add(Kind::Window, title);
    }
    Ok((
        Facts {
            profile: profile.is_some(),
            os,
            gpus,
            encoders,
            preferred,
            broadcast,
            saved_servers,
            connections,
            logs,
        },
        redactor,
    ))
}

fn expired() -> CmdError {
    CmdError::coded(
        "reportExpired",
        "The report contents are gone. Close the window and open it again.",
    )
}

/// 진단 묶음을 만들어 가린 글자 그대로 돌려준다(미리 보기). 같은 묶음을 토큰으로 들고 있다가 [`send_report`]가 보낸다.
#[tauri::command]
pub async fn prepare_report(app: AppHandle, context: ReportContext) -> CmdResult<ReportDraftView> {
    let (facts, redactor) = collect(&app).await?;
    let diagnostics = compose(&context, &facts, unix_now(), &redactor);
    let summary = summary_of(&context, &facts, &redactor);
    let bytes = diagnostics.len();
    let token = app
        .state::<Reports>()
        .insert(context.situation, summary, diagnostics.clone());
    info!(situation = ?context.situation, bytes, "제보 내용을 만들었습니다");
    Ok(ReportDraftView {
        token,
        text: diagnostics,
        bytes,
        can_send: endpoint(&app).is_some(),
    })
}

/// 묶음에 사용자 설명을 붙여 중계로 보낸다. 보내지 못하면 파일로 저장하고 그 경로를 돌려준다.
#[tauri::command]
pub async fn send_report(
    app: AppHandle,
    token: u64,
    description: String,
) -> CmdResult<ReportOutcome> {
    let reports = app.state::<Reports>();
    let draft = reports.get(token).ok_or_else(expired)?;
    let description = clip_chars(description.trim(), MAX_DESCRIPTION_CHARS);
    let Some(url) = endpoint(&app) else {
        let path = save(&app, &draft, &description, FileKind::NotSent)?;
        return Ok(ReportOutcome::Saved {
            reason: Failure::NoEndpoint,
            path,
        });
    };
    reports.begin_send(Instant::now())?;
    let result = post_report(url.as_str(), relay_body(&draft, &description), SEND_TIMEOUT).await;
    reports.end_send(result.is_ok(), Instant::now());
    match result {
        Ok(id) => {
            info!(id = %id, "제보를 보냈습니다");
            reports.remove(token);
            Ok(ReportOutcome::Sent { id })
        }
        Err(reason) => {
            warn!(?reason, "제보를 보내지 못해 파일로 저장합니다");
            let path = save(&app, &draft, &description, FileKind::NotSent)?;
            Ok(ReportOutcome::Saved { reason, path })
        }
    }
}

/// 묶음과 사용자 설명을 다운로드 폴더에 파일로 저장하고 경로를 돌려준다.
#[tauri::command]
pub fn save_report(app: AppHandle, token: u64, description: String) -> CmdResult<String> {
    let draft = app.state::<Reports>().get(token).ok_or_else(expired)?;
    let description = clip_chars(description.trim(), MAX_DESCRIPTION_CHARS);
    save(&app, &draft, &description, FileKind::Saved)
}

/// 저장한 진단 파일을 탐색기에서 골라 보인다. 이 앱이 만든 이름(`dongsi-report-*.txt`)의 파일만 연다.
#[tauri::command]
pub fn open_report_folder(path: String) -> CmdResult<()> {
    let path = PathBuf::from(path);
    let ours = path
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.starts_with(FILE_PREFIX) && n.ends_with(".txt"));
    if !ours || !path.is_file() {
        return Err(CmdError::coded(
            "reportFileMissing",
            "Could not find the saved diagnostics file.",
        ));
    }
    if select_in_explorer(&path) {
        Ok(())
    } else {
        Err(CmdError::coded(
            "reportOpenFolder",
            "Could not open the folder.",
        ))
    }
}

#[cfg(windows)]
fn select_in_explorer(path: &Path) -> bool {
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    use windows::core::{HSTRING, PCWSTR, w};

    let args = HSTRING::from(format!("/select,\"{}\"", path.display()));
    // SAFETY: 문자열은 부르는 동안 살아 있고 NUL로 끝난다.
    let result = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            w!("explorer.exe"),
            &args,
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };
    // 32 이하면 실패다(ShellExecuteW의 약속).
    result.0 as isize > 32
}

#[cfg(not(windows))]
fn select_in_explorer(_path: &Path) -> bool {
    false
}
