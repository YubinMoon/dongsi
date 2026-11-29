import { describe, expect, it } from "vitest";
import { MAX_DESCRIPTION_CHARS, parseReport, charCount } from "../src/report";
import { ID_PATTERN, newReportId } from "../src/id";
import { goodReport } from "./helpers";

describe("parseReport", () => {
  it("맞는 요청을 읽는다", () => {
    const r = parseReport(goodReport());
    expect(typeof r).toBe("object");
    if (typeof r === "string") return;
    expect(r.app).toEqual({ version: "0.2.0", protocol: 6 });
    expect(r.situation).toBe("watchError");
    expect(r.summary.encoder).toBe("h264_nvenc");
  });

  it("summary는 없어도 되고 빈 칸은 버린다", () => {
    const r = parseReport(goodReport({ summary: undefined }));
    expect(typeof r === "object" && r.summary).toEqual({});
    const r2 = parseReport(goodReport({ summary: { os: " ", gpu: null } }));
    expect(typeof r2 === "object" && r2.summary).toEqual({});
  });

  it("앱 버전 형식이 틀리면 badVersion", () => {
    for (const version of ["0.2", "v0.2.0", "0.2.0 ", "0.2.0-", "1.2.3-a b", "9".repeat(40) + ".0.0", 2, null]) {
      expect(parseReport(goodReport({ app: { version, protocol: 6 } })), String(version)).toBe("badVersion");
    }
    expect(typeof parseReport(goodReport({ app: { version: "0.2.1-rc.1", protocol: 6 } }))).toBe("object");
  });

  it("필수 칸·타입·길이가 틀리면 badRequest", () => {
    const bad = [
      null,
      [],
      "x",
      goodReport({ schema: 2 }),
      goodReport({ app: undefined }),
      goodReport({ app: { version: "0.2.0", protocol: 1.5 } }),
      goodReport({ app: { version: "0.2.0", protocol: -1 } }),
      goodReport({ situation: "other" }),
      goodReport({ situation: "toString" }),
      goodReport({ summary: "x" }),
      goodReport({ summary: { os: 1 } }),
      goodReport({ summary: { errorCode: "a".repeat(101) } }),
      goodReport({ description: undefined }),
      goodReport({ description: "가".repeat(MAX_DESCRIPTION_CHARS + 1) }),
      goodReport({ diagnostics: "" }),
      goodReport({ diagnostics: 3 }),
    ];
    for (const b of bad) expect(parseReport(b), JSON.stringify(b)?.slice(0, 80)).toBe("badRequest");
  });

  it("설명 길이는 코드 포인트로 센다(이모지도 한 글자)", () => {
    const emoji = String.fromCodePoint(0x1f600).repeat(MAX_DESCRIPTION_CHARS);
    expect(charCount(emoji)).toBe(MAX_DESCRIPTION_CHARS);
    expect(typeof parseReport(goodReport({ description: emoji }))).toBe("object");
  });
});

describe("newReportId", () => {
  it("헷갈리는 글자 없는 6자", () => {
    for (let i = 0; i < 200; i++) {
      const id = newReportId();
      expect(id).toMatch(ID_PATTERN);
      expect(id).not.toMatch(/[ILOU]/);
    }
    expect(newReportId((b) => b.fill(0))).toBe("000000");
    expect(newReportId((b) => b.fill(255))).toBe("ZZZZZZ");
  });
});
