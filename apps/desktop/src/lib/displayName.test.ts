import { describe, expect, it } from "vitest";
import {
  DISPLAY_NAME_ERRORS,
  displayNameError,
  initialDisplayName,
  normalizeDisplayName,
  shownDisplayNameError,
} from "./displayName";
import { applyLanguage } from "./i18n/index.svelte";
import { en, ko } from "./i18n/messages.gen";

const char = (code: number) => String.fromCodePoint(code);

// 규칙 시험은 src-tauri/src/display_name.rs의 시험과 같은 값을 쓴다.
describe("사용자 이름 규칙", () => {
  it("길이 경계", () => {
    for (const name of ["", "   ", "가", " a ", "가".repeat(10), "abcdefghij"]) {
      expect(displayNameError(name), name).toBe("length");
    }
    for (const name of ["가나", "a  b", "가".repeat(9), "abcdefghi"]) {
      expect(displayNameError(name), name).toBeNull();
    }
  });

  it("공백을 정리한 뒤 센다", () => {
    expect(normalizeDisplayName("  하늘  ")).toBe("하늘");
    expect(normalizeDisplayName("하늘   바다")).toBe("하늘 바다");
    // 탭·줄 바꿈·전각 공백·줄 바꿈 없는 공백도 공백이다.
    expect(normalizeDisplayName("\t하늘 " + char(0x3000) + "\n바다" + char(0xa0))).toBe("하늘 바다");
    expect(normalizeDisplayName("  abcd    efgh  ")).toBe("abcd efgh");
    expect(displayNameError("  abcd    efgh  ")).toBeNull();
  });

  it("허용 문자", () => {
    for (const name of ["가힣", "ㄱㅎ", "ㅏㅣ", "ㅋㅋ", "AZaz09", "a-b_c", "--", "__", "롤 Faker_1"]) {
      expect(displayNameError(name), name).toBeNull();
    }
  });

  it("금지 문자", () => {
    const names = ["하늘!", "a.b", "a@b", "(하늘)", "하늘😀", "ユーザー", "漢字", "café", "ａｂ", "１２", "하늘·바다", "a–b", "!"];
    for (const name of names) expect(displayNameError(name), name).toBe("chars");
    // 눈에 보이지 않거나 헷갈리는 문자: 조합형 자모(U+1100~), 호환 자모 범위 바로 밖, 폭 없는 공백, 제어 문자
    for (const code of [0x1112, 0x3130, 0x3164, 0x200b, 0xfeff, 0x7]) {
      expect(displayNameError("하늘" + char(code)), code.toString(16)).toBe("chars");
    }
  });

  it("짧은 이름 오류는 확인을 누른 뒤에만 보인다", () => {
    expect(shownDisplayNameError("", false)).toBeNull();
    expect(shownDisplayNameError("하", false)).toBeNull();
    expect(shownDisplayNameError("하", true)).toBe("length");
    expect(shownDisplayNameError("", true)).toBe("length");
    // 쓸 수 없는 문자와 긴 이름은 바로 보인다.
    expect(shownDisplayNameError("!", false)).toBe("chars");
    expect(shownDisplayNameError("가".repeat(10), false)).toBe("length");
    expect(shownDisplayNameError("하늘", true)).toBeNull();
  });

  it("오류 문구는 지금 화면 언어를 따른다", () => {
    applyLanguage("en");
    expect(DISPLAY_NAME_ERRORS.chars).toBe(en["displayName.chars"]);
    expect(DISPLAY_NAME_ERRORS.length).toBe(en["displayName.length"]);
    applyLanguage("ko");
    expect(DISPLAY_NAME_ERRORS.chars).toBe(ko["displayName.chars"]);
    expect(DISPLAY_NAME_ERRORS.length).toBe(ko["displayName.length"]);
  });

  it("기본 이름은 채워 두지 않는다", () => {
    const installId = "a1b2c3d4e5f6g7h8i9j0kA";
    expect(initialDisplayName({ installId, displayName: "사용자-a1b2" })).toBe("");
    expect(initialDisplayName({ installId, displayName: "이름이 아주 긴 사용자" })).toBe("이름이 아주 긴 사용자");
  });
});
