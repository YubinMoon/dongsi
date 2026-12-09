import { describe, expect, it } from "vitest";
import { parseYaml } from "./yaml.js";

const yaml = (...lines: string[]) => lines.join("\n");

describe("문구 사전 YAML 읽기", () => {
  it("들여쓰기 맵, 주석, 따옴표", () => {
    const text = yaml(
      "# 머리 주석",
      "home:",
      "  # 영역 주석",
      "  title: 홈 # 값 뒤 주석",
      "  quoted: \"오류: {message}\"",
      "  single: 'it''s # 주석 아님'",
      "  escaped: \"줄\\n바꿈 \\\"따옴표\\\" \\\\\"",
      "  hash: C#과 100%",
      "",
      "  nested:",
      "    deep: 깊다",
      "settings:",
      "  language: 언어",
    );
    expect(parseYaml(text)).toEqual({
      home: {
        title: "홈",
        quoted: "오류: {message}",
        single: "it's # 주석 아님",
        escaped: "줄\n바꿈 \"따옴표\" \\",
        hash: "C#과 100%",
        nested: { deep: "깊다" },
      },
      settings: { language: "언어" },
    });
  });

  it("CRLF와 BOM", () => {
    expect(parseYaml(String.fromCharCode(0xfeff) + "a:\r\n  b: 값\r\n")).toEqual({ a: { b: "값" } });
  });

  it("문자열로 읽히지 않을 값은 따옴표를 요구한다", () => {
    for (const value of ["{name} 님", "- 목록", "[a]", "| 여러 줄", "> 접기", "*별", "&앵커", "!태그", "'열림", "\"열림", "true", "null", "~", "12", "1.5", "0x1F", ".inf", "a: b", "끝:"]) {
      expect(() => parseYaml("a:\n  b: " + value), value).toThrow(/ko.yml:2|yaml:2/);
    }
    expect(parseYaml("a:\n  b: \"12\"\n  c: '{name} 님'")).toEqual({ a: { b: "12", c: "{name} 님" } });
  });

  it("지원하지 않는 모양은 줄 번호와 함께 오류", () => {
    expect(() => parseYaml("a:\n\tb: 탭", "ko.yml")).toThrow("ko.yml:2: 들여쓰기에 탭");
    expect(() => parseYaml("a:\n  b: 1번\n  b: 2번", "ko.yml")).toThrow("ko.yml:3: 키가 겹칩니다: b");
    expect(() => parseYaml("a:\nb: 값", "ko.yml")).toThrow("ko.yml:1: 'a' 아래에 문구가 없습니다");
    expect(() => parseYaml("a:\n", "ko.yml")).toThrow("ko.yml:1: 'a' 아래에 문구가 없습니다");
    expect(() => parseYaml("a:\n    b: 넷\n  c: 둘", "ko.yml")).toThrow("ko.yml:3: 들여쓰기");
    expect(() => parseYaml("a-b: 값", "ko.yml")).toThrow("ko.yml:1: '키: 값'");
    expect(() => parseYaml("- 목록", "ko.yml")).toThrow("ko.yml:1");
    expect(() => parseYaml("a: \"끝 \\x\"", "ko.yml")).toThrow("이스케이프");
    expect(() => parseYaml("a: \"닫힘\" 뒤", "ko.yml")).toThrow("닫는 따옴표 뒤");
  });
});
