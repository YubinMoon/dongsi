// 문구 사전 생성: ko.yml·en.yml → messages.gen.ts. apps/desktop에서 `npm run i18n`.
// --check: 파일을 쓰지 않고 messages.gen.ts가 최신인지만 본다(다르면 종료 코드 1, `npm run check`가 쓴다).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { compile, OUTPUT } from "./compile.js";

const dir = new URL(".", import.meta.url);
const read = (name) => readFileSync(new URL(name, dir), "utf8");
const out = new URL(OUTPUT, dir);
const check = process.argv.includes("--check");

let result;
try {
  result = compile(read("ko.yml"), read("en.yml"));
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}

const current = existsSync(out) ? readFileSync(out, "utf8").replace(/\r\n/g, "\n") : null;
const summary = "문구 " + result.ko.size + "개, en에 없는 키 " + result.missing.length + "개(한국어로 보임)";
if (check) {
  if (current !== result.source) {
    console.error(OUTPUT + "가 ko.yml·en.yml과 다릅니다. apps/desktop에서 npm run i18n으로 다시 만드세요.");
    process.exit(1);
  }
  console.log("문구 사전 최신: " + summary);
} else {
  if (current !== result.source) writeFileSync(out, result.source);
  console.log((current === result.source ? "그대로: " : "만듦: ") + OUTPUT + " (" + summary + ")");
}
