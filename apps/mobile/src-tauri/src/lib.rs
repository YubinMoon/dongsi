//! dongsi 모바일 시청 앱(안드로이드). 방송(송출)은 없다.
//!
//! - [`commands`]: 화면이 부르는 명령(서버 목록, 초대 코드·주소 추가, 연결, 시청 SDP 중계)
//! - [`hub`]: 서버마다 시그널링 연결 하나(dongsi-net, 핀 고정 TLS 지문 WebSocket)
//! - [`store`]: 앱 상태 파일(설치 ID, 닉네임, 서버 목록, 언어)
//! - [`screen`]: 화면 꺼짐 막기·시스템 바·화면 방향·안전 영역·클립보드(안드로이드 Kotlin 플러그인)
//! - 자체 업데이트: `tauri-plugin-dongsi-update`(`plugins/dongsi-update`, 설정은 `tauri.conf.json`의
//!   `plugins.dongsi-update`). 화면이 플러그인 명령을 직접 부르고, "나중에"로 건너뛴 버전만 [`store`]에 둔다.
//!
//! 미디어는 WebView의 RTCPeerConnection이 서버(SFU)에서 직접 받는다. 서버·프로토콜은 데스크톱 앱과 같다.

mod commands;
mod error;
mod hub;
mod name;
mod screen;
mod store;

use tauri::Manager;

use crate::commands::{AppState, TauriHubHost};
use crate::hub::Hub;
use crate::store::Store;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // rustls 암호 공급자(aws-lc-rs). dongsi-net의 TLS 클라이언트가 쓴다.
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
    tauri::Builder::default()
        .plugin(screen::plugin())
        .plugin(tauri_plugin_dongsi_update::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let store = Store::open(&dir)?;
            app.manage(AppState::new(store));
            app.manage(Hub::new(TauriHubHost::new(app.handle().clone())));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            commands::set_display_name,
            commands::set_language,
            commands::skip_update,
            commands::list_servers,
            commands::parse_invite,
            commands::add_invite,
            commands::check_addr,
            commands::probe_server,
            commands::add_server,
            commands::rename_server,
            commands::remove_server,
            commands::connect_server,
            commands::reconnect_server,
            commands::watch_broadcast,
            commands::stop_watch,
            commands::request_keyframe,
            commands::broadcast_thumbnail,
            screen::screen_keep_on,
            screen::screen_immersive,
            screen::screen_orientation,
            screen::screen_insets,
            screen::clipboard_read,
            screen::clipboard_write,
        ])
        .run(tauri::generate_context!())
        .expect("tauri 실행 실패");
}
