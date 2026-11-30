//! 사용자 이름(시그널링 Hello의 `display_name`) 규칙. 화면(`src/lib/displayName.ts`)과 같은 규칙이고, 여기가 최종 검증이다.
//!
//! - 앞뒤 공백은 지우고 가운데 연속 공백은 하나로 줄인다.
//! - 줄인 뒤 [`MIN_CHARS`]자 이상 [`MAX_CHARS`]자 이하(문자 단위, 한글 한 음절 = 1자).
//! - 한글(완성형 `가`-`힣`, 호환 자모 `ㄱ`-`ㅣ`), 영어 대소문자, 숫자, 공백, `-`, `_`만 쓴다.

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

impl NameError {
    /// 화면 오류(코드 `nameChars`·`nameLength`, 문장은 문구 사전 `backend.*`).
    pub fn into_cmd_error(self) -> CmdError {
        match self {
            Self::Chars => CmdError::coded(
                "nameChars",
                "Only Hangul, English letters, digits, spaces, hyphens (-) and underscores (_) are allowed.",
            ),
            Self::Length => CmdError::with_detail(
                "nameLength",
                format!("The name must be {MIN_CHARS} to {MAX_CHARS} characters long."),
                serde_json::json!({ "min": MIN_CHARS, "max": MAX_CHARS }),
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
        assert_eq!(normalize("   "), Err(NameError::Length));
        assert_eq!(normalize("가"), Err(NameError::Length));
        assert_eq!(normalize("가나").as_deref(), Ok("가나"));
        let nine = "가".repeat(9);
        assert_eq!(normalize(&nine).as_deref(), Ok(nine.as_str()));
        assert_eq!(normalize(&"가".repeat(10)), Err(NameError::Length));
        assert_eq!(normalize("abcdefghi").as_deref(), Ok("abcdefghi"));
        assert_eq!(normalize("abcdefghij"), Err(NameError::Length));
    }

    #[test]
    fn spaces_are_trimmed_and_collapsed_before_counting() {
        assert_eq!(normalize("  하늘  ").as_deref(), Ok("하늘"));
        assert_eq!(normalize("하늘   바다").as_deref(), Ok("하늘 바다"));
        // 탭·줄 바꿈·전각 공백·줄 바꿈 없는 공백도 공백이다.
        let spaced = format!(
            "\t하늘 {}\n바다{}",
            char::from_u32(0x3000).unwrap(),
            char::from_u32(0xa0).unwrap()
        );
        assert_eq!(normalize(&spaced).as_deref(), Ok("하늘 바다"));
        // 정리한 뒤 9자
        assert_eq!(normalize("  abcd    efgh  ").as_deref(), Ok("abcd efgh"));
        assert_eq!(normalize(" a "), Err(NameError::Length));
        assert_eq!(normalize("a  b").as_deref(), Ok("a b"));
    }

    #[test]
    fn allowed_characters() {
        for name in [
            "가힣",
            "ㄱㅎ",
            "ㅏㅣ",
            "ㅋㅋ",
            "AZaz09",
            "a-b_c",
            "--",
            "__",
            "롤 Faker_1",
        ] {
            assert_eq!(normalize(name).as_deref(), Ok(name), "{name}");
        }
    }

    #[test]
    fn forbidden_characters() {
        for name in [
            "하늘!",
            "a.b",
            "a@b",
            "(하늘)",
            "하늘😀",
            "ユーザー",
            "漢字",
            "café",
            "ａｂ",
            "１２",
            "하늘·바다",
            "a–b",
        ] {
            assert_eq!(normalize(name), Err(NameError::Chars), "{name:?}");
        }
        // 눈에 보이지 않거나 헷갈리는 문자: 조합형 자모(U+1100~), 호환 자모 범위 바로 밖, 폭 없는 공백, 제어 문자
        for code in [0x1112, 0x3130, 0x3164, 0x200b, 0xfeff, 0x7] {
            let name = format!("하늘{}", char::from_u32(code).unwrap());
            assert_eq!(normalize(&name), Err(NameError::Chars), "U+{code:04X}");
        }
        // 문자 오류가 길이 오류보다 먼저다.
        assert_eq!(normalize("!"), Err(NameError::Chars));
    }
}
