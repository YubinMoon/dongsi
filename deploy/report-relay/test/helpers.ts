import type { Deps, Env, Limiter } from "../src/handler";

/** 가짜 웹후크 주소(실제 Discord가 아니다). */
export const FAKE_WEBHOOK = "https://discord.test/api/webhooks/1/fake-token";

export function goodReport(overrides: Record<string, unknown> = {}) {
  return {
    schema: 1,
    app: { version: "0.2.0", protocol: 6 },
    situation: "watchError",
    summary: {
      os: "Windows 11 Pro 24H2 (빌드 26200.7171)",
      gpu: "NVIDIA GeForce RTX 4070 (드라이버 32.0.15.8157)",
      encoder: "h264_nvenc",
      errorCode: "mediaFailed",
      errorMessage: "미디어 연결에 실패했습니다.",
    },
    description: "보다가 화면이 멈췄어요",
    diagnostics: "=== 앱 ===\n버전: 0.2.0\n",
    ...overrides,
  };
}

export interface Call {
  url: string;
  init: RequestInit;
}

/** 차례로 응답을 돌려주는 가짜 fetch. 응답 대신 Error를 주면 던진다. */
export function fakeFetch(responses: (Response | Error)[]) {
  const calls: Call[] = [];
  const fetch = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (next === undefined) throw new Error("응답을 더 준비하지 않았습니다");
    if (next instanceof Error) throw next;
    return next;
  };
  return { fetch, calls };
}

export function fakeDeps(responses: (Response | Error)[]) {
  const { fetch, calls } = fakeFetch(responses);
  const sleeps: number[] = [];
  const logs: string[] = [];
  const deps: Deps = {
    fetch,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    log: (m) => logs.push(m),
    newId: () => "K7Q2XM",
    now: () => new Date("2026-11-29T06:00:00Z"),
  };
  return { deps, calls, sleeps, logs };
}

/** 정해진 횟수까지만 통과시키는 가짜 바인딩. 받은 key를 적는다. */
export function fakeLimiter(allow: number): Limiter & { keys: string[] } {
  const keys: string[] = [];
  return {
    keys,
    async limit({ key }) {
      keys.push(key);
      return { success: keys.length <= allow };
    },
  };
}

export function env(overrides: Partial<Env> = {}): Env {
  return { DISCORD_WEBHOOK_URL: FAKE_WEBHOOK, ...overrides };
}

export function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://dongsi-report.example.workers.dev/v1/report", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.7", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

export const ok = () => new Response(JSON.stringify({ id: "1" }), { status: 200 });
