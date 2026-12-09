//! 내려받은 APK의 서명 검증.
//!
//! 데스크톱 업데이터(tauri-plugin-updater)와 같은 약속을 따른다.
//! - 공개 키(`plugins.dongsi-update.pubkey`)와 서명(`latest.json`의 `signature`, `.sig` 파일 내용)은 minisign
//!   공개 키 파일·서명 파일 내용을 base64로 감싼 것이다(`tauri signer`가 만드는 모양).
//! - 서명은 파일의 BLAKE2b 해시에 한 것(minisign `ED`, Tauri CLI 기본값)이라 파일을 조금씩 읽으며 확인한다.
//!   옛 방식(해시 없이 파일 전체에 서명)은 받지 않는다.
//! - 서명의 trusted comment에 든 `version:<버전>`이 `latest.json`의 버전과 같아야 한다(데스크톱의
//!   `requireSignedVersion: true`와 같다). `latest.json`은 서명되지 않으므로, 이것이 없으면 바꿔치기한
//!   `latest.json`이 새 버전 번호에 옛 릴리스의 서명된 APK를 짝지을 수 있다. 버전 없는 서명은 받지 않는다.
//!   APK에 서명할 때는 `tauri signer sign --app-version <버전> <apk>`로 버전을 넣는다.

use std::io::{self, Read};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use minisign_verify::{PublicKey, Signature};
use semver::Version;

#[derive(Debug)]
pub(crate) enum VerifyError {
    /// 서명이 맞지 않거나 형식이 잘못됐다.
    Invalid(String),
    /// 파일을 읽지 못했다.
    Io(io::Error),
}

/// 설정의 공개 키를 읽는다. 잘못된 키는 설정 오류다.
pub(crate) fn decode_public_key(pubkey: &str) -> Result<PublicKey, String> {
    let text = unwrap_base64(pubkey).map_err(|e| format!("pubkey: {e}"))?;
    PublicKey::decode(&text).map_err(|e| format!("pubkey: {e}"))
}

/// `reader`의 내용이 `key`로 만든 `signature`이고 서명에 든 버전이 `version`인지 확인한다.
pub(crate) fn verify(
    mut reader: impl Read,
    signature: &str,
    key: &PublicKey,
    version: &Version,
) -> Result<(), VerifyError> {
    let invalid = |e: &dyn std::fmt::Display| VerifyError::Invalid(e.to_string());
    let text = unwrap_base64(signature).map_err(|e| invalid(&e))?;
    let signature = Signature::decode(&text).map_err(|e| invalid(&e))?;
    // 해시 방식이 아니거나 다른 키의 서명이면 여기서 거절된다.
    let mut verifier = key.verify_stream(&signature).map_err(|e| invalid(&e))?;
    let mut buffer = vec![0u8; 64 * 1024];
    loop {
        match reader.read(&mut buffer) {
            Ok(0) => break,
            Ok(n) => verifier.update(&buffer[..n]),
            Err(e) if e.kind() == io::ErrorKind::Interrupted => {}
            Err(e) => return Err(VerifyError::Io(e)),
        }
    }
    verifier.finalize().map_err(|e| invalid(&e))?;
    // trusted comment는 위의 전체 서명(global signature)이 덮으므로 확인한 뒤에만 믿는다.
    match signed_version(signature.trusted_comment()) {
        None => Err(VerifyError::Invalid(
            "signature does not include the app version".into(),
        )),
        Some(signed) => match crate::manifest::parse_version(signed) {
            Ok(signed) if signed == *version => Ok(()),
            _ => Err(VerifyError::Invalid(format!(
                "signed for version {signed}, but the manifest announces {version}"
            ))),
        },
    }
}

/// Tauri CLI가 쓰는 trusted comment(`timestamp:…\tfile:…\tversion:…`)에서 버전을 꺼낸다.
fn signed_version(trusted_comment: &str) -> Option<&str> {
    trusted_comment
        .split('\t')
        .find_map(|field| field.strip_prefix("version:"))
}

fn unwrap_base64(text: &str) -> Result<String, String> {
    let bytes = STANDARD
        .decode(text.trim())
        .map_err(|e| format!("invalid base64: {e}"))?;
    String::from_utf8(bytes).map_err(|_| "not UTF-8 text".into())
}

#[cfg(test)]
pub(crate) mod tests {
    use std::io::Cursor;

    use minisign::KeyPair;

    use super::*;

    const APK: &[u8] = b"fake apk bytes";

    fn keys() -> KeyPair {
        KeyPair::generate_unencrypted_keypair().unwrap()
    }

    /// `tauri signer`의 공개 키 문자열(공개 키 파일의 base64).
    pub(crate) fn pubkey(keys: &KeyPair) -> String {
        STANDARD.encode(keys.pk.to_box().unwrap().into_string())
    }

    /// `tauri signer sign`이 만드는 `.sig` 내용. `comment`는 trusted comment.
    pub(crate) fn sign_with_comment(keys: &KeyPair, data: &[u8], comment: &str) -> String {
        let signature = minisign::sign(
            Some(&keys.pk),
            &keys.sk,
            Cursor::new(data),
            Some(comment),
            None,
        )
        .unwrap();
        STANDARD.encode(signature.into_string())
    }

    pub(crate) fn sign(keys: &KeyPair, data: &[u8], version: &str) -> String {
        let comment = format!("timestamp:0\tfile:dongsi.apk\tversion:{version}");
        sign_with_comment(keys, data, &comment)
    }

    fn check(data: &[u8], signature: &str, keys: &KeyPair, version: &str) -> Result<(), String> {
        let key = decode_public_key(&pubkey(keys)).unwrap();
        verify(
            Cursor::new(data),
            signature,
            &key,
            &Version::parse(version).unwrap(),
        )
        .map_err(|e| match e {
            VerifyError::Invalid(e) => e,
            VerifyError::Io(e) => panic!("io: {e}"),
        })
    }

    #[test]
    fn accepts_signed_file() {
        let keys = keys();
        let signature = sign(&keys, APK, "0.2.3");
        assert_eq!(check(APK, &signature, &keys, "0.2.3"), Ok(()));
    }

    #[test]
    fn accepts_v_prefixed_signed_version() {
        let keys = keys();
        let signature = sign(&keys, APK, "v0.2.3");
        assert_eq!(check(APK, &signature, &keys, "0.2.3"), Ok(()));
    }

    #[test]
    fn rejects_changed_file() {
        let keys = keys();
        let signature = sign(&keys, APK, "0.2.3");
        assert!(check(b"fake apk bytez", &signature, &keys, "0.2.3").is_err());
        assert!(check(b"", &signature, &keys, "0.2.3").is_err());
    }

    #[test]
    fn rejects_other_key() {
        let (trusted, other) = (keys(), keys());
        let signature = sign(&other, APK, "0.2.3");
        assert!(check(APK, &signature, &trusted, "0.2.3").is_err());
    }

    #[test]
    fn rejects_other_or_missing_signed_version() {
        let keys = keys();
        let old = sign(&keys, APK, "0.2.2");
        assert!(
            check(APK, &old, &keys, "0.2.3").is_err(),
            "옛 릴리스 서명을 새 버전으로 내세움"
        );
        let unversioned = sign_with_comment(&keys, APK, "timestamp:0\tfile:dongsi.apk");
        assert!(
            check(APK, &unversioned, &keys, "0.2.3").is_err(),
            "버전 없는 서명"
        );
    }

    #[test]
    fn rejects_malformed_signature() {
        let keys = keys();
        for signature in [
            "",
            "not base64!",
            "aGVsbG8=",
            &STANDARD.encode([0xff, 0xfe]),
        ] {
            assert!(
                check(APK, signature, &keys, "0.2.3").is_err(),
                "{signature:?}"
            );
        }
    }

    #[test]
    fn rejects_legacy_signature() {
        let keys = keys();
        // 해시 없이 파일 전체에 서명한 옛 방식("Ed"). minisign 0.10은 만들지 않으므로 해시 방식 서명의 알고리즘 표시를 바꾼다.
        let text = String::from_utf8(STANDARD.decode(sign(&keys, APK, "0.2.3")).unwrap()).unwrap();
        let mut lines: Vec<String> = text.lines().map(str::to_owned).collect();
        let mut raw = STANDARD.decode(&lines[1]).unwrap();
        assert_eq!(&raw[..2], b"ED");
        raw[1] = b'd';
        lines[1] = STANDARD.encode(raw);
        let legacy = STANDARD.encode(lines.join("\n") + "\n");
        assert!(check(APK, &legacy, &keys, "0.2.3").is_err());
    }

    #[test]
    fn read_errors_are_io_errors() {
        struct Broken;
        impl Read for Broken {
            fn read(&mut self, _: &mut [u8]) -> io::Result<usize> {
                Err(io::Error::other("disk"))
            }
        }
        let keys = keys();
        let key = decode_public_key(&pubkey(&keys)).unwrap();
        let signature = sign(&keys, APK, "0.2.3");
        let result = verify(Broken, &signature, &key, &Version::new(0, 2, 3));
        assert!(matches!(result, Err(VerifyError::Io(_))), "{result:?}");
    }

    #[test]
    fn rejects_malformed_public_key() {
        for key in [
            "",
            "not base64!",
            "aGVsbG8=",
            "dW50cnVzdGVkIGNvbW1lbnQ6IHgKUldR",
        ] {
            assert!(decode_public_key(key).is_err(), "{key:?}");
        }
    }

    /// `tauri signer generate --ci`로 만든 버리는 키와 `tauri signer sign --app-version 0.2.3`의 실제 출력
    /// (Tauri CLI 2.12.5). 개인 키는 저장소에 없다.
    const CLI_PUBKEY: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDdBRTNCOTRFRkMxRkVBM0IKUldRNzZoLzhUcm5qZWw1U1hVMDcveDlJU0hNa0tBbnJCYzlLVEJQYXNCWTdYbGFJbVBzeFJoUTIK";
    const CLI_SIGNATURE: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVRNzZoLzhUcm5qZWlpTmlsUWtUbm5xTXNNUFRLV09JVE1YYm9Jd3Zmd2k1NHd6YkhZbmlhc09MWE5XYTJjdnV3VXg4ank2THFXbkhub1R3U1BEeUpWdExsMmxzdG5UMmdjPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk2ODM2OTg2CWZpbGU6Zml4dHVyZS50eHQJdmVyc2lvbjowLjIuMwp6MEF2Vk1jMmI4eXg3dG1raXk1L0prL21oYmtBR09rZnZneHRWT0pNdnMwRi9Yd2JZdUZsc2h5NUQ1N01VQ2oyMWpaNXpubnY5Ymh0VnVuWkV2UGVCQT09Cg==";
    const CLI_FILE: &[u8] = b"dongsi update fixture\n";

    #[test]
    fn accepts_tauri_cli_signature() {
        let key = decode_public_key(CLI_PUBKEY).unwrap();
        let verify = |data: &[u8], version: &str| {
            verify(
                Cursor::new(data),
                CLI_SIGNATURE,
                &key,
                &Version::parse(version).unwrap(),
            )
        };
        assert!(verify(CLI_FILE, "0.2.3").is_ok());
        assert!(verify(b"dongsi update fixture", "0.2.3").is_err());
        assert!(verify(CLI_FILE, "0.2.4").is_err());
    }
}
