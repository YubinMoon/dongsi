import { describe, expect, it } from "vitest";
import { handle, readCapped } from "../src/handler";
import * as entry from "../src/index";
import { MAX_BODY_BYTES } from "../src/report";
import { env, fakeDeps, fakeLimiter, goodReport, ok, post } from "./helpers";

async function body(res: Response) {
  return res.json() as Promise<Record<string, unknown>>;
}

describe("handle", () => {
  it("맞는 제보를 Discord로 넘기고 번호를 돌려준다", async () => {
    const { deps, calls } = fakeDeps([ok()]);
    const res = await handle(post(goodReport()), env(), deps);
    expect(res.status).toBe(200);
    expect(await body(res)).toEqual({ id: "K7Q2XM" });
    expect(res.headers.get("Content-Type")).toContain("application/json");
    expect(calls).toHaveLength(1);
  });

  it("다른 경로는 404, 다른 메서드는 405", async () => {
    const { deps, calls } = fakeDeps([]);
    const r1 = await handle(new Request("https://x.test/"), env(), deps);
    expect(r1.status).toBe(404);
    expect(await body(r1)).toEqual({ error: "notFound" });
    const r2 = await handle(new Request("https://x.test/v1/report"), env(), deps);
    expect(r2.status).toBe(405);
    expect(r2.headers.get("Allow")).toBe("POST");
    expect(await body(r2)).toEqual({ error: "method" });
    expect(calls).toHaveLength(0);
  });

  it("크기 상한: Content-Length와 실제 본문 모두 본다", async () => {
    const { deps, calls } = fakeDeps([]);
    const big = post("x", { "Content-Length": String(MAX_BODY_BYTES + 1) });
    const r1 = await handle(big, env(), deps);
    expect(r1.status).toBe(413);
    expect(await body(r1)).toEqual({ error: "tooLarge" });

    const huge = JSON.stringify(goodReport({ diagnostics: "a".repeat(MAX_BODY_BYTES) }));
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(huge));
        c.close();
      },
    });
    const req = new Request("https://x.test/v1/report", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    const r2 = await handle(req, env(), deps);
    expect(r2.status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it("readCapped는 상한까지 읽는다", async () => {
    const r = new Request("https://x.test/", { method: "POST", body: "12345" });
    expect(await readCapped(r, 5)).toEqual(new TextEncoder().encode("12345"));
    const r2 = new Request("https://x.test/", { method: "POST", body: "123456" });
    expect(await readCapped(r2, 5)).toBeNull();
  });

  it("JSON이 아니면 badRequest, 버전이 틀리면 badVersion", async () => {
    const { deps } = fakeDeps([]);
    const r1 = await handle(post("{"), env(), deps);
    expect(r1.status).toBe(400);
    expect(await body(r1)).toEqual({ error: "badRequest" });
    const r2 = await handle(post(goodReport({ app: { version: "x", protocol: 6 } })), env(), deps);
    expect(r2.status).toBe(400);
    expect(await body(r2)).toEqual({ error: "badVersion" });
    const bad = new Uint8Array([0x7b, 0xff, 0x7d]);
    const r3 = await handle(new Request("https://x.test/v1/report", { method: "POST", body: bad }), env(), deps);
    expect(await body(r3)).toEqual({ error: "badRequest" });
  });

  it("IP별·전체 횟수 제한(429 + Retry-After)", async () => {
    const ip = fakeLimiter(1);
    const all = fakeLimiter(10);
    const { deps } = fakeDeps([ok()]);
    const e = env({ IP_LIMITER: ip, GLOBAL_LIMITER: all });
    expect((await handle(post(goodReport()), e, deps)).status).toBe(200);
    const r = await handle(post(goodReport()), e, deps);
    expect(r.status).toBe(429);
    expect(r.headers.get("Retry-After")).toBe("60");
    expect(await body(r)).toEqual({ error: "rateLimited" });
    expect(ip.keys).toEqual(["203.0.113.7", "203.0.113.7"]);
    // IP에서 막히면 전체 제한은 세지 않는다.
    expect(all.keys).toEqual(["all"]);

    const full = fakeLimiter(0);
    const r2 = await handle(post(goodReport()), env({ GLOBAL_LIMITER: full }), fakeDeps([]).deps);
    expect(r2.status).toBe(429);
  });

  it("바인딩이 없으면 제한 없이 보낸다", async () => {
    const { deps } = fakeDeps([ok(), ok()]);
    for (let i = 0; i < 2; i++) expect((await handle(post(goodReport()), env(), deps)).status).toBe(200);
  });

  it("웹후크 비밀 값이 없으면 503 unavailable", async () => {
    const { deps, calls } = fakeDeps([]);
    const r = await handle(post(goodReport()), env({ DISCORD_WEBHOOK_URL: "" }), deps);
    expect(r.status).toBe(503);
    expect(await body(r)).toEqual({ error: "unavailable" });
    expect(calls).toHaveLength(0);
  });

  it("Discord가 실패하면 502 upstream", async () => {
    const { deps } = fakeDeps([new Response("x", { status: 404 })]);
    const r = await handle(post(goodReport()), env(), deps);
    expect(r.status).toBe(502);
    expect(await body(r)).toEqual({ error: "upstream" });
  });
});

describe("진입점", () => {
  it("main 모듈은 default export만 둔다(Workers 런타임이 이름 있는 export를 진입점으로 읽는다)", () => {
    expect(Object.keys(entry)).toEqual(["default"]);
    expect(typeof entry.default.fetch).toBe("function");
  });
});
