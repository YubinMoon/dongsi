//! 화면(WebView)으로 돌려주는 오류와 상태 글.
//!
//! `{ "message": "...", "code"?: "...", "detail"?: {...} }` 형태로 직렬화된다(`src/lib/types.ts`의 `CmdError`).
//! - `code`: 화면이 문장을 고르는 코드. 화면은 문구 사전(`src/lib/i18n/ko.yml`)의 `backend.<code>`에 `detail`의 값을
//!   넣어 보인다(`src/lib/errors.ts`의 `errorMessage`). 흐름을 가르는 코드(`passwordRequired` 등)도 같은 값이다.
//! - `detail`: 문장에 넣는 값(주소·버전·상한 등)과 화면이 따로 쓰는 정보(지문 등). 값이 다시 이 모양의 오류면
//!   화면이 그것도 문장으로 바꿔 넣는다(`cause`).
//! - `message`: 화면이 모르는 코드일 때 보이는 영어 대체 문구이고 로그에도 남는다. 코드가 없는 오류(외부
//!   라이브러리·OS가 만든 글)는 이것만 있다.
//!
//! 코드와 문장은 이 파일에 모아 둔다. 새 코드를 더하면 ko.yml·en.yml의 `backend` 영역에도 더한다
//! (시험 `every_code_has_a_sentence`가 확인한다).

use std::io;

use dongsi_core::invite::MAX_PASSWORD_CHARS;
use dongsi_core::proto::{ClosingCode, ErrorCode, MAX_SDP_BYTES, PROTOCOL_VERSION};
use dongsi_core::{
    AddrError, Fingerprint, FingerprintError, IdError, InviteError, ServerListError,
};
use dongsi_media::MediaError;
use dongsi_net::publish::CloseReason;
use dongsi_net::{NetError, UpnpStage};
use serde::Serialize;
use serde_json::{Value, json};

use crate::commands::FingerprintView;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CmdError {
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    code: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    detail: Option<Value>,
}

impl CmdError {
    /// 코드 없는 글(외부 라이브러리·OS가 만든 오류). 화면은 그대로 보인다.
    pub fn new(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            code: None,
            detail: None,
        }
    }

    /// 코드와 영어 대체 문구.
    pub fn coded(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            code: Some(code),
            detail: None,
        }
    }

    /// 코드, 영어 대체 문구, 문장에 넣을 값. `detail`을 JSON으로 바꾸지 못하면 생략한다.
    pub fn with_detail(
        code: &'static str,
        message: impl Into<String>,
        detail: impl Serialize,
    ) -> Self {
        Self {
            message: message.into(),
            code: Some(code),
            detail: serde_json::to_value(detail).ok(),
        }
    }

    pub fn code(&self) -> Option<&'static str> {
        self.code
    }

    /// 영어 대체 문구(로그용).
    pub fn message(&self) -> &str {
        &self.message
    }

    pub fn detail(&self) -> Option<&Value> {
        self.detail.as_ref()
    }

    /// 다른 오류를 `cause`로 감싼다(화면은 `{cause}` 자리에 그 오류의 문장을 넣는다).
    pub fn wrap(code: &'static str, english: &str, cause: CmdError) -> Self {
        let message = format!("{english}: {}", cause.message);
        Self::with_detail(code, message, json!({ "cause": cause }))
    }
}

impl std::fmt::Display for CmdError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

pub type CmdResult<T> = Result<T, CmdError>;

/// OS 오류 글과 번호. Rust가 끝에 붙이는 ` (os error N)`은 떼고 번호로 따로 넘긴다.
fn io_parts(e: &io::Error) -> (String, Option<i32>) {
    let text = e.to_string();
    let os = e.raw_os_error();
    let text = match os {
        Some(n) => text
            .strip_suffix(&format!(" (os error {n})"))
            .map(str::to_owned)
            .unwrap_or(text),
        None => text,
    };
    (text, os)
}

/// `{ error, os? }`: 기술적 글(번역하지 않음)과 OS 오류 번호.
fn io_detail(e: &io::Error) -> Value {
    let (error, os) = io_parts(e);
    match os {
        Some(os) => json!({ "error": error, "os": os }),
        None => json!({ "error": error }),
    }
}

// ---------- 앱이 만드는 오류·상태 ----------

impl CmdError {
    pub fn server_not_found() -> Self {
        Self::coded("serverNotFound", "Server not found")
    }

    pub fn broadcaster_not_found() -> Self {
        Self::coded("broadcasterNotFound", "Broadcaster not found")
    }

    pub fn dev_only() -> Self {
        Self::coded("devOnly", "Only available in development builds")
    }

    /// 방송 중인 서버의 연결을 끊으려 했다.
    pub fn broadcasting_no_disconnect() -> Self {
        Self::coded(
            "broadcastingNoDisconnect",
            "Cannot disconnect from the server you are broadcasting on. End the broadcast first.",
        )
    }

    /// 방송 중인 서버를 지우려 했다.
    pub fn broadcasting_no_remove() -> Self {
        Self::coded(
            "broadcastingNoRemove",
            "Cannot remove the server you are broadcasting on. End the broadcast first.",
        )
    }

    pub fn already_broadcasting() -> Self {
        Self::coded("alreadyBroadcasting", "Already broadcasting")
    }

    pub fn not_broadcasting() -> Self {
        Self::coded("notBroadcasting", "Not broadcasting")
    }

    pub fn password_too_long(max: usize) -> Self {
        Self::with_detail(
            "passwordTooLong",
            format!("The password is too long (at most {max} characters)"),
            json!({ "max": max }),
        )
    }

    pub fn source_not_found() -> Self {
        Self::coded("sourceNotFound", "Capture target not found")
    }

    /// 캡처 대상이 목록에서 사라졌다(목록을 새로 고쳐야 한다).
    pub fn source_gone() -> Self {
        Self::coded("sourceGone", "Capture target not found. Refresh the list.")
    }

    pub fn cannot_switch_source() -> Self {
        Self::coded("cannotSwitchSource", "Cannot switch to this target")
    }

    pub fn no_server_chosen() -> Self {
        Self::coded("noServerChosen", "Choose a server to broadcast on")
    }

    /// 방송이 끝난 이유: 캡처가 멈췄다(오류가 따로 없을 때).
    pub fn capture_stopped() -> Self {
        Self::coded("captureStopped", "Capture stopped")
    }

    /// 연결이 서버 쪽에서 끊겼을 때의 기본 이유.
    pub fn connection_lost() -> Self {
        Self::coded("connectionLost", "Lost connection to the server")
    }

    /// 사용자가 연결을 끊었다.
    pub fn disconnected_by_user() -> Self {
        Self::coded("disconnected", "Disconnected")
    }

    /// 서버를 목록에서 삭제했다.
    pub fn server_removed() -> Self {
        Self::coded("serverRemoved", "Server removed")
    }

    /// 방송을 끝내면서 내장 서버 연결을 닫았다.
    pub fn broadcast_ended() -> Self {
        Self::coded("broadcastEnded", "Broadcast ended")
    }

    pub fn bad_response() -> Self {
        Self::coded("badResponse", "The server sent an invalid response")
    }

    pub fn no_response() -> Self {
        Self::coded("noResponse", "The server is not responding")
    }

    /// 서버가 첫 응답 전에 연결을 닫았다.
    pub fn server_hung_up() -> Self {
        Self::coded("serverHungUp", "The server closed the connection")
    }

    /// 내 방송은 이 PC에서 시청하지 않는다(D-065).
    pub fn own_broadcast() -> Self {
        Self::coded(
            "ownBroadcast",
            "You cannot watch your own broadcast on this PC. Its sound would be played back and captured again, stacking echoes.",
        )
    }

    pub fn sdp_too_long() -> Self {
        Self::with_detail(
            "sdpTooLong",
            "The SDP is too long",
            json!({ "max": MAX_SDP_BYTES }),
        )
    }

    /// 기억한 비밀번호가 틀렸다(방송자가 바꿨다). 화면은 `passwordRequired`처럼 비밀번호 폼을 연다.
    pub fn password_changed() -> Self {
        Self::coded(
            "passwordChanged",
            "The password has changed. Enter it again.",
        )
    }

    /// 이 접속으로는 방송할 수 없다(서버의 `notAllowed`와 같은 문장).
    pub fn not_allowed() -> Self {
        Self::coded("notAllowed", "Broadcasting is not allowed on this server")
    }

    pub fn embedded_server(e: &dongsi_server::ServerError) -> Self {
        match e {
            dongsi_server::ServerError::Bind { port, source } => {
                let (error, os) = io_parts(source);
                Self::with_detail(
                    "embeddedPort",
                    format!("Could not open the built-in server: {e}"),
                    json!({ "port": port, "error": error, "os": os }),
                )
            }
            dongsi_server::ServerError::Net(n) => Self::wrap(
                "embeddedServer",
                "Could not open the built-in server",
                n.into(),
            ),
            dongsi_server::ServerError::Io(io) => Self::wrap(
                "embeddedServer",
                "Could not open the built-in server",
                io.into(),
            ),
        }
    }

    /// `direct` 방송에서 이 PC의 LAN 주소를 몰라 UPnP를 시도하지 못했다.
    pub fn upnp_no_lan() -> Self {
        Self::coded("upnpNoLan", "Could not find the LAN address")
    }

    /// UPnP 포트 매핑이 실패했다. 공유기에서 직접 열 포트와 이 PC 주소를 함께 넘긴다.
    pub fn upnp_failed(cause: CmdError, port: u16, lan: std::net::Ipv4Addr) -> Self {
        let message = format!(
            "{}. Open TCP and UDP port {port} on your router to this PC ({lan}).",
            cause.message
        );
        Self::with_detail(
            "upnpFailed",
            message,
            json!({ "cause": cause, "port": port, "lan": lan.to_string() }),
        )
    }

    pub fn invite_create(cause: CmdError) -> Self {
        Self::wrap("inviteCreate", "Could not create the invite code", cause)
    }

    pub fn no_main_window() -> Self {
        Self::coded("noMainWindow", "The main window is missing")
    }

    pub fn window_open(cause: CmdError) -> Self {
        Self::wrap("windowOpen", "Could not open the window", cause)
    }

    pub fn save_failed(e: &io::Error) -> Self {
        Self::wrap("saveFailed", "Could not save the settings", e.into())
    }

    pub fn release_page() -> Self {
        Self::coded("releasePage", "Could not open the release page.")
    }

    /// 서버·앱 프로토콜이 달라 연결할 수 없다. 화면은 `detail`로 문장과 Tip을 고른다(`versionMismatchCopy`).
    /// `server_version`·`server_protocol`이 `None`이면 0.1.x 같은 옛 서버다.
    pub fn protocol_mismatch(server_version: Option<String>, server_protocol: Option<u32>) -> Self {
        let app_version = env!("CARGO_PKG_VERSION");
        let server_version = server_version
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
        let message = match &server_version {
            Some(sv) => format!(
                "The server ({sv}) and the app ({app_version}) versions differ, so they cannot connect."
            ),
            None => "The server and app versions differ, so they cannot connect.".to_owned(),
        };
        Self::with_detail(
            "protocolMismatch",
            message,
            ProtocolMismatchDetail {
                app_version,
                app_protocol: PROTOCOL_VERSION,
                server_version,
                server_protocol,
            },
        )
    }
}

/// `protocolMismatch` 오류의 `detail`.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ProtocolMismatchDetail {
    app_version: &'static str,
    app_protocol: u32,
    server_version: Option<String>,
    server_protocol: Option<u32>,
}

/// `fingerprintMismatch` 오류의 `detail`: 저장한 지문과 받은 지문.
#[derive(Serialize)]
struct FingerprintMismatchDetail {
    stored: FingerprintView,
    actual: FingerprintView,
}

fn fingerprint_mismatch(expected: Fingerprint, actual: Fingerprint) -> CmdError {
    CmdError::with_detail(
        "fingerprintMismatch",
        format!(
            "The server certificate fingerprint differs from the saved one (saved {}…, received {}…). \
             If the server was reinstalled, remove it from the list and add it again with a new invite code.",
            expected.short(),
            actual.short()
        ),
        FingerprintMismatchDetail {
            stored: expected.into(),
            actual: actual.into(),
        },
    )
}

// ---------- 서버가 보낸 코드 ----------

/// 서버의 `ServerMsg::Error`를 화면 오류로 바꾼다. `message`(서버의 영어 글)는 대체 문구로만 쓴다.
pub fn server_error(
    code: ErrorCode,
    message: String,
    server_version: Option<String>,
    server_protocol: Option<u32>,
) -> CmdError {
    let code = match code {
        ErrorCode::ProtocolMismatch => {
            return CmdError::protocol_mismatch(server_version, server_protocol);
        }
        ErrorCode::BadRequest => "badRequest",
        ErrorCode::NotAllowed => "notAllowed",
        ErrorCode::AlreadyPublishing => "alreadyPublishing",
        ErrorCode::NotFound => "notFound",
        ErrorCode::PasswordRequired => "passwordRequired",
        ErrorCode::WrongPassword => "wrongPassword",
        ErrorCode::RateLimited => "rateLimited",
        ErrorCode::ServerFull => "serverFull",
        ErrorCode::Internal => "serverInternal",
    };
    CmdError::coded(code, message)
}

/// 서버의 `ServerMsg::Closing`을 끊김 이유로 바꾼다. 코드를 모르면(옛·새 서버) 서버가 보낸 글을 그대로 쓴다.
pub fn closing_reason(code: Option<ClosingCode>, reason: String) -> CmdError {
    match code {
        Some(ClosingCode::Shutdown) => CmdError::coded("serverClosed", reason),
        Some(ClosingCode::Unknown) | None => CmdError::new(reason),
    }
}

/// 송출 연결이 닫힌 이유(방송이 끝난 이유로 화면에 보인다).
pub fn publish_closed(reason: &CloseReason) -> CmdError {
    match reason {
        CloseReason::Stopped => CmdError::coded("publishStopped", reason.to_string()),
        CloseReason::Error { detail } => CmdError::with_detail(
            "publishError",
            reason.to_string(),
            json!({ "error": detail }),
        ),
        CloseReason::Dead => CmdError::coded("publishDead", reason.to_string()),
        CloseReason::Disconnected => CmdError::connection_lost(),
    }
}

// ---------- 다른 크레이트의 오류 ----------

impl From<NetError> for CmdError {
    fn from(e: NetError) -> Self {
        Self::from(&e)
    }
}

impl From<&NetError> for CmdError {
    fn from(e: &NetError) -> Self {
        let message = e.to_string();
        let with = |code: &'static str, detail: Value| {
            CmdError::with_detail(code, message.clone(), detail)
        };
        match e {
            NetError::Io(io) => with("ioError", io_detail(io)),
            NetError::Tls(d) => with("tlsError", json!({ "error": d })),
            NetError::TlsHandshake(d) => with("tlsHandshake", json!({ "error": d })),
            NetError::NoCertificate => CmdError::coded("noCertificate", message),
            NetError::FingerprintMismatch { expected, actual } => {
                fingerprint_mismatch(*expected, *actual)
            }
            NetError::NoAddress => CmdError::coded("noAddress", message),
            NetError::Resolve { host, source } => {
                let mut d = io_detail(source);
                d["host"] = json!(host);
                with("resolveFailed", d)
            }
            NetError::Unresolved { addr } => with("unresolved", json!({ "addr": addr })),
            NetError::Connect { addr, source } => {
                let mut d = io_detail(source);
                d["addr"] = json!(addr);
                with("connectFailed", d)
            }
            NetError::Timeout { addr } => with("connectTimeout", json!({ "addr": addr })),
            NetError::WebSocket(d) => with("websocketFailed", json!({ "error": d })),
            NetError::Attempt(d) => with("connectAttempt", json!({ "error": d })),
            NetError::Closed => CmdError::coded("connectionClosed", message),
            NetError::Rtc(d) => with("webrtcError", json!({ "error": d })),
            NetError::Upnp { stage, detail } => {
                let code = match stage {
                    UpnpStage::Discover => "upnpDiscover",
                    UpnpStage::ExternalIp => "upnpExternalIp",
                    UpnpStage::AddPort => "upnpAddPort",
                    UpnpStage::Renew => "upnpRenew",
                };
                with(code, json!({ "error": detail }))
            }
        }
    }
}

impl From<MediaError> for CmdError {
    fn from(e: MediaError) -> Self {
        Self::from(&e)
    }
}

impl From<&MediaError> for CmdError {
    fn from(e: &MediaError) -> Self {
        let detail = e.detail().map(|d| match e.encoder() {
            Some(encoder) => json!({ "detail": d, "encoder": encoder }),
            None => json!({ "detail": d }),
        });
        CmdError {
            message: e.to_string(),
            code: Some(e.code()),
            detail,
        }
    }
}

impl From<AddrError> for CmdError {
    fn from(e: AddrError) -> Self {
        let message = e.to_string();
        match e {
            AddrError::Empty => Self::coded("addrEmpty", message),
            AddrError::HasScheme => Self::coded("addrHasScheme", message),
            AddrError::InvalidPort(port) => {
                Self::with_detail("addrInvalidPort", message, json!({ "port": port }))
            }
            AddrError::InvalidHost(addr) => {
                Self::with_detail("addrInvalidHost", message, json!({ "addr": addr }))
            }
        }
    }
}

impl From<InviteError> for CmdError {
    fn from(e: InviteError) -> Self {
        use dongsi_core::invite::{MAX_ADDRS, MAX_NAME_CHARS};
        let message = e.to_string();
        match e {
            InviteError::NotInvite => Self::coded("inviteNotInvite", message),
            InviteError::UnsupportedVersion(version) => {
                Self::with_detail("inviteVersion", message, json!({ "version": version }))
            }
            InviteError::Malformed => Self::coded("inviteMalformed", message),
            InviteError::TooLong => Self::coded("inviteTooLong", message),
            InviteError::NoAddress => Self::coded("inviteNoAddress", message),
            InviteError::TooManyAddrs => {
                Self::with_detail("inviteTooManyAddrs", message, json!({ "max": MAX_ADDRS }))
            }
            InviteError::NameTooLong => Self::with_detail(
                "inviteNameTooLong",
                message,
                json!({ "max": MAX_NAME_CHARS }),
            ),
            InviteError::PasswordTooLong => Self::password_too_long(MAX_PASSWORD_CHARS),
            InviteError::PasswordWithoutBroadcaster => {
                Self::coded("invitePasswordWithoutBroadcaster", message)
            }
        }
    }
}

impl From<ServerListError> for CmdError {
    fn from(e: ServerListError) -> Self {
        let message = e.to_string();
        match e {
            ServerListError::NotFound => Self::server_not_found(),
            ServerListError::EmptyName => Self::coded("serverNameEmpty", message),
            ServerListError::NameTooLong => Self::with_detail(
                "serverNameTooLong",
                message,
                json!({ "max": dongsi_core::servers::MAX_SERVER_NAME_CHARS }),
            ),
            ServerListError::EmptyPassword => Self::coded("passwordEmpty", message),
            ServerListError::PasswordTooLong => Self::password_too_long(MAX_PASSWORD_CHARS),
        }
    }
}

impl From<FingerprintError> for CmdError {
    fn from(e: FingerprintError) -> Self {
        Self::coded("fingerprintInvalid", e.to_string())
    }
}

impl From<IdError> for CmdError {
    fn from(e: IdError) -> Self {
        Self::coded("idInvalid", e.to_string())
    }
}

/// OS·파일 오류. 글은 OS가 만든 것이라 코드 없이 넘긴다(끝의 ` (os error N)`은 뗀다).
impl From<io::Error> for CmdError {
    fn from(e: io::Error) -> Self {
        Self::from(&e)
    }
}

impl From<&io::Error> for CmdError {
    fn from(e: &io::Error) -> Self {
        let (text, os) = io_parts(e);
        Self {
            message: text,
            code: None,
            detail: os.map(|os| json!({ "os": os })),
        }
    }
}

impl From<tauri::Error> for CmdError {
    fn from(e: tauri::Error) -> Self {
        Self::new(e.to_string())
    }
}

impl From<serde_json::Error> for CmdError {
    fn from(e: serde_json::Error) -> Self {
        Self::new(e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use std::net::Ipv4Addr;

    use serde_json::json;

    use super::*;

    fn to_json(e: &CmdError) -> Value {
        serde_json::to_value(e).unwrap()
    }

    #[test]
    fn plain_and_coded_errors_keep_their_shape() {
        assert_eq!(
            to_json(&CmdError::new("failed")),
            json!({ "message": "failed" })
        );
        assert_eq!(
            to_json(&CmdError::coded("passwordRequired", "Password required")),
            json!({ "message": "Password required", "code": "passwordRequired" })
        );
        let e = CmdError::with_detail("passwordTooLong", "too long", json!({ "max": 128 }));
        assert_eq!(
            to_json(&e),
            json!({ "message": "too long", "code": "passwordTooLong", "detail": { "max": 128 } })
        );
    }

    #[test]
    fn wrapped_errors_carry_their_cause() {
        let e = CmdError::invite_create(CmdError::password_too_long(128));
        assert_eq!(
            to_json(&e),
            json!({
                "message": "Could not create the invite code: The password is too long (at most 128 characters)",
                "code": "inviteCreate",
                "detail": { "cause": {
                    "message": "The password is too long (at most 128 characters)",
                    "code": "passwordTooLong",
                    "detail": { "max": 128 },
                } },
            })
        );
    }

    #[test]
    fn os_errors_pass_the_number_separately() {
        let io = io::Error::from_raw_os_error(10061);
        let e = CmdError::from(NetError::Connect {
            addr: "1.2.3.4:7884".into(),
            source: io,
        });
        let v = to_json(&e);
        assert_eq!(v["code"], "connectFailed");
        assert_eq!(v["detail"]["addr"], "1.2.3.4:7884");
        assert_eq!(v["detail"]["os"], 10061);
        // 끝의 " (os error N)"은 떼고 OS 글만 남긴다(OS 언어라 번역하지 않는다).
        assert!(!v["detail"]["error"].as_str().unwrap().contains("os error"));
        let plain = to_json(&CmdError::from(io::Error::from_raw_os_error(5)));
        assert_eq!(plain["detail"], json!({ "os": 5 }));
        assert!(plain.get("code").is_none());
        assert!(!plain["message"].as_str().unwrap().contains("os error"));
    }

    #[test]
    fn protocol_mismatch_includes_versions_or_handles_legacy() {
        let newer = to_json(&CmdError::protocol_mismatch(Some("0.3.0".into()), Some(7)));
        assert_eq!(newer["code"], "protocolMismatch");
        assert_eq!(
            newer["message"],
            format!(
                "The server (0.3.0) and the app ({}) versions differ, so they cannot connect.",
                env!("CARGO_PKG_VERSION")
            )
        );
        assert_eq!(newer["detail"]["appVersion"], env!("CARGO_PKG_VERSION"));
        assert_eq!(newer["detail"]["appProtocol"], PROTOCOL_VERSION);
        assert_eq!(newer["detail"]["serverVersion"], "0.3.0");
        assert_eq!(newer["detail"]["serverProtocol"], 7);

        let legacy = to_json(&CmdError::protocol_mismatch(None, None));
        assert_eq!(legacy["code"], "protocolMismatch");
        assert_eq!(
            legacy["message"],
            "The server and app versions differ, so they cannot connect."
        );
        assert_eq!(legacy["detail"]["appVersion"], env!("CARGO_PKG_VERSION"));
        assert!(legacy["detail"]["serverVersion"].is_null());
        assert!(legacy["detail"]["serverProtocol"].is_null());
        // 빈 버전 글은 옛 서버처럼 다룬다.
        let blank = to_json(&CmdError::protocol_mismatch(Some("  ".into()), Some(7)));
        assert!(blank["detail"]["serverVersion"].is_null());
    }

    #[test]
    fn server_codes_keep_the_server_text_only_as_fallback() {
        let e = server_error(
            ErrorCode::WrongPassword,
            "Wrong password".into(),
            None,
            None,
        );
        assert_eq!(e, CmdError::coded("wrongPassword", "Wrong password"));
        let e = server_error(
            ErrorCode::ProtocolMismatch,
            "x".into(),
            Some("0.3.0".into()),
            Some(7),
        );
        assert_eq!(e.code(), Some("protocolMismatch"));
        // 코드를 모르는 끊김 이유(옛 서버·새 코드)는 서버 글을 그대로 보인다.
        assert_eq!(closing_reason(None, "bye".into()), CmdError::new("bye"));
        assert_eq!(
            closing_reason(Some(ClosingCode::Unknown), "bye".into()),
            CmdError::new("bye")
        );
        assert_eq!(
            closing_reason(Some(ClosingCode::Shutdown), "Server closed".into()).code(),
            Some("serverClosed")
        );
    }

    /// 화면에 갈 수 있는 모든 코드의 견본.
    fn every_coded_error() -> Vec<CmdError> {
        let io = || io::Error::other("x");
        let fp = Fingerprint::from_bytes([1; Fingerprint::LEN]);
        let mut all = vec![
            CmdError::server_not_found(),
            CmdError::broadcaster_not_found(),
            CmdError::dev_only(),
            CmdError::broadcasting_no_disconnect(),
            CmdError::broadcasting_no_remove(),
            CmdError::already_broadcasting(),
            CmdError::not_broadcasting(),
            CmdError::password_too_long(128),
            CmdError::source_not_found(),
            CmdError::source_gone(),
            CmdError::cannot_switch_source(),
            CmdError::no_server_chosen(),
            CmdError::capture_stopped(),
            CmdError::connection_lost(),
            CmdError::disconnected_by_user(),
            CmdError::server_removed(),
            CmdError::broadcast_ended(),
            CmdError::bad_response(),
            CmdError::no_response(),
            CmdError::server_hung_up(),
            CmdError::own_broadcast(),
            CmdError::sdp_too_long(),
            CmdError::password_changed(),
            CmdError::not_allowed(),
            CmdError::embedded_server(&dongsi_server::ServerError::Bind {
                port: 7884,
                source: io(),
            }),
            CmdError::embedded_server(&dongsi_server::ServerError::Io(io())),
            CmdError::upnp_no_lan(),
            CmdError::upnp_failed(CmdError::upnp_no_lan(), 7884, Ipv4Addr::LOCALHOST),
            CmdError::invite_create(CmdError::upnp_no_lan()),
            CmdError::no_main_window(),
            CmdError::window_open(CmdError::new("x")),
            CmdError::save_failed(&io()),
            CmdError::release_page(),
            CmdError::protocol_mismatch(None, None),
            CmdError::coded("reportBusy", ""),
            CmdError::coded("reportCooldown", ""),
            CmdError::coded("reportExpired", ""),
            CmdError::coded("reportFileMissing", ""),
            CmdError::coded("reportOpenFolder", ""),
            CmdError::wrap("reportNoFolder", "", CmdError::new("x")),
            CmdError::wrap("reportSaveFailed", "", CmdError::new("x")),
            crate::display_name::NameError::Chars.into_cmd_error(),
            crate::display_name::NameError::Length.into_cmd_error(),
            closing_reason(Some(ClosingCode::Shutdown), String::new()),
            publish_closed(&CloseReason::Stopped),
            publish_closed(&CloseReason::Error { detail: "x".into() }),
            publish_closed(&CloseReason::Dead),
            FingerprintError.into(),
            IdError.into(),
        ];
        for code in [
            ErrorCode::BadRequest,
            ErrorCode::NotAllowed,
            ErrorCode::AlreadyPublishing,
            ErrorCode::NotFound,
            ErrorCode::PasswordRequired,
            ErrorCode::WrongPassword,
            ErrorCode::RateLimited,
            ErrorCode::ServerFull,
            ErrorCode::Internal,
            ErrorCode::ProtocolMismatch,
        ] {
            all.push(server_error(code, String::new(), None, None));
        }
        let net = [
            NetError::Io(io()),
            NetError::Tls("x".into()),
            NetError::TlsHandshake("x".into()),
            NetError::NoCertificate,
            NetError::FingerprintMismatch {
                expected: fp,
                actual: fp,
            },
            NetError::NoAddress,
            NetError::Resolve {
                host: "h".into(),
                source: io(),
            },
            NetError::Unresolved { addr: "a".into() },
            NetError::Connect {
                addr: "a".into(),
                source: io(),
            },
            NetError::Timeout { addr: "a".into() },
            NetError::WebSocket("x".into()),
            NetError::Attempt("x".into()),
            NetError::Closed,
            NetError::Rtc("x".into()),
            NetError::Upnp {
                stage: UpnpStage::Discover,
                detail: "x".into(),
            },
            NetError::Upnp {
                stage: UpnpStage::ExternalIp,
                detail: "x".into(),
            },
            NetError::Upnp {
                stage: UpnpStage::AddPort,
                detail: "x".into(),
            },
            NetError::Upnp {
                stage: UpnpStage::Renew,
                detail: "x".into(),
            },
        ];
        all.extend(net.into_iter().map(CmdError::from));
        let media = [
            MediaError::CaptureUnsupported,
            MediaError::SourceNotFound("x".into()),
            MediaError::InvalidSourceId("x".into()),
            MediaError::Capture("x".into()),
            MediaError::SourceClosed,
            MediaError::Graphics("x".into()),
            MediaError::DeviceLost("x".into()),
            MediaError::NoEncoder,
            MediaError::NoGpuConvert("x".into()),
            MediaError::GpuConvert("x".into()),
            MediaError::Encoder {
                encoder: "h264_nvenc".into(),
                message: "x".into(),
            },
            MediaError::Audio("x".into()),
            MediaError::AudioEncoder("x".into()),
            MediaError::DisplayAffinity("x".into()),
            MediaError::Thread("x".into()),
        ];
        all.extend(media.into_iter().map(CmdError::from));
        all.extend(
            [
                AddrError::Empty,
                AddrError::HasScheme,
                AddrError::InvalidPort("0".into()),
                AddrError::InvalidHost("a b".into()),
            ]
            .into_iter()
            .map(CmdError::from),
        );
        all.extend(
            [
                InviteError::NotInvite,
                InviteError::UnsupportedVersion(9),
                InviteError::Malformed,
                InviteError::TooLong,
                InviteError::NoAddress,
                InviteError::TooManyAddrs,
                InviteError::NameTooLong,
                InviteError::PasswordTooLong,
                InviteError::PasswordWithoutBroadcaster,
            ]
            .into_iter()
            .map(CmdError::from),
        );
        all.extend(
            [
                ServerListError::NotFound,
                ServerListError::EmptyName,
                ServerListError::NameTooLong,
                ServerListError::EmptyPassword,
                ServerListError::PasswordTooLong,
            ]
            .into_iter()
            .map(CmdError::from),
        );
        all
    }

    /// 문구 사전 영역(`backend:`) 아래 키.
    fn backend_keys(yml: &str) -> Vec<String> {
        let mut keys = Vec::new();
        let mut inside = false;
        for line in yml.lines() {
            if !line.starts_with(' ') && !line.starts_with('#') && !line.is_empty() {
                inside = line == "backend:";
                continue;
            }
            if inside
                && let Some(rest) = line.strip_prefix("  ")
                && !rest.starts_with(' ')
                && !rest.starts_with('#')
                && let Some((key, _)) = rest.split_once(':')
            {
                keys.push(key.to_owned());
            }
        }
        keys
    }

    #[test]
    fn every_code_has_a_sentence() {
        let ko = backend_keys(include_str!("../../src/lib/i18n/ko.yml"));
        let en = backend_keys(include_str!("../../src/lib/i18n/en.yml"));
        assert!(!ko.is_empty(), "ko.yml에 backend 영역이 없다");
        let mut missing = Vec::new();
        for e in every_coded_error() {
            let code = e.code().unwrap_or_else(|| panic!("코드 없음: {e:?}"));
            // 버전 불일치는 화면이 `errors.versionMismatch*`로 문장과 Tip을 고른다(`versionMismatchCopy`).
            if code == "protocolMismatch" {
                continue;
            }
            if !ko.iter().any(|k| k == code) || !en.iter().any(|k| k == code) {
                missing.push(code);
            }
            // 영어 대체 문구에 한국어가 없다.
            assert!(
                !e.message().chars().any(|c| ('가'..='힣').contains(&c)),
                "{e:?}"
            );
        }
        missing.dedup();
        assert!(
            missing.is_empty(),
            "ko.yml·en.yml의 backend 영역에 없는 코드: {missing:?}"
        );
    }
}
