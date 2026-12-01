//! 시그널링 프로토콜.
//!
//! 클라이언트와 서버는 TCP(기본 7884) 위의 TLS 위에서 WebSocket 텍스트 메시지로 JSON을 주고받는다.
//! TLS 인증서는 자체 서명이고, 클라이언트는 인증서 SHA-256 지문으로 서버를 확인한다
//! (초대 코드의 지문으로 고정하거나, 처음 접속할 때 기억한다).
//!
//! 흐름:
//! 1. 접속하면 클라이언트가 [`ClientMsg::Hello`]를 보내고, 서버가 [`ServerMsg::Welcome`]으로 답한다.
//! 2. 서버는 방송 목록이 바뀔 때마다 [`ServerMsg::Broadcasts`]를 모든 접속자에게 보낸다.
//! 3. 방송: [`ClientMsg::Publish`](SDP offer) → [`ServerMsg::Published`](SDP answer). 미디어는 UDP(WebRTC)로 간다.
//! 4. 시청: [`ClientMsg::Watch`](SDP offer) → [`ServerMsg::Watching`](SDP answer).
//! 5. 시청자 목록: 서버는 방송 목록이 바뀔 때마다(시청자 입장·퇴장 포함) 방송자에게만 [`ServerMsg::Viewers`]를 보낸다.
//!    방송 목록 항목([`BroadcastInfo::viewers`])에는 수만 있어 다른 접속자는 이름을 받지 않는다.
//! 6. 방송 목록 썸네일(D-076): 방송자가 [`ClientMsg::Thumbnail`]로 JPEG을 올린다(비밀번호 방송은 올리지 않는다).
//!    방송 목록 항목에는 그림 번호([`BroadcastInfo::thumbnail`])만 싣고, 그림은 시청자가 [`ClientMsg::GetThumbnail`]로
//!    요청해 [`ServerMsg::Thumbnail`]로 받는다.
//!
//! 버전: 서버는 [`ClientMsg::Hello`]의 `protocol`이 [`PROTOCOL_VERSION`]과 다르면 `ProtocolMismatch`로 끊는다.
//! 같은 `a.b` 안의 서버·앱은 `c`가 달라도 서로 붙어야 하므로, 호환되지 않는 변경과 [`PROTOCOL_VERSION`] 올리기는
//! `a.b`를 올릴 때만 한다(`AGENTS.md` 버전 호환성).
//! 단, 옛 앱과 새 서버(또는 새 앱과 옛 서버)가 서로 버전 불일치 오류를 읽을 수 있어야 하므로
//! [`ClientMsg::Hello`]와 [`ServerMsg::Error`]의 기본 모양(`type`, `protocol`, `appVersion` / `type`, `req`, `code`, `message`,
//! `serverVersion`, `serverProtocol`)은 앞으로 `a.b`가 바뀌어도 유지한다.

use std::net::IpAddr;

use serde::{Deserialize, Serialize};

use crate::id::InstallId;

/// 프로토콜 버전. 호환되지 않게 바뀌면 올린다(2: 코덱 H.264·AV1만, 썸네일, D-075·D-076. 3: simulcast 계층, D-098.
/// 4: simulcast 트랙 둘(상·하), D-102. 5: PublishLayers 없앰(트랙 하나, D-104), codec 필드 없앰(H.264만, D-103).
/// 6: `ViewerCount`를 시청자 목록 [`ServerMsg::Viewers`]로 바꿈).
///
/// 3에서 메시지 하나(`PublishLayers`)가 늘었고, 미디어도 바뀌었다: simulcast 방송자는 비디오를 rid가 다른 RTP 스트림으로
/// 보냈다. 4에서는 rid가 셋(`h`·`m`·`l`)에서 둘(`h`·`l`)로, `PublishLayers`의 값이 셋에서 둘로 바뀌었다. 5에서는
/// `PublishLayers`가 없어졌고, 방송자는 비디오를 rid 없는 트랙 하나로 보낸다(서버는 `a=simulcast` offer를 받지 않는다).
/// 같은 5에서 [`PublishInfo`]·[`BroadcastInfo`]의 `codec`도 없어졌다. 비디오는 늘 H.264다.
pub const PROTOCOL_VERSION: u32 = 6;

/// TLS SNI에 쓰는 이름. 인증서는 지문으로 확인하므로 이름 자체는 의미가 없다.
pub const TLS_SERVER_NAME: &str = "dongsi.invalid";

/// WebSocket 경로.
pub const WS_PATH: &str = "/dongsi";

/// 표시 이름 최대 길이(문자 수).
pub const MAX_DISPLAY_NAME_CHARS: usize = 32;

/// 방송 비밀번호 최대 길이(문자 수).
pub const MAX_PASSWORD_CHARS: usize = 128;

/// SDP 최대 길이(바이트).
pub const MAX_SDP_BYTES: usize = 64 * 1024;

/// 썸네일 JPEG 최대 크기(바이트, base64를 푼 값). 방송자는 48KB 안쪽으로 만든다.
pub const MAX_THUMBNAIL_BYTES: usize = 64 * 1024;

/// 클라이언트 → 서버.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ClientMsg {
    /// 접속 직후 한 번 보낸다.
    ///
    /// 옛 앱과 새 서버가 서로 `ProtocolMismatch`를 주고받을 수 있어야 하므로,
    /// `Hello`의 기본 모양(`type`, `protocol`, `appVersion` 등)은 앞으로 `a.b`가 바뀌어도 유지한다.
    Hello {
        protocol: u32,
        app_version: String,
        install_id: InstallId,
        display_name: String,
        /// 클라이언트가 접속에 쓴 서버 IP(클라이언트 쪽에서 본 TCP 상대 주소).
        /// 서버는 이 주소를 WebRTC 후보로 알려 준다(NAT·포트포워딩 대응).
        connected_ip: Option<IpAddr>,
        /// 내장 서버에서 호스트임을 증명하는 토큰. 호스트 앱만 안다.
        host_token: Option<String>,
    },
    /// 방송 시작. `offer`는 송출 클라이언트의 SDP offer.
    Publish {
        req: u32,
        offer: String,
        info: PublishInfo,
        password: Option<String>,
    },
    /// 방송 중 화질 정보가 바뀌었음을 알린다(목록 표시용).
    UpdatePublish {
        info: PublishInfo,
    },
    /// 방송 종료.
    Unpublish,
    /// 시청 시작. `offer`는 시청자 WebView2의 SDP offer(수신 전용).
    Watch {
        req: u32,
        broadcaster: InstallId,
        password: Option<String>,
        offer: String,
    },
    /// 시청 종료.
    StopWatch {
        session: u64,
    },
    /// 송출 클라이언트가 서버에 키프레임을 요청하는 경우는 없지만, 시청자 앱은 화면을 다시 그리고
    /// 싶을 때 이 메시지로 방송자에게 키프레임을 요청할 수 있다.
    RequestKeyframe {
        session: u64,
    },
    Ping {
        nonce: u64,
    },
    /// (방송자) 방송 목록 썸네일을 올린다(D-076). `jpeg`는 [`encode_thumbnail`]로 싼 JPEG.
    /// 비밀번호 방송은 보내지 않는다(서버도 받지 않는다).
    Thumbnail {
        jpeg: String,
    },
    /// 방송 목록 항목의 썸네일을 요청한다. 답은 [`ServerMsg::Thumbnail`] 또는 `Error`(`NotFound`, `RateLimited`).
    /// 목록 항목에 `thumbnail` 번호가 있을 때만 보낸다.
    GetThumbnail {
        req: u32,
        broadcaster: InstallId,
    },
}

/// 서버 → 클라이언트.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ServerMsg {
    Welcome {
        protocol: u32,
        server_name: String,
        server_version: String,
        /// 이 접속자가 방송할 수 있는지. 내장 서버에서는 호스트만 true.
        can_publish: bool,
        /// 내장 서버(호스트만 방송, 방송이 끝나면 닫힘)인지.
        host_only: bool,
        broadcasts: Vec<BroadcastInfo>,
    },
    /// 방송 목록 전체. 목록이 바뀔 때마다 보낸다.
    Broadcasts {
        broadcasts: Vec<BroadcastInfo>,
    },
    Published {
        req: u32,
        answer: String,
    },
    Watching {
        req: u32,
        session: u64,
        answer: String,
    },
    /// 보고 있던 방송이 끝났다.
    BroadcastEnded {
        broadcaster: InstallId,
    },
    /// (방송자에게) 지금 시청자 목록. 들어온 순서이고, 시청 세션 하나가 항목 하나라 길이가 시청자 수다.
    Viewers {
        viewers: Vec<ViewerInfo>,
    },
    /// 오류 응답.
    ///
    /// 옛 앱과 새 서버가 서로 `ProtocolMismatch`를 읽을 수 있어야 하므로,
    /// `Error`의 기본 모양(`type`, `req`, `code`, `message`, `serverVersion`, `serverProtocol`)은
    /// 앞으로 `a.b`가 바뀌어도 유지한다.
    Error {
        req: Option<u32>,
        code: ErrorCode,
        message: String,
        /// 서버 앱 버전(`ErrorCode::ProtocolMismatch`일 때만 채운다). 없으면 0.1.x 같은 옛 서버.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        server_version: Option<String>,
        /// 서버의 [`PROTOCOL_VERSION`](`ErrorCode::ProtocolMismatch`일 때만 채운다). 없으면 0.1.x 같은 옛 서버.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        server_protocol: Option<u32>,
    },
    Pong {
        nonce: u64,
    },
    /// 서버가 곧 닫힌다(내장 서버의 방송 종료 등).
    Closing {
        /// 사람이 읽는 이유(영어). 클라이언트는 `code`로 자기 언어 문장을 만들고, 이 문구는 옛 클라이언트와
        /// 모르는 `code`의 대체 문구로 쓴다.
        reason: String,
        /// 닫히는 까닭(0.2.x 패치에서 더함). 없으면 옛 서버다(`reason`만 쓴다).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        code: Option<ClosingCode>,
    },
    /// [`ClientMsg::GetThumbnail`]의 답. `id`는 목록 항목의 `thumbnail`과 같은 번호, `jpeg`는
    /// [`encode_thumbnail`]로 싼 JPEG.
    Thumbnail {
        req: u32,
        broadcaster: InstallId,
        id: u64,
        jpeg: String,
    },
}

/// 방송자에게 알리는 시청자 한 명.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ViewerInfo {
    /// 서버가 시청 세션마다 붙인 번호. 늦게 들어올수록 크다. 설치 ID는 알리지 않는다.
    pub id: u64,
    /// [`ClientMsg::Hello`]의 표시 이름([`sanitize_display_name`]을 거친 값). 겹칠 수 있다.
    pub name: String,
}

/// 방송자가 알리는 스트림 정보.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublishInfo {
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub has_audio: bool,
    /// 캡처가 멈췄다(방송 중인 창이 최소화돼 새 프레임이 오지 않는다). 시청 화면이 멈춘 영상 위에 문구를 겹친다.
    /// 0.2.x 패치에서 더했다: 없으면 `false`이고 `false`면 싣지 않는다(옛 서버는 모르는 필드라 버린다).
    #[serde(default, skip_serializing_if = "is_false")]
    pub capture_paused: bool,
}

/// `false`인 선택 값을 JSON에서 뺀다(`skip_serializing_if`).
fn is_false(v: &bool) -> bool {
    !*v
}

/// 방송 목록 항목.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BroadcastInfo {
    pub broadcaster: InstallId,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub has_audio: bool,
    pub locked: bool,
    pub viewers: u32,
    /// 방송 시작 시각(유닉스 초).
    pub started_at: u64,
    /// 썸네일 번호(D-076). 방송자가 새 그림을 올릴 때마다 바뀐다(서버 안에서 겹치지 않음).
    /// 그림이 없거나 비밀번호 방송이면 없다.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thumbnail: Option<u64>,
    /// 방송자가 알린 캡처 멈춤([`PublishInfo::capture_paused`]). 없으면 `false`(옛 서버·옛 방송자)이고 `false`면 싣지 않는다.
    #[serde(default, skip_serializing_if = "is_false")]
    pub capture_paused: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ErrorCode {
    BadRequest,
    ProtocolMismatch,
    /// 방송 권한이 없다(내장 서버에서 호스트가 아님).
    NotAllowed,
    AlreadyPublishing,
    NotFound,
    PasswordRequired,
    WrongPassword,
    RateLimited,
    ServerFull,
    Internal,
}

impl ErrorCode {
    /// [`ServerMsg::Error`]의 `message`에 싣는 기본 문구(영어). 클라이언트는 `code`로 자기 언어 문장을 만들고,
    /// 이 문구는 옛 클라이언트와 모르는 코드의 대체 문구로 쓴다.
    pub fn default_message(self) -> &'static str {
        match self {
            ErrorCode::BadRequest => "Bad request",
            ErrorCode::ProtocolMismatch => "App version does not match the server. Update the app",
            ErrorCode::NotAllowed => "Broadcasting is not allowed on this server",
            ErrorCode::AlreadyPublishing => "Already broadcasting on this server",
            ErrorCode::NotFound => "Broadcast not found. It may have ended",
            ErrorCode::PasswordRequired => "This broadcast requires a password",
            ErrorCode::WrongPassword => "Wrong password",
            ErrorCode::RateLimited => "Too many attempts. Try again later",
            ErrorCode::ServerFull => "Server is full",
            ErrorCode::Internal => "Internal server error",
        }
    }
}

/// [`ServerMsg::Closing`]의 까닭. 클라이언트가 이 값으로 자기 언어 문장을 만든다.
///
/// 이 빌드가 모르는 값(더 새 서버가 더한 값)은 [`ClosingCode::Unknown`]으로 읽히므로, 클라이언트는 그때
/// `reason`을 대신 보인다. 그래서 새 값은 같은 `a.b` 안에서도 더할 수 있다.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ClosingCode {
    /// 서버가 종료한다(전용 서버 종료, 방송이 끝나 닫히는 내장 서버).
    Shutdown,
    /// 이 빌드가 모르는 값. 서버는 보내지 않는다.
    #[serde(other)]
    Unknown,
}

impl ClosingCode {
    /// [`ServerMsg::Closing`]의 `reason`에 싣는 기본 문구(영어).
    pub fn default_reason(self) -> &'static str {
        match self {
            ClosingCode::Shutdown => "Server closed",
            ClosingCode::Unknown => "Server is closing",
        }
    }
}

/// 썸네일 JPEG을 메시지에 싣는 문자열(base64 표준, 패딩 있음)로 바꾼다. 화면은 그대로
/// `data:image/jpeg;base64,` 뒤에 붙여 쓴다.
pub fn encode_thumbnail(jpeg: &[u8]) -> String {
    use base64::Engine as _;
    base64::engine::general_purpose::STANDARD.encode(jpeg)
}

/// 메시지의 썸네일을 푼다. base64가 틀리거나, 비었거나, [`MAX_THUMBNAIL_BYTES`]를 넘거나,
/// JPEG(SOI 표시 `FF D8 FF`)이 아니면 `None`.
pub fn decode_thumbnail(text: &str) -> Option<Vec<u8>> {
    use base64::Engine as _;
    // 풀기 전에 길이로 먼저 거른다(base64는 3바이트를 4글자로 싼다).
    if text.len() > MAX_THUMBNAIL_BYTES.div_ceil(3) * 4 {
        return None;
    }
    let jpeg = base64::engine::general_purpose::STANDARD
        .decode(text)
        .ok()?;
    (jpeg.len() <= MAX_THUMBNAIL_BYTES && jpeg.starts_with(&[0xFF, 0xD8, 0xFF])).then_some(jpeg)
}

/// 표시 이름을 정리한다: 제어 문자를 지우고, 앞뒤 공백을 지우고, 최대 길이로 자른다.
/// 비어 있으면 `None`.
pub fn sanitize_display_name(name: &str) -> Option<String> {
    let cleaned: String = name
        .chars()
        .filter(|c| !c.is_control())
        .collect::<String>()
        .trim()
        .chars()
        .take(MAX_DISPLAY_NAME_CHARS)
        .collect();
    let cleaned = cleaned.trim().to_string();
    (!cleaned.is_empty()).then_some(cleaned)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn client_msg_json_shape() {
        let msg = ClientMsg::Watch {
            req: 3,
            broadcaster: InstallId::from_bytes([1; 16]),
            password: None,
            offer: "v=0".into(),
        };
        let json = serde_json::to_value(&msg).unwrap();
        assert_eq!(json["type"], "watch");
        assert_eq!(json["broadcaster"], "AQEBAQEBAQEBAQEBAQEBAQ");
        assert_eq!(json["offer"], "v=0");
        let back: ClientMsg = serde_json::from_value(json).unwrap();
        assert_eq!(back, msg);

        let hello = ClientMsg::Hello {
            protocol: PROTOCOL_VERSION,
            app_version: "0.1.0".into(),
            install_id: InstallId::from_bytes([2; 16]),
            display_name: "a".into(),
            connected_ip: Some("192.168.0.2".parse().unwrap()),
            host_token: None,
        };
        let json = serde_json::to_value(&hello).unwrap();
        assert_eq!(json["type"], "hello");
        assert_eq!(json["connectedIp"], "192.168.0.2");
        assert_eq!(json["appVersion"], "0.1.0");
    }

    #[test]
    fn server_msg_json_shape() {
        let msg = ServerMsg::Error {
            req: Some(1),
            code: ErrorCode::WrongPassword,
            message: "x".into(),
            server_version: None,
            server_protocol: None,
        };
        let json = serde_json::to_value(&msg).unwrap();
        assert_eq!(json["type"], "error");
        assert_eq!(json["code"], "wrongPassword");
        assert!(json.get("serverVersion").is_none());
        assert!(json.get("serverProtocol").is_none());
        let msg = ServerMsg::Watching {
            req: 1,
            session: 9,
            answer: "v=0".into(),
        };
        let json = serde_json::to_string(&msg).unwrap();
        assert!(json.contains("\"type\":\"watching\""));
        let back: ServerMsg = serde_json::from_str(&json).unwrap();
        assert_eq!(back, msg);
    }

    #[test]
    fn protocol_mismatch_error_json_shape_and_legacy_compat() {
        // 새 서버의 ProtocolMismatch 오류: serverVersion·serverProtocol을 camelCase로 싣는다.
        let msg = ServerMsg::Error {
            req: None,
            code: ErrorCode::ProtocolMismatch,
            message: ErrorCode::ProtocolMismatch.default_message().into(),
            server_version: Some("0.3.0".into()),
            server_protocol: Some(7),
        };
        let json = serde_json::to_value(&msg).unwrap();
        assert_eq!(json["type"], "error");
        assert_eq!(json["code"], "protocolMismatch");
        assert_eq!(json["serverVersion"], "0.3.0");
        assert_eq!(json["serverProtocol"], 7);
        assert_eq!(serde_json::from_value::<ServerMsg>(json).unwrap(), msg);

        // 옛 서버(0.1.x)가 보내는 새 필드 없는 JSON도 그대로 읽힌다.
        let legacy = r#"{"type":"error","req":null,"code":"protocolMismatch","message":"앱 버전이 서버와 맞지 않습니다"}"#;
        let parsed: ServerMsg = serde_json::from_str(legacy).unwrap();
        assert_eq!(
            parsed,
            ServerMsg::Error {
                req: None,
                code: ErrorCode::ProtocolMismatch,
                message: "앱 버전이 서버와 맞지 않습니다".into(),
                server_version: None,
                server_protocol: None,
            }
        );
    }

    #[test]
    fn default_messages_are_english() {
        let codes = [
            ErrorCode::BadRequest,
            ErrorCode::ProtocolMismatch,
            ErrorCode::NotAllowed,
            ErrorCode::AlreadyPublishing,
            ErrorCode::NotFound,
            ErrorCode::PasswordRequired,
            ErrorCode::WrongPassword,
            ErrorCode::RateLimited,
            ErrorCode::ServerFull,
            ErrorCode::Internal,
        ];
        for code in codes {
            let m = code.default_message();
            assert!(!m.is_empty() && m.is_ascii(), "{code:?}: {m}");
        }
        for code in [ClosingCode::Shutdown, ClosingCode::Unknown] {
            let r = code.default_reason();
            assert!(!r.is_empty() && r.is_ascii(), "{code:?}: {r}");
        }
    }

    /// 0.2.0의 `ServerMsg` 모양(`Closing`에 `code` 없음). 새 서버가 보내는 JSON을 옛 앱이 읽는지 본다.
    #[derive(Debug, PartialEq, Deserialize)]
    #[serde(
        tag = "type",
        rename_all = "camelCase",
        rename_all_fields = "camelCase"
    )]
    enum ServerMsgV0_2_0 {
        Error {
            req: Option<u32>,
            code: ErrorCode,
            message: String,
            #[serde(default)]
            server_version: Option<String>,
            #[serde(default)]
            server_protocol: Option<u32>,
        },
        Closing {
            reason: String,
        },
    }

    #[test]
    fn closing_json_shape_and_v0_2_0_compat() {
        // 새 서버: 영어 reason과 code를 함께 싣는다.
        let msg = ServerMsg::Closing {
            reason: ClosingCode::Shutdown.default_reason().into(),
            code: Some(ClosingCode::Shutdown),
        };
        let json = serde_json::to_value(&msg).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "type": "closing", "reason": "Server closed", "code": "shutdown" })
        );
        assert_eq!(
            serde_json::from_value::<ServerMsg>(json.clone()).unwrap(),
            msg
        );
        // 0.2.0 앱은 모르는 code를 무시하고 reason을 읽는다.
        assert_eq!(
            serde_json::from_value::<ServerMsgV0_2_0>(json).unwrap(),
            ServerMsgV0_2_0::Closing {
                reason: "Server closed".into()
            }
        );

        // 0.2.0 서버: code 없는 JSON(한국어 reason)도 새 타입으로 읽힌다.
        let legacy = r#"{"type":"closing","reason":"서버가 닫혔습니다"}"#;
        assert_eq!(
            serde_json::from_str::<ServerMsg>(legacy).unwrap(),
            ServerMsg::Closing {
                reason: "서버가 닫혔습니다".into(),
                code: None,
            }
        );
        // code가 없으면 JSON에서도 뺀다.
        let none = ServerMsg::Closing {
            reason: "x".into(),
            code: None,
        };
        assert!(serde_json::to_value(&none).unwrap().get("code").is_none());

        // 더 새 서버가 더한 code는 Unknown으로 읽혀 메시지를 버리지 않는다.
        let newer = r#"{"type":"closing","reason":"Restarting","code":"restart"}"#;
        assert_eq!(
            serde_json::from_str::<ServerMsg>(newer).unwrap(),
            ServerMsg::Closing {
                reason: "Restarting".into(),
                code: Some(ClosingCode::Unknown),
            }
        );
    }

    #[test]
    fn error_json_from_new_server_reads_as_v0_2_0() {
        for (code, server_version, server_protocol) in [
            (ErrorCode::WrongPassword, None, None),
            (
                ErrorCode::ProtocolMismatch,
                Some("0.2.1".to_string()),
                Some(6),
            ),
        ] {
            let msg = ServerMsg::Error {
                req: Some(2),
                code,
                message: code.default_message().into(),
                server_version: server_version.clone(),
                server_protocol,
            };
            let text = serde_json::to_string(&msg).unwrap();
            assert_eq!(
                serde_json::from_str::<ServerMsgV0_2_0>(&text).unwrap(),
                ServerMsgV0_2_0::Error {
                    req: Some(2),
                    code,
                    message: code.default_message().into(),
                    server_version,
                    server_protocol,
                }
            );
        }
        // 0.2.0 서버의 한국어 message도 새 타입으로 그대로 읽힌다.
        let legacy =
            r#"{"type":"error","req":3,"code":"serverFull","message":"서버가 가득 찼습니다"}"#;
        assert_eq!(
            serde_json::from_str::<ServerMsg>(legacy).unwrap(),
            ServerMsg::Error {
                req: Some(3),
                code: ErrorCode::ServerFull,
                message: "서버가 가득 찼습니다".into(),
                server_version: None,
                server_protocol: None,
            }
        );
    }

    #[test]
    fn display_name_sanitizing() {
        assert_eq!(sanitize_display_name("  철수 \n").as_deref(), Some("철수"));
        assert_eq!(sanitize_display_name("\u{7}\u{1b}"), None);
        assert_eq!(sanitize_display_name("   "), None);
        let long = "가".repeat(40);
        assert_eq!(sanitize_display_name(&long).unwrap().chars().count(), 32);
    }

    #[test]
    fn viewers_msg_json_shape() {
        let msg = ServerMsg::Viewers {
            viewers: vec![
                ViewerInfo {
                    id: 4,
                    name: "철수".into(),
                },
                ViewerInfo {
                    id: 9,
                    name: "철수".into(),
                },
            ],
        };
        let json = serde_json::to_value(&msg).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "type": "viewers",
                "viewers": [{ "id": 4, "name": "철수" }, { "id": 9, "name": "철수" }]
            })
        );
        assert_eq!(serde_json::from_value::<ServerMsg>(json).unwrap(), msg);
    }

    fn sample_info(thumbnail: Option<u64>) -> BroadcastInfo {
        BroadcastInfo {
            broadcaster: InstallId::from_bytes([3; 16]),
            name: "철수".into(),
            width: 1920,
            height: 1080,
            fps: 60,
            has_audio: true,
            locked: false,
            viewers: 2,
            started_at: 1_700_000_000,
            thumbnail,
            capture_paused: false,
        }
    }

    /// 0.2.1까지의 `PublishInfo` 모양(`capturePaused` 없음). 새 방송자가 보내는 JSON을 옛 서버가 읽는지 본다.
    #[derive(Debug, PartialEq, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct PublishInfoV0_2_1 {
        width: u32,
        height: u32,
        fps: u32,
        has_audio: bool,
    }

    /// 0.2.1까지의 `BroadcastInfo` 모양(`capturePaused` 없음). 새 서버가 보내는 목록을 옛 앱이 읽는지 본다.
    #[derive(Debug, PartialEq, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct BroadcastInfoV0_2_1 {
        broadcaster: InstallId,
        name: String,
        width: u32,
        height: u32,
        fps: u32,
        has_audio: bool,
        locked: bool,
        viewers: u32,
        started_at: u64,
        #[serde(default)]
        thumbnail: Option<u64>,
    }

    #[test]
    fn capture_paused_json_shape_and_v0_2_1_compat() {
        let live = PublishInfo {
            width: 1920,
            height: 1080,
            fps: 60,
            has_audio: true,
            capture_paused: false,
        };
        let paused = PublishInfo {
            capture_paused: true,
            ..live
        };
        // false면 싣지 않는다: 0.2.1의 JSON과 글자까지 같다.
        let live_json = serde_json::to_string(&ClientMsg::UpdatePublish { info: live }).unwrap();
        assert_eq!(
            live_json,
            r#"{"type":"updatePublish","info":{"width":1920,"height":1080,"fps":60,"hasAudio":true}}"#
        );
        // true면 camelCase로 싣는다.
        let paused_json = serde_json::to_value(ClientMsg::UpdatePublish { info: paused }).unwrap();
        assert_eq!(
            paused_json,
            serde_json::json!({
                "type": "updatePublish",
                "info": { "width": 1920, "height": 1080, "fps": 60, "hasAudio": true, "capturePaused": true }
            })
        );
        assert_eq!(
            serde_json::from_value::<ClientMsg>(paused_json.clone()).unwrap(),
            ClientMsg::UpdatePublish { info: paused }
        );
        // 옛 방송자(필드 없음)의 JSON은 false로 읽힌다.
        assert_eq!(
            serde_json::from_str::<ClientMsg>(&live_json).unwrap(),
            ClientMsg::UpdatePublish { info: live }
        );
        // 옛 서버는 모르는 필드를 버리고 나머지를 읽는다.
        assert_eq!(
            serde_json::from_value::<PublishInfoV0_2_1>(paused_json["info"].clone()).unwrap(),
            PublishInfoV0_2_1 {
                width: 1920,
                height: 1080,
                fps: 60,
                has_audio: true,
            }
        );

        // 방송 목록 항목도 같다.
        let item = sample_info(Some(9));
        let json = serde_json::to_value(&item).unwrap();
        assert!(json.get("capturePaused").is_none());
        let paused_item = BroadcastInfo {
            capture_paused: true,
            ..item.clone()
        };
        let paused_json = serde_json::to_value(&paused_item).unwrap();
        assert_eq!(paused_json["capturePaused"], true);
        assert_eq!(
            serde_json::from_value::<BroadcastInfo>(paused_json.clone()).unwrap(),
            paused_item
        );
        // 옛 서버의 목록(필드 없음)은 false로 읽힌다.
        assert_eq!(serde_json::from_value::<BroadcastInfo>(json).unwrap(), item);
        // 옛 앱은 새 서버의 목록에서 모르는 필드를 버린다.
        let old: BroadcastInfoV0_2_1 = serde_json::from_value(paused_json).unwrap();
        assert_eq!((old.name.as_str(), old.thumbnail), ("철수", Some(9)));
        let list = ServerMsg::Broadcasts {
            broadcasts: vec![paused_item],
        };
        let text = serde_json::to_string(&list).unwrap();
        assert!(text.contains(r#""capturePaused":true"#));
        assert_eq!(serde_json::from_str::<ServerMsg>(&text).unwrap(), list);
    }

    #[test]
    fn thumbnail_msgs_json_shape() {
        let up = ClientMsg::Thumbnail {
            jpeg: encode_thumbnail(&[0xFF, 0xD8, 0xFF, 0xE0]),
        };
        let json = serde_json::to_value(&up).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "type": "thumbnail", "jpeg": "/9j/4A==" })
        );
        assert_eq!(serde_json::from_value::<ClientMsg>(json).unwrap(), up);

        let get = ClientMsg::GetThumbnail {
            req: 4,
            broadcaster: InstallId::from_bytes([1; 16]),
        };
        let json = serde_json::to_value(&get).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "type": "getThumbnail", "req": 4, "broadcaster": "AQEBAQEBAQEBAQEBAQEBAQ" })
        );
        assert_eq!(serde_json::from_value::<ClientMsg>(json).unwrap(), get);

        let got = ServerMsg::Thumbnail {
            req: 4,
            broadcaster: InstallId::from_bytes([1; 16]),
            id: 77,
            jpeg: "/9j/4A==".into(),
        };
        let json = serde_json::to_value(&got).unwrap();
        assert_eq!(json["type"], "thumbnail");
        assert_eq!(json["id"], 77);
        assert_eq!(serde_json::from_value::<ServerMsg>(json).unwrap(), got);
    }

    #[test]
    fn thumbnail_number_is_left_out_when_absent() {
        let json = serde_json::to_value(sample_info(None)).unwrap();
        assert!(json.get("thumbnail").is_none());
        assert_eq!(
            serde_json::from_value::<BroadcastInfo>(json).unwrap(),
            sample_info(None)
        );
        let json = serde_json::to_value(sample_info(Some(9))).unwrap();
        assert_eq!(json["thumbnail"], 9);
    }

    #[test]
    fn thumbnail_decoding_checks_size_and_jpeg_marker() {
        let jpeg = [&[0xFF, 0xD8, 0xFF][..], &[7u8; 100]].concat();
        assert_eq!(decode_thumbnail(&encode_thumbnail(&jpeg)), Some(jpeg));
        // 상한 바로 안쪽은 되고, 한 바이트라도 넘으면 안 된다.
        let mut big = vec![0u8; MAX_THUMBNAIL_BYTES];
        big[..3].copy_from_slice(&[0xFF, 0xD8, 0xFF]);
        assert!(decode_thumbnail(&encode_thumbnail(&big)).is_some());
        big.push(0);
        assert_eq!(decode_thumbnail(&encode_thumbnail(&big)), None);
        // JPEG이 아님, 빈 값, base64가 아님
        assert_eq!(decode_thumbnail(&encode_thumbnail(b"\x89PNG\r\n")), None);
        assert_eq!(decode_thumbnail(""), None);
        assert_eq!(decode_thumbnail("이건 base64가 아님"), None);
    }
}
