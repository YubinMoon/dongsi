//! dongsi 데스크톱 앱.
//!
//! Tauri 명령(`commands`, `live`, `broadcast`)은 얇은 감싸개이고, 로직은 Tauri 없이 부를 수 있는
//! 모듈에 있다: 서버 연결(`hub`), 내장 서버(`embedded`), 방송의 네트워크 쪽(`session`),
//! 시청·감지 목록(`viewing`). 통합 시험(`tests/`)이 이 모듈을 직접 쓴다.

pub mod broadcast;
pub mod commands;
pub mod dev_probe;
pub mod discord;
pub mod display_name;
pub mod embedded;
pub mod error;
pub mod follow;
pub mod hub;
pub mod live;
pub mod logfile;
pub mod native;
pub mod paths;
pub mod report;
mod sample;
pub mod session;
pub mod splash;
pub mod store;
pub mod update;
pub mod viewing;

use std::collections::HashSet;
use std::sync::{Arc, Mutex};

use tauri::{Manager, WebviewWindowBuilder};

use paths::{AppEnv, AppPaths};

/// WebView2에 주는 추가 인자. 메인 창과 분리 시청 창이 같이 쓴다(한 데이터 폴더를 쓰는 창은 인자가 같아야 한다).
///
/// 인자를 직접 주면 wry가 넣던 기본값이 빠지므로 그대로 적는다(wry `webview2/mod.rs`: `--disable-features=…`와 자동
/// 재생). 더하는 것은 `--disable-background-timer-throttling` 하나다. 최소화한 창을 WebView2에 숨김으로 알리면
/// ([`sync_webview_visibility`]) 숨은 화면의 타이머 제한(1초 단위, 5분 뒤에는 1분 단위)도 같이 걸리는데, 화면의 타이머
/// (저장한 서버 자동 재연결 2초, 시청자 알림음)는 최소화한 동안에도 전처럼 제때 돌아야 한다.
pub const WEBVIEW_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
     --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling";

/// 메인 창을 만든다. `tauri.conf.json`의 `main` 창 설정을 쓰고, 프로필이 있으면
/// 제목에 이름을 붙이고 WebView2 데이터 폴더를 따로 쓴다(두 인스턴스가 같이 뜨게).
fn create_main_window(app: &tauri::AppHandle, paths: &AppPaths) -> tauri::Result<()> {
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "main")
        .cloned()
        .ok_or_else(|| tauri::Error::WindowNotFound)?;
    let mut builder =
        WebviewWindowBuilder::from_config(app, &config)?.additional_browser_args(WEBVIEW_ARGS);
    if let Some(dir) = &paths.webview_dir {
        builder = builder
            .title(paths.window_title(&config.title))
            .data_directory(dir.clone());
    }
    builder.build()?;
    Ok(())
}

/// 최소화돼 있어 WebView2에 "보이지 않는다"고 알려 둔 창의 이름표([`sync_webview_visibility`]).
#[derive(Default)]
struct MinimizedWindows(Mutex<HashSet<String>>);

impl MinimizedWindows {
    /// 이 창을 숨겼다고 적어 두었는가.
    fn contains(&self, label: &str) -> bool {
        self.0
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .contains(label)
    }

    /// 창의 최소화 여부를 적는다. 지난번과 달라졌으면 true.
    fn set(&self, label: &str, minimized: bool) -> bool {
        let mut set = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if minimized {
            set.insert(label.to_owned())
        } else {
            set.remove(label)
        }
    }
}

/// 창을 최소화하면 WebView2에 보이지 않는다고 알리고, 되돌리면 다시 보인다고 알린다.
///
/// WebView2는 자식 창이라 부모 창이 최소화된 것을 스스로 알지 못하고, 호스트가 `IsVisible`로 알려 줘야 한다(wry는
/// 알리지 않는다). 알리지 않으면 최소화한 창도 계속 그리고 화면의 `document.hidden`이 거짓으로 남아, 창이 가려진
/// 동안 쉬게 해 둔 화면의 폴링(송출 미리 보기 0.1초, 캡처 대상 미리 보기 3초, 홈 로컬 감지 5초, 방송 상태 1초)이
/// 최소화한 채로도 돈다. 최소화·되돌리기 때 오는 크기 변경과 포커스를 받을 때 지금 상태를 보고, 바뀌었을 때만 알린다.
///
/// 알린 것이 성공했을 때만 적어 둔다([`MinimizedWindows`]). 실패하면 적은 것이 그대로라 다음 크기 변경·포커스 때 다시
/// 알린다(되돌린 창이 숨김으로 남지 않게). 최소화 여부를 읽지 못하면 보이는 것으로 본다.
fn sync_webview_visibility(window: &tauri::Window) {
    let minimized = window.is_minimized().unwrap_or(false);
    let label = window.label();
    let Some(noted) = window.try_state::<MinimizedWindows>() else {
        return;
    };
    if noted.contains(label) == minimized {
        return;
    }
    #[cfg(windows)]
    if let Some(webview) = window.app_handle().get_webview_window(label) {
        let (app, label) = (window.app_handle().clone(), label.to_owned());
        let _ = webview.with_webview(move |w| {
            // SAFETY: with_webview는 살아 있는 웹뷰의 컨트롤러를 메인 스레드에서 넘긴다.
            match unsafe { w.controller().SetIsVisible(!minimized) } {
                Ok(()) => {
                    if let Some(noted) = app.try_state::<MinimizedWindows>() {
                        noted.set(&label, minimized);
                    }
                }
                Err(e) => {
                    tracing::warn!("WebView2에 창 `{label}`의 보임 여부를 알리지 못했습니다: {e}")
                }
            }
        });
    }
}

/// tracing을 시작한다. 개발 빌드는 stdout만. 배포 빌드는 콘솔이 없으므로 로그 파일에만 쓰고(D-088),
/// 파일은 폴더를 안 뒤에 `setup`에서 연다(그 전 줄은 메모리에 모은다). 돌려주는 싱크가 그 파일 쪽이다.
fn init_tracing() -> Option<logfile::LogSink> {
    let filter = || {
        tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| {
            tracing_subscriber::EnvFilter::new(
                "info,dongsi_desktop_lib=debug,dongsi_net=debug,dongsi_server=debug",
            )
        })
    };
    if cfg!(debug_assertions) {
        let _ = tracing_subscriber::fmt()
            .with_env_filter(filter())
            .try_init();
        return None;
    }
    let sink = logfile::LogSink::default();
    tracing_subscriber::fmt()
        .with_env_filter(filter())
        .with_ansi(false)
        .with_writer(sink.clone())
        .try_init()
        .ok()?;
    // 배포 빌드는 stderr도 볼 수 없으므로 패닉도 로그 파일에 남긴다.
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        tracing::error!("패닉: {info}");
        default_hook(info);
    }));
    Some(sink)
}

/// 로그 파일을 열고 위치와 실행 환경을 한 줄씩 남긴다(`setup`에서 부른다).
fn attach_log_file(sink: &logfile::LogSink, local_base: &std::path::Path, profile: Option<&str>) {
    match sink.attach(&paths::log_dir(local_base, profile)) {
        Ok(path) => tracing::info!(
            "dongsi {} 시작, 로그 파일: {}",
            env!("CARGO_PKG_VERSION"),
            path.display()
        ),
        Err(e) => tracing::warn!("로그 파일을 열지 못했습니다: {e}"),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // 시험용 환경 변수는 폴더를 만들기 전에 검사한다. 틀리면 실제 사용자 데이터를 건드리지 않고 끝낸다.
    let env = match AppEnv::from_env() {
        Ok(env) => env,
        Err(message) => {
            eprintln!("{message}");
            std::process::exit(2);
        }
    };

    let log_sink = init_tracing();

    // 시작 창(작은 로딩 창). 메인 창은 숨겨서 만들고(tauri.conf.json visible=false), 프런트엔드가 첫 화면을
    // 준비하면(app_ready) 보이며 이 창을 닫는다. WebView2가 뜨는 동안 빈 창 대신 이 창이 보인다(splash.rs).
    splash::show();

    tauri::Builder::default()
        // 새 버전 확인·설치(update.rs). 화면에는 이 플러그인의 명령 권한을 주지 않는다(capabilities).
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(move |app| {
            let paths = AppPaths::new(
                &app.path().app_data_dir()?,
                &app.path().app_local_data_dir()?,
                env.profile.as_deref(),
            );
            if let Some(sink) = &log_sink {
                attach_log_file(
                    sink,
                    &app.path().app_local_data_dir()?,
                    env.profile.as_deref(),
                );
            }
            let store = store::Store::open(&paths.data_dir)?;
            native::set_language(store.state().language);
            app.manage(commands::AppState::new(store));
            app.manage(hub::Hub::new(Arc::new(hub::TauriHubHost::new(
                app.handle().clone(),
            ))));
            app.manage(broadcast::Broadcaster::default());
            // Discord: 방송 상태와 "참가" 단추(discord.rs). 앱이 켜져 있는 동안 붙어 있으면서 참가 이벤트를 받는다.
            app.manage(discord::PendingJoin::default());
            let join_app = app.handle().clone();
            app.state::<broadcast::Broadcaster>()
                .presence()
                .start(move |secret| discord::accept_join(&join_app, &secret));
            if !cfg!(debug_assertions) {
                discord::register_launch_command();
            }
            app.manage(dev_probe::ToneProbeState::default());
            app.manage(viewing::WatchSessions::default());
            app.manage(update::Updates::default());
            app.manage(report::Reports::default());
            app.manage(MinimizedWindows::default());
            create_main_window(app.handle(), &paths)?;
            update::start(app.handle(), env.update_endpoint.clone());
            // 프런트엔드가 app_ready를 부르지 못해도(스크립트 오류 등) 메인 창은 보이게 한다.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(splash::FALLBACK);
                splash::show_main_window(&handle);
            });
            app.manage(paths);
            app.manage(env);
            Ok(())
        })
        .on_window_event(|window, event| match event {
            // 닫힌 창의 시청은 화면이 끝낼 수 없으니 여기서 지운다.
            tauri::WindowEvent::Destroyed => {
                if let Some(sessions) = window.try_state::<viewing::WatchSessions>() {
                    sessions.window_closed(window.label());
                }
                if let Some(minimized) = window.try_state::<MinimizedWindows>() {
                    minimized.set(window.label(), false);
                }
            }
            tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Focused(true) => {
                sync_webview_visibility(window);
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            splash::app_ready,
            commands::get_settings,
            commands::set_display_name,
            commands::dismiss_first_run,
            commands::set_language,
            commands::list_servers,
            commands::parse_server_input,
            commands::add_server,
            commands::rename_server,
            commands::remove_server,
            commands::remember_password,
            commands::dev_sample_invite,
            commands::watch_log,
            discord::take_discord_join,
            dev_probe::dev_clock,
            dev_probe::dev_tone_probe_start,
            dev_probe::dev_tone_probe_take,
            dev_probe::dev_tone_probe_stop,
            live::connect_server,
            live::disconnect_server,
            live::connected_servers,
            live::watch_broadcast,
            live::stop_watch,
            live::request_keyframe,
            live::scan_local,
            live::broadcast_thumbnail,
            live::open_watch_window,
            broadcast::list_capture_sources,
            broadcast::capture_source_thumbnails,
            broadcast::video_encoder,
            broadcast::start_broadcast,
            broadcast::dev_start_test_broadcast,
            broadcast::broadcast_status,
            broadcast::broadcast_preview,
            broadcast::update_broadcast,
            broadcast::switch_broadcast_source,
            broadcast::set_broadcast_audio_boost,
            broadcast::stop_broadcast,
            update::update_status,
            update::check_update,
            update::install_update,
            update::open_release_page,
            report::prepare_report,
            report::send_report,
            report::save_report,
            report::open_report_folder,
        ])
        .build(tauri::generate_context!())
        .expect("앱을 실행하지 못했습니다")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { .. } = event {
                // 방송 중이면 서버에 알리고 UPnP 매핑을 지운다.
                broadcast::shutdown_on_exit(app);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn minimized_windows_report_only_changes() {
        let windows = MinimizedWindows::default();
        // 크기만 바뀐 창(최소화 아님)은 알릴 것이 없다.
        assert!(!windows.set("main", false));
        assert!(windows.set("main", true));
        assert!(!windows.set("main", true));
        // 창마다 따로 본다.
        assert!(!windows.set("watch-a", false));
        assert!(windows.set("main", false));
        assert!(!windows.set("main", false));
    }

    #[test]
    fn minimized_windows_remember_hidden_windows() {
        let windows = MinimizedWindows::default();
        assert!(!windows.contains("main"));
        windows.set("main", true);
        assert!(windows.contains("main"));
        assert!(!windows.contains("watch-a"));
        windows.set("main", false);
        assert!(!windows.contains("main"));
    }

    #[test]
    fn webview_args_keep_wry_defaults() {
        // 인자를 직접 주면 wry 기본값이 빠진다. 기본값(wry 0.57 `webview2/mod.rs`)과 자동 재생을 그대로 둔다.
        for arg in [
            "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection",
            "--autoplay-policy=no-user-gesture-required",
            "--disable-background-timer-throttling",
        ] {
            assert!(WEBVIEW_ARGS.split_whitespace().any(|a| a == arg), "{arg}");
        }
        assert_eq!(WEBVIEW_ARGS.split_whitespace().count(), 3);
    }
}
