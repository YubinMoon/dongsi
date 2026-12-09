//! 닉네임(시그널링 Hello의 `display_name`) 규칙. 데스크톱 앱(`apps/desktop/src-tauri/src/display_name.rs`)과 같은 규칙이다.
//! 화면(`src/lib/nickname.ts`)도 같은 규칙으로 바로 알려 주고, 최종 검증은 여기서 한다.
//!
//! - 앞뒤 공백은 지우고 가운데 연속 공백은 하나로 줄인다.
//! - 줄인 뒤 [`MIN_CHARS`]자 이상 [`MAX_CHARS`]자 이하(문자 단위, 한글 한 음절 = 1자).
//! - 한글(완성형 `가`-`힣`, 호환 자모 `ㄱ`-`ㅣ`), 영어 대소문자, 숫자, 공백, `-`, `_`만 쓴다.

use serde_json::json;

use crate::error::CmdError;

pub const MIN_CHARS: usize = 2;
pub const MAX_CHARS: usize = 9;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NameError {
    /// 쓸 수 없는 문자가 있다.
    Chars,
    /// 길이가 범위를 벗어났다.
    Length,
}

impl From<NameError> for CmdError {
    fn from(e: NameError) -> Self {
        match e {
            NameError::Chars => CmdError::coded(
                "nameChars",
                "Only Hangul, English letters, digits, spaces, hyphens (-) and underscores (_) are allowed.",
            ),
            NameError::Length => CmdError::with_detail(
                "nameLength",
                format!("The name must be {MIN_CHARS} to {MAX_CHARS} characters long."),
                json!({ "min": MIN_CHARS, "max": MAX_CHARS }),
            ),
        }
    }
}

fn allowed(c: char) -> bool {
    matches!(c, '가'..='힣' | 'ㄱ'..='ㅣ' | ' ' | '-' | '_') || c.is_ascii_alphanumeric()
}

/// 공백을 정리한 이름. 규칙에 맞지 않으면 오류(문자 오류를 길이 오류보다 먼저 알린다).
pub fn normalize(name: &str) -> Result<String, NameError> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    if !name.chars().all(allowed) {
        return Err(NameError::Chars);
    }
    if !(MIN_CHARS..=MAX_CHARS).contains(&name.chars().count()) {
        return Err(NameError::Length);
    }
    Ok(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn length_boundaries() {
        assert_eq!(normalize(""), Err(NameError::Length));
        assert_eq!(normalize("유"), Err(NameError::Length));
        assert_eq!(normalize("유나").as_deref(), Ok("유나"));
        assert_eq!(
            normalize("가나다라마바사아자").as_deref(),
            Ok("가나다라마바사아자")
        );
        assert_eq!(normalize("가나다라마바사아자차"), Err(NameError::Length));
    }

    #[test]
    fn spaces_are_collapsed_and_chars_checked_first() {
        assert_eq!(normalize("  유  나 ").as_deref(), Ok("유 나"));
        assert_eq!(normalize("a_b-c 1").as_deref(), Ok("a_b-c 1"));
        assert_eq!(normalize("유나!"), Err(NameError::Chars));
        assert_eq!(normalize("!"), Err(NameError::Chars));
        assert_eq!(normalize("ㅎㅎ").as_deref(), Ok("ㅎㅎ"));
    }
}
