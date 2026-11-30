//! 미디어 오류 타입. `Display`는 로그용 영어이고, 화면은 [`MediaError::code`]와 [`MediaError::detail`]로
//! 문장을 만든다(앱 문구 사전 `backend.<code>`). 직렬화하면 `{ message, code, detail? }`(앱의 `CmdError`와 같은 모양)이다.

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum MediaError {
    #[error("screen capture (Windows.Graphics.Capture) is not available on this PC")]
    CaptureUnsupported,

    #[error("capture target not found: {0}")]
    SourceNotFound(String),

    #[error("invalid capture target ID: {0}")]
    InvalidSourceId(String),

    #[error("could not start screen capture: {0}")]
    Capture(String),

    #[error("the capture target was closed")]
    SourceClosed,

    #[error("graphics device (Direct3D 11) error: {0}")]
    Graphics(String),

    /// GPU가 초기화되거나 사라졌다(드라이버 재설정·오류, `DXGI_ERROR_DEVICE_REMOVED`·`DEVICE_RESET`·`DEVICE_HUNG` 등).
    /// 장치·캡처·변환·인코더 세션이 모두 그 장치에 묶여 있어 방송은 멈추고, 방송을 다시 시작해야 한다.
    #[error(
        "the graphics device was reset and the broadcast stopped ({0}); start the broadcast again"
    )]
    DeviceLost(String),

    /// 이 PC에서 열리는 하드웨어 H.264 인코더(nvenc·amf·qsv)가 없다(D-103). 소프트웨어 인코더는 없으므로 방송할 수 없다.
    #[error(
        "no hardware H.264 encoder (NVIDIA, AMD, Intel) was found, so broadcasting is not possible"
    )]
    NoEncoder,

    /// GPU 변환(D3D11 Video Processor, BGRA → NV12)을 쓸 수 없다(D-105). CPU 변환은 없으므로 방송할 수 없다.
    #[error(
        "GPU video conversion (Direct3D 11 Video Processor) is not available, so broadcasting is not possible: {0}"
    )]
    NoGpuConvert(String),

    /// 방송 중 GPU 변환이 실패했다(D-105). 다른 변환 경로가 없어 장치 손실처럼 방송을 멈춘다.
    #[error(
        "GPU video conversion (Direct3D 11 Video Processor) failed and the broadcast stopped: {0}"
    )]
    GpuConvert(String),

    #[error("encoder error ({encoder}): {message}")]
    Encoder { encoder: String, message: String },

    #[error("audio capture error: {0}")]
    Audio(String),

    #[error("audio encoder (Opus) error: {0}")]
    AudioEncoder(String),

    #[error("could not exclude the window from capture: {0}")]
    DisplayAffinity(String),

    #[error("could not start an internal thread: {0}")]
    Thread(String),
}

impl MediaError {
    pub(crate) fn graphics(context: &str, e: impl std::fmt::Display) -> Self {
        MediaError::Graphics(format!("{context}: {e}"))
    }

    pub(crate) fn capture(context: &str, e: impl std::fmt::Display) -> Self {
        MediaError::Capture(format!("{context}: {e}"))
    }

    /// 화면이 문장을 고르는 코드(앱 문구 사전 `backend.<code>`).
    pub fn code(&self) -> &'static str {
        match self {
            MediaError::CaptureUnsupported => "mediaCaptureUnsupported",
            MediaError::SourceNotFound(_) => "mediaSourceNotFound",
            MediaError::InvalidSourceId(_) => "mediaInvalidSourceId",
            MediaError::Capture(_) => "mediaCapture",
            MediaError::SourceClosed => "mediaSourceClosed",
            MediaError::Graphics(_) => "mediaGraphics",
            MediaError::DeviceLost(_) => "mediaDeviceLost",
            MediaError::NoEncoder => "mediaNoEncoder",
            MediaError::NoGpuConvert(_) => "mediaNoGpuConvert",
            MediaError::GpuConvert(_) => "mediaGpuConvert",
            MediaError::Encoder { .. } => "mediaEncoder",
            MediaError::Audio(_) => "mediaAudio",
            MediaError::AudioEncoder(_) => "mediaAudioEncoder",
            MediaError::DisplayAffinity(_) => "mediaDisplayAffinity",
            MediaError::Thread(_) => "mediaThread",
        }
    }

    /// 문장에 넣는 기술적 세부(번역하지 않는 글). 없으면 `None`.
    pub fn detail(&self) -> Option<&str> {
        match self {
            MediaError::CaptureUnsupported | MediaError::SourceClosed | MediaError::NoEncoder => {
                None
            }
            MediaError::SourceNotFound(d)
            | MediaError::InvalidSourceId(d)
            | MediaError::Capture(d)
            | MediaError::Graphics(d)
            | MediaError::DeviceLost(d)
            | MediaError::NoGpuConvert(d)
            | MediaError::GpuConvert(d)
            | MediaError::Audio(d)
            | MediaError::AudioEncoder(d)
            | MediaError::DisplayAffinity(d)
            | MediaError::Thread(d) => Some(d),
            MediaError::Encoder { message, .. } => Some(message),
        }
    }

    /// 인코더 오류면 인코더 이름(`h264_nvenc` 등).
    pub fn encoder(&self) -> Option<&str> {
        match self {
            MediaError::Encoder { encoder, .. } => Some(encoder),
            _ => None,
        }
    }
}

/// 직렬화의 `detail`: `{ detail, encoder? }`.
#[derive(serde::Serialize)]
struct DetailView<'a> {
    detail: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    encoder: Option<&'a str>,
}

impl serde::Serialize for MediaError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let detail = self.detail().map(|detail| DetailView {
            detail,
            encoder: self.encoder(),
        });
        let mut st = s.serialize_struct("MediaError", if detail.is_some() { 3 } else { 2 })?;
        st.serialize_field("message", &self.to_string())?;
        st.serialize_field("code", self.code())?;
        if let Some(detail) = detail {
            st.serialize_field("detail", &detail)?;
        }
        st.end()
    }
}
