//! 제보에 넣는 Windows·GPU 정보(`report.rs`). 레지스트리에서 읽는다(이미 쓰는 `Win32_System_Registry`만, 새 의존성 없음).
//!
//! - Windows: `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion`의 `ProductName`·`DisplayVersion`·`CurrentBuild`·`UBR`.
//!   Windows 11도 `ProductName`이 "Windows 10 …"이라 빌드 22000 이상이면 고친다.
//! - GPU: 디스플레이 어댑터 장치 클래스 키 아래 `0000`~`0015`의 `DriverDesc`·`DriverVersion`.

/// 디스플레이 어댑터 장치 클래스(GUID_DEVCLASS_DISPLAY).
#[cfg(windows)]
const DISPLAY_CLASS: &str =
    r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";
#[cfg(windows)]
const CURRENT_VERSION: &str = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
/// 이 빌드부터 Windows 11이다.
const WINDOWS_11_BUILD: u32 = 22000;

/// "Windows 11 Pro 24H2 (빌드 26200.7171)" 꼴. 모르는 칸은 뺀다.
pub fn windows_name(
    product: Option<&str>,
    display_version: Option<&str>,
    build: Option<&str>,
    ubr: Option<u32>,
) -> String {
    let build_no = build.and_then(|b| b.trim().parse::<u32>().ok());
    let mut name = product
        .map(str::trim)
        .filter(|p| !p.is_empty())
        .unwrap_or("Windows")
        .to_owned();
    if build_no.is_some_and(|b| b >= WINDOWS_11_BUILD) && name.starts_with("Windows 10") {
        name = name.replacen("Windows 10", "Windows 11", 1);
    }
    if let Some(v) = display_version.map(str::trim).filter(|v| !v.is_empty()) {
        name.push(' ');
        name.push_str(v);
    }
    if let Some(b) = build.map(str::trim).filter(|b| !b.is_empty()) {
        match ubr {
            Some(u) => name.push_str(&format!(" (빌드 {b}.{u})")),
            None => name.push_str(&format!(" (빌드 {b})")),
        }
    }
    name
}

/// "NVIDIA GeForce RTX 4070 (드라이버 32.0.15.8157)" 꼴.
pub fn gpu_name(desc: &str, driver: Option<&str>) -> String {
    match driver.map(str::trim).filter(|d| !d.is_empty()) {
        Some(d) => format!("{} (드라이버 {d})", desc.trim()),
        None => desc.trim().to_owned(),
    }
}

#[cfg(windows)]
pub fn windows_label() -> String {
    windows_name(
        reg::string(CURRENT_VERSION, "ProductName").as_deref(),
        reg::string(CURRENT_VERSION, "DisplayVersion").as_deref(),
        reg::string(CURRENT_VERSION, "CurrentBuild").as_deref(),
        reg::dword(CURRENT_VERSION, "UBR"),
    )
}

#[cfg(not(windows))]
pub fn windows_label() -> String {
    "알 수 없음".to_owned()
}

/// 이 PC의 디스플레이 어댑터(같은 것은 한 번만).
#[cfg(windows)]
pub fn gpus() -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for i in 0..16 {
        let key = format!(r"{DISPLAY_CLASS}\{i:04}");
        let Some(desc) = reg::string(&key, "DriverDesc") else {
            continue;
        };
        let name = gpu_name(&desc, reg::string(&key, "DriverVersion").as_deref());
        if !out.contains(&name) {
            out.push(name);
        }
    }
    out
}

#[cfg(not(windows))]
pub fn gpus() -> Vec<String> {
    Vec::new()
}

#[cfg(windows)]
mod reg {
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        HKEY_LOCAL_MACHINE, RRF_RT_REG_DWORD, RRF_RT_REG_SZ, RegGetValueW,
    };
    use windows::core::HSTRING;

    /// HKLM 아래 문자열 값. 없거나 비면 `None`.
    pub fn string(subkey: &str, value: &str) -> Option<String> {
        let (subkey, value) = (HSTRING::from(subkey), HSTRING::from(value));
        let mut size = 0u32;
        // SAFETY: 이름 문자열은 부르는 동안 살아 있고, 크기만 묻는다(데이터 포인터 없음).
        let r = unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                &subkey,
                &value,
                RRF_RT_REG_SZ,
                None,
                None,
                Some(&mut size),
            )
        };
        if r != ERROR_SUCCESS || size < 2 {
            return None;
        }
        let mut buf = vec![0u16; (size as usize).div_ceil(2)];
        let mut bytes = (buf.len() * 2) as u32;
        // SAFETY: `buf`는 `bytes`바이트이고 부르는 동안 살아 있다.
        let r = unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                &subkey,
                &value,
                RRF_RT_REG_SZ,
                None,
                Some(buf.as_mut_ptr().cast()),
                Some(&mut bytes),
            )
        };
        if r != ERROR_SUCCESS {
            return None;
        }
        let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let text = String::from_utf16_lossy(&buf[..len]).trim().to_owned();
        (!text.is_empty()).then_some(text)
    }

    /// HKLM 아래 DWORD 값.
    pub fn dword(subkey: &str, value: &str) -> Option<u32> {
        let (subkey, value) = (HSTRING::from(subkey), HSTRING::from(value));
        let mut data = 0u32;
        let mut size = 4u32;
        // SAFETY: `data`는 4바이트이고 부르는 동안 살아 있다.
        let r = unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                &subkey,
                &value,
                RRF_RT_REG_DWORD,
                None,
                Some((&mut data as *mut u32).cast()),
                Some(&mut size),
            )
        };
        (r == ERROR_SUCCESS).then_some(data)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_11_is_named_by_build() {
        assert_eq!(
            windows_name(
                Some("Windows 10 Pro"),
                Some("24H2"),
                Some("26200"),
                Some(7171)
            ),
            "Windows 11 Pro 24H2 (빌드 26200.7171)"
        );
        assert_eq!(
            windows_name(Some("Windows 10 Home"), Some("22H2"), Some("19045"), None),
            "Windows 10 Home 22H2 (빌드 19045)"
        );
        assert_eq!(windows_name(None, None, None, None), "Windows");
    }

    #[test]
    fn gpu_names() {
        assert_eq!(
            gpu_name(" NVIDIA GeForce RTX 4070 ", Some("32.0.15.8157")),
            "NVIDIA GeForce RTX 4070 (드라이버 32.0.15.8157)"
        );
        assert_eq!(
            gpu_name("Intel(R) UHD Graphics", None),
            "Intel(R) UHD Graphics"
        );
    }

    /// 실제 레지스트리를 읽는다(읽기만, 빠르다).
    #[cfg(windows)]
    #[test]
    fn reads_this_pc() {
        let os = windows_label();
        assert!(os.starts_with("Windows") && os.contains("빌드"), "{os}");
    }
}
