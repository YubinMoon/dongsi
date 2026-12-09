/*
 * 시청 화면의 판단(순수 함수). 시청 화면(routes/watch)과 WatchSession(watchSession.svelte.ts)이 쓰고 watch.test.ts가 확인한다.
 *
 * 끊김 처리(디자인 21·22·15):
 * - 영상이 멈추면(패킷은 오는데 프레임이 늘지 않음, 또는 오디오 패킷이 끊김) 마지막 장면을 어둡게 두고 가운데 스피너만 보인다.
 *   방송자가 창을 최소화해 캡처를 멈췄으면(capture_paused) 스피너 대신 멈춤 안내(16)다.
 *   화면이 그대로면 방송자는 새 프레임을 보내지 않으므로 "프레임이 늘지 않음"만으로는 멈춤으로 보지 않는다.
 * - 시그널링이 끊기거나 ICE가 실패하면(또는 끊김이 몇 초 이어지면) 새 시그널링 연결과 새 PeerConnection으로 다시 연결한다.
 *   같은 스피너를 보이고, 1분 안에 붙지 못하면 연결 끊김 화면(15)이다.
 * - 처음 연결에서 미디어(ICE)가 붙지 못하면 미디어 연결 실패 화면(17)이다(UDP가 막힌 망).
 */

import { errorCode } from "./errors";

// ---------- 시작 오류 ----------

export type StartFailure =
  | { kind: "password"; reason: "required" | "wrong" | "changed" }
  | { kind: "ended" }
  | { kind: "retry" }
  | { kind: "fatal" };

/** 다시 연결하면 나아질 수 있는 오류(망·서버 일시 문제) */
const RETRY_CODES = new Set([
  "connectFailed",
  "connectTimeout",
  "resolveFailed",
  "unresolved",
  "noAddress",
  "tlsHandshake",
  "websocketFailed",
  "connectionLost",
  "noResponse",
  "serverHungUp",
  "badResponse",
  "serverClosed",
  "serverFull",
  "rateLimited",
  "serverInternal",
]);

/** `connect_server`·`watch_broadcast`가 돌려준 오류를 화면 상태로 나눈다(데스크톱 watch.ts의 classifyStartError와 같은 갈래). */
export function classifyStartError(err: unknown): StartFailure {
  const code = errorCode(err);
  switch (code) {
    case "passwordRequired":
      return { kind: "password", reason: "required" };
    case "wrongPassword":
      return { kind: "password", reason: "wrong" };
    case "passwordChanged":
      return { kind: "password", reason: "changed" };
    case "notFound":
    case "broadcasterNotFound":
      return { kind: "ended" };
    default:
      return code !== null && RETRY_CODES.has(code) ? { kind: "retry" } : code === null ? { kind: "retry" } : { kind: "fatal" };
  }
}

// ---------- 다시 연결 ----------

/** 이 시간 안에 다시 붙지 못하면 연결 끊김 화면(15) */
export const LOST_AFTER_MS = 60_000;
/** ICE가 `disconnected`로 이만큼 머물면 다시 연결한다 */
export const ICE_DISCONNECT_GRACE_MS = 4_000;
/** 한 번의 연결 시도에서 미디어가 붙기를 기다리는 시간 */
export const MEDIA_CONNECT_TIMEOUT_MS = 12_000;

/** 실패한 시도 뒤 다음 시도까지 기다리는 시간(ms): 1, 2, 3, 5, 5, … 초 */
export function retryDelayMs(failures: number): number {
  const steps = [1000, 2000, 3000];
  return failures < steps.length ? steps[Math.max(0, failures)] : 5000;
}

/** 다시 연결을 이어 갈지: 시작한 지 1분이 넘었으면(다음 시도를 기다리면 넘으면) 그만둔다. */
export function reconnectStep(input: { startedAt: number; now: number; failures: number }):
  | { action: "retry"; delayMs: number }
  | { action: "lost" } {
  const delayMs = retryDelayMs(input.failures);
  if (input.now + delayMs - input.startedAt >= LOST_AFTER_MS) return { action: "lost" };
  return { action: "retry", delayMs };
}

// ---------- 흐름 감시(멈춤·버퍼링) ----------

export interface FlowState {
  lastFramesDecoded: number;
  /** framesDecoded가 마지막으로 늘어난 시각. 아직 못 봤으면 null */
  lastProgressAt: number | null;
  lastAudioPackets: number;
  lastAudioAt: number | null;
  lastKeyframeRequest: number;
  /** 최근 화면 멈춤(키프레임 요청)을 본 시각 */
  lastFreezeAt: number | null;
}

export const FLOW_INITIAL: FlowState = {
  lastFramesDecoded: 0,
  lastProgressAt: null,
  lastAudioPackets: 0,
  lastAudioAt: null,
  lastKeyframeRequest: Number.NEGATIVE_INFINITY,
  lastFreezeAt: null,
};

/** 프레임이 마지막으로 늘어난 뒤 패킷만 오고 이만큼 지나면 멈춤(키프레임 요청, 데스크톱 FREEZE_AFTER_MS) */
export const FREEZE_AFTER_MS = 1000;
export const KEYFRAME_RETRY_MS = 1000;
/** 오디오 패킷이 이만큼 오지 않으면 망이 멈춘 것으로 본다(오디오는 소리가 없어도 계속 온다) */
export const AUDIO_STALL_MS = 1500;
/** 멈춤을 본 뒤 이 시간 동안 상태 배지는 "화면 멈춤" */
export const FREEZE_BADGE_MS = 10_000;

export interface FlowInput {
  framesDecoded: number;
  videoKbps: number | null;
  audioPackets: number;
  hasAudio: boolean;
  now: number;
}

export interface FlowResult {
  state: FlowState;
  /** 패킷은 오는데 프레임이 늘지 않는다 */
  frozen: boolean;
  /** 오디오가 있는 방송인데 오디오 패킷이 끊겼다 */
  audioStalled: boolean;
  requestKeyframe: boolean;
}

/** 통계 한 번(약 1초 간격)을 보고 흐름 상태를 고친다. */
export function observeFlow(state: FlowState, input: FlowInput): FlowResult {
  let next = { ...state };
  // 카운터가 줄면(새 PeerConnection) 기준을 새로 잡는다.
  if (input.framesDecoded < state.lastFramesDecoded) next = { ...next, lastFramesDecoded: 0, lastProgressAt: null };
  if (input.audioPackets < state.lastAudioPackets) next = { ...next, lastAudioPackets: 0, lastAudioAt: null };

  let frozen = false;
  let requestKeyframe = false;
  if (input.framesDecoded > next.lastFramesDecoded) {
    next.lastFramesDecoded = input.framesDecoded;
    next.lastProgressAt = input.now;
  } else if (input.videoKbps !== null && input.videoKbps > 0) {
    const since = next.lastProgressAt ?? input.now;
    next.lastProgressAt = since;
    frozen = input.now - since >= FREEZE_AFTER_MS;
    if (frozen && input.now - next.lastKeyframeRequest >= KEYFRAME_RETRY_MS) {
      requestKeyframe = true;
      next.lastKeyframeRequest = input.now;
    }
  }
  if (frozen) next.lastFreezeAt = input.now;

  let audioStalled = false;
  if (input.audioPackets > next.lastAudioPackets) {
    next.lastAudioPackets = input.audioPackets;
    next.lastAudioAt = input.now;
  } else if (input.hasAudio && next.lastAudioAt !== null) {
    audioStalled = input.now - next.lastAudioAt >= AUDIO_STALL_MS;
  }
  return { state: next, frozen, audioStalled, requestKeyframe };
}

/** 마지막 장면 위에 스피너를 보일지(21·22). 캡처 멈춤(16)은 스피너가 아니라 멈춤 안내다. */
export function showSpinner(input: {
  reconnecting: boolean;
  iceDisconnected: boolean;
  frozen: boolean;
  audioStalled: boolean;
  capturePaused: boolean;
}): boolean {
  if (input.reconnecting || input.iceDisconnected) return true;
  if (input.capturePaused) return false;
  return input.frozen || input.audioStalled;
}

// ---------- 손실(최근 10초)과 상태 배지 ----------

export const LOSS_WINDOW_MS = 10_000;

interface LossSample {
  at: number;
  lost: number;
  received: number;
}

/** 최근 10초 비디오 패킷 손실률. 누적 값(packetsLost·packetsReceived)을 받아 창 안의 증가량으로 구한다. */
export class LossWindow {
  private samples: LossSample[] = [];

  push(at: number, lost: number | null, received: number | null): void {
    if (lost === null || received === null) return;
    const last = this.samples.at(-1);
    // 카운터가 줄면(새 PeerConnection) 처음부터 다시 잰다.
    if (last && (lost < last.lost || received < last.received)) this.samples = [];
    this.samples.push({ at, lost, received });
    while (this.samples.length > 2 && at - this.samples[1].at >= LOSS_WINDOW_MS) this.samples.shift();
  }

  /** 손실률(%)과 잃은 패킷 수. 측정이 둘 미만이면 null. */
  value(): { pct: number; lost: number } | null {
    if (this.samples.length < 2) return null;
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const lost = Math.max(0, last.lost - first.lost);
    const received = Math.max(0, last.received - first.received);
    const total = lost + received;
    return { pct: total > 0 ? (lost / total) * 100 : 0, lost };
  }

  reset(): void {
    this.samples = [];
  }
}

export type HealthTone = "ok" | "warn" | "err";
export type HealthKey = "healthOk" | "healthFreeze" | "healthLoss";

/**
 * 상태 배지: 최근 10초에 멈춤이 있었으면 "화면 멈춤"(주의), 손실이 2% 이상이면 "패킷 손실"(문제), 아니면 "정상".
 * 데스크톱 evaluateHealth의 판정을 화면에 보이는 세 가지로 줄였다.
 */
export function healthOf(input: { now: number; lastFreezeAt: number | null; spinner: boolean; loss: { pct: number; lost: number } | null }): {
  tone: HealthTone;
  key: HealthKey;
} {
  if (input.spinner || (input.lastFreezeAt !== null && input.now - input.lastFreezeAt < FREEZE_BADGE_MS)) {
    return { tone: "warn", key: "healthFreeze" };
  }
  if (input.loss && input.loss.pct >= 2 && input.loss.lost > 0) return { tone: "err", key: "healthLoss" };
  return { tone: "ok", key: "healthOk" };
}

// ---------- 소리 ----------

/** 소리를 켤 때의 음량: 0이었으면 50으로 올린다. */
export function unmuteVolume(volume: number): number {
  return volume <= 0 ? 50 : volume;
}

/** 비트레이트 꺾은선(56×20)의 점들. 값이 없으면 빈 문자열. */
export function sparklinePoints(values: readonly number[], width = 56, height = 20): string {
  if (values.length < 2) return "";
  const max = Math.max(...values, 1);
  const step = width / (values.length - 1);
  return values
    .map((v, i) => `${(i * step).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`)
    .join(" ");
}
