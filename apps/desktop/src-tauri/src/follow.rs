//! 게임 창 따라가기(D-069): 롤(League of Legends) 클라이언트나 게임 창을 방송하면, 게임이 시작될 때
//! 게임 창으로, 게임이 끝나면 클라이언트 창으로 캡처 대상을 바꾼다. 소리가 "캡처하는 앱의 소리만"이면
//! 소리도 그 창의 프로세스로 바꾼다.
//!
//! 롤 전용 규칙이다(사용자 결정). 창은 실행 파일 이름으로 가린다. 이름은 공개 자료로 짐작한 것이고
//! 실제 롤에서 확인하지 않았다(research.md "롤 창 따라가기").
//!
//! 게임 창은 처음에 2×2로 떠서 로딩하는 동안 검은 화면이다. 이때 캡처를 옮기면 검은 화면(로딩 커서)에서 방송이 멈춘 신고가
//! 있었다(0.1.0, 수동으로 다 뜬 게임 창을 고르면 정상). 그래서 게임 창은 [`GAME_READY_SIZE`] 이상일 때만 따라가고, 게임 창을
//! 송출하는데 [`STALL`] 넘게 프레임이 없으면 같은 창에 캡처를 다시 연다(수동으로 다시 고른 것과 같다).

use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use dongsi_media::{
    AudioControl, AudioSource, CaptureCounts, SourceInfo, SourceKind, VideoPipeline,
};
use serde::Serialize;
use tracing::{debug, info, warn};

/// 롤 클라이언트 창의 실행 파일. 창은 LeagueClientUx.exe가 연다고 알려져 있고, LeagueClient.exe는 혹시 몰라 같이 본다.
pub const LOL_CLIENT_EXES: [&str; 2] = ["LeagueClientUx.exe", "LeagueClient.exe"];
/// 롤 게임 창의 실행 파일.
pub const LOL_GAME_EXES: [&str; 1] = ["League of Legends.exe"];

/// 창 목록을 다시 보는 간격.
pub const CHECK_INTERVAL: Duration = Duration::from_secs(1);
/// 지금 창이 닫히고 다음 창이 뜨기까지 방송을 끝내지 않고 기다리는 시간. "게임 중 클라이언트 닫기"를
/// 켜 두면 게임이 끝나고 클라이언트가 다시 뜨기까지 몇 초~수십 초가 걸린다. 넘으면 방송이 끝난다.
pub const HOLD: Duration = Duration::from_secs(60);
/// 게임 창을 따라가는 최소 크기. 막 뜬 게임 창(2×2)은 다 뜰 때까지 클라이언트를 계속 송출한다.
pub const GAME_READY_SIZE: (u32, u32) = (640, 360);
/// 게임 창을 송출하는데 격자를 지난 캡처 프레임이 이만큼 없으면 같은 창에 캡처를 다시 연다.
pub const STALL: Duration = Duration::from_secs(3);

/// 따라가기 규칙.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum FollowKind {
    /// 롤: 게임 창이 있으면 게임 창, 없으면 클라이언트 창.
    Lol,
}

fn exe_is(s: &SourceInfo, names: &[&str]) -> bool {
    s.kind == SourceKind::Window
        && s.process_name
            .as_deref()
            .is_some_and(|n| names.iter().any(|x| x.eq_ignore_ascii_case(n)))
}

/// 이 캡처 대상에 쓸 따라가기 규칙. 롤 클라이언트·게임 창이면 `Lol`.
pub fn follow_kind(s: &SourceInfo) -> Option<FollowKind> {
    (exe_is(s, &LOL_CLIENT_EXES) || exe_is(s, &LOL_GAME_EXES)).then_some(FollowKind::Lol)
}

/// 지금 방송할 롤 창: 다 뜬([`GAME_READY_SIZE`] 이상) 게임 창이 있으면 게임 창, 없으면 클라이언트 창(여럿이면 가장 큰 것).
/// 둘 다 없으면 `None`.
pub fn lol_target(windows: &[SourceInfo]) -> Option<&SourceInfo> {
    let biggest = |names: &[&str], (min_w, min_h): (u32, u32)| {
        windows
            .iter()
            .filter(|s| exe_is(s, names) && s.width >= min_w && s.height >= min_h)
            .max_by_key(|s| u64::from(s.width) * u64::from(s.height))
    };
    biggest(&LOL_GAME_EXES, GAME_READY_SIZE).or_else(|| biggest(&LOL_CLIENT_EXES, (1, 1)))
}

/// 캡처 멈춤 판정([`StallWatch::check`]).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Stall {
    /// 프레임이 온다.
    Flowing,
    /// 멈췄다가 다시 온다.
    Resumed,
    /// 아직 [`STALL`]이 지나지 않았다.
    Waiting,
    /// [`STALL`] 넘게 프레임이 없다. `first`면 이번 멈춤에서 처음이다(기록을 한 번만 크게 남긴다).
    Stalled { first: bool },
}

/// 격자를 지난 캡처 프레임 수([`CaptureCounts::accepted`])가 [`STALL`] 동안 그대로인지 본다.
#[derive(Debug)]
struct StallWatch {
    /// 마지막으로 프레임이 늘었을 때(또는 캡처를 다시 연 때)의 수와 시각.
    counts: CaptureCounts,
    since: Instant,
    /// 이번 멈춤에서 캡처를 다시 연 횟수.
    restarts: u32,
}

impl StallWatch {
    fn new(counts: CaptureCounts, now: Instant) -> Self {
        Self {
            counts,
            since: now,
            restarts: 0,
        }
    }

    fn check(&mut self, counts: CaptureCounts, now: Instant) -> Stall {
        if counts.accepted != self.counts.accepted {
            let resumed = self.restarts > 0;
            *self = Self::new(counts, now);
            return if resumed {
                Stall::Resumed
            } else {
                Stall::Flowing
            };
        }
        if now.duration_since(self.since) < STALL {
            return Stall::Waiting;
        }
        // 다시 연 뒤에도 STALL을 다시 기다린다.
        self.since = now;
        self.restarts += 1;
        Stall::Stalled {
            first: self.restarts == 1,
        }
    }
}

/// 지금 캡처 대상(방송 상태와 따라가기가 같이 쓴다).
pub type CurrentSource = Arc<Mutex<SourceInfo>>;

pub fn lock_source(s: &CurrentSource) -> MutexGuard<'_, SourceInfo> {
    s.lock().unwrap_or_else(|e| e.into_inner())
}

/// 방송 감시 스레드가 부르는 따라가기 상태.
pub struct Follower {
    kind: FollowKind,
    current: CurrentSource,
    /// 소리가 앱 소리 모드면 소리 대상을 바꿀 손잡이.
    audio: Option<AudioControl>,
    next_check: Instant,
    /// 게임 창을 송출하는 동안의 캡처 멈춤 감시.
    stall: Option<StallWatch>,
}

impl Follower {
    pub fn new(kind: FollowKind, current: CurrentSource, audio: Option<AudioControl>) -> Self {
        Self {
            kind,
            current,
            audio,
            next_check: Instant::now() + CHECK_INTERVAL,
            stall: None,
        }
    }

    /// 간격마다 창 목록을 보고, 방송할 창이 바뀌었으면 캡처(와 소리)를 바꾼다. 방송할 창이 없으면
    /// 그대로 기다린다(비디오는 [`HOLD`]까지 마지막 화면을 둔다).
    pub fn tick(&mut self, video: &VideoPipeline) {
        let now = Instant::now();
        if now < self.next_check {
            return;
        }
        self.next_check = now + CHECK_INTERVAL;
        let list = match dongsi_media::list_sources() {
            Ok(l) => l,
            Err(e) => {
                warn!("게임 창 따라가기: 창 목록을 읽지 못했습니다: {e}");
                return;
            }
        };
        let target = match self.kind {
            FollowKind::Lol => lol_target(&list),
        };
        let Some(target) = target else {
            return;
        };
        let current = lock_source(&self.current).clone();
        if target.id == current.id && !video.is_waiting_source() {
            if target.name != current.name
                || target.width != current.width
                || target.height != current.height
            {
                *lock_source(&self.current) = target.clone();
            }
            self.watch_stall(video, target, now);
            return;
        }
        self.stall = None;
        match video.switch_source(target.id.clone()) {
            Ok(()) => {
                info!(from = %current.name, to = %target.name, "게임 창 따라가기: 캡처 대상을 바꿨습니다");
                if let (Some(audio), Some(pid)) = (&self.audio, target.process_id) {
                    audio.set_source(AudioSource::ProcessTree(pid));
                }
                *lock_source(&self.current) = target.clone();
            }
            Err(e) => {
                warn!(to = %target.name, "게임 창 따라가기: 캡처 대상을 바꾸지 못했습니다: {e}")
            }
        }
    }

    /// 게임 창을 송출하는데 [`STALL`] 넘게 프레임이 없으면 같은 창에 캡처를 다시 연다. 클라이언트 창(화면이 자주 멈춰 있다)과
    /// 최소화된 창(프레임이 오지 않는 게 정상)은 보지 않는다.
    fn watch_stall(&mut self, video: &VideoPipeline, target: &SourceInfo, now: Instant) {
        if !exe_is(target, &LOL_GAME_EXES) || dongsi_media::window_minimized(&target.id) {
            self.stall = None;
            return;
        }
        let counts = video.capture_counts();
        let watch = self
            .stall
            .get_or_insert_with(|| StallWatch::new(counts, now));
        let (since, restarts) = (watch.counts, watch.restarts);
        match watch.check(counts, now) {
            Stall::Flowing | Stall::Waiting => {}
            Stall::Resumed => {
                info!(restarts, "게임 창 따라가기: 캡처 프레임이 다시 옵니다");
            }
            Stall::Stalled { first } => {
                // 받은 수도 그대로면 WGC가 프레임을 주지 않는 것, 받은 수만 늘었으면 격자가 버리는 것이다.
                let arrived = counts.arrived - since.arrived;
                let result = video.switch_source(target.id.clone());
                if first {
                    warn!(
                        window = %target.name,
                        secs = STALL.as_secs(),
                        arrived,
                        ok = result.is_ok(),
                        "게임 창 따라가기: 캡처 프레임이 오지 않아 같은 창에 캡처를 다시 엽니다"
                    );
                } else {
                    debug!(window = %target.name, arrived, restarts = restarts + 1, ok = result.is_ok(), "게임 창 캡처를 다시 엽니다");
                }
                if let Err(e) = result {
                    warn!(window = %target.name, "게임 창 캡처를 다시 열지 못했습니다: {e}");
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use dongsi_media::SourceId;

    use super::*;

    fn win(h: isize, exe: &str, w: u32, ht: u32) -> SourceInfo {
        SourceInfo {
            id: SourceId::Window(h),
            kind: SourceKind::Window,
            name: exe.to_owned(),
            width: w,
            height: ht,
            primary: false,
            process_id: Some(h as u32),
            process_name: Some(exe.to_owned()),
            monitor: None,
        }
    }

    #[test]
    fn follow_kind_is_lol_for_client_and_game_windows_only() {
        assert_eq!(
            follow_kind(&win(1, "LeagueClientUx.exe", 1600, 900)),
            Some(FollowKind::Lol)
        );
        assert_eq!(
            follow_kind(&win(2, "leagueclient.exe", 1600, 900)),
            Some(FollowKind::Lol)
        );
        assert_eq!(
            follow_kind(&win(3, "League of Legends.exe", 1920, 1080)),
            Some(FollowKind::Lol)
        );
        assert_eq!(follow_kind(&win(4, "Riot Client.exe", 1200, 700)), None);
        assert_eq!(follow_kind(&win(5, "chrome.exe", 1920, 1040)), None);
        let monitor = SourceInfo {
            id: SourceId::Monitor(1),
            kind: SourceKind::Monitor,
            process_name: Some("League of Legends.exe".into()),
            ..win(6, "x", 1, 1)
        };
        assert_eq!(follow_kind(&monitor), None);
    }

    #[test]
    fn lol_target_prefers_the_game_then_the_biggest_client_window() {
        let client = win(10, "LeagueClientUx.exe", 1600, 900);
        let small_client = win(11, "LeagueClientUx.exe", 400, 300);
        let game = win(20, "League of Legends.exe", 2560, 1440);
        let other = win(30, "Discord.exe", 1920, 1080);
        let lobby = [small_client.clone(), other.clone(), client.clone()];
        assert_eq!(lol_target(&lobby).map(|s| &s.id), Some(&client.id));
        let in_game = [client.clone(), game.clone(), other.clone()];
        assert_eq!(lol_target(&in_game).map(|s| &s.id), Some(&game.id));
        // 게임 중 클라이언트를 닫아 둔 경우
        assert_eq!(
            lol_target(std::slice::from_ref(&game)).map(|s| &s.id),
            Some(&game.id)
        );
        // 게임이 끝나고 클라이언트가 다시 뜨기 전
        assert!(lol_target(&[other]).is_none());
    }

    /// 막 뜬 게임 창(2×2)은 다 뜰 때까지 따라가지 않는다(0.1.0에서 검은 화면에 멈춘 신고).
    #[test]
    fn lol_target_waits_until_the_game_window_is_ready() {
        let client = win(10, "LeagueClientUx.exe", 1600, 900);
        let (w, h) = GAME_READY_SIZE;
        let loading = win(20, "League of Legends.exe", 2, 2);
        let ready = win(20, "League of Legends.exe", w, h);
        assert_eq!(
            lol_target(&[client.clone(), loading.clone()]).map(|s| &s.id),
            Some(&client.id)
        );
        assert_eq!(
            lol_target(&[client.clone(), win(20, "League of Legends.exe", w - 1, h)])
                .map(|s| &s.id),
            Some(&client.id)
        );
        assert_eq!(
            lol_target(&[client, ready.clone()]).map(|s| &s.id),
            Some(&ready.id)
        );
        // 게임 중 클라이언트를 닫아 두었으면 다 뜰 때까지 기다린다(마지막 화면 유지).
        assert!(lol_target(std::slice::from_ref(&loading)).is_none());
    }

    #[test]
    fn stall_watch_restarts_after_stall_and_reports_resume() {
        let t0 = Instant::now();
        let at = |ms: u64| t0 + Duration::from_millis(ms);
        let n = |accepted: u64| CaptureCounts {
            arrived: accepted,
            accepted,
        };
        let mut w = StallWatch::new(n(10), t0);
        assert_eq!(w.check(n(11), at(500)), Stall::Flowing);
        assert_eq!(w.check(n(11), at(3_000)), Stall::Waiting);
        let stall_at = 500 + STALL.as_millis() as u64;
        assert_eq!(w.check(n(11), at(stall_at)), Stall::Stalled { first: true });
        // 다시 연 뒤에도 STALL을 다시 기다리고, 두 번째부터는 first가 아니다.
        assert_eq!(w.check(n(11), at(stall_at + 1_000)), Stall::Waiting);
        assert_eq!(
            w.check(n(11), at(stall_at * 2)),
            Stall::Stalled { first: false }
        );
        assert_eq!(w.check(n(12), at(stall_at * 2 + 100)), Stall::Resumed);
        assert_eq!(w.check(n(13), at(stall_at * 2 + 200)), Stall::Flowing);
    }
}
