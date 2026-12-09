//! 서버 연결 관리: 저장한 서버마다 시그널링 연결 하나를 열어 두고 방송 목록을 받는다.
//! 데스크톱 앱의 허브(`apps/desktop/src-tauri/src/hub.rs`)를 시청에 필요한 만큼 줄였다.
//!
//! - 키는 저장한 서버의 ID다.
//! - 서버가 보내는 변화(방송 목록, 방송 종료, 연결 끊김)는 [`HubHost::emit`]으로 알린다. 화면은 이벤트를 받으면
//!   `connect_server`를 다시 불러 최신 목록을 가져온다.
//! - 연결마다 번호(`conn`)를 붙인다. 끊김 알림에 그 번호를 실어, 화면이 이미 새로 연결한 뒤에 늦게 온 옛 연결의 끊김을 버리게 한다.
//! - 시청(`Watch`)도 이 연결로 보낸다. 끊기면 화면이 새 연결과 새 PeerConnection으로 다시 시청한다.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use dongsi_core::proto::{
    BroadcastInfo, ClientMsg, ErrorCode, PROTOCOL_VERSION, ServerMsg, decode_thumbnail,
};
use dongsi_core::{Fingerprint, InstallId, ServerAddr, ServerId};
use dongsi_net::signal::{self, Connection, SignalSender};
use tokio::sync::oneshot;
use tracing::{debug, info, warn};

use crate::error::{CmdError, CmdResult, closing_reason, server_error};

const WELCOME_TIMEOUT: Duration = Duration::from_secs(8);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(15);

/// 접속 대상.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Target {
    pub addrs: Vec<ServerAddr>,
    /// `None`이면 처음 받은 지문을 믿는다(지문 확인 전에 저장된 옛 서버). 받은 지문은 [`HubHost::confirm_fingerprint`]로 저장한다.
    pub fingerprint: Option<Fingerprint>,
}

/// 허브가 화면(또는 시험)에 알리는 변화.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HubEvent {
    /// 방송 목록이 바뀌었다(방송 시작·끝, 시청자 수, 캡처 멈춤, 썸네일 번호).
    ServerChanged { key: String },
    /// 보고 있던 방송이 끝났다.
    BroadcastEnded { key: String, broadcaster_id: String },
    /// 연결 `conn`이 닫혔다. 같은 연결에 대해 한 번만 온다.
    ServerClosed {
        key: String,
        conn: u64,
        reason: CmdError,
    },
}

/// 허브가 바깥(앱)에서 얻는 것들.
pub trait HubHost: Send + Sync + 'static {
    /// Hello에 넣을 설치 ID와 표시 이름.
    fn identity(&self) -> (InstallId, String);
    /// 저장한 서버의 접속 대상. 없으면 `None`.
    fn target(&self, id: ServerId) -> Option<Target>;
    /// 지문 없이 저장된 서버의 첫 접속에서 받은 지문을 저장한다.
    fn confirm_fingerprint(&self, id: ServerId, fingerprint: Fingerprint);
    fn emit(&self, event: HubEvent);
}

/// Hello를 보내고 Welcome을 받은 시그널링 세션.
pub struct Session {
    pub conn: Connection,
    pub server_name: String,
    pub broadcasts: Vec<BroadcastInfo>,
}

/// 주소 후보에 접속해 Hello·Welcome까지 마친다. `expected`가 없으면 처음 받은 지문을 그대로 받는다.
pub async fn open_session(
    addrs: &[ServerAddr],
    expected: Option<Fingerprint>,
    identity: (InstallId, String),
) -> CmdResult<Session> {
    let mut conn = signal::connect_any(addrs, expected).await?;
    let (install_id, display_name) = identity;
    conn.sender
        .send(ClientMsg::Hello {
            protocol: PROTOCOL_VERSION,
            app_version: env!("CARGO_PKG_VERSION").into(),
            install_id,
            display_name,
            connected_ip: Some(signal::connected_ip(&conn)),
            host_token: None,
        })
        .map_err(CmdError::from)?;
    let first = tokio::time::timeout(WELCOME_TIMEOUT, conn.receiver.recv())
        .await
        .map_err(|_| {
            conn.sender.close();
            CmdError::no_response()
        })?
        .ok_or_else(CmdError::server_hung_up)?;
    match first {
        ServerMsg::Welcome {
            server_name,
            broadcasts,
            ..
        } => Ok(Session {
            conn,
            server_name,
            broadcasts,
        }),
        ServerMsg::Error {
            code,
            message,
            server_version,
            server_protocol,
            ..
        } => {
            conn.sender.close();
            Err(server_error(code, message, server_version, server_protocol))
        }
        _ => {
            conn.sender.close();
            Err(CmdError::bad_response())
        }
    }
}

/// 주소로 서버를 추가하기 전에 한 번 접속해 본다(19 지문 확인). 받은 지문과 서버 이름을 돌려주고 연결은 닫는다.
pub async fn probe(
    addr: &ServerAddr,
    identity: (InstallId, String),
) -> CmdResult<(Fingerprint, String)> {
    let session = open_session(std::slice::from_ref(addr), None, identity).await?;
    session.conn.sender.close();
    Ok((session.conn.fingerprint, session.server_name))
}

/// 열린 서버 연결.
pub struct ServerConn {
    pub key: String,
    /// 이 연결의 번호(허브 안에서 늘 커진다).
    pub id: u64,
    sender: SignalSender,
    host: Arc<dyn HubHost>,
    pub server_name: String,
    broadcasts: Mutex<Vec<BroadcastInfo>>,
    /// 받아 둔 썸네일(방송자 → 번호, base64 JPEG). 목록의 번호와 같을 때만 남긴다.
    thumbnails: Mutex<HashMap<InstallId, (u64, Arc<str>)>>,
    pending: Mutex<HashMap<u32, oneshot::Sender<ServerMsg>>>,
    next_req: AtomicU32,
    /// 닫힘을 이미 알렸는지(사용자 끊기와 서버 쪽 끊김 중 먼저 온 것 하나만 알린다).
    closed: Arc<AtomicBool>,
}

impl ServerConn {
    pub fn broadcasts(&self) -> Vec<BroadcastInfo> {
        self.broadcasts
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    pub fn is_closed(&self) -> bool {
        self.closed.load(Ordering::Acquire) || self.sender.is_closed()
    }

    pub fn send(&self, msg: ClientMsg) -> CmdResult<()> {
        self.sender
            .send(msg)
            .map_err(|_| CmdError::connection_lost())
    }

    /// 요청을 보내고 같은 `req`의 응답(또는 오류)을 기다린다.
    pub async fn request(&self, build: impl FnOnce(u32) -> ClientMsg) -> CmdResult<ServerMsg> {
        let req = self.next_req.fetch_add(1, Ordering::Relaxed) + 1;
        let (tx, rx) = oneshot::channel();
        self.pending
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(req, tx);
        self.send(build(req))?;
        match tokio::time::timeout(REQUEST_TIMEOUT, rx).await {
            Ok(Ok(msg)) => Ok(msg),
            Ok(Err(_)) => Err(CmdError::connection_lost()),
            Err(_) => {
                self.pending
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .remove(&req);
                Err(CmdError::no_response())
            }
        }
    }

    /// 방송자의 썸네일(번호, base64 JPEG). 목록에 그림 번호가 없으면(아직 안 올림, 비밀번호 방송) `None`.
    pub async fn thumbnail(&self, broadcaster: InstallId) -> CmdResult<Option<(u64, Arc<str>)>> {
        let want = self
            .broadcasts()
            .iter()
            .find(|b| b.broadcaster == broadcaster)
            .and_then(|b| b.thumbnail);
        let Some(want) = want else {
            return Ok(None);
        };
        if let Some(hit) = self
            .thumbnails
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(&broadcaster)
            .filter(|(id, _)| *id == want)
        {
            return Ok(Some(hit.clone()));
        }
        let reply = self
            .request(|req| ClientMsg::GetThumbnail { req, broadcaster })
            .await?;
        match reply {
            ServerMsg::Thumbnail { id, jpeg, .. } => {
                if decode_thumbnail(&jpeg).is_none() {
                    warn!(key = self.key, "서버가 보낸 썸네일이 올바르지 않습니다");
                    return Ok(None);
                }
                let jpeg: Arc<str> = jpeg.into();
                self.thumbnails
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .insert(broadcaster, (id, jpeg.clone()));
                Ok(Some((id, jpeg)))
            }
            ServerMsg::Error {
                code: ErrorCode::NotFound | ErrorCode::RateLimited,
                ..
            } => Ok(None),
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

    /// 이쪽에서 연결을 닫는다. 이미 닫힘을 알린 연결이면 아무것도 하지 않는다.
    fn close(&self, reason: CmdError) {
        if self.closed.swap(true, Ordering::AcqRel) {
            return;
        }
        self.pending
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clear();
        self.sender.close();
        self.host.emit(HubEvent::ServerClosed {
            key: self.key.clone(),
            conn: self.id,
            reason,
        });
    }

    fn handle(&self, msg: ServerMsg, reason: &mut CmdError) {
        let key = self.key.as_str();
        match msg {
            ServerMsg::Watching { req, .. }
            | ServerMsg::Thumbnail { req, .. }
            | ServerMsg::Published { req, .. } => self.deliver(req, msg),
            ServerMsg::Error { req: Some(req), .. } => self.deliver(req, msg),
            ServerMsg::Error {
                req: None, message, ..
            } => warn!(key, "서버 오류: {message}"),
            ServerMsg::Broadcasts { broadcasts } => {
                {
                    let mut list = self.broadcasts.lock().unwrap_or_else(|e| e.into_inner());
                    self.thumbnails
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .retain(|id, (n, _)| {
                            broadcasts
                                .iter()
                                .any(|b| b.broadcaster == *id && b.thumbnail == Some(*n))
                        });
                    *list = broadcasts;
                }
                self.host.emit(HubEvent::ServerChanged { key: key.into() });
            }
            ServerMsg::BroadcastEnded { broadcaster } => self.host.emit(HubEvent::BroadcastEnded {
                key: key.into(),
                broadcaster_id: broadcaster.to_string(),
            }),
            ServerMsg::Closing { reason: r, code } => *reason = closing_reason(code, r),
            ServerMsg::Welcome { .. } | ServerMsg::Pong { .. } | ServerMsg::Viewers { .. } => {}
        }
    }

    fn deliver(&self, req: u32, msg: ServerMsg) {
        if let Some(tx) = self
            .pending
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&req)
        {
            let _ = tx.send(msg);
        }
    }
}

type Slot = Arc<tokio::sync::Mutex<Option<Arc<ServerConn>>>>;

pub struct Hub {
    host: Arc<dyn HubHost>,
    slots: Mutex<HashMap<String, Slot>>,
    next_conn: AtomicU64,
}

impl Hub {
    pub fn new(host: Arc<dyn HubHost>) -> Self {
        Self {
            host,
            slots: Mutex::default(),
            next_conn: AtomicU64::new(0),
        }
    }

    fn slot(&self, key: &str) -> Slot {
        self.slots
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .entry(key.to_owned())
            .or_default()
            .clone()
    }

    /// 열린 연결을 돌려주고, 없으면 접속한다.
    pub async fn connect(&self, key: &str) -> CmdResult<Arc<ServerConn>> {
        let slot = self.slot(key);
        let mut guard = slot.lock().await;
        if let Some(conn) = guard.as_ref()
            && !conn.is_closed()
        {
            return Ok(conn.clone());
        }
        let id: ServerId = key.parse().map_err(|_| CmdError::server_not_found())?;
        let target = self
            .host
            .target(id)
            .ok_or_else(CmdError::server_not_found)?;
        let conn = self.open(key, id, target).await?;
        *guard = Some(conn.clone());
        Ok(conn)
    }

    /// 이미 열린 연결만 돌려준다.
    pub async fn get(&self, key: &str) -> Option<Arc<ServerConn>> {
        let slot = self.slot(key);
        let guard = slot.lock().await;
        guard.as_ref().filter(|c| !c.is_closed()).cloned()
    }

    /// 그 키의 열린 연결을 닫고 `ServerClosed`를 한 번 알린다. 연결이 없으면 아무 일도 없다.
    pub async fn disconnect(&self, key: &str, reason: CmdError) {
        let slot = self.slot(key);
        let mut guard = slot.lock().await;
        if let Some(conn) = guard.take() {
            conn.close(reason);
        }
    }

    async fn open(&self, key: &str, id: ServerId, target: Target) -> CmdResult<Arc<ServerConn>> {
        let session = open_session(&target.addrs, target.fingerprint, self.host.identity()).await?;
        let Session {
            conn,
            server_name,
            broadcasts,
        } = session;
        if target.fingerprint.is_none() {
            self.host.confirm_fingerprint(id, conn.fingerprint);
        }
        let conn_id = self.next_conn.fetch_add(1, Ordering::Relaxed) + 1;
        info!(key, conn = conn_id, server = %server_name, peer = %conn.peer, "서버 연결");
        let closed = Arc::new(AtomicBool::new(false));
        let sc = Arc::new(ServerConn {
            key: key.to_owned(),
            id: conn_id,
            sender: conn.sender.clone(),
            host: self.host.clone(),
            server_name,
            broadcasts: Mutex::new(broadcasts),
            thumbnails: Mutex::default(),
            pending: Mutex::default(),
            next_req: AtomicU32::new(0),
            closed: closed.clone(),
        });
        let weak = Arc::downgrade(&sc);
        let host = self.host.clone();
        let key = key.to_owned();
        let mut receiver = conn.receiver;
        tokio::spawn(async move {
            let mut reason = CmdError::connection_lost();
            while let Some(msg) = receiver.recv().await {
                let Some(sc) = weak.upgrade() else { break };
                sc.handle(msg, &mut reason);
            }
            if let Some(sc) = weak.upgrade() {
                sc.pending.lock().unwrap_or_else(|e| e.into_inner()).clear();
            }
            if closed.swap(true, Ordering::AcqRel) {
                debug!(key, "서버 연결 종료(이미 알림)");
                return;
            }
            debug!(key, "서버 연결 종료: {reason}");
            host.emit(HubEvent::ServerClosed {
                key,
                conn: conn_id,
                reason,
            });
        });
        Ok(sc)
    }
}

/// 방송자 ID 문자열을 읽는다.
pub fn parse_broadcaster(id: &str) -> CmdResult<InstallId> {
    id.parse().map_err(|_| CmdError::broadcaster_not_found())
}
