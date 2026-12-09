import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  setLanguage: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("$lib/api", () => ({ api: { setLanguage: mocks.setLanguage } }));
vi.mock("$lib/toast.svelte", () => ({ toast: mocks.toast }));

import { JOSA_KINDS } from "$lib/josa";
import { compile, JOSA_KINDS as COMPILE_JOSA_KINDS, PLACEHOLDER as COMPILE_PLACEHOLDER, placeholderNames, validate } from "./compile.js";
import enSource from "./en.yml?raw";
import { PLACEHOLDER } from "./format";
import { applyLanguage, detectLanguage, initLanguage, language, setLanguage, t, tryT } from "./index.svelte";
import koSource from "./ko.yml?raw";
import generated from "./messages.gen.ts?raw";
import { parseYaml } from "./yaml.js";

// 데스크톱 앱(apps/desktop/src/lib/i18n/i18n.test.ts)에서 모바일 앱에 없는 부분(native 영역, Rust 생성)을 뺐다.

const lf = (text: string) => text.replace(/\r\n/g, "\n");
const dict = (entries: Record<string, string>) => new Map(Object.entries(entries));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.setLanguage.mockResolvedValue(undefined);
  applyLanguage("ko");
});

describe("문구 사전(ko.yml·en.yml)", () => {
  const result = compile(lf(koSource), lf(enSource));

  it("검사를 통과하고 messages.gen.ts가 최신이다(아니면 npm run i18n)", () => {
    expect(lf(generated)).toBe(result.source);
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

  it("권하는 말(Tip)은 '~해 보아요' 말투다", () => {
    for (const [key, text] of result.ko) {
      if (/Tip$/.test(key)) expect(text, key).toMatch(/보아요\.$/);
    }
  });
});

describe("사전 검사(validate)", () => {
  it("en에 ko에 없는 키가 있으면 오류", () => {
    const { errors } = validate(dict({ "a.b": "가" }), dict({ "a.b": "A", "a.c": "C" }));
    expect(errors).toEqual(["en a.c: ko.yml에 없는 키"]);
  });

  it("en에 없는 키는 오류가 아니라 missing", () => {
    const { errors, missing } = validate(dict({ "a.x": "가", "a.y": "나" }), dict({ "a.x": "A" }));
    expect(errors).toEqual([]);
    expect(missing).toEqual(["a.y"]);
  });

  it("생성기와 앱이 같은 자리 표시·조사 규칙을 쓴다", () => {
    expect(COMPILE_PLACEHOLDER.source).toBe(PLACEHOLDER.source);
    expect(COMPILE_JOSA_KINDS).toEqual([...JOSA_KINDS]);
  });
});

describe("언어", () => {
  it("시스템 언어가 ko로 시작하면 한국어, 아니면 영어", () => {
    for (const tag of ["ko", "ko-KR", "ko_KR"]) expect(detectLanguage(tag), tag).toBe("ko");
    for (const tag of ["en-US", "ja-JP", "kok", "", null, undefined]) expect(detectLanguage(tag), String(tag)).toBe("en");
  });

  it("저장한 언어가 있으면 그것, 없으면 시스템 언어", () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    expect(initLanguage("ko")).toBe("ko");
    expect(initLanguage(null)).toBe("en");
    vi.unstubAllGlobals();
  });

  it("문구에 값과 조사를 넣는다", () => {
    expect(t("watch.endedBody", { name: "하린" })).toBe("하린이 다시 방송을 시작하면 자동으로 다시 연결합니다.");
    expect(t("watch.endedBody", { name: "도윤" })).toBe("도윤이 다시 방송을 시작하면 자동으로 다시 연결합니다.");
    expect(t("watch.endedBody", { name: "서아" })).toBe("서아가 다시 방송을 시작하면 자동으로 다시 연결합니다.");
    applyLanguage("en");
    expect(t("common.viewers", { count: 3 })).not.toMatch(/[가-힣]/);
  });

  it("tryT는 모르는 키에 null", () => {
    expect(tryT("backend.nope")).toBeNull();
    expect(tryT("backend.wrongPassword")).not.toBeNull();
  });

  it("언어를 바꾸면 저장하고, 저장하지 못하면 알린다", async () => {
    await setLanguage("en");
    expect(language()).toBe("en");
    expect(mocks.setLanguage).toHaveBeenCalledWith("en");
    mocks.setLanguage.mockRejectedValueOnce(new Error("disk"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await setLanguage("ko");
    expect(language()).toBe("ko");
    expect(mocks.toast).toHaveBeenCalledTimes(1);
  });
});
