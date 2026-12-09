/*
 * 시청 통계: RTCPeerConnection.getStats()에서 보여 줄 값을 뽑는다. 데스크톱 앱(apps/desktop/src/lib/watchStats.ts)의
 * collectStats를 화면(09)에 필요한 값만 남겨 줄였다. 값이 없으면 null(0으로 채우지 않는다).
 * "구간" 값(kbps·jitterMs·decodeMsPerFrame)은 직전 측정과의 차로 구한다.
 */

export interface WatchStats {
  width: number;
  height: number;
  fps: number | null;
  videoKbps: number | null;
  audioKbps: number | null;
  rttMs: number | null;
  /** 구간 평균 비디오 지터 버퍼 지연(ms) */
  videoJitterMs: number | null;
  /** 구간 평균 프레임당 디코딩 시간(ms) */
  decodeMsPerFrame: number | null;
  framesDecoded: number;
  freezeCount: number;
  videoPacketsLost: number | null;
  videoPacketsReceived: number | null;
  audioPacketsReceived: number;
  codec: string | null;
  decoder: string | null;
  /** 선택된 ICE 후보 쌍의 경로(예: "UDP · host→host") */
  connectionRoute: string | null;
  nackCount: number | null;
  pliCount: number | null;
}

type Stat = Record<string, unknown> & { id: string; type: string; timestamp: number };

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function kbps(cur: Stat | undefined, prev: Stat | undefined): number | null {
  if (!cur || !prev) return null;
  const a = num(cur.bytesReceived);
  const b = num(prev.bytesReceived);
  if (a === null || b === null) return null;
  const bytes = a - b;
  const ms = cur.timestamp - prev.timestamp;
  return ms > 0 && bytes >= 0 ? (bytes * 8) / ms : null;
}

function jitterMs(cur: Stat | undefined, prev: Stat | undefined): number | null {
  if (!cur) return null;
  const delay = num(cur.jitterBufferDelay);
  const count = num(cur.jitterBufferEmittedCount);
  if (delay === null || count === null) return null;
  const pd = prev ? (num(prev.jitterBufferDelay) ?? 0) : 0;
  const pc = prev ? (num(prev.jitterBufferEmittedCount) ?? 0) : 0;
  const dc = count - pc;
  return dc > 0 ? ((delay - pd) / dc) * 1000 : null;
}

function perFrameMs(cur: Stat | undefined, prev: Stat | undefined): number | null {
  if (!cur || !prev) return null;
  const total = num(cur.totalDecodeTime);
  const count = num(cur.framesDecoded);
  const pt = num(prev.totalDecodeTime);
  const pc = num(prev.framesDecoded);
  if (total === null || count === null || pt === null || pc === null) return null;
  const dc = count - pc;
  return dc > 0 ? ((total - pt) / dc) * 1000 : null;
}

function route(report: RTCStatsReport, pair: Stat | undefined): string | null {
  if (!pair) return null;
  const local = pair.localCandidateId ? (report.get(String(pair.localCandidateId)) as Stat | undefined) : undefined;
  const remote = pair.remoteCandidateId ? (report.get(String(pair.remoteCandidateId)) as Stat | undefined) : undefined;
  const protoRaw = typeof local?.protocol === "string" ? local.protocol : typeof remote?.protocol === "string" ? remote.protocol : null;
  const lt = typeof local?.candidateType === "string" ? local.candidateType : null;
  const rt = typeof remote?.candidateType === "string" ? remote.candidateType : null;
  const hops = lt && rt ? `${lt}→${rt}` : (lt ?? rt);
  const parts = [protoRaw ? protoRaw.toUpperCase() : null, hops].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function collectStats(
  report: RTCStatsReport,
  prev: Map<string, RTCStats> | null,
): { stats: WatchStats; current: Map<string, RTCStats> } {
  const current = new Map<string, RTCStats>();
  let video: Stat | undefined;
  let audio: Stat | undefined;
  let pair: Stat | undefined;
  report.forEach((raw) => {
    const s = raw as Stat;
    current.set(s.id, raw);
    if (s.type === "inbound-rtp" && s.kind === "video") video = s;
    if (s.type === "inbound-rtp" && s.kind === "audio") audio = s;
    if (s.type === "candidate-pair" && s.nominated && s.state === "succeeded") pair = s;
  });
  const before = (s: Stat | undefined) => (s && prev ? (prev.get(s.id) as Stat | undefined) : undefined);
  const codecStat = video?.codecId ? (report.get(String(video.codecId)) as Stat | undefined) : undefined;
  const mime = typeof codecStat?.mimeType === "string" ? codecStat.mimeType : null;
  const decoderName = typeof video?.decoderImplementation === "string" ? video.decoderImplementation : null;
  const rtt = num(pair?.currentRoundTripTime);
  const stats: WatchStats = {
    width: num(video?.frameWidth) ?? 0,
    height: num(video?.frameHeight) ?? 0,
    fps: num(video?.framesPerSecond),
    videoKbps: kbps(video, before(video)),
    audioKbps: kbps(audio, before(audio)),
    rttMs: rtt !== null ? rtt * 1000 : null,
    videoJitterMs: jitterMs(video, before(video)),
    decodeMsPerFrame: perFrameMs(video, before(video)),
    framesDecoded: num(video?.framesDecoded) ?? 0,
    freezeCount: num(video?.freezeCount) ?? 0,
    videoPacketsLost: num(video?.packetsLost),
    videoPacketsReceived: num(video?.packetsReceived),
    audioPacketsReceived: num(audio?.packetsReceived) ?? 0,
    codec: mime ? mime.replace(/^video\//, "") : null,
    decoder: decoderName,
    connectionRoute: route(report, pair),
    nackCount: num(video?.nackCount),
    pliCount: num(video?.pliCount),
  };
  return { stats, current };
}

/** 시청 쪽 지연(ms): RTT/2 + 비디오 지터 버퍼 지연 + 프레임당 디코딩 시간(데스크톱 viewerLatency.ts와 같다). */
export function viewerLatencyMs(s: Pick<WatchStats, "rttMs" | "videoJitterMs" | "decodeMsPerFrame">): number | null {
  if (s.rttMs === null || s.videoJitterMs === null || s.decodeMsPerFrame === null) return null;
  return Math.round(s.rttMs / 2 + s.videoJitterMs + s.decodeMsPerFrame);
}

/** 진단 통계 복사(09)의 글. 문제를 물어볼 때 붙여 넣는 용도라 항목 이름은 기술 용어(영어)로 둔다. */
export function formatDiagnostics(input: {
  appVersion: string;
  broadcaster: string | null;
  server: string | null;
  target: { width: number; height: number; fps: number } | null;
  stats: WatchStats | null;
  latencyMs: number | null;
  loss: { pct: number; lost: number } | null;
  health: string;
  userAgent: string;
}): string {
  const s = input.stats;
  const mbps = (kbps: number | null) => (kbps === null ? "-" : (kbps / 1000).toFixed(2) + " Mbps");
  const ms = (v: number | null) => (v === null ? "-" : Math.round(v) + " ms");
  const lines = [
    `dongsi mobile ${input.appVersion}`,
    `user agent: ${input.userAgent}`,
    `broadcast: ${input.broadcaster ?? "-"} @ ${input.server ?? "-"}` +
      (input.target ? ` (target ${input.target.width}x${input.target.height} ${input.target.fps}fps)` : ""),
    `health: ${input.health}`,
  ];
  if (!s) {
    lines.push("stats: -");
    return lines.join("\n");
  }
  lines.push(
    `video: ${s.width}x${s.height} · ${s.fps === null ? "-" : s.fps.toFixed(1) + " fps"} · ${mbps(s.videoKbps)} · ${s.codec ?? "-"} (${s.decoder ?? "-"})`,
    `audio: ${mbps(s.audioKbps)} · packets ${s.audioPacketsReceived}`,
    `viewer latency: ${ms(input.latencyMs)} (rtt ${ms(s.rttMs)}, jitter buffer ${ms(s.videoJitterMs)}, decode ${ms(s.decodeMsPerFrame)})`,
    `loss 10s: ${input.loss === null ? "-" : input.loss.pct.toFixed(1) + "% (" + input.loss.lost + ")"} · lost total ${s.videoPacketsLost ?? "-"} · received ${s.videoPacketsReceived ?? "-"}`,
    `frames decoded ${s.framesDecoded} · freezes ${s.freezeCount} · nack ${s.nackCount ?? "-"} · pli ${s.pliCount ?? "-"}`,
    `route: ${s.connectionRoute ?? "-"}`,
  );
  return lines.join("\n");
}
