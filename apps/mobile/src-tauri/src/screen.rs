//! 화면·창 제어(안드로이드): 화면 꺼짐 막기, 시스템 바 숨기기(가로 전체 화면), 화면 방향, 안전 영역, 클립보드.
//!
//! 안드로이드에서는 앱 모듈의 Kotlin 플러그인(`gen/android/app/src/main/java/com/dongsi/mobile/ScreenPlugin.kt`)을
//! 부른다. 화면은 앱 명령(`screen_*`)으로 부르고, 명령이 플러그인을 대신 부른다(플러그인 명령을 화면이 직접 부르지 않으므로
//! 따로 권한을 두지 않는다). 다른 플랫폼(데스크톱에서 화면을 볼 때)에서는 아무것도 하지 않는다.

use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, Runtime};

use crate::error::CmdResult;

/// 안전 영역(시스템 바·펀치홀·키보드가 가리는 가장자리, CSS px).
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct Insets {
    pub top: f64,
    pub right: f64,
    pub bottom: f64,
    pub left: f64,
}

#[cfg(target_os = "android")]
mod native {
    use serde::de::DeserializeOwned;
    use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
    use tauri::{AppHandle, Manager, Runtime};

    use crate::error::{CmdError, CmdResult};

    pub struct Screen<R: Runtime>(PluginHandle<R>);

    pub fn plugin<R: Runtime>() -> TauriPlugin<R> {
        Builder::new("screen")
            .setup(|app, api| {
                let handle = api.register_android_plugin("com.dongsi.mobile", "ScreenPlugin")?;
                app.manage(Screen(handle));
                Ok(())
            })
            .build()
    }

    pub fn run<R: Runtime, T: DeserializeOwned>(
        app: &AppHandle<R>,
        command: &str,
        payload: serde_json::Value,
    ) -> CmdResult<T> {
        let screen = app
            .try_state::<Screen<R>>()
            .ok_or_else(CmdError::unsupported)?;
        screen
            .0
            .run_mobile_plugin(command, payload)
            .map_err(|e| CmdError::new(e.to_string()))
    }
}

/// 안드로이드 플러그인. 다른 플랫폼에서는 아무것도 하지 않는 플러그인이다.
pub fn plugin<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    #[cfg(target_os = "android")]
    {
        native::plugin()
    }
    #[cfg(not(target_os = "android"))]
    {
        tauri::plugin::Builder::new("screen").build()
    }
}

#[cfg(target_os = "android")]
fn call<R: Runtime, T: serde::de::DeserializeOwned>(
    app: &AppHandle<R>,
    command: &str,
    payload: serde_json::Value,
) -> CmdResult<Option<T>> {
    native::run(app, command, payload).map(Some)
}

#[cfg(not(target_os = "android"))]
fn call<R: Runtime, T>(
    _app: &AppHandle<R>,
    _command: &str,
    _payload: serde_json::Value,
) -> CmdResult<Option<T>> {
    Ok(None)
}

/// 화면 꺼짐을 막는다(시청 화면이 열려 있는 동안).
#[tauri::command]
pub async fn screen_keep_on<R: Runtime>(app: AppHandle<R>, on: bool) -> CmdResult<()> {
    call::<R, serde_json::Value>(&app, "setKeepScreenOn", json!({ "on": on }))?;
    Ok(())
}

/// 시스템 바(상태 표시줄·내비게이션 바)를 숨긴다(가로 시청). 가장자리에서 밀면 잠깐 나온다.
#[tauri::command]
pub async fn screen_immersive<R: Runtime>(app: AppHandle<R>, on: bool) -> CmdResult<()> {
    call::<R, serde_json::Value>(&app, "setImmersive", json!({ "on": on }))?;
    Ok(())
}

/// 화면 방향. `portrait`(세로 고정, 시청 밖), `auto`(시스템 자동 회전 설정을 따름, 시청 화면),
/// `landscape`(전체 화면 단추) · `portraitOnce`(세로로 단추): 폰을 그 방향으로 돌리면 다시 `auto`로 돌아간다.
#[tauri::command]
pub async fn screen_orientation<R: Runtime>(app: AppHandle<R>, mode: String) -> CmdResult<()> {
    call::<R, serde_json::Value>(&app, "setOrientation", json!({ "mode": mode }))?;
    Ok(())
}

/// 지금 안전 영역. 바뀌면 Kotlin이 `window.__dongsiInsets(top, right, bottom, left)`도 부른다.
#[tauri::command]
pub async fn screen_insets<R: Runtime>(app: AppHandle<R>) -> CmdResult<Insets> {
    Ok(call::<R, Insets>(&app, "getInsets", json!({}))?.unwrap_or_default())
}

#[derive(Deserialize)]
struct ClipText {
    text: Option<String>,
}

/// 클립보드 글(초대 코드 붙여넣기). 없으면 `null`. 데스크톱에서는 `null`(화면이 navigator.clipboard를 쓴다).
#[tauri::command]
pub async fn clipboard_read<R: Runtime>(app: AppHandle<R>) -> CmdResult<Option<String>> {
    Ok(call::<R, ClipText>(&app, "readClipboard", json!({}))?.and_then(|c| c.text))
}

/// 클립보드에 쓴다(지문·진단 통계 복사). 데스크톱에서는 `false`(화면이 navigator.clipboard를 쓴다).
#[tauri::command]
pub async fn clipboard_write<R: Runtime>(app: AppHandle<R>, text: String) -> CmdResult<bool> {
    Ok(call::<R, serde_json::Value>(&app, "writeClipboard", json!({ "text": text }))?.is_some())
}
