//! 앱 상태 파일(`<앱 데이터 폴더>/state.json`).
//!
//! - 처음 실행하면 설치 ID를 만들어 바로 저장한다.
//! - 사용자가 이름([`crate::display_name`])을 정하기 전에는 기본 이름 `사용자-<설치 ID 앞 4자>`를 둔다.
//! - 홈의 처음 실행 안내(서버 없음 카드)는 사용자가 닫거나 서버가 하나라도 저장되면 끝나고, 다시 보이지 않는다.
//! - 화면 언어(`language`)는 사용자가 고른 적이 있을 때만 들어간다. 없으면 화면이 시스템 언어로 고른다.
//! - 파일을 읽을 수 없으면 `state.json.broken-<시각>`으로 옮겨 두고 새로 시작한다.
//! - 저장은 임시 파일에 쓴 뒤 이름을 바꿔서, 중간에 꺼져도 파일이 깨지지 않게 한다.
//!
//! 기억한 방송 비밀번호도 이 파일에 평문으로 들어간다. 사용자 프로필 폴더라 다른 계정은
//! 읽을 수 없지만, 나중에 DPAPI 등으로 암호화할 대상이다.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use dongsi_core::{InstallId, ServerList};
use serde::{Deserialize, Deserializer, Serialize};

use crate::display_name;
use crate::error::{CmdError, CmdResult};

const FILE_NAME: &str = "state.json";
const STATE_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct State {
    pub version: u32,
    pub install_id: InstallId,
    /// 방송 목록에 보이는 이름.
    pub display_name: String,
    /// 사용자가 이름을 정했는가.
    #[serde(default)]
    pub display_name_set: bool,
    #[serde(default)]
    pub servers: ServerList,
    /// 홈의 처음 실행 안내가 끝났는가(사용자가 닫았거나 서버를 저장한 적이 있다). 한 번 끝나면 되돌리지 않는다.
    #[serde(default)]
    pub first_run_done: bool,
    /// 방송 소리 증폭(%, 100 = 그대로). 방송 중 화면에서 마지막으로 정한 값을 다음 방송에도 쓴다.
    #[serde(default = "default_audio_boost")]
    pub audio_boost: u32,
    /// 화면 언어. 고른 적이 없으면 `None`(화면이 시스템 언어로 고른다). 모르는 값도 `None`으로 읽는다.
    #[serde(
        default,
        deserialize_with = "lenient_language",
        skip_serializing_if = "Option::is_none"
    )]
    pub language: Option<Language>,
}

/// 화면 언어(`src/lib/types.ts`의 `Language`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    Ko,
    En,
}

/// 모르는 언어 값(다른 버전이 쓴 값 등) 때문에 상태 파일 전체를 버리지 않도록 `None`으로 읽는다.
fn lenient_language<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Language>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(d)?;
    Ok(value.and_then(|v| serde_json::from_value(v).ok()))
}

fn default_audio_boost() -> u32 {
    100
}

/// 이름을 정하기 전의 이름.
fn default_display_name(install_id: InstallId) -> String {
    let tag: String = install_id.to_string().chars().take(4).collect();
    format!("사용자-{tag}")
}

impl State {
    fn fresh() -> Self {
        let install_id = InstallId::generate();
        Self {
            version: STATE_VERSION,
            install_id,
            display_name: default_display_name(install_id),
            display_name_set: false,
            servers: ServerList::new(),
            first_run_done: false,
            audio_boost: default_audio_boost(),
            language: None,
        }
    }

    pub fn set_display_name(&mut self, name: &str) -> CmdResult<()> {
        self.display_name =
            display_name::normalize(name).map_err(display_name::NameError::into_cmd_error)?;
        self.display_name_set = true;
        Ok(())
    }

    /// 지금 이름이 정하기 전의 기본 이름(`사용자-<설치 ID 앞 4자>`)인가. 이름 입력 화면이 입력란을 비워 둔다.
    pub fn display_name_is_default(&self) -> bool {
        self.display_name == default_display_name(self.install_id)
    }

    /// 앱을 쓰기 전에 이름을 물어야 하는가: 정한 적이 없거나, 저장된 이름이 규칙에 맞지 않는다.
    pub fn needs_display_name(&self) -> bool {
        !self.display_name_set || !self.display_name_is_valid()
    }

    fn display_name_is_valid(&self) -> bool {
        display_name::normalize(&self.display_name).is_ok_and(|name| name == self.display_name)
    }

    /// 서버가 하나라도 있으면 처음 실행 안내를 끝낸다. 나중에 서버를 모두 지워도 끝난 채로 둔다.
    fn end_first_run_if_has_server(&mut self) {
        if !self.servers.is_empty() {
            self.first_run_done = true;
        }
    }

    /// `displayNameSet`이 없던 때의 상태 파일: 기본 이름이 아니고 규칙에 맞는 이름은 사용자가 정한 것으로 본다.
    fn adopt_chosen_name(&mut self) {
        if !self.display_name_set
            && self.display_name != default_display_name(self.install_id)
            && self.display_name_is_valid()
        {
            self.display_name_set = true;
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
                Ok(mut state) => {
                    state.adopt_chosen_name();
                    // `firstRunDone`이 없던 때의 상태 파일에 서버가 있으면 처음 실행이 아니다.
                    state.end_first_run_if_has_server();
                    state
                }
                Err(err) => {
                    let backup = path.with_extension(format!("json.broken-{}", unix_time()));
                    eprintln!(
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
    /// 서버를 저장하는 곳이 여럿(서버 추가, 초대 코드, Discord 참가 등)이라 처음 실행 안내는 여기서 끝낸다.
    pub fn update<T>(&mut self, f: impl FnOnce(&mut State) -> CmdResult<T>) -> CmdResult<T> {
        let before = self.state.clone();
        let result = f(&mut self.state);
        if result.is_err() {
            self.state = before;
            return result;
        }
        self.state.end_first_run_if_has_server();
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
    use dongsi_core::{AddOutcome, ServerAddr, ServerId};

    use super::*;

    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            let dir =
                std::env::temp_dir().join(format!("dongsi-store-test-{}", InstallId::generate()));
            Self(dir)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn creates_state_and_keeps_install_id_across_restarts() {
        let dir = TempDir::new();
        let first = Store::open(&dir.0).unwrap();
        let id = first.state().install_id;
        assert!(first.state().display_name.starts_with("사용자-"));
        drop(first);

        let second = Store::open(&dir.0).unwrap();
        assert_eq!(second.state().install_id, id);
    }

    #[test]
    fn update_persists_and_rolls_back_on_error() {
        let dir = TempDir::new();
        let mut store = Store::open(&dir.0).unwrap();
        store.update(|s| s.set_display_name("  하늘  ")).unwrap();
        assert!(store.update(|s| s.set_display_name("   ")).is_err());
        assert_eq!(store.state().display_name, "하늘");

        let reopened = Store::open(&dir.0).unwrap();
        assert_eq!(reopened.state().display_name, "하늘");
    }

    #[test]
    fn broken_file_is_backed_up_and_replaced() {
        let dir = TempDir::new();
        fs::create_dir_all(&dir.0).unwrap();
        fs::write(dir.0.join(FILE_NAME), b"{ not json").unwrap();

        let store = Store::open(&dir.0).unwrap();
        assert_eq!(store.state().version, STATE_VERSION);
        let backups = fs::read_dir(&dir.0)
            .unwrap()
            .filter_map(Result::ok)
            .filter(|e| e.file_name().to_string_lossy().contains("broken"))
            .count();
        assert_eq!(backups, 1);
    }

    #[test]
    fn set_display_name_normalizes_and_marks_chosen() {
        let mut state = State::fresh();
        assert!(state.needs_display_name());
        assert!(state.set_display_name(&"가".repeat(10)).is_err());
        assert!(state.set_display_name("하늘!").is_err());
        assert!(!state.display_name_set);

        assert!(state.display_name_is_default());

        state.set_display_name("  하늘   바다  ").unwrap();
        assert_eq!(state.display_name, "하늘 바다");
        assert!(state.display_name_set);
        assert!(!state.needs_display_name());
        assert!(!state.display_name_is_default());
    }

    #[test]
    fn default_name_chosen_by_the_user_is_kept() {
        let dir = TempDir::new();
        let mut store = Store::open(&dir.0).unwrap();
        let default = store.state().display_name.clone();
        store.update(|s| s.set_display_name(&default)).unwrap();

        let reopened = Store::open(&dir.0).unwrap();
        assert!(!reopened.state().needs_display_name());
    }

    /// `displayNameSet`이 없던 때의 상태 파일에 `name`을 넣고 연다. `None`이면 그때의 기본 이름.
    fn open_old_state(name: Option<&str>) -> State {
        let dir = TempDir::new();
        fs::create_dir_all(&dir.0).unwrap();
        let id = InstallId::generate();
        let name = name.map_or_else(|| default_display_name(id), str::to_owned);
        let json = serde_json::json!({
            "version": STATE_VERSION,
            "installId": id,
            "displayName": name,
        });
        fs::write(dir.0.join(FILE_NAME), json.to_string()).unwrap();

        let state = Store::open(&dir.0).unwrap().state().clone();
        assert_eq!(state.install_id, id, "옛 상태 파일을 그대로 읽는다");
        assert_eq!(state.display_name, name);
        // 다시 열어도 같다.
        assert_eq!(Store::open(&dir.0).unwrap().state(), &state);
        state
    }

    #[test]
    fn old_state_with_default_name_asks_once() {
        let state = open_old_state(None);
        assert!(!state.display_name_set);
        assert!(state.needs_display_name());
    }

    #[test]
    fn old_state_with_chosen_valid_name_does_not_ask() {
        for name in ["하늘", "Faker_1", "사용자-abcde"] {
            let state = open_old_state(Some(name));
            assert!(state.display_name_set, "{name}");
            assert!(!state.needs_display_name(), "{name}");
        }
    }

    #[test]
    fn old_state_with_invalid_name_asks() {
        for name in ["가", "이름이 아주 긴 사용자", "하늘!", "하늘  바다"] {
            let state = open_old_state(Some(name));
            assert!(!state.display_name_set, "{name}");
            assert!(state.needs_display_name(), "{name}");
        }
    }

    fn add_server(store: &mut Store) -> ServerId {
        let addr: ServerAddr = "dongsi.example.net".parse().unwrap();
        let outcome = store
            .update(|s| Ok(s.servers.add_manual(addr, None)?))
            .unwrap();
        match outcome {
            AddOutcome::Added(id) => id,
            other => panic!("새 서버가 아닙니다: {other:?}"),
        }
    }

    #[test]
    fn first_run_stays_until_dismissed() {
        let dir = TempDir::new();
        let mut store = Store::open(&dir.0).unwrap();
        assert!(!store.state().first_run_done);
        // 다른 설정을 바꾸거나 다시 켜는 것으로는 끝나지 않는다.
        store.update(|s| s.set_display_name("하늘")).unwrap();
        drop(store);

        let mut store = Store::open(&dir.0).unwrap();
        assert!(!store.state().first_run_done);
        store
            .update(|s| {
                s.first_run_done = true;
                Ok(())
            })
            .unwrap();

        assert!(Store::open(&dir.0).unwrap().state().first_run_done);
    }

    #[test]
    fn adding_a_server_ends_first_run_for_good() {
        let dir = TempDir::new();
        let mut store = Store::open(&dir.0).unwrap();
        let id = add_server(&mut store);
        assert!(store.state().first_run_done);

        store
            .update(|s| Ok(s.servers.remove(id).map(drop)?))
            .unwrap();
        assert!(store.state().servers.is_empty());
        assert!(store.state().first_run_done);
        assert!(Store::open(&dir.0).unwrap().state().first_run_done);
    }

    /// `firstRunDone`이 없던 때의 상태 파일(0.1.x): 서버가 있으면 끝난 것으로 보고, 없으면 안내를 보인다.
    #[test]
    fn old_state_without_first_run_field() {
        for has_server in [true, false] {
            let dir = TempDir::new();
            let mut store = Store::open(&dir.0).unwrap();
            if has_server {
                add_server(&mut store);
            }
            drop(store);

            let path = dir.0.join(FILE_NAME);
            let mut json: serde_json::Value =
                serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
            assert!(
                json.as_object_mut()
                    .unwrap()
                    .remove("firstRunDone")
                    .is_some()
            );
            fs::write(&path, json.to_string()).unwrap();

            let store = Store::open(&dir.0).unwrap();
            assert_eq!(store.state().first_run_done, has_server);
            assert_eq!(store.state().servers.len(), usize::from(has_server));
        }
    }

    /// `language`가 없던 때의 상태 파일: 고른 적이 없는 것으로 읽고, 저장할 때도 넣지 않는다.
    #[test]
    fn old_state_without_language_field() {
        let dir = TempDir::new();
        drop(Store::open(&dir.0).unwrap());
        let path = dir.0.join(FILE_NAME);
        let json: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert!(json.get("language").is_none(), "고르기 전에는 넣지 않는다");

        let store = Store::open(&dir.0).unwrap();
        assert_eq!(store.state().language, None);
    }

    #[test]
    fn language_persists_across_restarts() {
        let dir = TempDir::new();
        let mut store = Store::open(&dir.0).unwrap();
        store
            .update(|s| {
                s.language = Some(Language::En);
                Ok(())
            })
            .unwrap();
        drop(store);

        let json: serde_json::Value =
            serde_json::from_slice(&fs::read(dir.0.join(FILE_NAME)).unwrap()).unwrap();
        assert_eq!(json["language"], "en");
        assert_eq!(
            Store::open(&dir.0).unwrap().state().language,
            Some(Language::En)
        );
    }

    /// 모르는 언어 값은 고른 적이 없는 것으로 보고, 나머지 상태는 그대로 읽는다(깨진 파일로 옮기지 않는다).
    #[test]
    fn unknown_language_is_ignored() {
        for value in [
            serde_json::json!("ja"),
            serde_json::json!(1),
            serde_json::Value::Null,
        ] {
            let dir = TempDir::new();
            let mut store = Store::open(&dir.0).unwrap();
            store.update(|s| s.set_display_name("하늘")).unwrap();
            drop(store);

            let path = dir.0.join(FILE_NAME);
            let mut json: serde_json::Value =
                serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
            json["language"] = value.clone();
            fs::write(&path, json.to_string()).unwrap();

            let store = Store::open(&dir.0).unwrap();
            assert_eq!(store.state().language, None, "{value}");
            assert_eq!(store.state().display_name, "하늘", "{value}");
        }
    }

    #[test]
    fn chosen_name_that_breaks_the_rules_asks_again() {
        let mut state = State::fresh();
        state.display_name = "하늘!".into();
        state.display_name_set = true;
        assert!(state.needs_display_name());
    }
}
