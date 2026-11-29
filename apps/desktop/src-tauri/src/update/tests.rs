use std::io::{BufRead, BufReader, Cursor, Write};
use std::net::{TcpListener, TcpStream};
use std::thread;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use minisign::KeyPair;
use tauri::test::{MockRuntime, mock_builder, mock_context, noop_assets};

use super::*;

type M = Machine<&'static str>;

fn found(version: &str) -> Option<(String, &'static str)> {
    Some((version.to_owned(), "update"))
}

fn available(version: &str, delivery: Delivery) -> UpdateStatus {
    UpdateStatus::Available {
        version: version.to_owned(),
        delivery,
    }
}

fn downloading(version: &str, percent: Option<u8>) -> UpdateStatus {
    UpdateStatus::Downloading {
        version: version.to_owned(),
        percent,
    }
}

/// 새 버전을 찾고 내려받기를 시작한 상태.
fn started(acknowledged: Option<Activity>) -> M {
    let mut m = M::default();
    m.checked(found("0.2.0"), Delivery::Install);
    assert_eq!(
        m.click(acknowledged, acknowledged),
        Step::Download("update")
    );
    m
}

#[test]
fn check_results_show_and_hide_the_button() {
    let mut m = M::default();
    assert_eq!(m.click(None, None), Step::Nothing);
    m.checked(found("0.2.0"), Delivery::Install);
    assert_eq!(m.status, available("0.2.0", Delivery::Install));
    m.checked(found("0.3.0"), Delivery::Install);
    assert_eq!(m.status, available("0.3.0", Delivery::Install));
    // 릴리스를 내리면 단추도 사라진다.
    m.checked(None, Delivery::Install);
    assert_eq!(m.status, UpdateStatus::Idle);
    assert_eq!(m.update, None);
}

#[test]
fn page_delivery_only_opens_the_release_page() {
    let mut m = M::default();
    m.checked(found("0.2.0"), Delivery::Page);
    // 앱을 다시 시작하지 않으므로 방송 중에도 확인받지 않는다.
    assert_eq!(m.click(Some(Activity::Broadcast), None), Step::OpenPage);
    assert_eq!(m.status, available("0.2.0", Delivery::Page));
}

#[test]
fn watching_or_broadcasting_needs_a_confirmation_first() {
    let mut m = M::default();
    m.checked(found("0.2.0"), Delivery::Install);
    for activity in [Activity::Watch, Activity::Broadcast] {
        assert_eq!(m.click(Some(activity), None), Step::Confirm(activity));
        assert_eq!(m.status, available("0.2.0", Delivery::Install));
    }
    // 시청이 끊기는 것만 확인받고는 방송을 끊지 않는다.
    assert_eq!(
        m.click(Some(Activity::Broadcast), Some(Activity::Watch)),
        Step::Confirm(Activity::Broadcast)
    );
    assert_eq!(
        m.click(Some(Activity::Watch), Some(Activity::Broadcast)),
        Step::Download("update")
    );
    assert_eq!(m.status, downloading("0.2.0", None));
}

#[test]
fn clicks_and_check_results_are_ignored_while_in_progress() {
    let mut m = started(None);
    assert_eq!(m.click(None, None), Step::Nothing);
    m.progress(40);
    m.checked(None, Delivery::Install);
    m.checked(found("0.3.0"), Delivery::Install);
    assert_eq!(m.status, downloading("0.2.0", Some(40)));
    assert!(m.downloaded(vec![1], None, None).is_some());
    m.checked(None, Delivery::Install);
    assert_eq!(m.click(None, None), Step::Nothing);
    assert_eq!(
        m.status,
        UpdateStatus::Installing {
            version: "0.2.0".into()
        }
    );
}

#[test]
fn download_installs_right_away_when_nothing_new_would_be_cut() {
    let mut m = started(Some(Activity::Broadcast));
    assert_eq!(
        m.downloaded(
            vec![1, 2],
            Some(Activity::Broadcast),
            Some(Activity::Broadcast)
        ),
        Some(("update", vec![1, 2]))
    );
}

#[test]
fn broadcast_started_during_download_waits_for_another_click() {
    let mut m = started(Some(Activity::Watch));
    assert_eq!(
        m.downloaded(vec![7], Some(Activity::Broadcast), Some(Activity::Watch)),
        None
    );
    let ready = UpdateStatus::Ready {
        version: "0.2.0".into(),
    };
    assert_eq!(m.status, ready);
    m.checked(None, Delivery::Install);
    assert_eq!(
        m.click(Some(Activity::Broadcast), None),
        Step::Confirm(Activity::Broadcast)
    );
    assert_eq!(m.status, ready);
    // 내려받은 것을 다시 받지 않고 설치한다.
    assert_eq!(
        m.click(Some(Activity::Broadcast), Some(Activity::Broadcast)),
        Step::Install("update", vec![7])
    );
}

#[test]
fn failure_stays_until_retry_or_a_different_release() {
    let mut m = started(None);
    m.failed(FailReason::Verify);
    let failed = UpdateStatus::Failed {
        version: "0.2.0".into(),
        reason: FailReason::Verify,
    };
    assert_eq!(m.status, failed);
    m.checked(found("0.2.0"), Delivery::Install);
    assert_eq!(m.status, failed);
    assert_eq!(m.click(None, None), Step::Recheck);

    m.failed(FailReason::Download);
    m.checked(found("0.2.1"), Delivery::Install);
    assert_eq!(m.status, available("0.2.1", Delivery::Install));
}

fn failed(version: &str, reason: FailReason) -> UpdateStatus {
    UpdateStatus::Failed {
        version: version.to_owned(),
        reason,
    }
}

/// 서명 확인에 실패한 뒤 다시 시도를 눌러 다시 확인하는 상태.
fn retrying() -> M {
    let mut m = started(None);
    m.failed(FailReason::Verify);
    assert_eq!(m.click(None, None), Step::Recheck);
    m
}

#[test]
fn retry_checks_again_before_downloading() {
    for reason in [
        FailReason::Download,
        FailReason::Verify,
        FailReason::Install,
    ] {
        let mut m = started(None);
        if reason == FailReason::Install {
            assert!(m.downloaded(vec![1], None, None).is_some());
        }
        m.failed(reason);
        assert_eq!(m.click(None, None), Step::Recheck, "{reason:?}");
        assert_eq!(m.status, downloading("0.2.0", None));
        // 다시 확인하는 동안에는 단추와 정기 확인 결과를 버린다.
        assert_eq!(m.click(None, None), Step::Nothing);
        m.checked(None, Delivery::Install);
        assert_eq!(m.status, downloading("0.2.0", None));
    }
}

#[test]
fn retry_needs_a_confirmation_before_checking_again() {
    let mut m = started(None);
    m.failed(FailReason::Download);
    assert_eq!(
        m.click(Some(Activity::Watch), None),
        Step::Confirm(Activity::Watch)
    );
    assert_eq!(m.status, failed("0.2.0", FailReason::Download));
    assert_eq!(
        m.click(Some(Activity::Watch), Some(Activity::Watch)),
        Step::Recheck
    );
}

#[test]
fn retry_downloads_what_the_new_check_found() {
    // 같은 버전을 고쳐 올렸거나 그사이 다른 버전이 나왔다.
    for version in ["0.2.0", "0.2.1"] {
        let mut m = retrying();
        assert_eq!(
            m.rechecked(Ok(Some((version.to_owned(), "fresh")))),
            Some("fresh")
        );
        assert_eq!(m.status, downloading(version, None));
        // 설치도 새로 확인한 것으로 한다.
        assert_eq!(
            m.downloaded(vec![2], None, None),
            Some(("fresh", vec![2])),
            "{version}"
        );
    }
}

#[test]
fn retry_without_a_newer_release_clears_the_failure() {
    let mut m = retrying();
    assert_eq!(m.rechecked(Ok(None)), None);
    assert_eq!(m.status, UpdateStatus::Idle);
    assert_eq!(m.update, None);
    assert_eq!(m.click(None, None), Step::Nothing);
}

#[test]
fn retry_that_cannot_check_stays_failed() {
    let mut m = retrying();
    assert_eq!(m.rechecked(Err(FailReason::Download)), None);
    assert_eq!(m.status, failed("0.2.0", FailReason::Download));
    // 또 누르면 또 확인한다.
    assert_eq!(m.click(None, None), Step::Recheck);
}

#[test]
fn only_the_nsis_installation_with_a_key_installs_by_itself() {
    assert_eq!(delivery(Some(BundleType::Nsis), "key"), Delivery::Install);
    assert_eq!(delivery(Some(BundleType::Nsis), ""), Delivery::Page);
    assert_eq!(delivery(Some(BundleType::Msi), "key"), Delivery::Page);
    assert_eq!(delivery(None, "key"), Delivery::Page);
}

#[test]
fn download_percent() {
    assert_eq!(percent(0, Some(200)), Some(0));
    assert_eq!(percent(199, Some(200)), Some(99));
    assert_eq!(percent(200, Some(200)), Some(100));
    assert_eq!(percent(300, Some(200)), Some(100));
    assert_eq!(percent(10, None), None);
    assert_eq!(percent(10, Some(0)), None);
}

#[test]
fn restart_cuts_off_broadcasting_before_watching() {
    assert_eq!(activity(false, false), None);
    assert_eq!(activity(false, true), Some(Activity::Watch));
    assert_eq!(activity(true, true), Some(Activity::Broadcast));
    assert!(Some(Activity::Broadcast) > Some(Activity::Watch));
    assert!(Some(Activity::Watch) > None);
}

#[test]
fn requested_checks_are_spaced_out() {
    let mut last = LastCheck::default();
    let start = Instant::now();
    assert!(last.recheck(start), "한 번도 확인하지 않았다");
    assert!(!last.recheck(start));
    assert!(!last.recheck(start + RECHECK_INTERVAL - Duration::from_millis(1)));
    assert!(last.recheck(start + RECHECK_INTERVAL));
    // 거절한 요청은 간격을 늘리지 않고, 받아들인 요청부터 다시 센다.
    assert!(!last.recheck(start + RECHECK_INTERVAL + Duration::from_secs(1)));
}

#[test]
fn development_builds_check_only_with_an_endpoint() {
    let url = Url::parse("http://127.0.0.1:1/latest.json").unwrap();
    assert!(checks(Some(&url)));
    assert_eq!(checks(None), !cfg!(debug_assertions));
}

#[test]
fn status_matches_the_frontend_type() {
    let json = |status: UpdateStatus| serde_json::to_value(status).unwrap();
    assert_eq!(
        json(UpdateStatus::Idle),
        serde_json::json!({"phase": "idle"})
    );
    assert_eq!(
        json(available("0.2.0", Delivery::Page)),
        serde_json::json!({"phase": "available", "version": "0.2.0", "delivery": "page"})
    );
    assert_eq!(
        json(downloading("0.2.0", None)),
        serde_json::json!({"phase": "downloading", "version": "0.2.0", "percent": null})
    );
    assert_eq!(
        json(UpdateStatus::Failed {
            version: "0.2.0".into(),
            reason: FailReason::Verify,
        }),
        serde_json::json!({"phase": "failed", "version": "0.2.0", "reason": "verify"})
    );
    assert_eq!(
        serde_json::from_str::<Activity>("\"broadcast\"").unwrap(),
        Activity::Broadcast
    );
}

// 아래는 가짜 업데이트 서버(127.0.0.1)와 시험마다 새로 만드는 임시 키로 실제 확인·내려받기·서명 검증을 돌린다.
// 설치는 하지 않는다.

const PACKAGE: &[u8] = b"fake installer bytes";

/// 설치 파일에 서명해 `.sig` 파일 내용(서명 상자의 base64)을 만든다. Tauri CLI가 만드는 것과 같은 모양이다.
fn sign(keys: &KeyPair, data: &[u8], version: &str) -> String {
    let comment = format!("timestamp:0\tfile:setup.exe\tversion:{version}");
    let signature = minisign::sign(
        Some(&keys.pk),
        &keys.sk,
        Cursor::new(data),
        Some(&comment),
        None,
    )
    .unwrap();
    STANDARD.encode(signature.into_string())
}

fn keys() -> KeyPair {
    KeyPair::generate_unencrypted_keypair().unwrap()
}

/// `/latest.json`과 `/setup.exe`를 주는 서버. `manifest`가 없으면 404(릴리스에 `latest.json`이 없을 때).
fn serve(manifest: Option<(&str, String)>, package: &'static [u8]) -> Url {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    let manifest = manifest.map(|(version, signature)| {
        serde_json::json!({
            "version": version,
            "platforms": {
                "windows-x86_64": { "signature": signature, "url": format!("{base}/setup.exe") }
            }
        })
        .to_string()
    });
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            respond(stream, manifest.as_deref(), package);
        }
    });
    Url::parse(&format!("{base}/latest.json")).unwrap()
}

fn respond(mut stream: TcpStream, manifest: Option<&str>, package: &[u8]) {
    let mut lines = BufReader::new(stream.try_clone().unwrap()).lines();
    let Some(Ok(request)) = lines.next() else {
        return;
    };
    for line in lines {
        if line.map_or(true, |l| l.is_empty()) {
            break;
        }
    }
    let body = match request.split(' ').nth(1) {
        Some("/latest.json") => manifest.map(str::as_bytes),
        Some("/setup.exe") => Some(package),
        _ => None,
    };
    let (status, body) = match body {
        Some(body) => ("200 OK", body),
        None => ("404 Not Found", &b""[..]),
    };
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(body);
}

/// 공개 키를 `keys`의 것으로 둔 앱. 버전은 이 crate의 것이다.
fn app(keys: &KeyPair) -> tauri::App<MockRuntime> {
    let pubkey = STANDARD.encode(keys.pk.to_box().unwrap().into_string());
    let mut context = mock_context(noop_assets());
    context.package_info_mut().version = env!("CARGO_PKG_VERSION").parse().unwrap();
    context.config_mut().plugins.0.insert(
        "updater".into(),
        serde_json::json!({
            "pubkey": pubkey,
            "endpoints": ["https://example.invalid/latest.json"],
            "requireSignedVersion": true,
        }),
    );
    mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context)
        .unwrap()
}

fn block_on<T>(future: impl Future<Output = T>) -> T {
    tauri::async_runtime::block_on(future)
}

/// 지금 버전보다 높은 버전.
fn newer(app: &tauri::App<MockRuntime>) -> String {
    let mut version = app.package_info().version.clone();
    version.minor += 1;
    version.to_string()
}

#[test]
fn newer_release_is_downloaded_and_verified() {
    let keys = keys();
    let app = app(&keys);
    let version = newer(&app);
    let url = serve(Some((&version, sign(&keys, PACKAGE, &version))), PACKAGE);
    assert!(!pubkey(app.handle()).is_empty());
    block_on(async {
        let update = check(app.handle(), Some(&url)).await.unwrap().unwrap();
        assert_eq!(update.version, version);
        assert_eq!(update.timeout, Some(DOWNLOAD_TIMEOUT));
        let mut percents = Vec::new();
        let package = download(&update, |p| percents.push(p)).await.unwrap();
        assert_eq!(package, PACKAGE);
        assert_eq!(percents.last(), Some(&100));
    });
}

#[test]
fn same_or_older_release_is_not_an_update() {
    let keys = keys();
    let app = app(&keys);
    let current = app.package_info().version.to_string();
    for version in [&current, "0.0.1", &format!("{current}-rc.1")] {
        let url = serve(Some((version, sign(&keys, PACKAGE, version))), PACKAGE);
        let found = block_on(check(app.handle(), Some(&url))).unwrap();
        assert!(found.is_none(), "{version}");
    }
}

#[test]
fn missing_manifest_is_an_error() {
    let keys = keys();
    let app = app(&keys);
    let url = serve(None, PACKAGE);
    assert!(block_on(check(app.handle(), Some(&url))).is_err());
}

#[test]
fn tampered_or_wrongly_signed_package_is_rejected() {
    let trusted = keys();
    let app = app(&trusted);
    let version = newer(&app);
    let cases = [
        // 서명한 뒤 파일이 바뀌었다.
        ("바뀐 파일", sign(&trusted, b"original installer", &version)),
        // 다른 키로 서명했다.
        ("다른 키", sign(&keys(), PACKAGE, &version)),
        // 옛 설치 파일의 서명을 새 버전이라고 알렸다.
        ("다른 버전", sign(&trusted, PACKAGE, "0.0.1")),
    ];
    for (case, signature) in cases {
        let url = serve(Some((&version, signature)), PACKAGE);
        block_on(async {
            let update = check(app.handle(), Some(&url)).await.unwrap().unwrap();
            assert_eq!(
                download(&update, |_| {}).await,
                Err(FailReason::Verify),
                "{case}"
            );
        });
    }
}
