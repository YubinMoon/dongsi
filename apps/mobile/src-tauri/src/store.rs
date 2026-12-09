//! 앱 상태 파일(`<앱 데이터 폴더>/state.json`). 데스크톱 앱(`apps/desktop/src-tauri/src/store.rs`)을 줄인 것이다.
//!
//! - 처음 실행하면 설치 ID를 만들어 바로 저장한다.
//! - 닉네임은 첫 실행 화면(01)에서 정하기 전에는 없다(`None`). 서버에 보낼 때는 기본 이름 `시청자-<설치 ID 앞 4자>`를 쓴다.
//! - 서버 목록(주소·지문·이름·기억한 방송 비밀번호)은 `dongsi_core::ServerList`를 그대로 저장한다.
//! - 화면 언어(`language`)는 사용자가 고른 적이 있을 때만 들어간다.
//! - 업데이트 팝업(30)에서 "나중에"로 건너뛴 버전(`skippedUpdate`)은 건너뛴 적이 있을 때만 들어간다.
//! - 파일을 읽을 수 없으면 `state.json.broken-<시각>`으로 옮겨 두고 새로 시작한다.
//! - 저장은 임시 파일에 쓴 뒤 이름을 바꿔서, 중간에 꺼져도 파일이 깨지지 않게 한다.
//!
//! 기억한 방송 비밀번호도 이 파일에 평문으로 들어간다(앱 전용 폴더라 다른 앱은 읽을 수 없다).

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use dongsi_core::{InstallId, ServerList};
use serde::{Deserialize, Deserializer, Serialize};

use crate::error::{CmdError, CmdResult};
use crate::name;

const FILE_NAME: &str = "state.json";
const STATE_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct State {
    pub version: u32,
    pub install_id: InstallId,
    /// 사용자가 정한 닉네임. 정하기 전에는 없다.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub display_name: Option<String>,
    #[serde(default)]
    pub servers: ServerList,
    /// 화면 언어. 고른 적이 없으면 `None`(화면이 시스템 언어로 고른다). 모르는 값도 `None`으로 읽는다.
    #[serde(
        default,
        deserialize_with = "lenient_language",
        skip_serializing_if = "Option::is_none"
    )]
    pub language: Option<Language>,
    /// 업데이트 팝업(30)에서 "나중에"로 건너뛴 버전. 이보다 새 버전이 나올 때까지 팝업을 띄우지 않는다
    /// (화면의 `src/lib/update.ts`가 비교한다). 설정(28)의 [업데이트 확인]은 건너뛴 버전도 보인다.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub skipped_update: Option<String>,
}

/// 화면 언어(`src/lib/types.ts`의 `Language`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    Ko,
    En,
}

fn lenient_language<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Language>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(d)?;
    Ok(value.and_then(|v| serde_json::from_value(v).ok()))
}

impl State {
    fn fresh() -> Self {
        Self {
            version: STATE_VERSION,
            install_id: InstallId::generate(),
            display_name: None,
            servers: ServerList::new(),
            language: None,
            skipped_update: None,
        }
    }

    /// 서버에 보낼 이름: 정한 닉네임, 없으면(정하기 전) `시청자-<설치 ID 앞 4자>`.
    pub fn hello_name(&self) -> String {
        match &self.display_name {
            Some(name) => name.clone(),
            None => {
                let tag: String = self.install_id.to_string().chars().take(4).collect();
                format!("시청자-{tag}")
            }
        }
    }

    pub fn set_display_name(&mut self, raw: &str) -> CmdResult<String> {
        let name = name::normalize(raw)?;
        self.display_name = Some(name.clone());
        Ok(name)
    }

    /// 첫 실행 화면(01)을 보여야 하는가: 닉네임이 없거나 규칙에 맞지 않는다.
    pub fn needs_display_name(&self) -> bool {
        match &self.display_name {
            Some(name) => name::normalize(name).ok().as_deref() != Some(name.as_str()),
            None => true,
        }
    }
}

pub struct Store {
    path: PathBuf,
    state: State,
}

impl Store {
    pub fn open(dir: &Path) -> io::Result<Self> {
        fs::create_dir_all(dir)?;
        let path = dir.join(FILE_NAME);
        let state = match fs::read(&path) {
            Ok(bytes) => match serde_json::from_slice::<State>(&bytes) {
                Ok(state) => state,
                Err(err) => {
                    let backup = path.with_extension(format!("json.broken-{}", unix_time()));
                    tracing::warn!(
                        "상태 파일을 읽을 수 없어 {}(으)로 옮기고 새로 시작합니다: {err}",
                        backup.display()
                    );
                    fs::rename(&path, &backup)?;
                    State::fresh()
                }
            },
            Err(err) if err.kind() == io::ErrorKind::NotFound => State::fresh(),
            Err(err) => return Err(err),
        };
        let store = Self { path, state };
        store.save()?;
        Ok(store)
    }

    pub fn state(&self) -> &State {
        &self.state
    }

    /// 상태를 바꾸고 저장한다. `f`가 실패하거나 저장에 실패하면 바꾸기 전 상태로 되돌린다.
    pub fn update<T>(&mut self, f: impl FnOnce(&mut State) -> CmdResult<T>) -> CmdResult<T> {
        let before = self.state.clone();
        let result = f(&mut self.state);
        if result.is_err() {
            self.state = before;
            return result;
        }
        if let Err(err) = self.save() {
            self.state = before;
            return Err(CmdError::save_failed(&err));
        }
        result
    }

    fn save(&self) -> io::Result<()> {
        let json = serde_json::to_vec_pretty(&self.state)?;
        let tmp = self.path.with_extension("json.tmp");
        fs::write(&tmp, json)?;
        fs::rename(&tmp, &self.path)
    }
}

fn unix_time() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use dongsi_core::{Fingerprint, Invite, ServerAddr};

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "dongsi-mobile-store-{tag}-{}-{}",
            std::process::id(),
            unix_time()
        ));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn fresh_state_is_saved_and_reloaded() {
        let dir = temp_dir("fresh");
        let id = {
            let store = Store::open(&dir).unwrap();
            assert!(store.state().needs_display_name());
            assert!(store.state().hello_name().starts_with("시청자-"));
            store.state().install_id
        };
        let store = Store::open(&dir).unwrap();
        assert_eq!(store.state().install_id, id, "설치 ID는 다시 열어도 같다");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn servers_name_and_language_persist() {
        let dir = temp_dir("persist");
        {
            let mut store = Store::open(&dir).unwrap();
            store.update(|s| s.set_display_name(" 유나 ")).unwrap();
            let invite = Invite::for_server(
                vec!["example.com:7885".parse::<ServerAddr>().unwrap()],
                Fingerprint::from_bytes([9; 32]),
                Some("테스트".into()),
            )
            .unwrap();
            store.update(|s| Ok(s.servers.add_invite(&invite))).unwrap();
            store
                .update(|s| {
                    s.language = Some(Language::En);
                    Ok(())
                })
                .unwrap();
        }
        let store = Store::open(&dir).unwrap();
        let s = store.state();
        assert_eq!(s.display_name.as_deref(), Some("유나"));
        assert!(!s.needs_display_name());
        assert_eq!(s.language, Some(Language::En));
        let server = s.servers.iter().next().unwrap();
        assert_eq!(server.name, "테스트");
        assert_eq!(server.fingerprint, Some(Fingerprint::from_bytes([9; 32])));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn failed_update_is_rolled_back() {
        let dir = temp_dir("rollback");
        let mut store = Store::open(&dir).unwrap();
        let err = store.update(|s| s.set_display_name("!")).unwrap_err();
        assert_eq!(err.code(), Some("nameChars"));
        assert_eq!(store.state().display_name, None);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn broken_file_is_moved_aside() {
        let dir = temp_dir("broken");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(FILE_NAME), b"{not json").unwrap();
        let store = Store::open(&dir).unwrap();
        assert!(store.state().servers.is_empty());
        let moved = fs::read_dir(&dir)
            .unwrap()
            .filter_map(Result::ok)
            .any(|e| e.file_name().to_string_lossy().contains("broken-"));
        assert!(moved);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn skipped_update_persists() {
        let dir = temp_dir("skipped");
        {
            let mut store = Store::open(&dir).unwrap();
            assert_eq!(store.state().skipped_update, None);
            store
                .update(|s| {
                    s.skipped_update = Some("0.2.3".into());
                    Ok(())
                })
                .unwrap();
        }
        let store = Store::open(&dir).unwrap();
        assert_eq!(store.state().skipped_update.as_deref(), Some("0.2.3"));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn unknown_language_is_ignored() {
        let json = r#"{"version":1,"installId":"AQEBAQEBAQEBAQEBAQEBAQ","language":"fr"}"#;
        let s: State = serde_json::from_str(json).unwrap();
        assert_eq!(s.language, None);
        assert!(s.servers.is_empty());
    }
}
