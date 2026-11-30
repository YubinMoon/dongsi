//! 새 릴리스 자동 업데이트. 확인·내려받기·서명 검증·설치는 `tauri-plugin-updater`가 하고, 여기는 상태와 순서를 맡는다.
//!
//! - 앱 시작 직후와 [`CHECK_INTERVAL`]마다 GitHub 최신 릴리스의 `latest.json`을 확인한다(주소·공개 키는
//!   `tauri.conf.json`의 `plugins.updater`, 만드는 법은 `docs/licensing.md` 5절). 확인에 실패하면(오프라인, 릴리스에
//!   `latest.json` 없음) 로그만 남기고 이미 찾은 새 버전은 그대로 둔다. 서버가 앱보다 새 버전인 것을 본 화면은
//!   [`check_update`]로 바로 한 번 더 확인한다([`RECHECK_INTERVAL`]에 한 번까지).
//! - 실패한 뒤 다시 시도하면 `latest.json`을 먼저 다시 확인하고([`RECHECK_INTERVAL`]과 무관) 새로 받은 정보로
//!   내려받는다. 실패한 사이에 고쳤거나 바뀐 릴리스를 앱을 다시 켜지 않고 받는다.
//! - 설치 파일로 설치한 앱은 새 설치 파일을 내려받아 서명을 확인하고, NSIS 설치 프로그램을 창 없이(`tauri.conf.json`의
//!   `plugins.updater.windows.installMode = "quiet"`) 띄운 뒤 끝난다(설치 프로그램이 새 앱을 다시 띄운다). 포터블
//!   폴더처럼 스스로 바꿀 수 없으면 릴리스 페이지를 연다([`Delivery`]).
//! - 방송·시청 중이면 먼저 확인을 받는다([`Activity`]). 내려받는 사이에 시작한 방송·시청은 끊지 않고
//!   [`UpdateStatus::Ready`]에서 단추를 다시 누를 때까지 기다린다.

use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::utils::config::BundleType;
use tauri::utils::platform::bundle_type;
use tauri::{AppHandle, Emitter, Manager, Runtime, State, Url};
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};
use tracing::{debug, info, warn};

use crate::broadcast::{self, Broadcaster};
use crate::error::{CmdError, CmdResult};
use crate::paths::AppEnv;
use crate::viewing::WatchSessions;

/// 상태가 바뀔 때마다 [`UpdateStatus`]를 싣고 보내는 이벤트.
const EVENT: &str = "update-status";
/// 앱을 켜 둔 동안 다시 확인하는 간격.
pub const CHECK_INTERVAL: Duration = Duration::from_secs(4 * 60 * 60);
/// [`check_update`]는 마지막 확인을 시작하고 이만큼 지나야 다시 확인한다.
const RECHECK_INTERVAL: Duration = Duration::from_secs(60);
const CHECK_TIMEOUT: Duration = Duration::from_secs(20);
/// 설치 파일 하나를 내려받는 데 쓸 수 있는 시간. 넘으면 실패로 보이고 다시 시도할 수 있다.
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(10 * 60);
const RELEASE_PAGE: &str = "https://github.com/YubinMoon/dongsi/releases/latest";

/// 앱을 다시 시작하면 끊기는 일. 뒤의 것일수록 크다(시청 확인만 받고는 방송을 끊지 않는다).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Activity {
    Watch,
    Broadcast,
}

/// 새 버전을 받는 방법.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Delivery {
    /// 앱이 내려받아 설치하고 다시 시작한다(설치 파일로 설치한 앱).
    Install,
    /// 릴리스 페이지를 연다(포터블 폴더, 공개 키 없이 만든 빌드).
    Page,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum FailReason {
    Download,
    /// 서명이 없거나 맞지 않거나, 서명한 버전이 알려진 버전과 다르다.
    Verify,
    /// 설치 프로그램을 띄우지 못했다.
    Install,
}

/// 화면에 보이는 상태(`src/lib/types.ts`의 `UpdateStatus`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(tag = "phase", rename_all = "camelCase")]
pub enum UpdateStatus {
    /// 새 버전이 없거나 아직 확인하지 못했다.
    #[default]
    Idle,
    Available {
        version: String,
        delivery: Delivery,
    },
    Downloading {
        version: String,
        /// 서버가 크기를 알려 주지 않으면 `None`.
        percent: Option<u8>,
    },
    /// 내려받았지만 그사이 시작한 방송·시청이 있어 설치를 미뤘다.
    Ready {
        version: String,
    },
    Installing {
        version: String,
    },
    Failed {
        version: String,
        reason: FailReason,
    },
}

/// 단추를 눌렀을 때 할 일.
#[derive(Debug, PartialEq, Eq)]
enum Step<U> {
    /// 새 버전이 없거나 이미 진행 중이다.
    Nothing,
    OpenPage,
    Confirm(Activity),
    /// 실패 뒤 다시 시도: `latest.json`을 다시 확인해 [`Machine::rechecked`]에 알린다.
    Recheck,
    Download(U),
    Install(U, Vec<u8>),
}

/// 상태와 그에 딸린 것. `U`는 찾은 업데이트([`Update`], 시험에서는 아무 값).
struct Machine<U> {
    status: UpdateStatus,
    update: Option<U>,
    /// 내려받아 서명을 확인한 설치 파일([`UpdateStatus::Ready`]일 때).
    package: Option<Vec<u8>>,
}

impl<U> Default for Machine<U> {
    fn default() -> Self {
        Self {
            status: UpdateStatus::Idle,
            update: None,
            package: None,
        }
    }
}

impl<U: Clone> Machine<U> {
    /// 확인 결과(버전과 업데이트, 없으면 `None`)를 반영한다. 내려받기 시작한 뒤의 결과는 버린다.
    fn checked(&mut self, found: Option<(String, U)>, delivery: Delivery) {
        use UpdateStatus::*;
        if matches!(
            self.status,
            Downloading { .. } | Ready { .. } | Installing { .. }
        ) {
            return;
        }
        let Some((version, update)) = found else {
            *self = Self::default();
            return;
        };
        self.update = Some(update);
        // 같은 버전의 실패 표시는 남긴다(사용자가 보기 전에 사라지지 않게).
        if !matches!(&self.status, Failed { version: failed, .. } if *failed == version) {
            self.status = Available { version, delivery };
        }
    }

    /// 업데이트 단추. `activity`는 지금 하는 일, `acknowledged`는 끊겨도 된다고 확인받은 일.
    fn click(&mut self, activity: Option<Activity>, acknowledged: Option<Activity>) -> Step<U> {
        use UpdateStatus::*;
        let version = match &self.status {
            Available {
                delivery: Delivery::Page,
                ..
            } => return Step::OpenPage,
            Available { version, .. } | Ready { version } | Failed { version, .. } => {
                version.clone()
            }
            Idle | Downloading { .. } | Installing { .. } => return Step::Nothing,
        };
        let Some(update) = self.update.clone() else {
            return Step::Nothing;
        };
        if let Some(activity) = activity
            && Some(activity) > acknowledged
        {
            return Step::Confirm(activity);
        }
        if matches!(self.status, Failed { .. }) {
            // 다시 확인하는 동안에도 내려받는 중으로 보인다(그사이의 단추와 정기 확인 결과는 버린다).
            self.status = Downloading {
                version,
                percent: None,
            };
            return Step::Recheck;
        }
        match self.package.take() {
            Some(package) => {
                self.status = Installing { version };
                Step::Install(update, package)
            }
            None => {
                self.status = Downloading {
                    version,
                    percent: None,
                };
                Step::Download(update)
            }
        }
    }

    /// 다시 시도([`Step::Recheck`])의 확인 결과를 반영한다. 새 버전이 있으면 내려받을 것을 돌려주고, 없으면
    /// 실패를 풀며, 확인하지 못했으면 그 이유로 다시 실패한다.
    fn rechecked(&mut self, result: Result<Option<(String, U)>, FailReason>) -> Option<U> {
        if !matches!(self.status, UpdateStatus::Downloading { .. }) {
            return None;
        }
        match result {
            Ok(Some((version, update))) => {
                self.update = Some(update.clone());
                self.status = UpdateStatus::Downloading {
                    version,
                    percent: None,
                };
                Some(update)
            }
            Ok(None) => {
                *self = Self::default();
                None
            }
            Err(reason) => {
                self.failed(reason);
                None
            }
        }
    }

    fn progress(&mut self, now: u8) {
        if let UpdateStatus::Downloading { percent, .. } = &mut self.status {
            *percent = Some(now);
        }
    }

    /// 내려받기가 끝났다. 바로 설치해도 되면 설치할 것을 돌려주고, 확인받지 않은 일이 있으면 [`UpdateStatus::Ready`]로 둔다.
    fn downloaded(
        &mut self,
        package: Vec<u8>,
        activity: Option<Activity>,
        acknowledged: Option<Activity>,
    ) -> Option<(U, Vec<u8>)> {
        let UpdateStatus::Downloading { version, .. } = &self.status else {
            return None;
        };
        let version = version.clone();
        let update = self.update.clone()?;
        if activity > acknowledged {
            self.package = Some(package);
            self.status = UpdateStatus::Ready { version };
            return None;
        }
        self.status = UpdateStatus::Installing { version };
        Some((update, package))
    }

    fn failed(&mut self, reason: FailReason) {
        if let UpdateStatus::Downloading { version, .. } | UpdateStatus::Installing { version } =
            &self.status
        {
            self.status = UpdateStatus::Failed {
                version: version.clone(),
                reason,
            };
        }
    }
}

/// 마지막으로 확인을 시작한 때.
#[derive(Default)]
struct LastCheck(Option<Instant>);

impl LastCheck {
    /// 요청받은 확인([`check_update`])을 해도 되면 `now`를 적고 `true`.
    fn recheck(&mut self, now: Instant) -> bool {
        if self
            .0
            .is_some_and(|last| now.duration_since(last) < RECHECK_INTERVAL)
        {
            return false;
        }
        self.0 = Some(now);
        true
    }
}

/// 업데이트 상태(managed state).
#[derive(Default)]
pub struct Updates {
    machine: Mutex<Machine<Update>>,
    last_check: Mutex<LastCheck>,
}

impl Updates {
    fn lock(&self) -> MutexGuard<'_, Machine<Update>> {
        self.machine.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn last_check(&self) -> MutexGuard<'_, LastCheck> {
        self.last_check.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// 상태를 고치고, 바뀌었으면 화면에 알린다.
fn modify<T>(app: &AppHandle, f: impl FnOnce(&mut Machine<Update>) -> T) -> T {
    let updates = app.state::<Updates>();
    let (out, changed) = {
        let mut machine = updates.lock();
        let before = machine.status.clone();
        let out = f(&mut machine);
        let changed = (machine.status != before).then(|| machine.status.clone());
        (out, changed)
    };
    if let Some(status) = changed {
        let _ = app.emit(EVENT, status);
    }
    out
}

/// 새 버전 확인을 시작한다(`setup`에서 한 번). 개발 빌드는 확인 주소(`DONGSI_UPDATE_ENDPOINT`)를 줬을 때만 확인한다.
pub fn start(app: &AppHandle, endpoint: Option<Url>) {
    if !checks(endpoint.as_ref()) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            app.state::<Updates>().last_check().0 = Some(Instant::now());
            refresh(&app, endpoint.as_ref()).await;
            tokio::time::sleep(CHECK_INTERVAL).await;
        }
    });
}

/// 이 빌드가 새 버전을 확인하는가.
fn checks(endpoint: Option<&Url>) -> bool {
    !cfg!(debug_assertions) || endpoint.is_some()
}

/// 새 버전을 한 번 확인해 상태에 반영한다.
async fn refresh(app: &AppHandle, endpoint: Option<&Url>) {
    let delivery = delivery(bundle_type(), pubkey(app));
    match check(app, endpoint).await {
        Ok(found) => {
            if let Some(update) = &found {
                info!(?delivery, "새 버전 {}이 있습니다", update.version);
            }
            let found = found.map(|u| (u.version.clone(), u));
            modify(app, |m| m.checked(found, delivery));
        }
        Err(e) => debug!("새 버전을 확인하지 못했습니다: {e}"),
    }
}

fn pubkey<R: Runtime>(app: &AppHandle<R>) -> &str {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|c| c.get("pubkey"))
        .and_then(|k| k.as_str())
        .unwrap_or_default()
}

/// NSIS 설치 파일로 묶은 실행 파일(Tauri 번들러가 표시를 넣는다)이고 공개 키가 있어야 스스로 설치한다.
fn delivery(bundle: Option<BundleType>, pubkey: &str) -> Delivery {
    if bundle == Some(BundleType::Nsis) && !pubkey.is_empty() {
        Delivery::Install
    } else {
        Delivery::Page
    }
}

/// 새 버전을 한 번 확인한다. 지금보다 높은 버전만 돌려준다.
async fn check<R: Runtime>(
    app: &AppHandle<R>,
    endpoint: Option<&Url>,
) -> tauri_plugin_updater::Result<Option<Update>> {
    // reqwest의 rustls에는 암호 공급자가 없으므로 정해 둔다. 이미 정해져 있으면 그대로 둔다.
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
    let mut builder = app.updater_builder().timeout(CHECK_TIMEOUT);
    if let Some(url) = endpoint {
        builder = builder.endpoints(vec![url.clone()])?;
    }
    let mut update = builder.build()?.check().await?;
    if let Some(update) = &mut update {
        update.timeout = Some(DOWNLOAD_TIMEOUT);
    }
    Ok(update)
}

/// 설치 파일을 내려받고 서명(과 서명에 든 버전)을 확인한다. `on_percent`는 받은 비율이 바뀔 때 부른다.
async fn download(update: &Update, mut on_percent: impl FnMut(u8)) -> Result<Vec<u8>, FailReason> {
    let mut received = 0u64;
    let mut last = None;
    let on_chunk = |chunk: usize, total: Option<u64>| {
        received += chunk as u64;
        let now = percent(received, total);
        if now != last {
            last = now;
            if let Some(now) = now {
                on_percent(now);
            }
        }
    };
    update.download(on_chunk, || {}).await.map_err(|e| {
        warn!("업데이트를 내려받지 못했습니다: {e}");
        fail_reason(&e)
    })
}

fn percent(received: u64, total: Option<u64>) -> Option<u8> {
    let total = total.filter(|t| *t > 0)?;
    Some((received.min(total).saturating_mul(100) / total) as u8)
}

fn fail_reason(error: &UpdaterError) -> FailReason {
    match error {
        UpdaterError::Minisign(_)
        | UpdaterError::Base64(_)
        | UpdaterError::SignatureUtf8(_)
        | UpdaterError::MissingSignedVersion
        | UpdaterError::SignedVersionMismatch { .. } => FailReason::Verify,
        _ => FailReason::Download,
    }
}

/// 지금 앱을 다시 시작하면 끊기는 일. 시청은 열려 있는 창에서 서버가 받아들인 시청 세션이 있을 때다
/// (시청 화면이 떠 있어도 연결하지 못했거나 끝났으면 아니다).
fn current_activity(app: &AppHandle) -> Option<Activity> {
    let windows = app.webview_windows();
    activity(
        app.state::<Broadcaster>().is_broadcasting(),
        app.state::<WatchSessions>()
            .any(|window| windows.contains_key(window)),
    )
}

fn activity(broadcasting: bool, watching: bool) -> Option<Activity> {
    if broadcasting {
        Some(Activity::Broadcast)
    } else {
        watching.then_some(Activity::Watch)
    }
}

#[tauri::command]
pub fn update_status(updates: State<'_, Updates>) -> UpdateStatus {
    updates.lock().status.clone()
}

/// 서버가 앱보다 새 버전이라 연결하지 못한 화면이 부른다: 다음 정기 확인을 기다리지 않고 한 번 더 확인한다.
/// 결과는 `update-status` 이벤트로 간다. [`RECHECK_INTERVAL`] 안에 확인했거나 확인하지 않는 빌드면 아무것도 하지 않는다.
#[tauri::command]
pub async fn check_update(app: AppHandle) {
    let endpoint = app.state::<AppEnv>().update_endpoint.clone();
    if checks(endpoint.as_ref()) && app.state::<Updates>().last_check().recheck(Instant::now()) {
        refresh(&app, endpoint.as_ref()).await;
    }
}

/// 업데이트 단추. 방송·시청이 끊기는 것을 확인받아야 하면 그 일을 돌려주고 아무것도 하지 않는다
/// (화면이 확인을 받아 `acknowledged`에 담아 다시 부른다). 진행 상태는 `update-status` 이벤트로 간다.
#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    acknowledged: Option<Activity>,
) -> CmdResult<Option<Activity>> {
    let activity = current_activity(&app);
    match modify(&app, |m| m.click(activity, acknowledged)) {
        Step::Nothing => {}
        Step::OpenPage => open_release_page()?,
        Step::Confirm(activity) => return Ok(Some(activity)),
        Step::Recheck => {
            tauri::async_runtime::spawn(recheck_and_install(app, acknowledged));
        }
        Step::Download(update) => {
            tauri::async_runtime::spawn(download_and_install(app, update, acknowledged));
        }
        Step::Install(update, package) => {
            tauri::async_runtime::spawn(install(app, update, package));
        }
    }
    Ok(None)
}

/// 다시 시도: 저장해 둔 정보를 쓰지 않고 새 버전을 다시 확인해 내려받는다. 사용자가 누른 것이므로
/// [`RECHECK_INTERVAL`] 안이어도 확인한다.
async fn recheck_and_install(app: AppHandle, acknowledged: Option<Activity>) {
    app.state::<Updates>().last_check().0 = Some(Instant::now());
    let endpoint = app.state::<AppEnv>().update_endpoint.clone();
    let result = match check(&app, endpoint.as_ref()).await {
        Ok(found) => Ok(found.map(|u| (u.version.clone(), u))),
        Err(e) => {
            warn!("새 버전을 다시 확인하지 못했습니다: {e}");
            Err(FailReason::Download)
        }
    };
    if let Some(update) = modify(&app, |m| m.rechecked(result)) {
        download_and_install(app, update, acknowledged).await;
    }
}

async fn download_and_install(app: AppHandle, update: Update, acknowledged: Option<Activity>) {
    let progress = |percent| modify(&app, |m| m.progress(percent));
    match download(&update, progress).await {
        Ok(package) => {
            let activity = current_activity(&app);
            let next = modify(&app, |m| m.downloaded(package, activity, acknowledged));
            if let Some((update, package)) = next {
                install(app, update, package).await;
            }
        }
        Err(reason) => modify(&app, |m| m.failed(reason)),
    }
}

/// 방송을 정리하고 설치 프로그램을 띄운다. 성공하면 여기서 프로세스가 끝난다.
async fn install(app: AppHandle, update: Update, package: Vec<u8>) {
    info!("업데이트 {} 설치를 시작합니다", update.version);
    broadcast::stop_before_exit(&app).await;
    if let Err(e) = update.install(package) {
        warn!("설치 프로그램을 띄우지 못했습니다: {e}");
        // 플러그인은 설치 프로그램을 띄우기 직전에 창을 숨긴다.
        for window in app.webview_windows().values() {
            let _ = window.show();
        }
        modify(&app, |m| m.failed(FailReason::Install));
    }
}

/// GitHub의 최신 릴리스 페이지를 기본 브라우저로 연다.
#[tauri::command]
pub fn open_release_page() -> CmdResult<()> {
    if open_url(RELEASE_PAGE) {
        Ok(())
    } else {
        Err(CmdError::release_page())
    }
}

#[cfg(windows)]
fn open_url(url: &str) -> bool {
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    use windows::core::{HSTRING, PCWSTR, w};

    let url = HSTRING::from(url);
    // SAFETY: 문자열은 부르는 동안 살아 있고 NUL로 끝난다.
    let result = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            &url,
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };
    // 32 이하면 실패다(ShellExecuteW의 약속).
    result.0 as isize > 32
}

#[cfg(not(windows))]
fn open_url(_url: &str) -> bool {
    false
}

#[cfg(test)]
mod tests;
