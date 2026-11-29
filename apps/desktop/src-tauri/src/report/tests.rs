use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::mpsc;

use super::*;

/// 시험마다 따로 쓰는 임시 폴더(끝나면 지운다).
struct TempDir(PathBuf);

impl TempDir {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("dongsi-report-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn context() -> ReportContext {
    ReportContext {
        situation: Situation::WatchError,
        error_code: Some("mediaFailed".into()),
        error_message: Some(
            "203.0.113.7:7884에 접속하지 못했습니다. 민수님의 방송이 끝났을 수 있습니다.".into(),
        ),
        tip: Some("방화벽을 확인해 보아요.".into()),
        lines: vec![
            "수신: 1920×1080 · 59.9fps · 6800kbps".into(),
            "손실: 0.1%".into(),
        ],
    }
}

fn facts() -> Facts {
    Facts {
        profile: false,
        os: "Windows 11 Pro 24H2 (빌드 26200.7171)".into(),
        gpus: vec!["NVIDIA GeForce RTX 4070 (드라이버 32.0.15.8157)".into()],
        encoders: vec!["h264_nvenc".into(), "h264_qsv".into()],
        preferred: Some("h264_nvenc".into()),
        broadcast: BroadcastPart::Idle,
        saved_servers: 2,
        connections: vec![ConnLine {
            kind: "저장한 서버",
            closed: false,
            broadcasts: 1,
            can_publish: true,
        }],
        logs: Logs::Files {
            current: Some(Tail {
                text: "INFO hub: 서버 연결 server=민수네 서버 peer=192.168.0.10:7884\n".into(),
                cut: true,
            }),
            old: None,
        },
    }
}

fn redactor() -> Redactor {
    let mut r = Redactor::default();
    r.add(Kind::Name, "민수");
    r.add(Kind::Server, "민수네 서버");
    r
}

#[test]
fn diagnostics_have_sections_and_are_redacted() {
    let text = compose(&context(), &facts(), 1_795_932_000, &redactor());
    for section in [
        "=== 상황 ===",
        "=== 앱 ===",
        "=== 시스템 ===",
        "=== 방송 ===",
        "=== 서버 연결 ===",
        "=== 로그: 이번 실행 (끝 192KB까지) ===",
        "=== 로그: 직전 실행 (끝 64KB까지) ===",
    ] {
        assert!(text.contains(section), "{section}\n{text}");
    }
    assert!(text.contains("화면: 시청 오류"));
    assert!(text.contains("오류 코드: mediaFailed"));
    assert!(text.contains(
        "오류: <ip:public>:7884에 접속하지 못했습니다. <name>님의 방송이 끝났을 수 있습니다."
    ));
    assert!(text.contains("수신: 1920×1080 · 59.9fps · 6800kbps"));
    assert!(text.contains(&format!("버전: {VERSION} (프로토콜 {PROTOCOL_VERSION}")));
    assert!(text.contains("만든 시각: 2026-11-29T06:00:00Z (UTC)"));
    // 시스템 절은 가리지 않는다(드라이버 버전이 그대로).
    assert!(text.contains("GPU: NVIDIA GeForce RTX 4070 (드라이버 32.0.15.8157)"));
    assert!(text.contains("인코더: h264_nvenc (쓸 수 있는 것: h264_nvenc, h264_qsv)"));
    assert!(text.contains("방송 중 아님"));
    assert!(text.contains("- 저장한 서버: 연결됨, 방송 1개, 방송 가능"));
    assert!(text.contains("(앞부분 생략)\nINFO hub: 서버 연결 server=<가림> peer=<ip:lan>:7884\n"));
    assert!(text.contains("=== 로그: 직전 실행 (끝 64KB까지) ===\n(없음)\n"));
    for leak in ["203.0.113.7", "192.168.0.10", "민수"] {
        assert!(!text.contains(leak), "{leak} 가 남았다\n{text}");
    }
}

#[test]
fn dev_builds_say_there_is_no_log_file() {
    let f = Facts {
        logs: Logs::Dev,
        broadcast: BroadcastPart::Live(
            "{\"hosting\":\"lan\",\"upnp\":{\"external\":\"198.51.100.4\"}}".into(),
        ),
        ..facts()
    };
    let text = compose(&context(), &f, 0, &Redactor::default());
    assert!(text.contains("(개발 빌드는 로그 파일을 남기지 않습니다)"));
    assert!(text.contains("\"external\":\"<ip:public>\""), "{text}");
}

#[test]
fn context_is_clipped() {
    let ctx = ReportContext {
        lines: (0..200).map(|i| format!("줄 {i}")).collect(),
        error_message: Some("가".repeat(5000)),
        ..context()
    };
    let text = compose(&ctx, &facts(), 0, &Redactor::default());
    assert!(text.contains("줄 79\n") && !text.contains("줄 80\n"));
    let error = text.lines().find(|l| l.starts_with("오류: ")).unwrap();
    assert_eq!(
        error.chars().count(),
        "오류: ".chars().count() + MAX_CONTEXT_CHARS
    );
}

#[test]
fn summary_is_redacted_and_limited() {
    let s = summary_of(&context(), &facts(), &redactor());
    assert_eq!(
        s.os.as_deref(),
        Some("Windows 11 Pro 24H2 (빌드 26200.7171)")
    );
    assert_eq!(
        s.gpu.as_deref(),
        Some("NVIDIA GeForce RTX 4070 (드라이버 32.0.15.8157)")
    );
    assert_eq!(s.error_code.as_deref(), Some("mediaFailed"));
    assert!(
        s.error_message
            .as_deref()
            .unwrap()
            .starts_with("<ip:public>:7884에")
    );
    let long = ReportContext {
        error_code: Some("x".repeat(500)),
        error_message: Some(" ".into()),
        ..context()
    };
    let s = summary_of(
        &long,
        &Facts {
            gpus: vec![],
            ..facts()
        },
        &Redactor::default(),
    );
    assert_eq!(s.error_code.unwrap().chars().count(), 100);
    assert_eq!(s.error_message, None);
    assert_eq!(s.gpu, None);
}

#[test]
fn relay_body_matches_the_relay_schema() {
    let draft = Draft {
        token: 1,
        situation: Situation::BroadcastStart,
        summary: Summary {
            os: Some("Windows 11".into()),
            ..Summary::default()
        },
        diagnostics: "=== 앱 ===\n".into(),
    };
    let v: serde_json::Value = serde_json::from_slice(&relay_body(&draft, "설명")).unwrap();
    assert_eq!(
        v,
        serde_json::json!({
            "schema": 1,
            "app": { "version": VERSION, "protocol": PROTOCOL_VERSION },
            "situation": "broadcastStart",
            "summary": { "os": "Windows 11" },
            "description": "설명",
            "diagnostics": "=== 앱 ===\n",
        })
    );
}

#[test]
fn situations_use_the_relay_names() {
    let names: Vec<String> = [
        Situation::WatchError,
        Situation::Watching,
        Situation::BroadcastStart,
        Situation::Broadcasting,
        Situation::Server,
        Situation::Settings,
    ]
    .iter()
    .map(|s| {
        serde_json::to_value(s)
            .unwrap()
            .as_str()
            .unwrap()
            .to_owned()
    })
    .collect();
    assert_eq!(
        names,
        [
            "watchError",
            "watching",
            "broadcastStart",
            "broadcasting",
            "server",
            "settings"
        ]
    );
    let ctx: ReportContext =
        serde_json::from_value(serde_json::json!({ "situation": "settings" })).unwrap();
    assert_eq!(ctx.situation, Situation::Settings);
    assert!(ctx.lines.is_empty() && ctx.error_code.is_none());
}

#[test]
fn relay_replies() {
    assert_eq!(classify(200, br#"{"id":"K7Q2XM"}"#), Ok("K7Q2XM".into()));
    assert_eq!(classify(200, b"{}"), Err(Failure::Rejected));
    assert_eq!(classify(200, br#"{"id":"../x"}"#), Err(Failure::Rejected));
    assert_eq!(
        classify(429, br#"{"error":"rateLimited"}"#),
        Err(Failure::RateLimited)
    );
    assert_eq!(classify(429, b""), Err(Failure::RateLimited));
    assert_eq!(
        classify(413, br#"{"error":"tooLarge"}"#),
        Err(Failure::TooLarge)
    );
    assert_eq!(
        classify(502, br#"{"error":"upstream"}"#),
        Err(Failure::Unavailable)
    );
    assert_eq!(
        classify(503, br#"{"error":"unavailable"}"#),
        Err(Failure::Unavailable)
    );
    assert_eq!(classify(500, b"<html>"), Err(Failure::Unavailable));
    assert_eq!(
        classify(400, br#"{"error":"badVersion"}"#),
        Err(Failure::Rejected)
    );
    assert_eq!(classify(404, b""), Err(Failure::Rejected));
}

#[test]
fn endpoints() {
    let env = Url::parse("http://127.0.0.1:8787/v1/report").unwrap();
    assert_eq!(pick_endpoint(None, "", false), None);
    assert_eq!(pick_endpoint(Some(&env), "", false), Some(env.clone()));
    // 배포 빌드는 https만
    assert_eq!(pick_endpoint(Some(&env), "", true), None);
    let deployed = "https://dongsi-report.example.workers.dev/v1/report";
    assert_eq!(
        pick_endpoint(None, deployed, true).unwrap().as_str(),
        deployed
    );
    assert_eq!(pick_endpoint(None, "ftp://x/y", false), None);
    // 배포한 주소: 배포 빌드에서도 쓰이는 https 주소이고 경로는 /v1/report.
    let constant =
        pick_endpoint(None, REPORT_ENDPOINT, true).expect("배포 빌드에서 쓸 수 있는 주소");
    assert_eq!(constant.scheme(), "https");
    assert_eq!(constant.path(), "/v1/report");
    // 환경 변수가 있으면 그쪽을 쓴다(로컬 중계 시험).
    assert_eq!(
        pick_endpoint(Some(&env), REPORT_ENDPOINT, false),
        Some(env.clone())
    );
}

#[test]
fn utc_times() {
    assert_eq!(iso_utc(0), "1970-01-01T00:00:00Z");
    assert_eq!(iso_utc(1_795_932_000), "2026-11-29T06:00:00Z");
    assert_eq!(iso_utc(951_782_400), "2000-02-29T00:00:00Z");
    assert_eq!(iso_utc(1_709_251_199), "2024-02-29T23:59:59Z");
    assert_eq!(file_stamp(1_795_932_061), "20261129-060101");
}

#[test]
fn tails_keep_whole_lines() {
    assert_eq!(keep_tail("짧다", 100), ("짧다".to_owned(), false));
    let (t, cut) = keep_tail("첫 줄\n둘째 줄\n셋째\n", 12);
    assert!(cut);
    assert_eq!(t, "셋째\n");

    let tmp = TempDir::new("tail");
    let path = tmp.0.join("a.log");
    assert_eq!(read_tail(&path, 10).unwrap(), None);
    fs::write(&path, "0123456789\n가나다\nlast\n").unwrap();
    let tail = read_tail(&path, 16).unwrap().unwrap();
    assert_eq!(
        tail,
        Tail {
            text: "가나다\nlast\n".into(),
            cut: true
        }
    );
    let whole = read_tail(&path, 1000).unwrap().unwrap();
    assert!(!whole.cut && whole.text.starts_with("0123456789"));
}

#[test]
fn log_files_are_read_from_the_log_dir() {
    let tmp = TempDir::new("logs");
    assert_eq!(read_logs(Some(&tmp.0), true), Logs::Dev);
    fs::write(tmp.0.join(LOG_FILE), "이번\n").unwrap();
    assert_eq!(
        read_logs(Some(&tmp.0), false),
        Logs::Files {
            current: Some(Tail {
                text: "이번\n".into(),
                cut: false
            }),
            old: None,
        }
    );
    assert_eq!(
        read_logs(None, false),
        Logs::Files {
            current: None,
            old: None
        }
    );
}

#[test]
fn saved_files_carry_the_same_head_as_the_relay() {
    let draft = Draft {
        token: 1,
        situation: Situation::WatchError,
        summary: Summary::default(),
        diagnostics: "=== 상황 ===\n화면: 시청 오류\n".into(),
    };
    let text = file_text(
        &draft,
        "  보다가 멈췄어요\n두 줄  ",
        FileKind::NotSent,
        1_795_932_000,
    );
    assert_eq!(
        text,
        format!(
            "dongsi 제보 (보내지 못함)\n저장 시각: 2026-11-29T06:00:00Z (UTC)\n앱: {VERSION} (프로토콜 {PROTOCOL_VERSION}) · 상황: 시청 오류\n\n=== 사용자 설명 ===\n보다가 멈췄어요\n두 줄\n\n=== 상황 ===\n화면: 시청 오류\n"
        )
    );
    assert!(file_text(&draft, "", FileKind::Saved, 0).starts_with("dongsi 제보 (파일로 저장)\n"));
    assert!(file_text(&draft, "", FileKind::Saved, 0).contains("=== 사용자 설명 ===\n(없음)\n"));

    let tmp = TempDir::new("save");
    let a = write_report_file(&tmp.0, 1_795_932_000, "a").unwrap();
    let b = write_report_file(&tmp.0, 1_795_932_000, "b").unwrap();
    assert_eq!(a.file_name().unwrap(), "dongsi-report-20261129-060000.txt");
    assert_eq!(
        b.file_name().unwrap(),
        "dongsi-report-20261129-060000-2.txt"
    );
    assert_eq!(fs::read_to_string(&b).unwrap(), "b");
}

#[test]
fn drafts_and_cooldown() {
    let reports = Reports::default();
    let first = reports.insert(Situation::Settings, Summary::default(), "a".into());
    for _ in 0..MAX_DRAFTS {
        reports.insert(Situation::Settings, Summary::default(), "b".into());
    }
    assert!(reports.get(first).is_none(), "오래된 묶음은 버린다");
    let last = reports.insert(Situation::Watching, Summary::default(), "c".into());
    assert_eq!(reports.get(last).unwrap().diagnostics, "c");
    reports.remove(last);
    assert!(reports.get(last).is_none());

    let t0 = Instant::now();
    reports.begin_send(t0).unwrap();
    assert_eq!(
        serde_json::to_value(reports.begin_send(t0).unwrap_err()).unwrap()["code"],
        "reportBusy"
    );
    reports.end_send(false, t0);
    reports.begin_send(t0).unwrap();
    reports.end_send(true, t0);
    assert_eq!(
        serde_json::to_value(reports.begin_send(t0 + Duration::from_secs(1)).unwrap_err()).unwrap()
            ["code"],
        "reportCooldown"
    );
    reports.begin_send(t0 + COOLDOWN).unwrap();
}

#[test]
fn outcomes_serialize_for_the_screen() {
    assert_eq!(
        serde_json::to_value(ReportOutcome::Sent {
            id: "K7Q2XM".into()
        })
        .unwrap(),
        serde_json::json!({ "outcome": "sent", "id": "K7Q2XM" })
    );
    assert_eq!(
        serde_json::to_value(ReportOutcome::Saved {
            reason: Failure::NoEndpoint,
            path: "C:/x.txt".into()
        })
        .unwrap(),
        serde_json::json!({ "outcome": "saved", "reason": "noEndpoint", "path": "C:/x.txt" })
    );
}

/// 127.0.0.1에 요청 하나를 받아 `response`를 돌려주는 가짜 중계. 받은 요청(머리 + 본문)을 채널로 넘긴다.
fn fake_relay(response: &'static str) -> (String, mpsc::Receiver<(String, Vec<u8>)>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/v1/report", listener.local_addr().unwrap());
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let mut reader = BufReader::new(stream.try_clone().unwrap());
        let mut head = String::new();
        loop {
            let mut line = String::new();
            reader.read_line(&mut line).unwrap();
            if line == "\r\n" || line.is_empty() {
                break;
            }
            head.push_str(&line);
        }
        let len = head
            .lines()
            .find_map(|l| {
                let (k, v) = l.split_once(':')?;
                k.eq_ignore_ascii_case("content-length")
                    .then(|| v.trim().parse::<usize>().ok())?
            })
            .unwrap_or(0);
        let mut body = vec![0; len];
        reader.read_exact(&mut body).unwrap();
        let mut stream = stream;
        stream.write_all(response.as_bytes()).unwrap();
        tx.send((head, body)).unwrap();
    });
    (url, rx)
}

#[tokio::test]
async fn posts_json_and_reads_the_report_id() {
    let (url, rx) = fake_relay(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 15\r\nConnection: close\r\n\r\n{\"id\":\"K7Q2XM\"}",
    );
    let draft = Draft {
        token: 1,
        situation: Situation::Settings,
        summary: Summary::default(),
        diagnostics: "진단".into(),
    };
    let id = post_report(&url, relay_body(&draft, "설명"), Duration::from_secs(5)).await;
    assert_eq!(id, Ok("K7Q2XM".into()));
    let (head, body) = rx.recv().unwrap();
    assert!(head.starts_with("POST /v1/report HTTP/1.1\r\n"), "{head}");
    assert!(
        head.to_ascii_lowercase()
            .contains("content-type: application/json"),
        "{head}"
    );
    assert!(head.contains(&format!("dongsi/{VERSION}")), "{head}");
    let v: serde_json::Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(v["description"], "설명");
    assert_eq!(v["situation"], "settings");
}

#[tokio::test]
async fn relay_errors_and_offline() {
    let (url, _rx) = fake_relay(
        "HTTP/1.1 429 Too Many Requests\r\nContent-Type: application/json\r\nRetry-After: 60\r\nContent-Length: 23\r\nConnection: close\r\n\r\n{\"error\":\"rateLimited\"}",
    );
    assert_eq!(
        post_report(&url, b"{}".to_vec(), Duration::from_secs(5)).await,
        Err(Failure::RateLimited)
    );
    // 아무도 듣지 않는 포트
    let free = TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap();
    assert_eq!(
        post_report(
            &format!("http://{free}/v1/report"),
            b"{}".to_vec(),
            Duration::from_secs(5)
        )
        .await,
        Err(Failure::Offline)
    );
}

/// 로컬 중계(`deploy/report-relay`에서 `npm run dev`, 가짜 웹후크)에 끝까지 보내 본다. 창은 뜨지 않는다.
/// `DONGSI_REPORT_E2E=http://127.0.0.1:8787/v1/report cargo test -p dongsi-desktop --lib report::tests::live_relay -- --ignored`
#[tokio::test]
#[ignore = "로컬 중계(wrangler dev)가 떠 있어야 한다"]
async fn live_relay() {
    let url = std::env::var("DONGSI_REPORT_E2E").expect("DONGSI_REPORT_E2E에 로컬 중계 주소");
    let draft = Draft {
        token: 1,
        situation: Situation::WatchError,
        summary: summary_of(&context(), &facts(), &redactor()),
        diagnostics: compose(&context(), &facts(), unix_now(), &redactor()),
    };
    let id = post_report(
        &url,
        relay_body(&draft, "로컬 중계 시험"),
        Duration::from_secs(20),
    )
    .await
    .expect("제보 번호");
    assert_eq!(id.len(), 6, "{id}");
    println!("제보 번호 {id}");
}
