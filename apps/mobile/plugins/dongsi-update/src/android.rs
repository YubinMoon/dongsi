//! Android: `android/src/main/java/UpdatePlugin.kt`를 부른다. 네트워크(`HttpURLConnection`, 시스템 인증서)와 파일,
//! 설치 허용 설정, 설치(`PackageInstaller` 세션)는 Kotlin이 하고 결과만 받는다.

use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::Runtime;
use tauri::ipc::Channel;
use tauri::plugin::PluginHandle;
use tauri::plugin::mobile::PluginInvokeError;

use crate::error::{Error, Result};
use crate::updater::Native;

/// Kotlin 클래스(`com.dongsi.update.UpdatePlugin`)의 패키지와 이름.
pub(crate) const PACKAGE: &str = "com.dongsi.update";
pub(crate) const CLASS: &str = "UpdatePlugin";

pub(crate) struct Kotlin<R: Runtime>(pub(crate) PluginHandle<R>);

#[derive(Serialize)]
struct UrlArgs<'a> {
    url: &'a str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadArgs<'a> {
    url: &'a str,
    file_name: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    on_progress: Option<Channel<Value>>,
}

#[derive(Serialize)]
struct PathArgs<'a> {
    path: &'a Path,
}

#[derive(Deserialize)]
struct Fetched {
    body: String,
}

#[derive(Deserialize)]
struct Saved {
    path: PathBuf,
}

#[derive(Deserialize)]
struct Allowed {
    allowed: bool,
}

impl<R: Runtime> Kotlin<R> {
    async fn call<T: DeserializeOwned>(&self, command: &str, payload: impl Serialize) -> Result<T> {
        self.0
            .run_mobile_plugin_async(command, payload)
            .await
            .map_err(|e| match e {
                PluginInvokeError::InvokeRejected(r) => {
                    Error::from_native(r.code.as_deref(), r.message.unwrap_or_default())
                }
                e => Error::Native(e.to_string()),
            })
    }
}

fn no_args() -> Value {
    Value::Object(Default::default())
}

impl<R: Runtime> Native for Kotlin<R> {
    async fn fetch(&self, url: &str) -> Result<String> {
        Ok(self.call::<Fetched>("fetch", UrlArgs { url }).await?.body)
    }

    async fn download(
        &self,
        url: &str,
        file_name: &str,
        progress: Option<Channel<Value>>,
    ) -> Result<PathBuf> {
        let args = DownloadArgs {
            url,
            file_name,
            on_progress: progress,
        };
        Ok(self.call::<Saved>("download", args).await?.path)
    }

    async fn cancel_download(&self) -> Result<()> {
        self.call::<Value>("cancelDownload", no_args())
            .await
            .map(drop)
    }

    async fn can_install(&self) -> Result<bool> {
        Ok(self.call::<Allowed>("canInstall", no_args()).await?.allowed)
    }

    async fn open_install_settings(&self) -> Result<bool> {
        Ok(self
            .call::<Allowed>("openInstallSettings", no_args())
            .await?
            .allowed)
    }

    async fn install(&self, path: &Path) -> Result<()> {
        self.call::<Value>("install", PathArgs { path })
            .await
            .map(drop)
    }

    async fn open_url(&self, url: &str) -> Result<()> {
        self.call::<Value>("openUrl", UrlArgs { url })
            .await
            .map(drop)
    }
}
