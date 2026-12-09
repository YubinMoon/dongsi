//! 확인 → 내려받기 → 서명 검증 → 설치의 순서와 상태. 네트워크·파일·설치 창은 [`Native`](Android의
//! `UpdatePlugin.kt`)가 맡고, 여기는 `latest.json` 해석과 서명 검증, 검증한 파일만 설치하는 일을 맡는다.

use std::future::Future;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use semver::Version;
use serde::Serialize;
use serde_json::Value;
use tauri::ipc::Channel;
use tracing::{info, warn};
use url::Url;

use crate::Config;
use crate::error::{Error, Result};
use crate::manifest::{self, Release};
use crate::verify::{self, VerifyError};

/// `releasePage`를 주지 않았을 때 여는 곳.
const DEFAULT_RELEASE_PAGE: &str = "https://github.com/YubinMoon/dongsi/releases/latest";

/// 플랫폼이 하는 일(Android: `UpdatePlugin.kt`).
pub(crate) trait Native: Send + Sync + 'static {
    /// `url`의 글(`latest.json`)을 받는다.
    fn fetch(&self, url: &str) -> impl Future<Output = Result<String>> + Send;
    /// `url`을 앱 캐시 폴더의 `file_name`으로 받고 그 경로를 돌려준다. 받는 동안 `progress`에
    /// `{ downloaded: 받은 바이트, total: 전체 바이트 | null }`을 보낸다. 같은 폴더의 다른 파일은 지운다.
    fn download(
        &self,
        url: &str,
        file_name: &str,
        progress: Option<Channel<Value>>,
    ) -> impl Future<Output = Result<PathBuf>> + Send;
    /// 진행 중인 내려받기를 멈춘다(그 내려받기는 [`Error::Cancelled`]로 끝난다).
    fn cancel_download(&self) -> impl Future<Output = Result<()>> + Send;
    /// 이 앱의 "출처를 알 수 없는 앱 설치"가 허용됐는가.
    fn can_install(&self) -> impl Future<Output = Result<bool>> + Send;
    /// 그 설정 화면을 열고, 사용자가 돌아오면 허용됐는지 돌려준다.
    fn open_install_settings(&self) -> impl Future<Output = Result<bool>> + Send;
    /// 시스템 설치 창으로 APK를 설치한다. 이 앱의 업데이트가 설치되면 프로세스가 끝나므로 보통 돌아오지 않는다.
    fn install(&self, path: &Path) -> impl Future<Output = Result<()>> + Send;
    /// 브라우저로 `url`을 연다.
    fn open_url(&self, url: &str) -> impl Future<Output = Result<()>> + Send;
}

/// 새 버전 정보(30 팝업, 28 설정).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    /// 이 앱의 버전.
    pub current_version: String,
    pub version: String,
    /// 바뀐 점(`latest.json`의 `notes`).
    pub notes: Option<String>,
    /// `latest.json`의 `pub_date`(RFC 3339 글 그대로).
    pub pub_date: Option<String>,
    /// APK 크기(바이트). `latest.json`의 안드로이드 항목에 `size`가 있을 때만.
    pub size: Option<u64>,
}

/// 내려받아 서명을 확인한 APK.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Downloaded {
    pub version: String,
    /// 받은 파일 크기(바이트).
    pub size: u64,
}

/// 설정을 확인해 둔 값.
#[derive(Debug, Clone)]
pub(crate) struct Settings {
    endpoint: Url,
    pubkey: String,
    release_page: Url,
}

impl Settings {
    pub(crate) fn from_config(
        config: &Config,
        allow_http: bool,
    ) -> std::result::Result<Self, String> {
        let url = |name: &str, value: &str| {
            let url = Url::parse(value).map_err(|e| format!("{name}: {e}"))?;
            if manifest::allowed_url(&url, allow_http) {
                Ok(url)
            } else {
                Err(format!("{name} must use https: {url}"))
            }
        };
        let endpoint = config.endpoint.as_deref().ok_or("endpoint is missing")?;
        let pubkey = config.pubkey.as_deref().ok_or("pubkey is missing")?;
        verify::decode_public_key(pubkey)?;
        Ok(Self {
            endpoint: url("endpoint", endpoint)?,
            pubkey: pubkey.trim().to_owned(),
            release_page: url(
                "releasePage",
                config
                    .release_page
                    .as_deref()
                    .unwrap_or(DEFAULT_RELEASE_PAGE),
            )?,
        })
    }
}

#[derive(Debug, Clone)]
struct Verified {
    path: PathBuf,
}

pub(crate) struct Updater<N> {
    native: N,
    settings: std::result::Result<Settings, String>,
    current: Version,
    /// `latest.json`의 `platforms` 키. 없으면 지원하지 않는 플랫폼이다.
    target: Option<&'static str>,
    allow_http: bool,
    /// 마지막으로 내려받아 검증한 파일. [`Updater::install`]은 이것만 설치한다.
    verified: Mutex<Option<Verified>>,
    /// 내려받기는 한 번에 하나.
    downloading: tokio::sync::Mutex<()>,
}

impl<N: Native> Updater<N> {
    pub(crate) fn new(
        native: N,
        settings: std::result::Result<Settings, String>,
        current: Version,
        target: Option<&'static str>,
        allow_http: bool,
    ) -> Self {
        if let Err(e) = &settings {
            warn!("dongsi-update 설정이 잘못되었습니다: {e}");
        }
        Self {
            native,
            settings,
            current,
            target,
            allow_http,
            verified: Mutex::new(None),
            downloading: tokio::sync::Mutex::new(()),
        }
    }

    fn settings(&self) -> Result<&Settings> {
        self.settings.as_ref().map_err(|e| Error::Config(e.clone()))
    }

    fn verified(&self) -> MutexGuard<'_, Option<Verified>> {
        self.verified.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// `latest.json`을 받아 이 플랫폼의 새 버전을 찾는다.
    async fn find(&self) -> Result<Option<Release>> {
        let target = self.target.ok_or(Error::Unsupported)?;
        let settings = self.settings()?;
        let json = self.native.fetch(settings.endpoint.as_str()).await?;
        manifest::find_update(&json, target, &self.current, self.allow_http)
            .map_err(Error::Manifest)
    }

    /// 지금보다 새 버전이 있으면 그 정보를 돌려준다.
    pub(crate) async fn check(&self) -> Result<Option<UpdateInfo>> {
        Ok(self.find().await?.map(|release| UpdateInfo {
            current_version: self.current.to_string(),
            version: release.version.to_string(),
            notes: release.notes,
            pub_date: release.pub_date,
            size: release.size,
        }))
    }

    /// `latest.json`을 다시 확인해 새 버전의 APK를 내려받고 서명을 확인한다. 진행 중인 내려받기가 있으면
    /// 그것을 멈추고 끝나기를 기다린 뒤 시작한다. 검증에 실패한 파일은 지운다.
    pub(crate) async fn download(&self, progress: Option<Channel<Value>>) -> Result<Downloaded> {
        let _guard = match self.downloading.try_lock() {
            Ok(guard) => guard,
            Err(_) => {
                let _ = self.native.cancel_download().await;
                self.downloading.lock().await
            }
        };
        self.verified().take();
        let release = self.find().await?.ok_or(Error::NoUpdate)?;
        let pubkey = self.settings()?.pubkey.clone();
        info!("업데이트 {}을 내려받습니다", release.version);
        let file_name = format!("dongsi-{}.apk", release.version);
        let path = self
            .native
            .download(release.url.as_str(), &file_name, progress)
            .await?;
        let checked = {
            let path = path.clone();
            let signature = release.signature.clone();
            let version = release.version.clone();
            tauri::async_runtime::spawn_blocking(move || {
                check_file(&path, &signature, &pubkey, &version)
            })
            .await
            .map_err(|e| Error::Io(e.to_string()))
            .and_then(|r| r)
        };
        let size = match checked {
            Ok(size) => size,
            Err(e) => {
                warn!("내려받은 업데이트를 쓰지 않습니다: {e}");
                let _ = std::fs::remove_file(&path);
                return Err(e);
            }
        };
        *self.verified() = Some(Verified { path });
        Ok(Downloaded {
            version: release.version.to_string(),
            size,
        })
    }

    pub(crate) async fn cancel_download(&self) -> Result<()> {
        self.native.cancel_download().await
    }

    pub(crate) async fn can_install(&self) -> Result<bool> {
        self.native.can_install().await
    }

    pub(crate) async fn open_install_settings(&self) -> Result<bool> {
        self.native.open_install_settings().await
    }

    /// 마지막으로 내려받아 검증한 APK를 설치한다.
    pub(crate) async fn install(&self) -> Result<()> {
        let verified = self.verified().clone().ok_or(Error::NotDownloaded)?;
        info!("업데이트 설치를 시작합니다");
        self.native.install(&verified.path).await
    }

    pub(crate) async fn open_release_page(&self) -> Result<()> {
        let url = self.settings()?.release_page.clone();
        self.native.open_url(url.as_str()).await
    }
}

/// 파일의 서명을 확인하고 크기를 돌려준다.
fn check_file(path: &Path, signature: &str, pubkey: &str, version: &Version) -> Result<u64> {
    let key = verify::decode_public_key(pubkey).map_err(Error::Config)?;
    let file = std::fs::File::open(path).map_err(|e| Error::Io(e.to_string()))?;
    let size = file.metadata().map_err(|e| Error::Io(e.to_string()))?.len();
    match verify::verify(std::io::BufReader::new(file), signature, &key, version) {
        Ok(()) => Ok(size),
        Err(VerifyError::Invalid(e)) => Err(Error::Verify(e)),
        Err(VerifyError::Io(e)) => Err(Error::Io(e.to_string())),
    }
}

#[cfg(test)]
mod tests;
