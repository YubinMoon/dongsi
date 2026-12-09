//! `latest.json`(Tauri 업데이터의 정적 형식)에서 이 플랫폼의 새 버전을 찾는다.
//!
//! 데스크톱 업데이터와 같은 파일을 쓰고, 모바일은 `platforms["android-<arch>"]` 항목만 본다.
//!
//! ```json
//! {
//!   "version": "0.2.3",
//!   "notes": "바뀐 점",
//!   "pub_date": "2026-12-10T00:00:00Z",
//!   "platforms": {
//!     "windows-x86_64": { "url": "…setup.exe", "signature": "…" },
//!     "android-aarch64": { "url": "…/dongsi-0.2.3-android-aarch64.apk", "signature": "…", "size": 45900000 }
//!   }
//! }
//! ```
//!
//! - `size`(바이트)는 선택 값이다. 화면이 내려받기 전에 크기를 보일 때 쓴다.
//! - 데스크톱(tauri-plugin-updater 2.14.1)은 `platforms`의 **모든** 항목을 `{ url: URL, signature: 문자열 }`로 읽고
//!   모르는 필드(`size`)와 모르는 키(`android-aarch64`)는 무시한다. 그래서 안드로이드 항목도 `url`이 올바른 URL이고
//!   `signature`가 문자열이어야 한다(아니면 데스크톱이 `latest.json` 전체를 읽지 못한다).
//! - 이 플랫폼 항목이 없거나 버전이 지금보다 높지 않으면 새 버전이 없는 것이다(오류가 아니다). 데스크톱만 낸
//!   릴리스는 모바일 사용자에게 알리지 않는다.

use std::collections::HashMap;

use semver::Version;
use serde::Deserialize;
use url::Url;

/// 이 플랫폼에서 받을 수 있는 새 릴리스.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Release {
    pub version: Version,
    pub notes: Option<String>,
    pub pub_date: Option<String>,
    pub url: Url,
    /// `.sig` 파일 내용(서명 상자의 base64).
    pub signature: String,
    pub size: Option<u64>,
}

#[derive(Deserialize)]
struct RawManifest {
    version: String,
    #[serde(default)]
    notes: Option<String>,
    #[serde(default)]
    pub_date: Option<String>,
    /// 다른 플랫폼 항목의 모양이 바뀌어도 이 플랫폼을 읽을 수 있게 항목마다 따로 읽는다.
    #[serde(default)]
    platforms: HashMap<String, serde_json::Value>,
}

#[derive(Deserialize)]
struct RawPlatform {
    url: String,
    signature: String,
    #[serde(default)]
    size: Option<u64>,
}

/// 이 빌드의 `platforms` 키. Android 밖에서는 없다.
pub(crate) fn default_target() -> Option<&'static str> {
    if !cfg!(target_os = "android") {
        None
    } else if cfg!(target_arch = "aarch64") {
        Some("android-aarch64")
    } else if cfg!(target_arch = "x86_64") {
        Some("android-x86_64")
    } else if cfg!(target_arch = "arm") {
        Some("android-armv7")
    } else if cfg!(target_arch = "x86") {
        Some("android-i686")
    } else {
        None
    }
}

/// `v0.2.3`처럼 앞에 붙은 `v`는 뗀다(Tauri 업데이터와 같다).
pub(crate) fn parse_version(text: &str) -> Result<Version, String> {
    let text = text.trim();
    Version::parse(text.strip_prefix('v').unwrap_or(text))
        .map_err(|e| format!("invalid version {text:?}: {e}"))
}

/// 업데이트 정보를 받거나 내려받을 주소로 쓸 수 있는가. 배포 빌드는 `https`만, 개발 빌드(`allow_http`)는 `http`도 된다.
pub(crate) fn allowed_url(url: &Url, allow_http: bool) -> bool {
    match url.scheme() {
        "https" => true,
        "http" => allow_http,
        _ => false,
    }
}

/// `json`에서 `target` 항목의 새 버전(`current`보다 높은 것)을 찾는다.
pub(crate) fn find_update(
    json: &str,
    target: &str,
    current: &Version,
    allow_http: bool,
) -> Result<Option<Release>, String> {
    let raw: RawManifest = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let version = parse_version(&raw.version)?;
    if version <= *current {
        return Ok(None);
    }
    let Some(entry) = raw.platforms.get(target) else {
        return Ok(None);
    };
    let platform = RawPlatform::deserialize(entry).map_err(|e| format!("{target}: {e}"))?;
    let url = Url::parse(&platform.url).map_err(|e| format!("{target}: invalid url: {e}"))?;
    if !allowed_url(&url, allow_http) {
        return Err(format!("{target}: url must use https: {url}"));
    }
    if platform.signature.trim().is_empty() {
        return Err(format!("{target}: empty signature"));
    }
    Ok(Some(Release {
        version,
        notes: raw.notes,
        pub_date: raw.pub_date,
        url,
        signature: platform.signature,
        size: platform.size,
    }))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    const TARGET: &str = "android-aarch64";

    fn v(text: &str) -> Version {
        Version::parse(text).unwrap()
    }

    fn manifest(version: &str, platforms: serde_json::Value) -> String {
        json!({
            "version": version,
            "notes": "바뀐 점",
            "pub_date": "2026-12-10T00:00:00Z",
            "platforms": platforms,
        })
        .to_string()
    }

    fn both(apk_url: &str) -> serde_json::Value {
        json!({
            "windows-x86_64": { "url": "https://example.com/setup.exe", "signature": "d2luZG93cw==" },
            TARGET: { "url": apk_url, "signature": "YW5kcm9pZA==", "size": 45_900_000 },
        })
    }

    #[test]
    fn version_comparison() {
        let current = v("0.2.2");
        let newer = |version: &str| {
            find_update(
                &manifest(version, both("https://e.com/a.apk")),
                TARGET,
                &current,
                false,
            )
            .unwrap()
            .map(|r| r.version.to_string())
        };
        assert_eq!(newer("0.2.3").as_deref(), Some("0.2.3"));
        assert_eq!(newer("v0.3.0").as_deref(), Some("0.3.0"));
        assert_eq!(
            newer("0.10.0").as_deref(),
            Some("0.10.0"),
            "숫자로 비교한다"
        );
        assert_eq!(newer("0.2.2"), None, "같은 버전");
        assert_eq!(newer("0.2.1"), None, "낮은 버전");
        assert_eq!(newer("0.2.2-beta.1"), None, "같은 버전의 시험판은 낮다");
        assert_eq!(newer("0.2.3-beta.1").as_deref(), Some("0.2.3-beta.1"));
    }

    #[test]
    fn reads_android_entry() {
        let release = find_update(
            &manifest(
                "0.2.3",
                both("https://github.com/o/r/releases/download/v0.2.3/a.apk"),
            ),
            TARGET,
            &v("0.2.2"),
            false,
        )
        .unwrap()
        .unwrap();
        assert_eq!(
            release,
            Release {
                version: v("0.2.3"),
                notes: Some("바뀐 점".into()),
                pub_date: Some("2026-12-10T00:00:00Z".into()),
                url: Url::parse("https://github.com/o/r/releases/download/v0.2.3/a.apk").unwrap(),
                signature: "YW5kcm9pZA==".into(),
                size: Some(45_900_000),
            }
        );
    }

    #[test]
    fn optional_fields_may_be_missing() {
        let json = json!({
            "version": "0.2.3",
            "platforms": { TARGET: { "url": "https://e.com/a.apk", "signature": "c2ln" } }
        })
        .to_string();
        let release = find_update(&json, TARGET, &v("0.2.2"), false)
            .unwrap()
            .unwrap();
        assert_eq!(
            (release.notes, release.pub_date, release.size),
            (None, None, None)
        );
    }

    #[test]
    fn missing_android_entry_is_no_update() {
        let desktop_only = manifest(
            "0.2.3",
            json!({ "windows-x86_64": { "url": "https://e.com/setup.exe", "signature": "c2ln" } }),
        );
        assert_eq!(
            find_update(&desktop_only, TARGET, &v("0.2.2"), false),
            Ok(None)
        );
        let other_arch = manifest("0.2.3", both("https://e.com/a.apk"));
        assert_eq!(
            find_update(&other_arch, "android-x86_64", &v("0.2.2"), false),
            Ok(None)
        );
        let no_platforms = json!({ "version": "0.2.3" }).to_string();
        assert_eq!(
            find_update(&no_platforms, TARGET, &v("0.2.2"), false),
            Ok(None)
        );
    }

    #[test]
    fn malformed_android_entry_is_an_error() {
        let current = v("0.2.2");
        let cases = [
            ("url 없음", json!({ TARGET: { "signature": "c2ln" } })),
            (
                "서명 없음",
                json!({ TARGET: { "url": "https://e.com/a.apk" } }),
            ),
            (
                "빈 서명",
                json!({ TARGET: { "url": "https://e.com/a.apk", "signature": " " } }),
            ),
            (
                "URL 아님",
                json!({ TARGET: { "url": "not a url", "signature": "c2ln" } }),
            ),
            (
                "크기가 숫자 아님",
                json!({ TARGET: { "url": "https://e.com/a.apk", "signature": "c2ln", "size": "1MB" } }),
            ),
            (
                "http 주소",
                json!({ TARGET: { "url": "http://e.com/a.apk", "signature": "c2ln" } }),
            ),
            (
                "다른 scheme",
                json!({ TARGET: { "url": "file:///sdcard/a.apk", "signature": "c2ln" } }),
            ),
            ("항목이 문자열", json!({ TARGET: "https://e.com/a.apk" })),
        ];
        for (name, platforms) in cases {
            let result = find_update(&manifest("0.2.3", platforms), TARGET, &current, false);
            assert!(result.is_err(), "{name}: {result:?}");
        }
    }

    #[test]
    fn other_platform_entries_do_not_matter() {
        let platforms = json!({
            "windows-x86_64": { "url": 3 },
            TARGET: { "url": "https://e.com/a.apk", "signature": "c2ln" },
        });
        let release = find_update(&manifest("0.2.3", platforms), TARGET, &v("0.2.2"), false);
        assert!(matches!(release, Ok(Some(_))), "{release:?}");
    }

    #[test]
    fn malformed_manifest_is_an_error() {
        let current = v("0.2.2");
        for json in [
            "",
            "not json",
            "[]",
            r#"{"platforms":{}}"#,
            r#"{"version":"latest","platforms":{}}"#,
            r#"{"version":3,"platforms":{}}"#,
        ] {
            assert!(
                find_update(json, TARGET, &current, false).is_err(),
                "{json}"
            );
        }
    }

    #[test]
    fn older_release_with_broken_entry_is_not_an_error() {
        let platforms = json!({ TARGET: { "url": "broken" } });
        assert_eq!(
            find_update(&manifest("0.2.2", platforms), TARGET, &v("0.2.2"), false),
            Ok(None)
        );
    }

    #[test]
    fn http_only_in_development() {
        let http = Url::parse("http://127.0.0.1:8000/latest.json").unwrap();
        let https = Url::parse("https://github.com/").unwrap();
        let file = Url::parse("file:///data/a.apk").unwrap();
        assert!(allowed_url(&https, false));
        assert!(!allowed_url(&http, false));
        assert!(allowed_url(&http, true));
        assert!(!allowed_url(&file, true));
        let local = manifest("0.2.3", both("http://127.0.0.1:8000/a.apk"));
        assert!(find_update(&local, TARGET, &v("0.2.2"), false).is_err());
        assert!(matches!(
            find_update(&local, TARGET, &v("0.2.2"), true),
            Ok(Some(_))
        ));
    }

    #[test]
    fn desktop_has_no_target() {
        if cfg!(not(target_os = "android")) {
            assert_eq!(default_target(), None);
        }
    }
}
