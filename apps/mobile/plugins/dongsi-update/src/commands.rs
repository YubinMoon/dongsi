//! 화면이 부르는 명령(`plugin:dongsi-update|<이름>`). 바인딩은 `guest-js/index.ts`.

use serde_json::Value;
use tauri::ipc::Channel;
use tauri::{AppHandle, Runtime, command};

use crate::{DongsiUpdateExt, Downloaded, Result, UpdateInfo};

#[command]
pub(crate) async fn check<R: Runtime>(app: AppHandle<R>) -> Result<Option<UpdateInfo>> {
    app.dongsi_update().check().await
}

/// 화면은 늘 진행률 채널을 준다(`guest-js`의 `download`).
#[command]
pub(crate) async fn download<R: Runtime>(
    app: AppHandle<R>,
    on_progress: Channel<Value>,
) -> Result<Downloaded> {
    app.dongsi_update().download(Some(on_progress)).await
}

#[command]
pub(crate) async fn cancel_download<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    app.dongsi_update().cancel_download().await
}

#[command]
pub(crate) async fn can_install<R: Runtime>(app: AppHandle<R>) -> Result<bool> {
    app.dongsi_update().can_install().await
}

#[command]
pub(crate) async fn open_install_settings<R: Runtime>(app: AppHandle<R>) -> Result<bool> {
    app.dongsi_update().open_install_settings().await
}

#[command]
pub(crate) async fn install<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    app.dongsi_update().install().await
}

#[command]
pub(crate) async fn open_release_page<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    app.dongsi_update().open_release_page().await
}
