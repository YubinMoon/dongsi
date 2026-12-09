//! 화면(WebView)으로 돌려주는 오류.
//!
//! `{ "message": "...", "code"?: "...", "detail"?: {...} }` 형태로 직렬화된다(`src/lib/types.ts`의 `CmdError`).
//! 데스크톱 앱(`apps/desktop/src-tauri/src/error.rs`)과 같은 모양과 코드 이름을 쓴다.
//! - `code`: 화면이 문장을 고르는 코드. 화면은 문구 사전(`src/lib/i18n/ko.yml`)의 `backend.<code>`에 `detail` 값을 넣는다.
//! - `detail`: 문장에 넣는 값(주소·버전)과 화면이 따로 쓰는 정보(지문 등).
//! - `message`: 화면이 모르는 코드일 때 보이는 영어 대체 문구이고 로그에도 남는다.

use std::io;

use dongsi_core::proto::{ClosingCode, ErrorCode, PROTOCOL_VERSION};
use dongsi_core::{AddrError, Fingerprint, FingerprintError, InviteError, ServerListError};
use dongsi_net::NetError;
use serde::Serialize;
use serde_json::{Value, json};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CmdError {
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    code: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    detail: Option<Value>,
}

pub type CmdResult<T> = Result<T, CmdError>;

/// 지문을 화면에 보이는 모양: `id`(저장·전달용 base64url), `full`(전체 `AB:CD:…`), `short`(앞 8바이트).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FingerprintView(pub Fingerprint);

impl Serialize for FingerprintView {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        json!({
            "id": self.0.to_base64url(),
            "full": self.0.to_hex_colon(),
            "short": self.0.short(),
        })
        .serialize(s)
    }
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

    pub fn coded(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            code: Some(code),
            detail: None,
        }
    }

    pub fn with_detail(code: &'static str, message: impl Into<String>, detail: Value) -> Self {
        Self {
            message: message.into(),
            code: Some(code),
            detail: Some(detail),
        }
    }

    #[cfg(test)]
    pub fn code(&self) -> Option<&'static str> {
        self.code
    }

    #[cfg(test)]
    pub fn detail(&self) -> Option<&Value> {
        self.detail.as_ref()
    }

    pub fn connection_lost() -> Self {
        Self::coded("connectionLost", "Lost the connection to the server")
    }

    pub fn no_response() -> Self {
        Self::coded("noResponse", "The server did not respond")
    }

    pub fn server_hung_up() -> Self {
        Self::coded("serverHungUp", "The server closed the connection")
    }

    pub fn bad_response() -> Self {
        Self::coded("badResponse", "Unexpected response from the server")
    }

    pub fn server_not_found() -> Self {
        Self::coded("serverNotFound", "Server not found")
    }

    pub fn broadcaster_not_found() -> Self {
        Self::coded("broadcasterNotFound", "Broadcaster not found")
    }

    pub fn password_changed() -> Self {
        Self::coded(
            "passwordChanged",
            "The broadcast password has changed. Enter it again",
        )
    }

    pub fn sdp_too_long() -> Self {
        Self::coded("sdpTooLong", "The SDP offer is too long")
    }

    pub fn save_failed(e: &io::Error) -> Self {
        Self::with_detail(
            "saveFailed",
            format!("Could not save the app state: {e}"),
            json!({ "error": e.to_string() }),
        )
    }

    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub fn unsupported() -> Self {
        Self::coded("unsupported", "Not supported on this device")
    }

    pub fn protocol_mismatch(server_version: Option<String>, server_protocol: Option<u32>) -> Self {
        Self::with_detail(
            "protocolMismatch",
            "App version does not match the server",
            json!({
                "serverVersion": server_version,
                "serverProtocol": server_protocol,
                "appVersion": env!("CARGO_PKG_VERSION"),
                "appProtocol": PROTOCOL_VERSION,
            }),
        )
    }

    pub fn fingerprint_mismatch(expected: Fingerprint, actual: Fingerprint) -> Self {
        Self::with_detail(
            "fingerprintMismatch",
            format!(
                "The server certificate fingerprint differs from the saved one (saved {}…, received {}…)",
                expected.short(),
                actual.short()
            ),
            json!({
                "stored": FingerprintView(expected),
                "actual": FingerprintView(actual),
            }),
        )
    }
}

impl std::fmt::Display for CmdError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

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
            NetError::FingerprintMismatch { expected, actual } => {
                CmdError::fingerprint_mismatch(*expected, *actual)
            }
            NetError::Resolve { host, source } => with(
                "resolveFailed",
                json!({ "host": host, "error": source.to_string() }),
            ),
            NetError::Unresolved { addr } => with("unresolved", json!({ "addr": addr })),
            NetError::Connect { addr, source } => with(
                "connectFailed",
                json!({ "addr": addr, "error": source.to_string() }),
            ),
            NetError::Timeout { addr } => with("connectTimeout", json!({ "addr": addr })),
            NetError::TlsHandshake(d) => with("tlsHandshake", json!({ "error": d })),
            NetError::WebSocket(d) => with("websocketFailed", json!({ "error": d })),
            NetError::NoAddress => CmdError::coded("noAddress", message),
            NetError::Closed => CmdError::connection_lost(),
            _ => CmdError::new(message),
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
        let message = e.to_string();
        match e {
            InviteError::NotInvite => Self::coded("inviteNotInvite", message),
            InviteError::UnsupportedVersion(version) => {
                Self::with_detail("inviteVersion", message, json!({ "version": version }))
            }
            // 나머지는 모두 "코드가 손상됨"으로 본다(화면 06은 손상과 아님 둘만 가른다).
            _ => Self::coded("inviteMalformed", message),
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
            ServerListError::PasswordTooLong => Self::coded("passwordTooLong", message),
        }
    }
}

impl From<FingerprintError> for CmdError {
    fn from(e: FingerprintError) -> Self {
        Self::coded("fingerprintInvalid", e.to_string())
    }
}

impl From<tauri::Error> for CmdError {
    fn from(e: tauri::Error) -> Self {
        Self::new(e.to_string())
    }
}

impl From<io::Error> for CmdError {
    fn from(e: io::Error) -> Self {
        Self::new(e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shape_matches_desktop() {
        let e = CmdError::coded("notFound", "x");
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            json!({ "message": "x", "code": "notFound" })
        );
        let plain = CmdError::new("os");
        assert_eq!(
            serde_json::to_value(&plain).unwrap(),
            json!({ "message": "os" })
        );
    }

    #[test]
    fn fingerprint_mismatch_carries_both_fingerprints() {
        let stored = Fingerprint::from_bytes([0x3A; 32]);
        let actual = Fingerprint::from_bytes([0xB7; 32]);
        let e = CmdError::from(NetError::FingerprintMismatch {
            expected: stored,
            actual,
        });
        assert_eq!(e.code(), Some("fingerprintMismatch"));
        let d = e.detail().unwrap();
        assert_eq!(d["stored"]["short"], "3A:3A:3A:3A:3A:3A:3A:3A");
        assert_eq!(d["actual"]["short"], "B7:B7:B7:B7:B7:B7:B7:B7");
        assert_eq!(d["actual"]["full"].as_str().unwrap().len(), 32 * 3 - 1);
    }

    #[test]
    fn server_codes_and_protocol_mismatch() {
        let e = server_error(
            ErrorCode::WrongPassword,
            "Wrong password".into(),
            None,
            None,
        );
        assert_eq!(e.code(), Some("wrongPassword"));
        let e = server_error(
            ErrorCode::ProtocolMismatch,
            "m".into(),
            Some("0.3.0".into()),
            Some(7),
        );
        assert_eq!(e.code(), Some("protocolMismatch"));
        assert_eq!(e.detail().unwrap()["serverVersion"], "0.3.0");
        assert_eq!(e.detail().unwrap()["appProtocol"], PROTOCOL_VERSION);
    }

    #[test]
    fn invite_errors_are_not_invite_or_damaged() {
        assert_eq!(
            CmdError::from(InviteError::NotInvite).code(),
            Some("inviteNotInvite")
        );
        assert_eq!(
            CmdError::from(InviteError::Malformed).code(),
            Some("inviteMalformed")
        );
        assert_eq!(
            CmdError::from(InviteError::NoAddress).code(),
            Some("inviteMalformed")
        );
        assert_eq!(
            CmdError::from(InviteError::UnsupportedVersion(2)).code(),
            Some("inviteVersion")
        );
    }

    #[test]
    fn closing_with_known_code_is_coded() {
        assert_eq!(
            closing_reason(Some(ClosingCode::Shutdown), "Server closed".into()).code(),
            Some("serverClosed")
        );
        assert_eq!(closing_reason(None, "bye".into()).code(), None);
    }
}
