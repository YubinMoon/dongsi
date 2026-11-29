import { describe, expect, it } from "vitest";
import {
  EMBED_LIMITS,
  EMBED_TOTAL_LIMIT,
  MAX_RETRY_WAIT_MS,
  RETRY_DELAY_MS,
  attachmentText,
  buildEmbed,
  buildForm,
  embedLength,
  escapeMarkdown,
  retryAfterMs,
  sendToDiscord,
  truncate,
} from "../src/discord";
import { parseReport, type Report } from "../src/report";
import { FAKE_WEBHOOK, fakeDeps, goodReport, ok } from "./helpers";

const NOW = new Date("2026-11-29T06:00:00Z");

function report(overrides: Record<string, unknown> = {}): Report {
  const r = parseReport(goodReport(overrides));
  if (typeof r === "string") throw new Error(r);
  return r;
}

const rateLimited = (retryAfter: number) =>
  new Response(JSON.stringify({ message: "You are being rate limited.", retry_after: retryAfter, global: false }), {
    status: 429,
    headers: { "Content-Type": "application/json" },
  });

describe("embed", () => {
  it("요약 칸을 채우고 빈 칸은 뺀다", () => {
    const e = buildEmbed(report({ summary: { encoder: "h264_amf" } }), "K7Q2XM", NOW);
    expect(e.title).toBe("제보 K7Q2XM");
    expect(e.timestamp).toBe(NOW.toISOString());
    expect(e.fields.map((f) => f.name)).toEqual(["앱 버전", "상황", "인코더"]);
    expect(e.fields[0].value).toBe("0.2.0 (프로토콜 6)");
    expect(e.fields[1].value).toBe("시청 오류");
  });

  it("설명이 없으면 (설명 없음)", () => {
    expect(buildEmbed(report({ description: "  " }), "K7Q2XM", NOW).description).toBe("(설명 없음)");
  });

  it("모든 칸을 상한까지 채워도 Discord 한도 6000자 안", () => {
    const long = "가".repeat(5000);
    const e = buildEmbed(
      report({
        description: "*".repeat(1000),
        summary: { os: "가".repeat(200), gpu: "*".repeat(500), encoder: "_".repeat(200), errorCode: "#".repeat(100), errorMessage: long.slice(0, 2000) },
      }),
      "K7Q2XM",
      NOW,
    );
    expect(embedLength(e)).toBeLessThanOrEqual(EMBED_TOTAL_LIMIT);
    expect([...e.description].length).toBeLessThanOrEqual(EMBED_LIMITS.description);
    for (const f of e.fields) expect([...f.value].length).toBeLessThanOrEqual(1024);
  });

  it("마크다운·멘션을 풀어 쓴다", () => {
    expect(escapeMarkdown("@everyone **굵게** [링크](x)")).toBe(
      "@" + String.fromCodePoint(0x200b) + "everyone \\*\\*굵게\\*\\* \\[링크\\]\\(x\\)",
    );
    expect(escapeMarkdown("<@123> # 제목")).toBe("\\<@" + String.fromCodePoint(0x200b) + "123\\> \\# 제목");
  });

  it("truncate는 코드 포인트로 자르고 …을 붙인다", () => {
    expect(truncate("가나다라", 4)).toBe("가나다라");
    expect(truncate("가나다라마", 4)).toBe("가나다…");
  });
});

describe("multipart", () => {
  it("payload_json에 멘션 막기·첨부 정보, files[0]에 설명과 진단 전체", async () => {
    const form = buildForm(report(), "K7Q2XM", NOW);
    const payload = JSON.parse(String(form.get("payload_json")));
    expect(payload.allowed_mentions).toEqual({ parse: [] });
    expect(payload.username).toBe("dongsi 제보");
    expect(payload.attachments).toEqual([{ id: 0, filename: "report-K7Q2XM.txt" }]);
    expect(payload.embeds).toHaveLength(1);
    const file = form.get("files[0]") as File;
    expect(file.name).toBe("report-K7Q2XM.txt");
    const text = await file.text();
    expect(text).toBe(attachmentText(report(), "K7Q2XM", NOW));
    expect(text).toContain("보다가 화면이 멈췄어요");
    expect(text).toContain("=== 앱 ===\n버전: 0.2.0");
  });
});

describe("첨부 파일", () => {
  it("머리(번호·시각·앱·상황) 뒤에 설명 전체와 진단을 그대로 둔다", () => {
    const description = "첫 줄\n" + "가".repeat(996); // 정확히 1000자
    const text = attachmentText(report({ description }), "K7Q2XM", NOW);
    const [head, rest] = text.split("\n=== 사용자 설명 ===\n");
    expect(head.split("\n")).toEqual([
      "dongsi 제보 K7Q2XM",
      "받은 시각: 2026-11-29T06:00:00.000Z (UTC)",
      "앱: 0.2.0 (프로토콜 6) · 상황: 시청 오류",
      "",
    ]);
    // embed는 설명 앞부분만이지만 파일에는 자르지 않은 전체가 들어간다.
    expect(rest.startsWith(description + "\n\n")).toBe(true);
    expect(text.endsWith("=== 앱 ===\n버전: 0.2.0\n")).toBe(true);
    const embed = buildEmbed(report({ description: "*".repeat(1000) }), "K7Q2XM", NOW);
    expect(embed.description.endsWith("…")).toBe(true);
    expect(attachmentText(report({ description: "*".repeat(1000) }), "K7Q2XM", NOW)).toContain("*".repeat(1000));
  });

  it("설명이 비면 (없음)", () => {
    expect(attachmentText(report({ description: " " }), "K7Q2XM", NOW)).toContain("=== 사용자 설명 ===\n(없음)\n");
  });
});

describe("retryAfterMs", () => {
  it("본문 retry_after(초) → 머리 Retry-After 순서", async () => {
    expect(await retryAfterMs(rateLimited(0.4))).toBe(400);
    expect(await retryAfterMs(new Response("x", { status: 429, headers: { "Retry-After": "2" } }))).toBe(2000);
    expect(await retryAfterMs(new Response("x", { status: 429 }))).toBeNull();
  });
});

describe("sendToDiscord", () => {
  it("?wait=true로 한 번 보내고 성공", async () => {
    const { deps, calls, sleeps } = fakeDeps([ok()]);
    expect(await sendToDiscord(FAKE_WEBHOOK, report(), "K7Q2XM", NOW, deps)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(FAKE_WEBHOOK + "?wait=true");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBeInstanceOf(FormData);
    expect(sleeps).toEqual([]);
  });

  it("429의 retry_after가 짧으면 기다렸다 다시 보낸다", async () => {
    const { deps, calls, sleeps } = fakeDeps([rateLimited(0.5), ok()]);
    expect(await sendToDiscord(FAKE_WEBHOOK, report(), "K7Q2XM", NOW, deps)).toBe(true);
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([500]);
    // 본문은 시도마다 새로 만든다.
    expect(calls[0].init.body).not.toBe(calls[1].init.body);
  });

  it("429의 retry_after가 길면 다시 보내지 않는다", async () => {
    const { deps, calls } = fakeDeps([rateLimited(MAX_RETRY_WAIT_MS / 1000 + 1)]);
    expect(await sendToDiscord(FAKE_WEBHOOK, report(), "K7Q2XM", NOW, deps)).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("5xx·네트워크 오류는 1초 뒤 한 번만 다시", async () => {
    const a = fakeDeps([new Response("x", { status: 502 }), ok()]);
    expect(await sendToDiscord(FAKE_WEBHOOK, report(), "K7Q2XM", NOW, a.deps)).toBe(true);
    expect(a.sleeps).toEqual([RETRY_DELAY_MS]);
    const b = fakeDeps([new Error("offline"), new Error("offline")]);
    expect(await sendToDiscord(FAKE_WEBHOOK, report(), "K7Q2XM", NOW, b.deps)).toBe(false);
    expect(b.calls).toHaveLength(2);
    const c = fakeDeps([new Response("x", { status: 500 }), new Response("x", { status: 500 })]);
    expect(await sendToDiscord(FAKE_WEBHOOK, report(), "K7Q2XM", NOW, c.deps)).toBe(false);
    expect(c.calls).toHaveLength(2);
  });

  it("404·401(웹후크 지워짐)은 다시 보내지 않는다", async () => {
    for (const status of [400, 401, 404]) {
      const { deps, calls } = fakeDeps([new Response("x", { status })]);
      expect(await sendToDiscord(FAKE_WEBHOOK, report(), "K7Q2XM", NOW, deps)).toBe(false);
      expect(calls).toHaveLength(1);
    }
  });

  it("로그에 웹후크 주소를 남기지 않는다", async () => {
    const { deps, logs } = fakeDeps([new Response("x", { status: 500 }), new Error("x")]);
    await sendToDiscord(FAKE_WEBHOOK, report(), "K7Q2XM", NOW, deps);
    expect(logs.length).toBeGreaterThan(0);
    for (const line of logs) expect(line).not.toContain("fake-token");
  });
});
