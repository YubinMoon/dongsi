// `--lang en`: 같은 시나리오를 영어 화면으로 찍는다. 시나리오의 대상 이름은 한국어로 적혀 있으므로
// 문구 사전(ko.yml → en.yml)으로 영어 이름을 찾는다. 사전에 없는 글(사용자 이름 같은 데이터)은 그대로 둔다.
import fs from "node:fs";
import { compile } from "../../src/lib/i18n/compile.js";

const HANGUL = /[가-힣]/;
/** 자리 표시. 조사 표시({name:이/가})까지 하나로 본다. */
const SLOT = /\{([A-Za-z_][A-Za-z0-9_]*)(?::[^}]*)?\}/g;
/** 숫자인 값만 들어가는 자리. 다른 문구(예: "업데이트 {progress}")와 헷갈리지 않게 한다. */
const NUMERIC = new Set(["version", "percent", "count", "port"]);
const skeleton = (s) => s.replace(SLOT, "#").replace(/\d+(?:\.\d+)*/g, "#");
export const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function createTranslator() {
  const read = (name) => fs.readFileSync(new URL("../../src/lib/i18n/" + name, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const { ko, en } = compile(read("ko.yml"), read("en.yml"));
  const entries = [...ko]
    .filter(([key]) => en.has(key))
    .map(([key, text]) => {
      const names = [];
      const parts = text.split(SLOT); // [글, 이름, 글, 이름, 글]
      let source = "";
      let literal = 0;
      parts.forEach((part, i) => {
        if (i % 2 === 0) {
          source += escapeRe(part);
          literal += part.length;
        } else {
          names.push(part);
          // 조사(받침에 따라 달라진다)는 자리 표시 값에 붙어 있으므로 뒤의 글자 앞까지를 값으로 본다.
          source += NUMERIC.has(part) ? "([0-9][0-9.]*)" : "(.+?)";
        }
      });
      return { text, en: en.get(key), names, literal, re: new RegExp("^" + source + "$") };
    });

  const render = (template, values) => template.replace(SLOT, (m, name) => values[name] ?? m);

  /** 화면에 나올 수 있는 영어 글(여럿일 수 있다). 모르는 글이면 [text]. */
  function candidates(text) {
    if (!HANGUL.test(text)) return [text];
    const exact = entries.filter((e) => e.text === text).map((e) => e.en);
    if (exact.length) return [...new Set(exact)];
    // 자리 표시가 든 문구: 글자가 가장 많이 겹치는 것을 고른다.
    const matched = entries.filter((e) => e.names.length && e.literal >= 2 && e.re.test(text));
    if (matched.length) {
      const best = Math.max(...matched.map((e) => e.literal));
      return [
        ...new Set(
          matched
            .filter((e) => e.literal === best)
            .map((e) => {
              const found = e.re.exec(text);
              const values = Object.fromEntries(e.names.map((n, i) => [n, candidates(found[i + 1])[0]]));
              return render(e.en, values);
            }),
        ),
      ];
    }
    // 문구의 일부만 적은 대상: 그 문구 전체의 영어(자리 표시는 아무 글).
    // 숫자가 든 대상은 숫자와 자리 표시를 같게 보고 찾는다.
    let part = entries.filter((e) => e.text.includes(text));
    if (!part.length) part = entries.filter((e) => skeleton(e.text).includes(skeleton(text)));
    const partial = part.map((e) => e.en);
    return partial.length ? [...new Set(partial)] : [text];
  }

  /** 대상의 이름·글: 영어 후보 가운데 하나(자리 표시가 남으면 아무 글). */
  function pattern(text, exact) {
    if (!HANGUL.test(text)) return text;
    const found = candidates(text);
    if (found.length === 1 && found[0] === text) return text;
    const body = found.map((c) => c.split(SLOT).map((p, i) => (i % 2 ? ".+?" : escapeRe(p))).join("")).join("|");
    // 문자열 대상과 달리 정규식은 앞뒤 공백(아이콘 옆 글자 등)을 다듬지 않으므로 직접 허용한다.
    return new RegExp(exact ? "^\\s*(?:" + body + ")\\s*$" : "(?:" + body + ")", exact ? "" : "i");
  }

  /** CSS 선택자·eval 소스 안의 따옴표로 감싼 한국어 문구를 첫 영어 후보로 바꾼다. */
  function quoted(source) {
    return source.replace(/(["'])([^"'\n]*[가-힣][^"'\n]*)\1/g, (m, q, inner) => {
      const [first] = candidates(inner);
      return first === inner ? m : q + first.replaceAll(q, "\\" + q) + q;
    });
  }

  return { candidates, pattern, quoted };
}
