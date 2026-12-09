//! 가짜 플랫폼([`Fake`])으로 확인·내려받기·검증·설치 순서를 시험한다. 서명은 시험마다 새로 만드는 버리는 키로 한다.

use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};

use minisign::KeyPair;
use serde_json::json;

use super::*;
use crate::verify::tests::{pubkey, sign};

const TARGET: &str = "android-aarch64";
const APK_URL: &str = "https://example.com/dongsi-0.2.3.apk";
const APK: &[u8] = b"fake apk bytes";

/// 메모리의 `latest.json`과 파일을 주고, 받은 파일은 시험마다 만든 임시 폴더에 쓴다.
struct Fake {
    manifest: Mutex<Result<String>>,
    files: HashMap<String, Vec<u8>>,
    dir: PathBuf,
    installed: Mutex<Vec<PathBuf>>,
    cancels: AtomicUsize,
}

impl Fake {
    fn new(manifest: Result<String>, files: &[(&str, &[u8])]) -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let dir = std::env::temp_dir().join(format!(
            "dongsi-update-test-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        std::fs::create_dir_all(&dir).unwrap();
        Self {
            manifest: Mutex::new(manifest),
            files: files
                .iter()
                .map(|(url, bytes)| (url.to_string(), bytes.to_vec()))
                .collect(),
            dir,
            installed: Mutex::new(Vec::new()),
            cancels: AtomicUsize::new(0),
        }
    }
}

impl Drop for Fake {
    fn drop(&mut self) {
        // 이 시험이 만든 임시 폴더(정션 없음)만 지운다.
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

impl Native for Fake {
    async fn fetch(&self, _url: &str) -> Result<String> {
        self.manifest.lock().unwrap().clone()
    }

    async fn download(
        &self,
        url: &str,
        file_name: &str,
        _progress: Option<Channel<Value>>,
    ) -> Result<PathBuf> {
        let bytes = self
            .files
            .get(url)
            .ok_or_else(|| Error::Network("HTTP 404".into()))?;
        let path = self.dir.join(file_name);
        std::fs::write(&path, bytes).unwrap();
        Ok(path)
    }

    async fn cancel_download(&self) -> Result<()> {
        self.cancels.fetch_add(1, Ordering::Relaxed);
        Ok(())
    }

    async fn can_install(&self) -> Result<bool> {
        Ok(true)
    }

    async fn open_install_settings(&self) -> Result<bool> {
        Ok(true)
    }

    async fn install(&self, path: &Path) -> Result<()> {
        self.installed.lock().unwrap().push(path.to_owned());
        Ok(())
    }

    async fn open_url(&self, _url: &str) -> Result<()> {
        Ok(())
    }
}

fn manifest(version: &str, signature: &str) -> String {
    json!({
        "version": version,
        "notes": "바뀐 점",
        "pub_date": "2026-12-10T00:00:00Z",
        "platforms": {
            "windows-x86_64": { "url": "https://example.com/setup.exe", "signature": "c2ln" },
            TARGET: { "url": APK_URL, "signature": signature, "size": APK.len() },
        }
    })
    .to_string()
}

fn config(keys: &KeyPair) -> Config {
    Config {
        endpoint: Some("https://example.com/latest.json".into()),
        pubkey: Some(pubkey(keys)),
        release_page: None,
    }
}

fn updater(keys: &KeyPair, fake: Fake) -> Updater<Fake> {
    let settings = Settings::from_config(&config(keys), false);
    assert!(settings.is_ok(), "{settings:?}");
    Updater::new(fake, settings, Version::new(0, 2, 2), Some(TARGET), false)
}

fn run<T>(future: impl Future<Output = T>) -> T {
    tauri::async_runtime::block_on(future)
}

fn keys() -> KeyPair {
    KeyPair::generate_unencrypted_keypair().unwrap()
}

#[test]
fn check_reports_newer_version() {
    let keys = keys();
    let fake = Fake::new(Ok(manifest("0.2.3", &sign(&keys, APK, "0.2.3"))), &[]);
    let info = run(updater(&keys, fake).check()).unwrap();
    assert_eq!(
        info,
        Some(UpdateInfo {
            current_version: "0.2.2".into(),
            version: "0.2.3".into(),
            notes: Some("바뀐 점".into()),
            pub_date: Some("2026-12-10T00:00:00Z".into()),
            size: Some(APK.len() as u64),
        })
    );
    assert_eq!(
        serde_json::to_value(info.unwrap()).unwrap(),
        json!({
            "currentVersion": "0.2.2",
            "version": "0.2.3",
            "notes": "바뀐 점",
            "pubDate": "2026-12-10T00:00:00Z",
            "size": APK.len(),
        })
    );
}

#[test]
fn check_without_newer_version() {
    let keys = keys();
    let same = Fake::new(Ok(manifest("0.2.2", "c2ln")), &[]);
    assert_eq!(run(updater(&keys, same).check()), Ok(None));
    let desktop_only = json!({
        "version": "0.2.3",
        "platforms": { "windows-x86_64": { "url": "https://e.com/s.exe", "signature": "c2ln" } }
    });
    let fake = Fake::new(Ok(desktop_only.to_string()), &[]);
    assert_eq!(run(updater(&keys, fake).check()), Ok(None));
}

#[test]
fn check_errors() {
    let keys = keys();
    let offline = Fake::new(Err(Error::Network("offline".into())), &[]);
    assert_eq!(
        run(updater(&keys, offline).check()),
        Err(Error::Network("offline".into()))
    );
    let broken = Fake::new(Ok("<html>".into()), &[]);
    assert!(matches!(
        run(updater(&keys, broken).check()),
        Err(Error::Manifest(_))
    ));
}

#[test]
fn unsupported_platform_does_nothing() {
    let keys = keys();
    let fake = Fake::new(Ok(manifest("0.2.3", "c2ln")), &[]);
    let updater = Updater::new(
        fake,
        Settings::from_config(&config(&keys), false),
        Version::new(0, 2, 2),
        None,
        false,
    );
    assert_eq!(run(updater.check()), Err(Error::Unsupported));
    assert_eq!(run(updater.download(None)), Err(Error::Unsupported));
}

#[test]
fn misconfigured_plugin_reports_config_error() {
    let fake = Fake::new(Ok(manifest("0.2.3", "c2ln")), &[]);
    let updater = Updater::new(
        fake,
        Err("pubkey is missing".into()),
        Version::new(0, 2, 2),
        Some(TARGET),
        false,
    );
    assert_eq!(
        run(updater.check()),
        Err(Error::Config("pubkey is missing".into()))
    );
}

#[test]
fn downloads_verifies_and_installs() {
    let keys = keys();
    let fake = Fake::new(
        Ok(manifest("0.2.3", &sign(&keys, APK, "0.2.3"))),
        &[(APK_URL, APK)],
    );
    let updater = updater(&keys, fake);
    assert_eq!(
        run(updater.install()),
        Err(Error::NotDownloaded),
        "내려받기 전"
    );
    let downloaded = run(updater.download(None)).unwrap();
    assert_eq!(
        downloaded,
        Downloaded {
            version: "0.2.3".into(),
            size: APK.len() as u64
        }
    );
    run(updater.install()).unwrap();
    let installed = updater.native.installed.lock().unwrap().clone();
    assert_eq!(installed.len(), 1);
    assert!(installed[0].ends_with("dongsi-0.2.3.apk"), "{installed:?}");
    assert_eq!(std::fs::read(&installed[0]).unwrap(), APK);
}

#[test]
fn rejects_and_deletes_unverified_download() {
    let keys = keys();
    let other = KeyPair::generate_unencrypted_keypair().unwrap();
    let cases = [
        ("바뀐 파일", sign(&keys, b"original apk", "0.2.3")),
        ("다른 키", sign(&other, APK, "0.2.3")),
        ("다른 버전", sign(&keys, APK, "0.2.2")),
        ("서명 아님", "c2ln".to_string()),
    ];
    for (name, signature) in cases {
        let fake = Fake::new(Ok(manifest("0.2.3", &signature)), &[(APK_URL, APK)]);
        let updater = updater(&keys, fake);
        let result = run(updater.download(None));
        assert!(
            matches!(result, Err(Error::Verify(_))),
            "{name}: {result:?}"
        );
        assert!(
            !updater.native.dir.join("dongsi-0.2.3.apk").exists(),
            "{name}: 검증하지 못한 파일은 지운다"
        );
        assert_eq!(run(updater.install()), Err(Error::NotDownloaded), "{name}");
        assert!(
            updater.native.installed.lock().unwrap().is_empty(),
            "{name}"
        );
    }
}

#[test]
fn failed_download_forgets_previous_one() {
    let keys = keys();
    let fake = Fake::new(
        Ok(manifest("0.2.3", &sign(&keys, APK, "0.2.3"))),
        &[(APK_URL, APK)],
    );
    let updater = updater(&keys, fake);
    run(updater.download(None)).unwrap();
    *updater.native.manifest.lock().unwrap() = Err(Error::Network("offline".into()));
    assert_eq!(
        run(updater.download(None)),
        Err(Error::Network("offline".into()))
    );
    assert_eq!(run(updater.install()), Err(Error::NotDownloaded));
}

#[test]
fn download_errors() {
    let keys = keys();
    let signature = sign(&keys, APK, "0.2.3");
    let missing = Fake::new(Ok(manifest("0.2.3", &signature)), &[]);
    assert_eq!(
        run(updater(&keys, missing).download(None)),
        Err(Error::Network("HTTP 404".into()))
    );
    let current = Fake::new(Ok(manifest("0.2.2", &signature)), &[(APK_URL, APK)]);
    assert_eq!(
        run(updater(&keys, current).download(None)),
        Err(Error::NoUpdate)
    );
}

#[test]
fn second_download_cancels_the_first() {
    let keys = keys();
    let fake = Fake::new(
        Ok(manifest("0.2.3", &sign(&keys, APK, "0.2.3"))),
        &[(APK_URL, APK)],
    );
    let updater = updater(&keys, fake);
    // 앞선 내려받기가 잠금을 쥐고 있다가, 취소되면 끝나며 잠금을 놓는다.
    let held = updater.downloading.try_lock().unwrap();
    std::thread::scope(|s| {
        let second = s.spawn(|| run(updater.download(None)));
        while updater.native.cancels.load(Ordering::Relaxed) == 0 {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        drop(held);
        let result = second.join().unwrap();
        assert!(result.is_ok(), "{result:?}");
    });
    assert_eq!(updater.native.cancels.load(Ordering::Relaxed), 1);
}

#[test]
fn settings_are_checked() {
    let keys = keys();
    let base = config(&keys);
    let settings = Settings::from_config(&base, false).unwrap();
    assert_eq!(settings.release_page.as_str(), DEFAULT_RELEASE_PAGE);

    let with = |f: fn(&mut Config)| {
        let mut config = base.clone();
        f(&mut config);
        config
    };
    let bad = [
        ("주소 없음", with(|c| c.endpoint = None)),
        ("공개 키 없음", with(|c| c.pubkey = None)),
        ("공개 키 아님", with(|c| c.pubkey = Some("c2ln".into()))),
        (
            "주소 아님",
            with(|c| c.endpoint = Some("latest.json".into())),
        ),
        (
            "http 주소",
            with(|c| c.endpoint = Some("http://127.0.0.1:8000/latest.json".into())),
        ),
        (
            "http 릴리스 페이지",
            with(|c| c.release_page = Some("http://example.com/".into())),
        ),
    ];
    for (name, config) in bad {
        assert!(Settings::from_config(&config, false).is_err(), "{name}");
    }
    let local = with(|c| c.endpoint = Some("http://127.0.0.1:8000/latest.json".into()));
    assert!(
        Settings::from_config(&local, true).is_ok(),
        "개발 빌드는 http도 쓴다"
    );
}
