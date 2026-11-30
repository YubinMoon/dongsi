import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  setLanguage: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("$lib/api", () => ({ api: { setLanguage: mocks.setLanguage } }));
vi.mock("$lib/toast.svelte", () => ({ toast: mocks.toast }));
// 영어에 없는 키가 한국어로 보이는지 보려고 생성 사전의 en에서 한 키를 뺀다(나머지는 그대로).
vi.mock("./messages.gen", async (importOriginal) => {
  const real = await importOriginal<typeof import("./messages.gen")>();
  const { ["nameSetup.lead"]: _dropped, ...en } = real.en;
  return { ...real, en };
});

import { JOSA_KINDS } from "$lib/josa";
import {
  compile,
  JOSA_KINDS as COMPILE_JOSA_KINDS,
  PLACEHOLDER as COMPILE_PLACEHOLDER,
  flatten,
  placeholderNames,
  render,
  renderRust,
  validate,
} from "./compile.js";
import enSource from "./en.yml?raw";
import { PLACEHOLDER } from "./format";
import { applyLanguage, detectLanguage, initLanguage, isLanguage, language, setLanguage, t } from "./index.svelte";
import koSource from "./ko.yml?raw";
import generated from "./messages.gen.ts?raw";
import nativeGenerated from "../../../src-tauri/src/native_text.gen.rs?raw";
import { parseYaml } from "./yaml.js";

const lf = (text: string) => text.replace(/\r\n/g, "\n");
const dict = (entries: Record<string, string>) => new Map(Object.entries(entries));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.setLanguage.mockResolvedValue(undefined);
  applyLanguage("ko");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("문구 사전(ko.yml·en.yml)", () => {
  const result = compile(lf(koSource), lf(enSource));

  it("검사를 통과하고 messages.gen.ts·native_text.gen.rs가 최신이다(아니면 npm run i18n)", () => {
    expect(lf(generated)).toBe(result.source);
    expect(lf(nativeGenerated)).toBe(result.rust);
    // 빠진 en 키는 실패가 아니다(한국어 문구가 대신 보인다). 수만 출력에 남긴다.
    console.info("문구 " + result.ko.size + "개 중 en에 없는 키 " + result.missing.length + "개");
  });

  it("en에는 ko에 없는 키가 없고, 둘 다 있는 키는 자리 표시 이름이 같다", () => {
    for (const [key, text] of result.en) {
      expect(result.ko.has(key), key).toBe(true);
      expect(placeholderNames(text).sort(), key).toEqual(placeholderNames(result.ko.get(key) ?? "").sort());
    }
  });

  it("빈 문구가 없고, en에 옮기지 않은 한국어가 없다", () => {
    for (const [key, text] of result.ko) expect(text.trim(), key).not.toBe("");
    for (const [key, text] of result.en) {
      expect(text.trim(), key).not.toBe("");
      expect(text, key).not.toMatch(/[가-힣ㄱ-ㅣ]/);
    }
  });

  it("영역마다 주석을 단다(ko.yml의 맨 위 키 바로 위 줄)", () => {
    const lines = lf(koSource).split("\n");
    for (const area of Object.keys(parseYaml(lf(koSource)))) {
      const at = lines.indexOf(area + ":");
      expect(lines[at - 1] ?? "", area).toMatch(/^# /);
    }
  });
});

describe("사전 검사(validate)", () => {
  it("en에 ko에 없는 키가 있으면 오류", () => {
    const { errors } = validate(dict({ "a.b": "가" }), dict({ "a.b": "A", "a.c": "C" }));
    expect(errors).toEqual(["en a.c: ko.yml에 없는 키"]);
  });

  it("자리 표시 이름이 다르면 오류(순서·조사 표시는 상관없다)", () => {
    const ko = dict({ "a.x": "{name:이/가} {count}명", "a.y": "{a} {b}" });
    expect(validate(ko, dict({ "a.x": "{count} {name}", "a.y": "{b} {a}" })).errors).toEqual([]);
    expect(validate(ko, dict({ "a.x": "{name}" })).errors).toEqual([
      "en a.x: 자리 표시가 ko와 다르다 (ko: {count, name}, en: {name})",
    ]);
  });

  it("모르는 조사, en의 조사 표시는 오류", () => {
    expect(validate(dict({ "a.x": "{name:와/과}" }), new Map()).errors[0]).toMatch(/^ko a\.x: 모르는 조사/);
    expect(validate(dict({ "a.x": "{name:'와/과}" }), new Map()).errors[0]).toMatch(/^ko a\.x: 모르는 조사/);
    expect(validate(dict({ "a.x": "{name:'(으)로}" }), new Map()).errors).toEqual([]);
    expect(validate(dict({ "a.x": "{name:이/가}" }), dict({ "a.x": "{name:이/가}" })).errors).toEqual([
      "en a.x: 조사 표시는 ko에서만 쓴다",
    ]);
  });

  it("native 영역은 en이 꼭 있어야 하고 조사 표시를 쓰지 않는다", () => {
    expect(validate(dict({ "native.title": "제목" }), new Map()).errors).toEqual([
      "en native.title: native 문구는 en.yml에도 있어야 한다",
    ]);
    expect(validate(dict({ "native.who": "{name:이/가}" }), dict({ "native.who": "{name}" })).errors).toEqual([
      "ko native.who: native 문구에는 조사 표시를 쓰지 않는다",
    ]);
    expect(validate(dict({ "native.a.b": "가" }), dict({ "native.a.b": "A" })).errors).toEqual([
      "ko native.a.b: native 키는 영역 아래 한 단계 camelCase",
    ]);
  });

  it("native 영역은 화면 사전에 넣지 않고 Rust 파일로 만든다", () => {
    const ko = dict({ "a.x": "가", "native.windowTitle": 'dongsi "시청"', "native.viewers": "시청자 {count}명" });
    const en = dict({ "a.x": "A", "native.windowTitle": 'dongsi "Watch"', "native.viewers": "Viewers: {count}" });
    expect(render(ko, en)).not.toContain("native.");
    const rust = renderRust(ko, en);
    expect(rust).toContain("pub enum Key {\n    WindowTitle,\n    Viewers,\n}");
    expect(rust).toContain("pub const ALL: [Key; 2] = [Key::WindowTitle, Key::Viewers];");
    expect(rust).toContain('        Key::WindowTitle => "dongsi \\"시청\\"",');
    expect(rust).toContain('        Key::Viewers => "Viewers: {count}",');
    expect(rust).not.toContain("a.x");
  });

  it("en에 없는 키는 오류가 아니라 missing", () => {
    const { errors, missing } = validate(dict({ "a.x": "가", "a.y": "나" }), dict({ "a.x": "A" }));
    expect(errors).toEqual([]);
    expect(missing).toEqual(["a.y"]);
  });

  it("영역·키를 점으로 이어 편다", () => {
    expect([...flatten({ a: { b: "1", c: { d: "2" } }, e: "3" })]).toEqual([
      ["a.b", "1"],
      ["a.c.d", "2"],
      ["e", "3"],
    ]);
  });

  it("생성기와 앱이 같은 자리 표시·조사 규칙을 쓴다", () => {
    expect(COMPILE_PLACEHOLDER.source).toBe(PLACEHOLDER.source);
    expect(COMPILE_JOSA_KINDS).toEqual([...JOSA_KINDS]);
  });
});

describe("시스템 언어", () => {
  it("ko로 시작하면 한국어, 아니면 영어", () => {
    for (const tag of ["ko", "ko-KR", "KO-kr", "ko_KR", " ko-KR "]) expect(detectLanguage(tag), tag).toBe("ko");
    for (const tag of ["en-US", "en", "ja-JP", "kok", "", null, undefined]) expect(detectLanguage(tag), String(tag)).toBe("en");
  });

  it("isLanguage는 ko·en만", () => {
    expect(isLanguage("ko")).toBe(true);
    expect(isLanguage("en")).toBe(true);
    for (const v of ["ja", "KO", "", null, undefined, 1]) expect(isLanguage(v), String(v)).toBe(false);
  });
});

describe("t", () => {
  it("지금 언어의 문구, 그 언어에 없는 키는 한국어", () => {
    expect(t("nameSetup.submit")).toBe("확인");
    applyLanguage("en");
    expect(t("nameSetup.submit")).toBe("Continue");
    expect(t("nameSetup.lead")).toBe("방송 목록과 시청자 목록에서 다른 사람에게 보이는 이름입니다. 나중에 설정에서 바꿀 수 있습니다.");
  });
});

describe("initLanguage", () => {
  it("저장한 언어가 시스템 언어보다 먼저다", () => {
    vi.stubGlobal("navigator", { language: "ko-KR" });
    expect(initLanguage("en")).toBe("en");
    expect(language()).toBe("en");
  });

  it("저장한 언어가 없으면(처음 실행·옛 상태 파일) 시스템 언어", () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    expect(initLanguage(null)).toBe("en");
    vi.stubGlobal("navigator", { language: "ko-KR" });
    expect(initLanguage(undefined)).toBe("ko");
  });

  it("<html lang>을 맞춘다", () => {
    const doc = { documentElement: { lang: "ko" } };
    vi.stubGlobal("document", doc);
    initLanguage("en");
    expect(doc.documentElement.lang).toBe("en");
    applyLanguage("ko");
    expect(doc.documentElement.lang).toBe("ko");
  });

  it("언어를 정하는 것만으로는 저장하지 않는다", () => {
    initLanguage("en");
    expect(mocks.setLanguage).not.toHaveBeenCalled();
  });
});

describe("setLanguage", () => {
  it("바로 바꾸고 저장한다", async () => {
    const saving = setLanguage("en");
    // 저장이 끝나기 전에 화면 문구가 먼저 바뀐다.
    expect(language()).toBe("en");
    expect(t("nameSetup.submit")).toBe("Continue");
    await saving;
    expect(mocks.setLanguage).toHaveBeenCalledExactlyOnceWith("en");
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("같은 언어면 아무것도 하지 않는다", async () => {
    await setLanguage("ko");
    expect(mocks.setLanguage).not.toHaveBeenCalled();
  });

  it("저장하지 못하면 고른 언어는 그대로 두고 그 언어로 알린다", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.setLanguage.mockRejectedValue({ message: "설정을 저장하지 못했습니다" });
    await setLanguage("en");
    expect(language()).toBe("en");
    expect(mocks.toast).toHaveBeenCalledExactlyOnceWith("Couldn't save the language setting.", "error");
  });
});
