//! 백엔드가 화면(WebView)을 거치지 않고 직접 보이는 문구: Discord 상태, 시청 창 제목.
//!
//! 문장은 화면 문구 사전과 같은 `ko.yml`·`en.yml`의 `native` 영역에 두고, `npm run i18n`이 만든
//! `native_text.gen.rs`(키 `Key`, 언어별 `ko`·`en`)를 넣어 쓴다. 언어는 `state.json`의 `language`이고,
//! 고른 적이 없으면 화면과 같이 시스템 언어(Windows 표시 언어가 한국어면 한국어, 아니면 영어)로 고른다.
//! 언어를 바꾸면([`set_language`]) 다음에 문구를 만들 때부터 따른다.

use std::sync::atomic::{AtomicU8, Ordering};

use crate::store::Language;

mod generated {
    include!("native_text.gen.rs");
}

pub use generated::Key;

/// 0: 고른 적 없음(시스템 언어), 1: 한국어, 2: 영어
static CHOSEN: AtomicU8 = AtomicU8::new(0);

/// 사용자가 고른 언어(`None`이면 시스템 언어를 따른다). 앱 시작 때와 언어를 바꿀 때 부른다.
pub fn set_language(language: Option<Language>) {
    let v = match language {
        None => 0,
        Some(Language::Ko) => 1,
        Some(Language::En) => 2,
    };
    CHOSEN.store(v, Ordering::Relaxed);
}

/// 지금 쓰는 언어.
pub fn language() -> Language {
    match CHOSEN.load(Ordering::Relaxed) {
        1 => Language::Ko,
        2 => Language::En,
        _ => system_language(),
    }
}

/// 지금 언어의 문구.
pub fn text(key: Key) -> &'static str {
    text_in(language(), key)
}

/// 이 언어의 문구.
pub fn text_in(language: Language, key: Key) -> &'static str {
    match language {
        Language::Ko => generated::ko(key),
        Language::En => generated::en(key),
    }
}

/// 자리 표시(`{name}`)에 값을 넣은 문구.
pub fn format_in(
    language: Language,
    key: Key,
    params: &[(&str, &dyn std::fmt::Display)],
) -> String {
    let mut out = text_in(language, key).to_owned();
    for (name, value) in params {
        out = out.replace(&format!("{{{name}}}"), &value.to_string());
    }
    out
}

/// Windows 표시 언어가 한국어면 한국어, 아니면 영어(화면의 `detectLanguage`처럼 한국어만 가린다).
#[cfg(windows)]
fn system_language() -> Language {
    // LANGID의 아래 10비트가 주 언어. LANG_KOREAN = 0x12
    let id = unsafe { windows::Win32::Globalization::GetUserDefaultUILanguage() };
    if id & 0x3ff == 0x12 {
        Language::Ko
    } else {
        Language::En
    }
}

#[cfg(not(windows))]
fn system_language() -> Language {
    Language::En
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_key_has_text_in_both_languages() {
        for key in Key::ALL {
            assert!(!text_in(Language::Ko, key).is_empty(), "{key:?}");
            assert!(!text_in(Language::En, key).is_empty(), "{key:?}");
            assert!(
                !text_in(Language::En, key)
                    .chars()
                    .any(|c| ('가'..='힣').contains(&c)),
                "{key:?}"
            );
        }
    }

    #[test]
    fn placeholders_are_filled() {
        assert_eq!(
            format_in(Language::Ko, Key::DiscordViewers, &[("count", &3)]),
            "시청자 3명"
        );
        assert_eq!(
            format_in(Language::En, Key::DiscordViewers, &[("count", &3)]),
            "Viewers: 3"
        );
    }
}
