import { describe, expect, it } from "vitest";
import { format } from "./format";

describe("문구 자리 표시 채우기", () => {
  it("이름으로 채운다(같은 이름 여러 번, 숫자)", () => {
    expect(format("{name} 님, {count}명", { name: "하린", count: 3 })).toBe("하린 님, 3명");
    expect(format("{a}와 {a}", { a: "x" })).toBe("x와 x");
    expect(format("자리 표시 없음", {})).toBe("자리 표시 없음");
  });

  it("조사 표시는 값 뒤에 받침에 맞는 조사를 붙인다", () => {
    expect(format("{name:이/가} 방송을 시작했습니다", { name: "하린" })).toBe("하린이 방송을 시작했습니다");
    expect(format("{name:이/가} 방송을 시작했습니다", { name: "도윤" })).toBe("도윤이 방송을 시작했습니다");
    expect(format("{name:이/가} 나갔습니다", { name: "지우" })).toBe("지우가 나갔습니다");
    expect(format("{name:을/를} 지울까요?", { name: "민수 PC" })).toBe("민수 PC를 지울까요?");
    expect(format("{name:은/는} 끝났습니다", { name: "서연" })).toBe("서연은 끝났습니다");
    expect(format("{name:(으)로} 바꿉니다", { name: "서울" })).toBe("서울로 바꿉니다");
    expect(format("{name:(으)로} 바꿉니다", { name: "부산" })).toBe("부산으로 바꿉니다");
    expect(format("{n:이/가}", { n: 3 })).toBe("3이");
  });

  it("{name:'조사}는 작은따옴표로 감싸고 따옴표 앞 글자로 조사를 고른다", () => {
    expect(format("{name:'(으)로} 이미 저장된 서버입니다", { name: "우리집 서버" })).toBe("'우리집 서버'로 이미 저장된 서버입니다");
    expect(format("이미 {name:'(으)로} 저장된 주소입니다.", { name: "민수 PC" })).toBe("이미 '민수 PC'로 저장된 주소입니다.");
    expect(format("{name:'을/를}", { name: "하늘" })).toBe("'하늘'을");
  });

  it("값이 없는 자리 표시와 자리 표시가 아닌 중괄호는 그대로 둔다", () => {
    expect(format("{name} {other}", { name: "a" })).toBe("a {other}");
    expect(format("{ 공백 } {1x} {}", { name: "a" })).toBe("{ 공백 } {1x} {}");
  });
});
