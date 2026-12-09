import { beforeEach, describe, expect, it } from "vitest";
import { fingerprintBytes, formatAge, formatLatency, formatMbps, formatPercent, qualityLabel } from "./format";
import { applyLanguage } from "./i18n/index.svelte";

beforeEach(() => applyLanguage("ko"));

describe("표시 형식", () => {
  it("방송한 시간", () => {
    const start = 1_000_000;
    expect(formatAge(start, start * 1000 + 30_000)).toBe("방금");
    expect(formatAge(start, start * 1000 + 30 * 60_000)).toContain("30");
    expect(formatAge(start, start * 1000 + 90 * 60_000)).toMatch(/1.*30/);
    expect(formatAge(start, start * 1000 + 120 * 60_000)).toContain("2");
  });

  it("화질", () => {
    expect(qualityLabel({ height: 1080, fps: 60 })).toBe("1080p · 60fps");
  });

  it("비트레이트·지연·손실", () => {
    expect(formatMbps(7000)).toBe("7.00 Mbps");
    expect(formatMbps(310)).toBe("0.31 Mbps");
    expect(formatMbps(null)).toBe("—");
    expect(formatLatency(43.4)).toBe("43 ms");
    expect(formatLatency(1900)).toBe("1.9 s");
    expect(formatLatency(null)).toBe("—");
    expect(formatPercent(0)).toBe("0.0%");
    expect(formatPercent(null)).toBe("—");
  });

  it("지문 칸", () => {
    expect(fingerprintBytes("AB:CD:EF")).toEqual(["AB", "CD", "EF"]);
  });
});
