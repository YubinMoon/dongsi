//! 게임 창 따라가기(D-069) 전체 흐름: 이 시험 실행 파일을 롤 이름(`LeagueClientUx.exe`, `League of Legends.exe`)으로
//! 복사해 작은 창을 띄우고, 실제 캡처·오디오 파이프라인과 [`Follower`]로 클라이언트 → 게임 → 클라이언트를 따라가는지 본다.
//! 가짜 창은 글자를 계속 바꿔 캡처 프레임이 끊이지 않게 한다. 게임 창은 실제 롤처럼 2×2로 떴다가 커지고, 다 뜨기 전에는
//! 따라가지 않는지, 따라간 뒤와 캡처를 다시 연 뒤에도 프레임이 계속 오는지 본다(0.1.0에서 검은 화면에 멈춘 신고).
//! 창을 몇 초 띄우므로 `--ignored`로 따로 돌린다(전체 시험 `cargo test-full`에도 들지 않는다):
//! `cargo test -p dongsi-desktop --features full-tests --test follow_lol -- --ignored --test-threads 1`

use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use dongsi_core::VideoSettings;
use dongsi_desktop_lib::follow::{
    CHECK_INTERVAL, FollowKind, Follower, GAME_READY_SIZE, HOLD, follow_kind, lock_source,
};
use dongsi_media::{AudioPipeline, AudioSource, SourceId, SourceInfo, VideoPipeline, list_sources};

const HELPER_ENV: &str = "DONGSI_FAKE_WINDOW";

/// 복사본이 실행하는 도우미: `DONGSI_FAKE_WINDOW`(`제목|x|가로|세로`)대로 창을 띄우고 죽을 때까지 글자를 바꾼다.
#[test]
#[ignore = "follows_fake_lol_windows가 복사본에서 부른다"]
fn fake_window_helper() {
    let Ok(spec) = std::env::var(HELPER_ENV) else {
        return;
    };
    let mut parts = spec.split('|');
    let title = parts.next().unwrap_or("fake");
    let mut num = |d: i32| parts.next().and_then(|v| v.parse().ok()).unwrap_or(d);
    let (x, w, h) = (num(0), num(320), num(200));
    window::run(title, x, w, h);
}

mod window {
    use std::time::Duration;

    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DispatchMessageW, MSG, PM_REMOVE, PeekMessageW, SetWindowTextW,
        TranslateMessage, WM_QUIT, WS_CHILD, WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_POPUP,
        WS_VISIBLE,
    };
    use windows::core::{HSTRING, w};

    pub fn run(title: &str, x: i32, width: i32, height: i32) {
        let title = HSTRING::from(title);
        // SAFETY: 시스템 STATIC 클래스로 창(제목 고정)과 그 안의 글자 칸을 만들고 이 스레드에서 메시지를 돌린다.
        unsafe {
            // 캡션이 없는 팝업이라 2×2로도 뜬다(롤 게임 창처럼).
            let hwnd = CreateWindowExW(
                WS_EX_APPWINDOW | WS_EX_NOACTIVATE,
                w!("STATIC"),
                &title,
                WS_POPUP | WS_VISIBLE,
                x,
                0,
                width,
                height,
                None,
                None,
                None,
                None,
            )
            .expect("가짜 창");
            let label = CreateWindowExW(
                Default::default(),
                w!("STATIC"),
                w!("0"),
                WS_CHILD | WS_VISIBLE,
                10,
                10,
                280,
                40,
                Some(hwnd),
                None,
                None,
                None,
            )
            .expect("글자 칸");
            let mut msg = MSG::default();
            for n in 1u64.. {
                while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                    if msg.message == WM_QUIT {
                        return;
                    }
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
                // 화면이 바뀌어야 WGC 프레임이 온다.
                let _ = SetWindowTextW(label, &HSTRING::from(n.to_string()));
                std::thread::sleep(Duration::from_millis(20));
            }
        }
    }
}

struct Fake(Child);

impl Drop for Fake {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

fn spawn_fake(dir: &Path, exe: &str, title: &str, (x, w, h): (i32, i32, i32)) -> Fake {
    let path = dir.join(exe);
    if !path.exists() {
        std::fs::copy(std::env::current_exe().unwrap(), &path).expect("시험 실행 파일 복사");
    }
    let child = Command::new(&path)
        .args(["--ignored", "--exact", "fake_window_helper", "--nocapture"])
        .env(HELPER_ENV, format!("{title}|{x}|{w}|{h}"))
        .spawn()
        .expect("가짜 창 실행");
    Fake(child)
}

fn find_window(pid: u32) -> Option<SourceInfo> {
    list_sources()
        .ok()?
        .into_iter()
        .find(|s| s.process_id == Some(pid))
}

/// 캡처 프레임이 계속 오는지: `secs`초 동안 따라가기를 돌리며 격자를 지난 프레임이 `min`개 넘게 늘었는지.
fn frames_flow(video: &VideoPipeline, follower: &mut Follower, secs: u64, min: u64) -> u64 {
    let start = video.capture_counts().accepted;
    let end = Instant::now() + Duration::from_secs(secs);
    while Instant::now() < end {
        follower.tick(video);
        std::thread::sleep(Duration::from_millis(100));
    }
    let n = video.capture_counts().accepted - start;
    assert!(n >= min, "{secs}초 동안 캡처 프레임이 {n}개뿐입니다");
    n
}

/// 다른 프로세스의 가짜 창 크기를 바꾼다(롤 게임 창이 2×2에서 커지듯).
fn resize(win: &SourceInfo, x: i32, w: i32, h: i32) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{SWP_NOACTIVATE, SWP_NOZORDER, SetWindowPos};
    let SourceId::Window(hwnd) = win.id else {
        panic!("창이 아닙니다");
    };
    // SAFETY: 살아 있는 최상위 창의 위치·크기만 바꾼다.
    unsafe {
        SetWindowPos(
            HWND(hwnd as *mut _),
            None,
            x,
            0,
            w,
            h,
            SWP_NOZORDER | SWP_NOACTIVATE,
        )
    }
    .expect("창 크기 바꾸기");
}

fn wait_for<T>(what: &str, within: Duration, mut f: impl FnMut() -> Option<T>) -> T {
    let end = Instant::now() + within;
    loop {
        if let Some(v) = f() {
            return v;
        }
        assert!(Instant::now() < end, "{what}: 시간 안에 되지 않았습니다");
        std::thread::sleep(Duration::from_millis(100));
    }
}

#[test]
#[ignore = "작은 창 두 개를 몇 초 띄운다"]
fn follows_fake_lol_windows() {
    let dir: PathBuf = std::env::temp_dir().join(format!("dongsi-follow-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();

    let client = spawn_fake(
        &dir,
        "LeagueClientUx.exe",
        "League of Legends",
        (0, 320, 200),
    );
    let client_win = wait_for("클라이언트 창", Duration::from_secs(10), || {
        find_window(client.0.id())
    });
    assert_eq!(follow_kind(&client_win), Some(FollowKind::Lol));

    let video = VideoPipeline::start(
        client_win.id.clone(),
        VideoSettings {
            width: 1280,
            height: 720,
            fps: 30,
            bitrate_kbps: 2_500,
        },
        Box::new(|_| {}),
    )
    .expect("비디오");
    video.set_hold_on_close(Some(HOLD));
    let audio = AudioPipeline::start(
        AudioSource::ProcessTree(client.0.id()),
        128,
        Box::new(|_| {}),
    )
    .expect("오디오");
    let current = Arc::new(Mutex::new(client_win.clone()));
    let mut follower = Follower::new(FollowKind::Lol, current.clone(), Some(audio.control()));
    let tick_until = |follower: &mut Follower, what: &str, ok: &dyn Fn() -> bool| {
        wait_for(what, Duration::from_secs(10), || {
            follower.tick(&video);
            ok().then_some(())
        })
    };

    frames_flow(&video, &mut follower, 2, 10);

    // 게임 창은 2×2로 뜬다: 다 뜨기 전에는 클라이언트를 계속 송출한다.
    let game = spawn_fake(
        &dir,
        "League of Legends.exe",
        "League of Legends (TM) Client",
        (340, 2, 2),
    );
    let game_pid = game.0.id();
    let game_win = wait_for("게임 창", Duration::from_secs(10), || {
        find_window(game_pid)
    });
    // 화면 배율에 따라 실제 픽셀은 2×2보다 조금 클 수 있다.
    assert!(
        game_win.width < GAME_READY_SIZE.0 && game_win.height < GAME_READY_SIZE.1,
        "{game_win:?}"
    );
    frames_flow(&video, &mut follower, 2 * CHECK_INTERVAL.as_secs() + 1, 10);
    assert_eq!(
        lock_source(&current).id,
        client_win.id,
        "막 뜬 게임 창으로 옮겼습니다"
    );

    // 다 뜨면 게임 창으로, 소리도 게임 프로세스로. 옮긴 뒤에도 프레임이 계속 와야 한다.
    let (w, h) = GAME_READY_SIZE;
    resize(&game_win, 340, w as i32 + 40, h as i32 + 40);
    tick_until(&mut follower, "게임 창으로 바꾸기", &|| {
        lock_source(&current).id == game_win.id
    });
    assert!(video.is_running());
    frames_flow(&video, &mut follower, 2, 10);
    // 멈춤 감시가 하는 일(같은 창에 캡처를 다시 열기) 뒤에도 프레임이 온다.
    video
        .switch_source(game_win.id.clone())
        .expect("같은 창 다시 열기");
    frames_flow(&video, &mut follower, 2, 10);
    wait_for("게임 소리", Duration::from_secs(5), || {
        audio
            .stats()
            .mode
            .contains(&format!("pid {game_pid}"))
            .then_some(())
    });

    // 게임이 끝나면(창이 닫히면) 방송은 이어지고 클라이언트로 돌아온다.
    drop(game);
    tick_until(&mut follower, "클라이언트로 돌아오기", &|| {
        lock_source(&current).id == client_win.id
    });
    assert!(video.is_running(), "{:?}", video.last_error());
    assert!(!video.is_waiting_source());
    let client_pid = client.0.id();
    wait_for("클라이언트 소리", Duration::from_secs(5), || {
        audio
            .stats()
            .mode
            .contains(&format!("pid {client_pid}"))
            .then_some(())
    });

    drop(client);
    drop(follower);
    audio.stop();
    video.stop();
    let _ = std::fs::remove_dir_all(&dir);
}
