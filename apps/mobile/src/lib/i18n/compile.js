// 문구 사전(ko.yml·en.yml)을 앱이 읽는 TypeScript(messages.gen.ts)로 바꾼다. 데스크톱 앱(apps/desktop/src/lib/i18n/compile.js)에서
// 백엔드 문구(native 영역) 생성을 뺀 것이다. generate.mjs(npm run i18n)와 i18n.test.ts가 쓴다.
// 앱 코드에는 들어가지 않는다(앱은 messages.gen.ts만 읽는다).

import { parseYaml } from "./yaml.js";

/** @typedef {import("./yaml.js").Dict} Dict */

/** 자리 표시 {name} 또는 조사를 붙이는 {name:이/가}. format.ts의 PLACEHOLDER와 같다(i18n.test.ts가 확인). */
export const PLACEHOLDER = /\{([A-Za-z_][A-Za-z0-9_]*)(?::([^{}]+))?\}/g;
/** 조사 표시. josa.ts의 JOSA_KINDS와 같다(i18n.test.ts가 확인). */
export const JOSA_KINDS = ["이/가", "을/를", "은/는", "(으)로"];

/** 생성 파일 이름(이 폴더 안) */
export const OUTPUT = "messages.gen.ts";

/**
 * 맵을 "영역.키" → 문구로 편다(ko.yml에 적힌 순서).
 * @param {Dict} dict
 * @param {string} [prefix]
 * @param {Map<string, string>} [out]
 * @returns {Map<string, string>}
 */
export function flatten(dict, prefix = "", out = new Map()) {
  for (const [key, value] of Object.entries(dict)) {
    if (typeof value === "string") out.set(prefix + key, value);
    else flatten(value, prefix + key + ".", out);
  }
  return out;
}

/**
 * 문구의 자리 표시(나온 순서, 같은 이름도 모두).
 * @param {string} template
 * @returns {{ name: string; josa: string | null }[]}
 */
export function placeholders(template) {
  return [...template.matchAll(PLACEHOLDER)].map((m) => ({ name: m[1], josa: m[2] ?? null }));
}

/**
 * 자리 표시 이름(겹치지 않게, 나온 순서).
 * @param {string} template
 */
export function placeholderNames(template) {
  return [...new Set(placeholders(template).map((p) => p.name))];
}

/**
 * 사전 검사. 오류가 있으면 생성하지 않는다. en에 없는 키(missing)는 오류가 아니다(한국어 문구가 대신 보인다).
 * @param {Map<string, string>} ko
 * @param {Map<string, string>} en
 * @returns {{ errors: string[]; missing: string[] }}
 */
export function validate(ko, en) {
  const errors = [];
  for (const [key, text] of ko) {
    for (const p of placeholders(text)) {
      // 조사 표시: {name:이/가}, 작은따옴표로 감싸 붙이는 {name:'이/가}
      if (p.josa !== null && !JOSA_KINDS.includes(p.josa.replace(/^'/, ""))) {
        errors.push("ko " + key + ": 모르는 조사 {" + p.name + ":" + p.josa + "} (" + JOSA_KINDS.join(", ") + ")");
      }
    }
  }
  for (const [key, text] of en) {
    const base = ko.get(key);
    if (base === undefined) {
      errors.push("en " + key + ": ko.yml에 없는 키");
      continue;
    }
    if (placeholders(text).some((p) => p.josa !== null)) errors.push("en " + key + ": 조사 표시는 ko에서만 쓴다");
    const want = placeholderNames(base).sort().join(", ");
    const got = placeholderNames(text).sort().join(", ");
    if (want !== got) errors.push("en " + key + ": 자리 표시가 ko와 다르다 (ko: {" + want + "}, en: {" + got + "})");
  }
  const missing = [...ko.keys()].filter((key) => !en.has(key));
  return { errors, missing };
}

/**
 * messages.gen.ts 내용.
 * @param {Map<string, string>} ko
 * @param {Map<string, string>} en
 */
export function render(ko, en) {
  const q = (/** @type {string} */ s) => JSON.stringify(s);
  const keys = [...ko.keys()];
  const out = [
    "// 생성 파일: ko.yml·en.yml에서 \x60npm run i18n\x60(generate.mjs)이 만든다. 손으로 고치지 말고 yml을 고친 뒤 다시 만든다.",
    "// 최신인지는 \x60npm test\x60(i18n.test.ts)와 \x60npm run check\x60가 확인한다.",
    "",
    "/** 문구 키: ko.yml의 영역과 키를 점으로 이은 것 */",
    "export type MessageKey =",
    ...keys.map((key, i) => "  | " + q(key) + (i === keys.length - 1 ? ";" : "")),
    "",
    "/** 자리 표시가 있는 문구에 넘길 값 */",
    "export interface MessageParams {",
  ];
  for (const key of keys) {
    const text = /** @type {string} */ (ko.get(key));
    const names = placeholderNames(text);
    if (names.length) out.push("  " + q(key) + ": { " + names.map((n) => n + ": string | number;").join(" ") + " };");
  }
  out.push("}", "", "export const ko: Readonly<Record<MessageKey, string>> = {");
  for (const key of keys) out.push("  " + q(key) + ": " + q(/** @type {string} */ (ko.get(key))) + ",");
  out.push("};", "", "export const en: Readonly<Partial<Record<MessageKey, string>>> = {");
  for (const key of keys) {
    const text = en.get(key);
    if (text !== undefined) out.push("  " + q(key) + ": " + q(text) + ",");
  }
  out.push("};", "");
  return out.join("\n");
}


/**
 * ko.yml·en.yml 내용으로 messages.gen.ts 내용을 만든다. 사전에 오류가 있으면 던진다.
 * @param {string} koText
 * @param {string} enText
 * @returns {{ source: string; ko: Map<string, string>; en: Map<string, string>; missing: string[] }}
 */
export function compile(koText, enText) {
  const ko = flatten(parseYaml(koText, "ko.yml"));
  const en = flatten(parseYaml(enText, "en.yml"));
  const { errors, missing } = validate(ko, en);
  if (errors.length) throw new Error("문구 사전 오류:\n" + errors.map((e) => "  - " + e).join("\n"));
  return { source: render(ko, en), ko, en, missing };
}
