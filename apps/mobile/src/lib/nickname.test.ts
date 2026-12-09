import { describe, expect, it } from "vitest";
import { initial, nicknameError, normalizeNickname } from "./nickname";

describe("닉네임", () => {
  it("앞뒤 공백을 지우고 연속 공백을 하나로", () => {
    expect(normalizeNickname("  하린   님 ")).toBe("하린 님");
  });

  it("2~9자, 한글·영어·숫자·공백·-·_", () => {
    expect(nicknameError("하린")).toBeNull();
    expect(nicknameError("ab_c-d 1")).toBeNull();
    expect(nicknameError("ㅎㅎ")).toBeNull();
    expect(nicknameError("하")).toBe("length");
    expect(nicknameError("가나다라마바사아자차")).toBe("length");
    expect(nicknameError("하린!")).toBe("chars");
    expect(nicknameError("!")).toBe("chars");
  });

  it("첫 글자", () => {
    expect(initial(" 하린")).toBe("하");
    expect(initial("")).toBe("?");
  });
});
