//! dongsi 네트워크 계층.
//!
//! - [`tls`]: 서버 TLS 신원(자체 서명), 지문으로 확인하는 클라이언트 설정
//! - [`signal`]: 시그널링 클라이언트(TLS 위 WebSocket)
//! - [`publish`]: WebRTC 송출 클라이언트(str0m)
//! - [`rate`]: 송출 비트레이트 자동 조절(대역폭 추정, D-081)
//! - [`discovery`]: 로컬 방송 감지(LAN 브로드캐스트, Tailscale 피어)
//! - [`upnp`]: UPnP 포트 매핑
//! - [`ifaces`]: 네트워크 인터페이스 목록

pub mod discovery;
pub mod ifaces;
pub mod publish;
pub mod rate;
pub mod signal;
pub mod tls;
pub mod upnp;

pub use publish::tune_socket as tune_udp_socket;

use dongsi_core::Fingerprint;

/// 네트워크 오류. 서버와 같이 쓰므로 `Display`는 영어(로그용)이고, 앱은 종류와 값으로 화면 문장을 만든다
/// (`apps/desktop/src-tauri/src/error.rs`).
#[derive(Debug, thiserror::Error)]
pub enum NetError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    /// TLS 설정·인증서 오류(기술적 세부).
    #[error("TLS error: {0}")]
    Tls(String),
    /// TLS 연결(핸드셰이크)이 실패했다.
    #[error("TLS handshake failed: {0}")]
    TlsHandshake(String),
    /// 서버가 인증서를 보내지 않았다.
    #[error("the server sent no certificate")]
    NoCertificate,
    #[error(
        "server certificate fingerprint differs: stored {}…, actual {}…",
        expected.short(),
        actual.short()
    )]
    FingerprintMismatch {
        expected: Fingerprint,
        actual: Fingerprint,
    },
    /// 접속할 주소가 하나도 없다.
    #[error("no address to connect to")]
    NoAddress,
    /// 도메인 이름을 IP로 바꾸지 못했다.
    #[error("could not resolve {host}: {source}")]
    Resolve {
        host: String,
        #[source]
        source: std::io::Error,
    },
    /// 도메인 이름에 IP가 하나도 없다.
    #[error("{addr} has no address")]
    Unresolved { addr: String },
    /// TCP 접속이 실패했다.
    #[error("could not connect to {addr}: {source}")]
    Connect {
        addr: String,
        #[source]
        source: std::io::Error,
    },
    /// 접속 시도가 제한 시간 안에 끝나지 않았다.
    #[error("could not connect to {addr} (timed out)")]
    Timeout { addr: String },
    /// WebSocket 연결(업그레이드)이 실패했다.
    #[error("WebSocket handshake failed: {0}")]
    WebSocket(String),
    /// 접속 시도 작업이 끝나지 못했다(패닉·취소).
    #[error("connection attempt failed: {0}")]
    Attempt(String),
    #[error("connection closed")]
    Closed,
    #[error("WebRTC error: {0}")]
    Rtc(String),
    #[error("{stage}: {detail}")]
    Upnp { stage: UpnpStage, detail: String },
}

/// UPnP 포트 매핑의 어느 단계에서 실패했나.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UpnpStage {
    /// 공유기(IGD)를 찾지 못했다.
    Discover,
    /// 공유기의 외부 IP를 받지 못했다.
    ExternalIp,
    /// 포트를 열지 못했다.
    AddPort,
    /// 임대를 갱신하지 못했다.
    Renew,
}

impl std::fmt::Display for UpnpStage {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            UpnpStage::Discover => "could not find a UPnP gateway",
            UpnpStage::ExternalIp => "could not get the external IP",
            UpnpStage::AddPort => "could not open the port",
            UpnpStage::Renew => "could not renew the port lease",
        })
    }
}
