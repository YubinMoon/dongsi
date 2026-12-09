import { describe, expect, it } from "vitest";
import { collectStats, formatDiagnostics, viewerLatencyMs } from "./watchStats";

function report(entries: Record<string, unknown>[]): RTCStatsReport {
  return new Map(entries.map((e) => [e.id as string, e])) as unknown as RTCStatsReport;
}

const video = (t: number, bytes: number, frames: number) => ({
  id: "v",
  type: "inbound-rtp",
  kind: "video",
  timestamp: t,
  bytesReceived: bytes,
  framesDecoded: frames,
  frameWidth: 1920,
  frameHeight: 1080,
  framesPerSecond: 60,
  packetsLost: 1,
  packetsReceived: 99,
  jitterBufferDelay: frames * 0.02,
  jitterBufferEmittedCount: frames,
  totalDecodeTime: frames * 0.003,
  codecId: "c",
});

describe("시청 통계", () => {
  it("구간 값은 직전 측정과의 차로 구한다", () => {
    const first = collectStats(report([video(0, 0, 0), { id: "c", type: "codec", timestamp: 0, mimeType: "video/H264" }]), null);
    expect(first.stats.videoKbps).toBeNull();
    const pair = {
      id: "p",
      type: "candidate-pair",
      timestamp: 1000,
      nominated: true,
      state: "succeeded",
      currentRoundTripTime: 0.02,
      localCandidateId: "l",
      remoteCandidateId: "r",
    };
    const second = collectStats(
      report([
        video(1000, 875_000, 60),
        { id: "c", type: "codec", timestamp: 1000, mimeType: "video/H264" },
        pair,
        { id: "l", type: "local-candidate", timestamp: 1000, protocol: "udp", candidateType: "host" },
        { id: "r", type: "remote-candidate", timestamp: 1000, protocol: "udp", candidateType: "host" },
      ]),
      first.current,
    );
    const s = second.stats;
    expect(s.videoKbps).toBe(7000);
    expect(s.width).toBe(1920);
    expect(s.codec).toBe("H264");
    expect(s.connectionRoute).toBe("UDP · host→host");
    expect(s.rttMs).toBe(20);
    expect(s.videoJitterMs).toBeCloseTo(20);
    expect(s.decodeMsPerFrame).toBeCloseTo(3);
    expect(viewerLatencyMs(s)).toBe(33);
  });

  it("지연은 값이 다 있어야 구한다", () => {
    expect(viewerLatencyMs({ rttMs: null, videoJitterMs: 1, decodeMsPerFrame: 1 })).toBeNull();
  });

  it("진단 글", () => {
    const text = formatDiagnostics({
      appVersion: "0.2.2",
      broadcaster: "하린",
      server: "우리집",
      target: { width: 1920, height: 1080, fps: 60 },
      stats: null,
      latencyMs: null,
      loss: null,
      health: "healthOk",
      userAgent: "UA",
    });
    expect(text).toContain("dongsi mobile 0.2.2");
    expect(text).toContain("하린 @ 우리집 (target 1920x1080 60fps)");
    expect(text).toContain("stats: -");
  });
});
