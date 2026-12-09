//! 화면이 부르는 명령: 앱 정보·닉네임·언어, 서버 목록(초대 코드·주소 추가, 이름 변경, 삭제), 서버 연결과 시청.
//!
//! 시청은 WebView가 한다. 화면이 RTCPeerConnection의 offer를 넘기면 서버에 `Watch`를 보내고 answer를 돌려준다.
//! 미디어는 WebView와 서버(SFU)가 직접 주고받는다(데스크톱 앱의 `live.rs`·`viewing.rs`와 같은 계약).

use std::sync::{Arc, Mutex, MutexGuard};

use dongsi_core::proto::{BroadcastInfo, ClientMsg, ErrorCode, MAX_SDP_BYTES, ServerMsg};
use dongsi_core::{Fingerprint, InstallId, Invite, SavedServer, ServerAddr, ServerId};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::error::{CmdError, CmdResult, FingerprintView, server_error};
use crate::hub::{self, Hub, HubEvent, HubHost, ServerConn, Target, parse_broadcaster};
use crate::store::{Language, Store};

/// 앱 상태 저장소.
pub struct AppState(Mutex<Store>);

impl AppState {
    pub fn new(store: Store) -> Self {
        Self(Mutex::new(store))
    }

    pub fn lock(&self) -> MutexGuard<'_, Store> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn identity(&self) -> (InstallId, String) {
        let store = self.lock();
        (store.state().install_id, store.state().hello_name())
    }
}

// ---------- 화면에 보내는 모양 ----------

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerView {
    pub id: String,
    pub name: String,
    pub addrs: Vec<String>,
    pub fingerprint: Option<FingerprintView>,
}

impl From<&SavedServer> for ServerView {
    fn from(s: &SavedServer) -> Self {
        Self {
            id: s.id.to_string(),
            name: s.name.clone(),
            addrs: s.addrs.iter().map(ToString::to_string).collect(),
            fingerprint: s.fingerprint.map(FingerprintView),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    /// 앱 버전(`tauri.conf.json`의 version). 업데이트 플러그인이 새 버전과 비교하는 값과 같다.
    pub version: String,
    pub display_name: Option<String>,
    pub needs_display_name: bool,
    pub language: Option<Language>,
    pub servers: Vec<ServerView>,
    /// 업데이트 팝업(30)에서 "나중에"로 건너뛴 버전.
    pub skipped_update: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BroadcastView {
    pub broadcaster_id: String,
    pub broadcaster_name: String,
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub has_audio: bool,
    pub locked: bool,
    pub viewers: u32,
    pub started_at: u64,
    pub password_saved: bool,
    /// 방송자가 알린 캡처 멈춤(방송 중인 창이 최소화됨). 시청 화면이 멈춘 영상 위에 문구를 겹친다(16).
    pub capture_paused: bool,
    /// 썸네일 번호. 바뀌면 화면이 `broadcast_thumbnail`로 새 그림을 받는다.
    pub thumbnail: Option<u64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerLive {
    pub key: String,
    /// 연결 번호(`server-closed` 이벤트의 `conn`과 같은 값).
    pub conn: u64,
    pub server_name: String,
    pub broadcasts: Vec<BroadcastView>,
}

fn broadcast_views(store: &Store, key: &str, list: Vec<BroadcastInfo>) -> Vec<BroadcastView> {
    let me = store.state().install_id;
    let saved = key
        .parse()
        .ok()
        .and_then(|id| store.state().servers.get(id));
    list.into_iter()
        .filter(|b| b.broadcaster != me)
        .map(|b| BroadcastView {
            broadcaster_id: b.broadcaster.to_string(),
            password_saved: saved.is_some_and(|s| s.passwords.contains_key(&b.broadcaster)),
            broadcaster_name: b.name,
            width: b.width,
            height: b.height,
            fps: b.fps,
            has_audio: b.has_audio,
            locked: b.locked,
            viewers: b.viewers,
            started_at: b.started_at,
            capture_paused: b.capture_paused,
            thumbnail: b.thumbnail,
        })
        .collect()
}

fn server_live(state: &AppState, conn: &ServerConn) -> ServerLive {
    ServerLive {
        key: conn.key.clone(),
        conn: conn.id,
        server_name: conn.server_name.clone(),
        broadcasts: broadcast_views(&state.lock(), &conn.key, conn.broadcasts()),
    }
}

fn parse_server_id(id: &str) -> CmdResult<ServerId> {
    id.parse().map_err(|_| CmdError::server_not_found())
}

// ---------- 앱 정보·닉네임·언어 ----------

#[tauri::command]
pub fn app_info(app: AppHandle, state: State<'_, AppState>) -> AppInfo {
    let store = state.lock();
    let s = store.state();
    AppInfo {
        version: app.package_info().version.to_string(),
        display_name: s.display_name.clone(),
        needs_display_name: s.needs_display_name(),
        language: s.language,
        servers: s.servers.iter().map(ServerView::from).collect(),
        skipped_update: s.skipped_update.clone(),
    }
}

/// 닉네임을 정한다. 규칙에 맞지 않으면 `nameChars`·`nameLength`. 정리한 이름을 돌려준다.
/// 이미 열린 연결의 이름은 바뀌지 않는다(다음 연결부터 쓴다).
#[tauri::command]
pub fn set_display_name(state: State<'_, AppState>, name: String) -> CmdResult<String> {
    state.lock().update(|s| s.set_display_name(&name))
}

#[tauri::command]
pub fn set_language(state: State<'_, AppState>, language: Language) -> CmdResult<()> {
    state.lock().update(|s| {
        s.language = Some(language);
        Ok(())
    })
}

/// 업데이트 팝업(30)의 "나중에": 이 버전을 건너뛴다(빈 글이면 건너뛴 버전을 지운다).
#[tauri::command]
pub fn skip_update(state: State<'_, AppState>, version: String) -> CmdResult<()> {
    let version = version.trim();
    // 버전 글은 짧다(semver). 이상하게 긴 값은 저장하지 않는다.
    let skipped = (!version.is_empty() && version.len() <= 64).then(|| version.to_owned());
    state.lock().update(|s| {
        s.skipped_update = skipped;
        Ok(())
    })
}

#[tauri::command]
pub fn list_servers(state: State<'_, AppState>) -> Vec<ServerView> {
    state
        .lock()
        .state()
        .servers
        .iter()
        .map(ServerView::from)
        .collect()
}

// ---------- 서버 추가 ----------

/// 초대 코드 미리 보기(05).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InvitePreview {
    /// `broadcast`(방송 초대, `b`가 있다) 또는 `server`.
    pub kind: &'static str,
    pub name: String,
    pub addrs: Vec<String>,
    pub fingerprint: FingerprintView,
}

pub fn invite_preview(code: &str) -> CmdResult<InvitePreview> {
    let invite = Invite::decode(code)?;
    Ok(InvitePreview {
        kind: if invite.broadcaster().is_some() {
            "broadcast"
        } else {
            "server"
        },
        name: invite
            .name()
            .map(str::to_owned)
            .unwrap_or_else(|| invite.addrs()[0].to_string()),
        addrs: invite.addrs().iter().map(ToString::to_string).collect(),
        fingerprint: FingerprintView(*invite.fingerprint()),
    })
}

#[tauri::command]
pub fn parse_invite(code: String) -> CmdResult<InvitePreview> {
    invite_preview(&code)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddedInvite {
    pub server_id: String,
    /// 방송 초대 코드면 그 방송자. 화면이 바로 시청을 연다.
    pub broadcaster_id: Option<String>,
}

/// 초대 코드로 서버를 추가하거나 같은 지문의 서버를 갱신한다(`ServerList::add_invite`). 비밀번호가 든 방송 초대면 기억한다.
#[tauri::command]
pub async fn add_invite(
    hub: State<'_, Hub>,
    state: State<'_, AppState>,
    code: String,
) -> CmdResult<AddedInvite> {
    let invite = Invite::decode(&code)?;
    let outcome = state.lock().update(|s| Ok(s.servers.add_invite(&invite)))?;
    let id = outcome.id().to_string();
    if matches!(outcome, dongsi_core::AddOutcome::Updated(_)) {
        // 주소·지문이 바뀌었을 수 있으니 다음 연결이 새 값을 쓰게 한다.
        hub.disconnect(&id, CmdError::connection_lost()).await;
    }
    Ok(AddedInvite {
        server_id: id,
        broadcaster_id: invite.broadcaster().map(ToString::to_string),
    })
}

/// 주소를 읽어 화면에 보일 모양(`host:port`, 기본 포트도 적는다)으로 돌려준다. 틀리면 `addr*` 오류.
pub fn full_addr(addr: &ServerAddr) -> String {
    format!("{}:{}", addr.host(), addr.port())
}

#[tauri::command]
pub fn check_addr(addr: String) -> CmdResult<String> {
    let addr: ServerAddr = addr.parse()?;
    Ok(full_addr(&addr))
}

/// 주소로 처음 접속해 본 결과(19 지문 확인).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbeResult {
    pub addr: String,
    pub full_addr: String,
    pub server_name: String,
    pub fingerprint: FingerprintView,
}

#[tauri::command]
pub async fn probe_server(state: State<'_, AppState>, addr: String) -> CmdResult<ProbeResult> {
    let parsed: ServerAddr = addr.parse()?;
    let (fingerprint, server_name) = hub::probe(&parsed, state.identity()).await?;
    Ok(ProbeResult {
        addr: parsed.to_string(),
        full_addr: full_addr(&parsed),
        server_name,
        fingerprint: FingerprintView(fingerprint),
    })
}

/// 지문을 확인한 주소를 저장한다. 같은 주소가 이미 있으면 그 서버를 쓰고(지문이 없던 서버면 이 지문을 기억한다)
/// 이름은 바꾸지 않는다.
#[tauri::command]
pub fn add_server(
    state: State<'_, AppState>,
    addr: String,
    name: Option<String>,
    fingerprint: String,
) -> CmdResult<String> {
    let addr: ServerAddr = addr.parse()?;
    let fingerprint = Fingerprint::from_base64url(&fingerprint)?;
    let id = state.lock().update(|s| {
        let outcome = s.servers.add_manual(addr, name.as_deref())?;
        s.servers.confirm_fingerprint(outcome.id(), fingerprint)?;
        Ok(outcome.id())
    })?;
    Ok(id.to_string())
}

#[tauri::command]
pub fn rename_server(state: State<'_, AppState>, id: String, name: String) -> CmdResult<()> {
    let id = parse_server_id(&id)?;
    state.lock().update(|s| Ok(s.servers.rename(id, &name)?))
}

#[tauri::command]
pub async fn remove_server(
    hub: State<'_, Hub>,
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<()> {
    let sid = parse_server_id(&id)?;
    hub.disconnect(&id, CmdError::server_not_found()).await;
    state
        .lock()
        .update(|s| s.servers.remove(sid).map(|_| ()).map_err(Into::into))
}

// ---------- 연결과 시청 ----------

/// 서버에 접속하고(이미 접속했으면 그대로) 방송 목록을 돌려준다.
#[tauri::command]
pub async fn connect_server(
    hub: State<'_, Hub>,
    state: State<'_, AppState>,
    key: String,
) -> CmdResult<ServerLive> {
    let conn = hub.connect(&key).await?;
    Ok(server_live(&state, &conn))
}

/// 열린 연결을 버리고 새로 접속한다(시청 중 네트워크가 바뀌었을 때).
#[tauri::command]
pub async fn reconnect_server(
    hub: State<'_, Hub>,
    state: State<'_, AppState>,
    key: String,
) -> CmdResult<ServerLive> {
    hub.disconnect(&key, CmdError::connection_lost()).await;
    let conn = hub.connect(&key).await?;
    Ok(server_live(&state, &conn))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchAnswer {
    pub session: u64,
    pub answer: String,
    pub conn: u64,
}

/// 시청을 시작한다(`Watch` 요청). `password`가 없으면 기억한 비밀번호를 쓴다.
/// 데스크톱의 `viewing::watch`와 같은 규칙이다.
/// - 서버 오류는 코드 그대로(`passwordRequired`·`wrongPassword`·`notFound` 등) 돌려준다. 기억한 비밀번호가 틀리면
///   지우고 `passwordChanged`를 돌려준다.
/// - 비밀번호가 맞고 `remember`면 기억한다.
#[tauri::command]
pub async fn watch_broadcast(
    hub: State<'_, Hub>,
    state: State<'_, AppState>,
    key: String,
    broadcaster_id: String,
    password: Option<String>,
    remember: bool,
    offer: String,
) -> CmdResult<WatchAnswer> {
    if offer.len() > MAX_SDP_BYTES {
        return Err(CmdError::sdp_too_long());
    }
    let broadcaster = parse_broadcaster(&broadcaster_id)?;
    let id = parse_server_id(&key)?;
    let conn = hub.connect(&key).await?;
    let typed = password.filter(|p| !p.is_empty());
    let saved = match &typed {
        None => state
            .lock()
            .state()
            .servers
            .password_for(id, &broadcaster)
            .map(str::to_owned),
        Some(_) => None,
    };
    let using_saved = typed.is_none() && saved.is_some();
    let password = typed.clone().or(saved);
    let reply = conn
        .request(|req| ClientMsg::Watch {
            req,
            broadcaster,
            password: password.clone(),
            offer,
        })
        .await?;
    match reply {
        ServerMsg::Watching {
            session, answer, ..
        } => {
            if remember && let Some(p) = typed {
                let _ = state
                    .lock()
                    .update(|s| Ok(s.servers.remember_password(id, broadcaster, &p)?));
            }
            Ok(WatchAnswer {
                session,
                answer,
                conn: conn.id,
            })
        }
        ServerMsg::Error {
            code: ErrorCode::WrongPassword,
            ..
        } if using_saved => {
            let _ = state
                .lock()
                .update(|s| Ok(s.servers.forget_password(id, &broadcaster)?));
            Err(CmdError::password_changed())
        }
        ServerMsg::Error {
            code,
            message,
            server_version,
            server_protocol,
            ..
        } => Err(server_error(code, message, server_version, server_protocol)),
        _ => Err(CmdError::bad_response()),
    }
}

#[tauri::command]
pub async fn stop_watch(hub: State<'_, Hub>, key: String, session: u64) -> CmdResult<()> {
    if let Some(conn) = hub.get(&key).await {
        let _ = conn.send(ClientMsg::StopWatch { session });
    }
    Ok(())
}

#[tauri::command]
pub async fn request_keyframe(hub: State<'_, Hub>, key: String, session: u64) -> CmdResult<()> {
    if let Some(conn) = hub.get(&key).await {
        conn.send(ClientMsg::RequestKeyframe { session })?;
    }
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BroadcastThumbnail {
    pub id: u64,
    /// `data:image/jpeg;base64,…`
    pub image: String,
}

/// 방송 타일의 썸네일. 연결이 없거나 그림이 없으면(아직 안 올림, 비밀번호 방송) `null`.
#[tauri::command]
pub async fn broadcast_thumbnail(
    hub: State<'_, Hub>,
    key: String,
    broadcaster_id: String,
) -> CmdResult<Option<BroadcastThumbnail>> {
    let broadcaster = parse_broadcaster(&broadcaster_id)?;
    let Some(conn) = hub.get(&key).await else {
        return Ok(None);
    };
    Ok(conn
        .thumbnail(broadcaster)
        .await?
        .map(|(id, jpeg)| BroadcastThumbnail {
            id,
            image: format!("data:image/jpeg;base64,{jpeg}"),
        }))
}

// ---------- Tauri 연결 ----------

/// 앱의 상태 저장소를 읽고 Tauri 이벤트로 알리는 [`HubHost`].
pub struct TauriHubHost {
    app: AppHandle,
}

impl TauriHubHost {
    pub fn new(app: AppHandle) -> Arc<Self> {
        Arc::new(Self { app })
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct KeyEvent<'a> {
    key: &'a str,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct EndedEvent<'a> {
    key: &'a str,
    broadcaster_id: &'a str,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ClosedEvent<'a> {
    key: &'a str,
    conn: u64,
    reason: &'a CmdError,
}

impl HubHost for TauriHubHost {
    fn identity(&self) -> (InstallId, String) {
        self.app.state::<AppState>().identity()
    }

    fn target(&self, id: ServerId) -> Option<Target> {
        let state = self.app.state::<AppState>();
        let store = state.lock();
        store.state().servers.get(id).map(|s| Target {
            addrs: s.addrs.clone(),
            fingerprint: s.fingerprint,
        })
    }

    fn confirm_fingerprint(&self, id: ServerId, fingerprint: Fingerprint) {
        let state = self.app.state::<AppState>();
        let _ = state
            .lock()
            .update(|s| Ok(s.servers.confirm_fingerprint(id, fingerprint)?));
    }

    fn emit(&self, event: HubEvent) {
        let app = &self.app;
        let _ = match &event {
            HubEvent::ServerChanged { key } => app.emit("server-changed", KeyEvent { key }),
            HubEvent::BroadcastEnded {
                key,
                broadcaster_id,
            } => app.emit(
                "broadcast-ended",
                EndedEvent {
                    key,
                    broadcaster_id,
                },
            ),
            HubEvent::ServerClosed { key, conn, reason } => app.emit(
                "server-closed",
                ClosedEvent {
                    key,
                    conn: *conn,
                    reason,
                },
            ),
        };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SERVER_INVITE: &str = "dongsi1:eyJhIjpbImxpbWVza2luLmtyOjc4ODUiXSwiZiI6IjdXckxIV18yV3FBQXRNb0xMTFJYYktTUmVWdHFPZUZWVG8zYWVmVU9OMWciLCJuIjoiZG9uZ3NpIO2FjOyKpO2KuCDshJzrsoQifQ";

    #[test]
    fn server_invite_preview() {
        let p = invite_preview(SERVER_INVITE).unwrap();
        assert_eq!(p.kind, "server");
        assert_eq!(p.name, "dongsi 테스트 서버");
        assert_eq!(p.addrs, vec!["limeskin.kr:7885".to_string()]);
        let fp = serde_json::to_value(p.fingerprint).unwrap();
        assert_eq!(fp["id"], "7WrLHW_2WqAAtMoLLLRXbKSReVtqOeFVTo3aefUON1g");
        assert_eq!(fp["short"], "ED:6A:CB:1D:6F:F6:5A:A0");
    }

    #[test]
    fn broadcast_invite_preview_and_errors() {
        let invite = Invite::for_broadcast(
            vec!["192.168.0.40".parse().unwrap()],
            Fingerprint::from_bytes([1; 32]),
            None,
            InstallId::from_bytes([2; 16]),
            Some("pw".into()),
        )
        .unwrap();
        let p = invite_preview(&invite.encode()).unwrap();
        assert_eq!(p.kind, "broadcast");
        assert_eq!(p.name, "192.168.0.40", "이름이 없으면 첫 주소");
        // 붙여 넣을 때 섞인 공백·코드 블록 표시는 무시한다.
        assert!(invite_preview(&format!("  `{}`\n", invite.encode())).is_ok());
        assert_eq!(
            invite_preview("hello").unwrap_err().code(),
            Some("inviteNotInvite")
        );
        assert_eq!(
            invite_preview("dongsi1:eyJhIjpbIjIwMy4wLjExMy43IiwiMTkyLjE2OC")
                .unwrap_err()
                .code(),
            Some("inviteMalformed")
        );
    }

    #[test]
    fn addr_is_checked_and_shown_with_port() {
        assert_eq!(
            check_addr("192.168.0.10".into()).unwrap(),
            "192.168.0.10:7884"
        );
        assert_eq!(
            check_addr(" example.com:7885 ".into()).unwrap(),
            "example.com:7885"
        );
        assert_eq!(
            check_addr("http://x".into()).unwrap_err().code(),
            Some("addrHasScheme")
        );
        assert_eq!(
            check_addr("x:99999".into()).unwrap_err().code(),
            Some("addrInvalidPort")
        );
        assert_eq!(check_addr("".into()).unwrap_err().code(), Some("addrEmpty"));
    }
}
