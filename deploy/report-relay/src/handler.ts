// dongsi 문제 제보 중계(Cloudflare Worker): 앱 → 이 Worker → Discord 웹후크. 요청 처리(진입점은 index.ts).
//
// POST /v1/report 하나만 받는다. 크기·형식·앱 버전을 검사하고, IP별·전체 횟수를 제한한 뒤 Discord로 넘기고
// 제보 번호를 돌려준다. 응답은 성공 `{ "id": "K7Q2XM" }`, 실패 `{ "error": "<코드>" }`(코드는 src/report.ts ErrorCode).
// 웹후크 주소는 비밀 값 DISCORD_WEBHOOK_URL로만 받는다(README.md).

import { sendToDiscord, type SendDeps } from "./discord";
import { MAX_BODY_BYTES, parseReport, type ErrorCode } from "./report";

export const PATH = "/v1/report";

/** Workers Rate Limiting 바인딩에서 쓰는 부분. */
export interface Limiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  DISCORD_WEBHOOK_URL?: string;
  /** IP별(CF-Connecting-IP) 횟수 제한. 바인딩이 없으면 건너뛴다. */
  IP_LIMITER?: Limiter;
  /** 전체 횟수 제한(웹후크 보호). 바인딩이 없으면 건너뛴다. */
  GLOBAL_LIMITER?: Limiter;
}

export interface Deps extends SendDeps {
  newId: () => string;
  now: () => Date;
}

const STATUS: Record<ErrorCode, number> = {
  notFound: 404,
  method: 405,
  tooLarge: 413,
  badRequest: 400,
  badVersion: 400,
  rateLimited: 429,
  unavailable: 503,
  upstream: 502,
};

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

export function fail(code: ErrorCode): Response {
  const headers: Record<string, string> = {};
  if (code === "rateLimited") headers["Retry-After"] = "60";
  if (code === "method") headers.Allow = "POST";
  return json(STATUS[code], { error: code }, headers);
}

/** 본문을 `max` 바이트까지 읽는다. 넘으면 null. */
export async function readCapped(request: Request, max: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

async function limited(limiter: Limiter | undefined, key: string): Promise<boolean> {
  if (!limiter) return false;
  const { success } = await limiter.limit({ key });
  return !success;
}

export async function handle(request: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== PATH) return fail("notFound");
  if (request.method !== "POST") return fail("method");

  const declared = request.headers.get("Content-Length");
  if (declared !== null && Number(declared) > MAX_BODY_BYTES) return fail("tooLarge");

  const webhook = env.DISCORD_WEBHOOK_URL?.trim();
  if (!webhook) {
    deps.log("DISCORD_WEBHOOK_URL이 없습니다");
    return fail("unavailable");
  }

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if ((await limited(env.IP_LIMITER, ip)) || (await limited(env.GLOBAL_LIMITER, "all"))) {
    return fail("rateLimited");
  }

  const bytes = await readCapped(request, MAX_BODY_BYTES);
  if (bytes === null) return fail("tooLarge");
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes));
  } catch {
    return fail("badRequest");
  }
  const report = parseReport(value);
  if (typeof report === "string") return fail(report);

  const id = deps.newId();
  const ok = await sendToDiscord(webhook, report, id, deps.now(), deps);
  if (!ok) return fail("upstream");
  deps.log(`제보 ${id} 전달 (앱 ${report.app.version}, ${report.situation})`);
  return json(200, { id });
}
