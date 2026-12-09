//! dongsi 모바일(Android) 앱의 자체 업데이트 플러그인.
//!
//! 스토어를 거치지 않고 GitHub 릴리스의 `latest.json`으로 새 버전을 확인하고, 새 APK를 앱 캐시 폴더에 내려받아
//! 데스크톱과 같은 minisign 업데이트 키로 서명을 확인한 뒤 시스템 설치 창으로 설치한다. 데스크톱(Android 밖)에서도
//! 빌드되지만 모든 명령이 `unsupported` 오류를 돌려준다(데스크톱 앱은 tauri-plugin-updater를 쓴다).
//!
//! # 등록과 설정
//!
//! ```ignore
//! tauri::Builder::default().plugin(tauri_plugin_dongsi_update::init())
//! ```
//!
//! `tauri.conf.json`의 `plugins.dongsi-update`(시험에서는 `tauri android build --config`로 바꾼다):
//!
//! ```json
//! "dongsi-update": {
//!   "endpoint": "https://github.com/YubinMoon/dongsi/releases/latest/download/latest.json",
//!   "pubkey": "<데스크톱 plugins.updater.pubkey와 같은 값>",
//!   "releasePage": "https://github.com/YubinMoon/dongsi/releases/latest"
//! }
//! ```
//!
//! - `endpoint`·`pubkey`는 꼭 준다. 없거나 잘못되면 앱은 그대로 뜨고 명령이 `config` 오류를 돌려준다.
//! - `releasePage`는 생략하면 위의 주소다.
//! - 배포 빌드는 `https` 주소만 쓴다. 개발 빌드(`debug_assertions`)는 `http`도 받는다(로컬 시험 서버).
//! - 권한: capability에 `dongsi-update:default`(모든 명령)를 더한다.
//! - Android 매니페스트에는 플러그인이 `REQUEST_INSTALL_PACKAGES`·`INTERNET`을 더한다. 설치는
//!   `PackageInstaller` 세션으로 해서 FileProvider가 필요 없다.
//!
//! # 릴리스에 올릴 것
//!
//! 데스크톱이 쓰는 `latest.json`에 `platforms["android-aarch64"] = { url, signature, size? }`를 더한다(형식과
//! 데스크톱 호환은 `manifest` 모듈 문서). `signature`는 `tauri signer sign --app-version <버전> <apk>`가 만든
//! `.sig` 파일 내용이고, 서명에 든 버전이 `version`과 같아야 한다(`verify` 모듈 문서). APK는 지금 설치된 앱과
//! 같은 Android 서명 키로 서명해야 시스템이 업데이트로 받아들인다(다르면 `install` 오류).
//!
//! # 화면 흐름(디자인 30~35)
//!
//! 1. 앱을 켜면 [`DongsiUpdate::check`] → 새 버전이 있고 사용자가 건너뛴 버전이 아니면 30 팝업.
//! 2. "업데이트" → [`DongsiUpdate::can_install`]. 허용이 안 돼 있으면 32 안내 → [`DongsiUpdate::open_install_settings`]
//!    (사용자가 설정에서 돌아오면 허용 여부가 돌아온다) → 허용됐으면 3으로.
//! 3. [`DongsiUpdate::download`](31, 진행률) → 서명 확인까지 끝나면 [`DongsiUpdate::install`] → 33 시스템 설치
//!    확인 → 설치되면 앱 프로세스가 끝난다. 설치 창에서 취소하면 `aborted`.
//! 4. 실패: `verify`는 35 파일 검증 실패, 그 밖의 내려받기 오류는 34 내려받기 실패. 둘 다
//!    [`DongsiUpdate::open_release_page`]로 릴리스 페이지를 연다.
//!
//! "나중에"로 건너뛴 버전은 앱이 저장한다(플러그인은 기억하지 않는다).
//!
//! # 오류
//!
//! 명령은 `{ code, message }`로 거절한다([`Error::code`]).

use semver::Version;
use serde::Deserialize;
use serde_json::Value;
use tauri::ipc::Channel;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{Manager, Runtime};

#[cfg(target_os = "android")]
mod android;
mod commands;
mod error;
mod manifest;
#[cfg(not(target_os = "android"))]
mod unsupported;
mod updater;
mod verify;

pub use error::{Error, Result};
pub use updater::{Downloaded, UpdateInfo};

#[cfg(target_os = "android")]
type Platform<R> = android::Kotlin<R>;
#[cfg(not(target_os = "android"))]
type Platform<R> = unsupported::Unsupported<R>;

/// 플러그인 설정(`plugins.dongsi-update`).
#[derive(Debug, Default, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Config {
    /// `latest.json` 주소.
    pub endpoint: Option<String>,
    /// minisign 공개 키(`tauri signer generate`의 `.pub` 파일 내용, 데스크톱 `plugins.updater.pubkey`와 같은 형식).
    pub pubkey: Option<String>,
    /// 실패 화면의 [릴리스 페이지 열기]가 여는 주소.
    pub release_page: Option<String>,
}

/// 플러그인 상태. 앱의 Rust 코드는 [`DongsiUpdateExt::dongsi_update`]로 쓴다.
pub struct DongsiUpdate<R: Runtime>(updater::Updater<Platform<R>>);

impl<R: Runtime> DongsiUpdate<R> {
    /// `latest.json`을 받아 지금보다 새 버전(이 플랫폼 항목이 있는 것)이 있으면 그 정보를 돌려준다.
    pub async fn check(&self) -> Result<Option<UpdateInfo>> {
        self.0.check().await
    }

    /// `latest.json`을 다시 확인하고 새 APK를 내려받아 서명을 확인한다. `on_progress`에는
    /// `{ downloaded, total }`(바이트, `total`은 모르면 `null`)이 간다. 진행 중인 내려받기가 있으면 멈추고
    /// 새로 시작한다. 서명이 맞지 않으면 파일을 지우고 [`Error::Verify`].
    pub async fn download(&self, on_progress: Option<Channel<Value>>) -> Result<Downloaded> {
        self.0.download(on_progress).await
    }

    /// 진행 중인 내려받기를 멈춘다. 그 [`DongsiUpdate::download`]는 [`Error::Cancelled`]로 끝난다.
    pub async fn cancel_download(&self) -> Result<()> {
        self.0.cancel_download().await
    }

    /// 이 앱의 "출처를 알 수 없는 앱 설치"가 허용됐는가.
    pub async fn can_install(&self) -> Result<bool> {
        self.0.can_install().await
    }

    /// 이 앱의 "출처를 알 수 없는 앱 설치" 설정 화면을 연다. 사용자가 돌아오면 허용됐는지 돌려준다.
    pub async fn open_install_settings(&self) -> Result<bool> {
        self.0.open_install_settings().await
    }

    /// 마지막으로 내려받아 서명을 확인한 APK를 시스템 설치 창으로 설치한다. 이 앱이 업데이트되면 프로세스가
    /// 끝나므로 보통 돌아오지 않는다. 설치 창에서 취소하면 [`Error::Aborted`].
    pub async fn install(&self) -> Result<()> {
        self.0.install().await
    }

    /// 릴리스 페이지(`releasePage`)를 브라우저로 연다.
    pub async fn open_release_page(&self) -> Result<()> {
        self.0.open_release_page().await
    }
}

/// [`tauri::App`], [`tauri::AppHandle`] 등에서 [`DongsiUpdate`]를 꺼낸다.
pub trait DongsiUpdateExt<R: Runtime> {
    fn dongsi_update(&self) -> &DongsiUpdate<R>;
}

impl<R: Runtime, T: Manager<R>> DongsiUpdateExt<R> for T {
    fn dongsi_update(&self) -> &DongsiUpdate<R> {
        self.state::<DongsiUpdate<R>>().inner()
    }
}

/// 플러그인을 만든다.
pub fn init<R: Runtime>() -> TauriPlugin<R, Option<Config>> {
    Builder::<R, Option<Config>>::new("dongsi-update")
        .invoke_handler(tauri::generate_handler![
            commands::check,
            commands::download,
            commands::cancel_download,
            commands::can_install,
            commands::open_install_settings,
            commands::install,
            commands::open_release_page,
        ])
        .setup(|app, api| {
            let allow_http = cfg!(debug_assertions);
            let config = api.config().clone().unwrap_or_default();
            let settings = updater::Settings::from_config(&config, allow_http);
            let current: Version = app.package_info().version.clone();
            #[cfg(target_os = "android")]
            let platform =
                android::Kotlin(api.register_android_plugin(android::PACKAGE, android::CLASS)?);
            #[cfg(not(target_os = "android"))]
            let platform: Platform<R> = {
                let _ = api;
                unsupported::Unsupported::default()
            };
            app.manage(DongsiUpdate(updater::Updater::new(
                platform,
                settings,
                current,
                manifest::default_target(),
                allow_http,
            )));
            Ok(())
        })
        .build()
}
