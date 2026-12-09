//! 화면(WebView)으로 돌려주는 오류.
//!
//! `{ "code": "...", "message": "..." }` 형태로 직렬화된다(`guest-js/index.ts`의 `UpdateError`). 화면은 `code`로
//! 문장을 고르고(예: `verify`는 35 파일 검증 실패, 나머지 내려받기 오류는 34 내려받기 실패), `message`는 화면이 모르는
//! 코드일 때 보이는 영어 대체 문구이자 로그용이다(데스크톱 `CmdError`와 같은 약속).

use serde::Serialize;
use serde::ser::{SerializeStruct, Serializer};

pub type Result<T> = std::result::Result<T, Error>;

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum Error {
    /// 이 플랫폼(Android 밖)에서는 하지 않는다.
    #[error("app updates are not supported on this platform")]
    Unsupported,
    /// `plugins.dongsi-update` 설정(주소·공개 키)이 없거나 잘못됐다.
    #[error("update plugin is misconfigured: {0}")]
    Config(String),
    /// `latest.json`을 읽지 못했다(JSON·버전·이 플랫폼 항목의 형식).
    #[error("invalid update manifest: {0}")]
    Manifest(String),
    /// 연결·HTTP 상태·시간 초과·덜 받은 파일.
    #[error("network error: {0}")]
    Network(String),
    /// 내려받으려 했지만 지금보다 새 버전(이 플랫폼 항목)이 없다.
    #[error("no newer version is available")]
    NoUpdate,
    /// 서명이 없거나 맞지 않거나, 서명한 버전이 `latest.json`의 버전과 다르다. 파일은 지운다.
    #[error("signature verification failed: {0}")]
    Verify(String),
    /// [`crate::DongsiUpdate::cancel_download`]로 내려받기를 멈췄다.
    #[error("download was cancelled")]
    Cancelled,
    /// 내려받은 파일을 쓰거나 읽지 못했다(저장 공간 등).
    #[error("file error: {0}")]
    Io(String),
    /// 이 앱의 "출처를 알 수 없는 앱 설치"가 허용되지 않았다.
    #[error("installing apps from this source is not allowed")]
    NotAllowed,
    /// 시스템 설치 확인 창에서 취소했다.
    #[error("installation was cancelled")]
    Aborted,
    /// 설치 세션을 만들지 못했거나 시스템이 설치를 거절했다.
    #[error("installation failed: {0}")]
    Install(String),
    /// 설치할 파일이 없다(내려받아 검증을 마친 파일만 설치한다).
    #[error("no verified download to install")]
    NotDownloaded,
    /// 그 밖의 Android 쪽 오류(브라우저 없음, JNI 등).
    #[error("native plugin error: {0}")]
    Native(String),
}

impl Error {
    /// 화면이 문장을 고르는 코드.
    pub fn code(&self) -> &'static str {
        match self {
            Self::Unsupported => "unsupported",
            Self::Config(_) => "config",
            Self::Manifest(_) => "manifest",
            Self::Network(_) => "network",
            Self::NoUpdate => "noUpdate",
            Self::Verify(_) => "verify",
            Self::Cancelled => "cancelled",
            Self::Io(_) => "io",
            Self::NotAllowed => "notAllowed",
            Self::Aborted => "aborted",
            Self::Install(_) => "install",
            Self::NotDownloaded => "notDownloaded",
            Self::Native(_) => "native",
        }
    }

    /// Android 쪽(`UpdatePlugin.kt`)이 거절한 코드와 글을 오류로 바꾼다.
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub(crate) fn from_native(code: Option<&str>, message: String) -> Self {
        match code {
            Some("network") => Self::Network(message),
            Some("cancelled") => Self::Cancelled,
            Some("io") => Self::Io(message),
            Some("notAllowed") => Self::NotAllowed,
            Some("aborted") => Self::Aborted,
            Some("install") => Self::Install(message),
            _ => Self::Native(message),
        }
    }
}

impl Serialize for Error {
    fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        let mut s = serializer.serialize_struct("Error", 2)?;
        s.serialize_field("code", self.code())?;
        s.serialize_field("message", &self.to_string())?;
        s.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_message() {
        let json = serde_json::to_value(Error::Verify("bad".into())).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "code": "verify", "message": "signature verification failed: bad" })
        );
    }

    #[test]
    fn native_codes_map_to_variants() {
        let cases = [
            (Some("network"), Error::Network("m".into())),
            (Some("cancelled"), Error::Cancelled),
            (Some("io"), Error::Io("m".into())),
            (Some("notAllowed"), Error::NotAllowed),
            (Some("aborted"), Error::Aborted),
            (Some("install"), Error::Install("m".into())),
            (Some("other"), Error::Native("m".into())),
            (None, Error::Native("m".into())),
        ];
        for (code, expected) in cases {
            assert_eq!(Error::from_native(code, "m".into()), expected, "{code:?}");
        }
    }
}
