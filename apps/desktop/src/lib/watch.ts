import { errorCode, errorMessage, errorParts, protocolMismatch, versionMismatchCopy, type Sentence } from "./errors";
import type { AttemptState } from "./tabs";
import type { BroadcastView } from "./types";
import { fmtMbps } from "./bitrate";
import { fmt, qualityLabel } from "./format";
import { t } from "./i18n/index.svelte";
import { PLAYOUT_BUFFER_DEFAULTS } from "./playoutBuffer";
import { AUDIO_GAP_MS } from "./watchLog";
import type { WatchStats } from "./watchStats";
import type { WatchStatsSnapshot } from "./watchStatsWindow";
import { viewerLatencyHint, viewerLatencyMs } from "./viewerLatency";

/**
 * 시청 화면의 상태. `connected`가 아니면 영상 자리에 상태 화면이 보인다.
 * - `connected`: 미디어 연결(RTCPeerConnection `connected`)이 됐다. 첫 프레임이 오기 전에도 영상 자리와 조작 막대를 보이고,
 *   멈춤 감지도 이때부터 센다.
 * - `own`: 내 방송이라 시청하지 않는다(D-065).
 */
export type WatchStatus = "connecting" | "connected" | "password" | "ended" | "error" | "own";


// ---------- 이동 ----------

/** "나가기" 대상: 내 방송(host) → 방송 화면, 로컬 감지(local-…) → 홈, 그 밖 → 서버 화면 */
export function backHref(key: string): string {
  if (key === "host") return "#/broadcast";
  if (key.startsWith("local-")) return "#/";
  return `#/server/${key}`;
}

/** 새 창으로 연 시청 화면인가: 주소 해시에 `popout=1`이 있다. */
export function isPopoutHash(hash: string): boolean {
  return /[?&]popout=1(?:&|$)/.test(hash);
}

/** 이 창이 새 창으로 연 시청 창인가(창을 열 때의 주소로 정해진다). 분리 창 판별은 여기 하나다. */
export function isPopoutWindow(): boolean {
  return typeof location !== "undefined" && isPopoutHash(location.hash);
}

// ---------- 표시 문자열 ----------

/** 위쪽 막대 오른쪽 시청자 수(눈 아이콘 + 숫자)의 이름(aria-label·title) */
export function viewersLabel(count: number): string {
  return t("watch.viewers", { count });
}

/** 비밀번호 폼 카드의 보조 줄: "도윤 · 1440p · 30fps". 방송 정보가 없으면 이름만. */
export function passwordSubtitle(name: string, info: { height: number; fps: number } | null): string {
  if (!info) return name;
  return `${name} · ${qualityLabel(info.height, info.fps)}`;
}

/** 끝남 화면의 설명. 조사는 이름의 받침에 맞춘다. */
export function endedDescription(name: string): string {
  const who = name.trim() || t("watch.broadcasterFallback");
  return t("watch.endedDescription", { who });
}

/** 비밀번호 입력란의 label */
export function passwordLabel(name: string): string {
  return t("watch.passwordLabel", { name });
}

/** 서버 연결 실패 카드(`conn.card[key]`)에서 보여 줄 문장(제목·설명) */
export function cardFailureMessage(card: AttemptState | undefined): Sentence {
  if (card && card.kind !== "connecting") return errorParts(card.error);
  return { title: t("watch.connectFailed"), detail: null };
}

/** 서버 연결 실패 카드(`conn.card[key]`)에서 보여 줄 문장과 선택적 `Tip` */
export function cardFailure(card: AttemptState | undefined): {
  message: Sentence;
  tip: string | null;
  /** 앱을 업데이트해야 풀린다: 업데이트 단추를 둔다. */
  appUpdate?: boolean;
} {
  if (card?.kind === "version") {
    const { message, tip, side } = versionMismatchCopy(card.detail);
    return { message: { title: message, detail: null }, tip, appUpdate: side === "app" };
  }
  return { message: cardFailureMessage(card), tip: null };
}

// ---------- 상태 전이 ----------

export interface StartFailure {
  status: "password" | "ended" | "error" | "own";
  /** 상태 화면의 제목·설명 */
  message: Sentence;
  /** 비밀번호 폼 입력란 아래 오류 줄. null이면 보이지 않는다. */
  passwordError: string | null;
  /** 오류 화면 아래에 붙이는 조언(`Tip`). */
  tip?: string;
  /** 앱을 업데이트해야 풀린다: 오류 화면에 업데이트 단추를 둔다. */
  appUpdate?: boolean;
}

/**
 * 시청 시작(`watch_broadcast`)이 실패했을 때 다음 상태와 문구를 정한다.
 * - passwordRequired·passwordChanged(기억한 비밀번호가 바뀜): 폼으로. 직접 입력해 보낸 뒤(submitted)에만 오류 줄을 보인다
 *   (처음 들어올 때는 폼 자체가 안내다).
 * - wrongPassword: 폼으로 돌아와 오류 줄을 보인다.
 * - notFound: 방송이 끝났다.
 * - ownBroadcast: 내 방송이다(D-065). 다시 시도 없이 안내만 한다.
 * - protocolMismatch: 버전 불일치 오류 문구와 `Tip`을 돌려준다.
 * - 그 밖: 오류 화면(폼에서 보낸 경우도 같다).
 */
export function classifyStartError(err: unknown, submitted: boolean): StartFailure {
  const message = errorParts(err);
  switch (errorCode(err)) {
    case "passwordRequired":
    case "passwordChanged":
      return { status: "password", message, passwordError: submitted ? errorMessage(err) : null };
    case "wrongPassword":
      return { status: "password", message, passwordError: errorMessage(err) };
    case "notFound":
      return { status: "ended", message: { title: t("watch.ended"), detail: null }, passwordError: null };
    case "ownBroadcast":
      return { status: "own", message, passwordError: null };
    case "protocolMismatch": {
      const copy = versionMismatchCopy(protocolMismatch(err));
      return {
        status: "error",
        message: { title: copy.message, detail: null },
        passwordError: null,
        tip: copy.tip,
        appUpdate: copy.side === "app",
      };
    }
    default:
      return { status: "error", message, passwordError: null };
  }
}

/** RTCPeerConnection 연결 상태가 화면 상태를 바꾸는가. 바꾸지 않으면 null(`disconnected`는 무시한다). */
export function statusFromConnectionState(
  state: string,
): { status: "connected" } | { status: "error"; message: Sentence } | null {
  if (state === "connected") return { status: "connected" };
  if (state === "failed") {
    return { status: "error", message: { title: t("watch.mediaFailed"), detail: t("watch.mediaFailedDetail") } };
  }
  return null;
}

/**
 * 겹친 읽기를 하나로 모은다(시청 화면의 방송 정보 읽기). 읽는 중에 다시 부르면 그 읽기를 같이 기다리되, 끝난 뒤 한 번 더
 * 읽어 그 결과를 모두에게 준다.
 * - 돌려주는 값은 늘 마지막으로 부른 뒤에 시작한 읽기의 것이다. 읽는 중에 온 알림(`server-changed`)이 그 알림보다 먼저
 *   읽은 낡은 값으로 끝나지 않는다.
 * - 읽기가 겹쳐 돌지 않으므로 늦게 온 옛 응답이 새 값을 덮지 않는다.
 *
 * 읽기가 실패(reject)하면 같이 기다리던 쪽 모두 그 오류를 받고, 다음에 부르면 새로 읽는다.
 */
export function freshRead<T>(read: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | null = null;
  let again = false;
  return () => {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        for (;;) {
          again = false;
          const result = await read();
          if (!again) return result;
        }
      } finally {
        running = null;
      }
    })();
    return running;
  };
}

/** 끝났거나 끊긴 상태에서만 같은 방송자가 다시 방송하면 다시 접속한다. */
export function shouldResume(status: WatchStatus): boolean {
  return status === "ended" || status === "error";
}

/** 왼쪽 위 막대의 LIVE 배지: 방송 정보가 있고 끝나지 않았을 때 */
export function showLive(status: WatchStatus, hasInfo: boolean): boolean {
  return hasInfo && status !== "ended";
}

/** 오른쪽 위 시청자 수: 방송 정보가 있고, 끝남·비밀번호 상태가 아닐 때(시안) */
export function showInfoBar(status: WatchStatus, hasInfo: boolean): boolean {
  return hasInfo && status !== "ended" && status !== "password";
}

/**
 * 멈춘 영상 위에 "창을 기다리는 중" 문구를 겹치는가: 영상이 보이는 상태(`connected`)이고 방송자가 캡처 멈춤(방송 중인 창이
 * 최소화됨)을 알렸을 때. 값이 꺼지면 바로 지운다. 옛 서버·옛 방송자는 값을 알리지 않으므로(없으면 false) 겹치지 않는다.
 * `connected`는 미디어 연결(ICE·DTLS)만 보고 첫 프레임을 기다리지 않으므로(`statusFromConnectionState`), 최소화된 창으로
 * 시작한 방송이나 최소화 중에 들어온 시청자도 프레임 없이 연결되는 대로 문구를 본다.
 */
export function showCapturePaused(
  status: WatchStatus,
  info: Pick<BroadcastView, "capturePaused"> | null | undefined,
): boolean {
  return status === "connected" && info?.capturePaused === true;
}

/** 입력 중인 요소에서는 F·M 키를 가로채지 않는다. 음량 슬라이더는 예외. */
export function isTypingTarget(tagName: string, inputType: string | null): boolean {
  const tag = tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag !== "input") return false;
  return inputType !== "range" && inputType !== "checkbox";
}

// ---------- 음소거 ----------

export interface MuteState {
  /** 사용자가 소리를 끈 상태 */
  muted: boolean;
  /** 자동 재생 정책 때문에 소리를 끄고 재생 중인 상태(사용자가 켜야 한다) */
  needsUnmute: boolean;
}

/**
 * 음소거 단추·M 키를 한 번 눌렀을 때의 전이.
 * 소리가 막힌 상태(needsUnmute)나 꺼진 상태에서는 바로 켠다(unmute: true — 호출한 쪽이 video.muted를 풀고 재생을 다시 시도한다).
 * 켜진 상태에서는 끈다.
 */
export function toggleMute(state: MuteState): MuteState & { unmute: boolean } {
  if (state.needsUnmute || state.muted) {
    return { muted: false, needsUnmute: false, unmute: true };
  }
  return { muted: true, needsUnmute: false, unmute: false };
}

/** 영상 요소에 실제로 적용할 음소거 */
export function effectiveMuted(state: MuteState): boolean {
  return state.muted || state.needsUnmute;
}

/** 음량 단추의 모양: 소리가 안 나는 상태면 volume-x */
export function volumeIconName(state: MuteState): "volume" | "volume-x" {
  return effectiveMuted(state) ? "volume-x" : "volume";
}

/** 음량 단추의 aria-label */
export function muteButtonLabel(state: MuteState): string {
  return effectiveMuted(state) ? t("watch.unmuteKey") : t("watch.muteKey");
}

// ---------- 멈춤 감지 ----------

export interface FreezeState {
  lastFramesDecoded: number;
  /** framesDecoded가 마지막으로 늘어난 것을 본 통계 시각(ms). 아직 못 봤거나 재생 중이 아니면 null */
  lastProgressAt: number | null;
  lastKeyframeRequest: number;
}

export const FREEZE_INITIAL: FreezeState = {
  lastFramesDecoded: 0,
  lastProgressAt: null,
  lastKeyframeRequest: Number.NEGATIVE_INFINITY,
};

/** 프레임이 마지막으로 늘어난 뒤 이만큼 지나면 멈춤으로 보고 키프레임을 요청한다 */
export const FREEZE_AFTER_MS = 1000;
/** 멈춤이 계속되면 이 간격으로 다시 요청한다 */
export const KEYFRAME_RETRY_MS = 1000;

/**
 * 화면이 멈췄는데 패킷은 오면 키프레임을 요청한다(브라우저도 PLI를 보내지만 한 번 더).
 * 주기적으로 부른다(시청 페이지의 통계 루프라 처음 15초는 0.5초, 그 뒤는 1초 간격). 시간은 `now`로 재므로 호출 간격이 달라도 동작은 같다.
 * 기준은 "프레임이 마지막으로 늘어난 것을 본 통계 시각"이다(처음에는 연결·수신 중으로 처음 본 시각).
 * `connected`(화면 상태가 `connected`)가 아니면 멈춤으로 세지 않고 기준도 지운다.
 */
export function checkFrozen(
  state: FreezeState,
  input: { framesDecoded: number; videoKbps: number | null; connected: boolean; now: number },
): { state: FreezeState; requestKeyframe: boolean } {
  if (input.framesDecoded > state.lastFramesDecoded) {
    return {
      state: { ...state, lastFramesDecoded: input.framesDecoded, lastProgressAt: input.now },
      requestKeyframe: false,
    };
  }
  if (!input.connected) {
    return { state: state.lastProgressAt === null ? state : { ...state, lastProgressAt: null }, requestKeyframe: false };
  }
  if (!(input.videoKbps !== null && input.videoKbps > 0)) {
    return { state, requestKeyframe: false };
  }
  const since = state.lastProgressAt ?? input.now;
  const request =
    input.now - since >= FREEZE_AFTER_MS && input.now - state.lastKeyframeRequest >= KEYFRAME_RETRY_MS;
  return {
    state: { ...state, lastProgressAt: since, lastKeyframeRequest: request ? input.now : state.lastKeyframeRequest },
    requestKeyframe: request,
  };
}

// ---------- 통계 고리 간격 ----------

/** 시청을 시작하고 이 시간(ms) 동안은 통계를 빠르게 읽는다 */
export const STATS_FAST_PHASE_MS = 15_000;
/** 처음 `STATS_FAST_PHASE_MS` 동안의 통계 간격(ms) */
export const STATS_FAST_INTERVAL_MS = 500;
/** 그 뒤의 통계 간격(ms) */
export const STATS_SLOW_INTERVAL_MS = 1000;

/**
 * 다음 통계까지의 간격(ms). `elapsedMs`는 이 시청의 첫 통계 예약부터 지난 시간이다.
 * 처음 15초는 0.5초, 그 뒤는 1초(D-106). 이 간격이 멈춤 감지·시청 버퍼·로그를 모두 움직인다.
 */
export function statsIntervalMs(elapsedMs: number): number {
  return elapsedMs < STATS_FAST_PHASE_MS ? STATS_FAST_INTERVAL_MS : STATS_SLOW_INTERVAL_MS;
}

// ---------- 스트림 바뀜 감지 ----------

export interface StreamSig {
  /** 직전에 본 해상도("1920x1080"). 아직 모르면 null */
  size: string | null;
  /** 직전 통계의 비디오 `framesDecoded` */
  framesDecoded: number;
}

export const STREAM_SIG_INITIAL: StreamSig = { size: null, framesDecoded: 0 };

/**
 * 통계 한 번으로 받는 스트림이 바뀌었는지 본다(D-106).
 * 해상도가 바뀌었거나(방송 중 화질 변경) `framesDecoded`가 줄었으면(디코더를 새로 만듦) `changed`다.
 * 시청 페이지는 그러면 시청 버퍼에 잠시 끊김을 보지 말라고 하고(`hold`) rVFC 기준을 지운다.
 * 해상도를 아직 모르면(`width` 0) 판정하지 않고 해상도 기준도 그대로 둔다(프레임 수만 새로 적는다).
 * 코덱은 H.264 하나라(D-103) 보지 않는다.
 */
export function checkStreamChange(
  state: StreamSig,
  s: { width: number; height: number; framesDecoded: number },
): { state: StreamSig; changed: boolean } {
  let size = state.size;
  let changed = false;
  if (s.width > 0) {
    const next = `${s.width}x${s.height}`;
    changed = size !== null && (next !== size || s.framesDecoded < state.framesDecoded);
    size = next;
  }
  return { state: { size, framesDecoded: s.framesDecoded }, changed };
}

// ---------- 통계 ----------

export type StatTone = "ok" | "warn" | "err" | "muted";

export interface StatRow {
  /** E2E·시각 계약용 안정 키 */
  key?: string;
  label: string;
  value: string;
  tone?: StatTone;
  /** 값 아래에 작게 붙이는 보조 표시 */
  sub?: string;
  /** 마우스를 올리면 보이는 설명 */
  title?: string;
  /** 값 옆에 그릴 인라인 스파크라인 시계열 */
  spark?: readonly (number | null)[];
  /** 스파크라인 접근성 라벨 */
  sparkLabel?: string;
}

export interface StatSection {
  id: string;
  title: string;
  rows: StatRow[];
}

export interface StatViewOptions {
  dev: boolean;
  streamIds: string[];
  bufferMs?: number | null;
  /** 오디오 RED를 협상했는가(D-087). 기본 false */
  audioRed?: boolean;
  /** 방송자가 송출 중인 목표 fps(알면 전달) */
  targetFps?: number | null;
  /** 최근 10초 구간·시계열·상태 스냅샷 */
  snapshot?: WatchStatsSnapshot | null;
}

export interface SparklineGeometry {
  line: string;
  area: string;
}

/**
 * 스파크라인 SVG 좌표(polyline/polygon). 유효한 점이 2개 미만이면 null.
 * 변동이 아주 작은 평탄 구간에서도 선이 과하게 요동치지 않도록 최소 Y 폭을 둔다.
 */
export function sparklineGeometry(
  values: readonly (number | null)[],
  width: number,
  height: number,
): SparklineGeometry | null {
  const valid: { idx: number; val: number }[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v !== null && Number.isFinite(v)) valid.push({ idx: i, val: v });
  }
  if (valid.length < 2 || width <= 2 || height <= 2) return null;

  let min = Infinity;
  let max = -Infinity;
  for (const p of valid) {
    if (p.val < min) min = p.val;
    if (p.val > max) max = p.val;
  }
  const minSpan = Math.max(Math.abs(max) * 0.25, 0.5);
  let lo = min;
  let hi = max;
  if (hi - lo < minSpan) {
    const mid = (lo + hi) / 2;
    lo = Math.max(0, mid - minSpan / 2);
    hi = lo + minSpan;
  }

  const padX = 1;
  const padY = 2;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const xSpan = Math.max(1, values.length - 1);
  const ySpan = hi - lo;

  const pts = valid.map(({ idx, val }) => {
    const x = padX + (idx / xSpan) * plotW;
    const y = padY + (1 - (val - lo) / ySpan) * plotH;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))] as const;
  });

  const line = pts.map(([x, y]) => `${x},${y}`).join(" ");
  const bottom = Number((height - 0.5).toFixed(1));
  const firstX = pts[0][0];
  const lastX = pts[pts.length - 1][0];
  const area = `${firstX},${bottom} ${line} ${lastX},${bottom}`;
  return { line, area };
}

/** 초 단위(소수 1자리) 표시. 값은 ms. */
function fmtSec(ms: number | null): string {
  return t("watchStats.seconds", { s: fmt(ms === null ? null : ms / 1000, 1) });
}

/** 부호가 있는 ms 표시: 12 → "+12 ms", -8 → "-8 ms", 0 → "0 ms". */
function fmtSignedMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "– ms";
  const text = fmt(ms);
  return ms > 0 && text !== "0" ? `+${text} ms` : `${text} ms`;
}

const BUFFER_BASE_MS = PLAYOUT_BUFFER_DEFAULTS.baseMs;

function decodeTone(stats: WatchStats, targetFps: number | null | undefined): StatTone | undefined {
  const baseFps = targetFps && targetFps > 0 ? targetFps : stats.fps;
  if (stats.decodeMsPerFrame === null || !baseFps || baseFps <= 0) return undefined;
  return stats.decodeMsPerFrame > (1000 / baseFps) * 0.75 ? "warn" : undefined;
}

function lossTone(opts: StatViewOptions): StatTone | undefined {
  const r = opts.snapshot?.recent;
  if (!r) return undefined;
  const unrecovered = r.videoUnrecoveredLost ?? r.videoPacketsLost ?? 0;
  if (r.videoLossRatePct !== null && r.videoLossRatePct >= 2 && unrecovered > 0) return "err";
  if (
    ((r.videoPacketsLost ?? 0) > 0 && (r.retransmittedPackets ?? 0) > 0) ||
    (r.videoLossRatePct !== null && r.videoLossRatePct >= 0.5)
  ) {
    return "warn";
  }
  return undefined;
}

function audioStallTone(opts: StatViewOptions): StatTone | undefined {
  const r = opts.snapshot?.recent;
  if (!r) return undefined;
  if (r.audioConcealMs >= AUDIO_GAP_MS) return "err";
  if (r.audioConcealMs > 0) return "warn";
  return undefined;
}

function frameTone(opts: StatViewOptions): StatTone | undefined {
  const r = opts.snapshot?.recent;
  if (!r) return undefined;
  if (r.freezes > 0 || r.keyframeRequests > 0) return "err";
  if (r.framesDropped > 0) return "warn";
  return undefined;
}

/**
 * 요약(기본) 모드의 통계 줄: 영상을 최소한으로 가리면서 해상도·비트레이트(스파크라인)·시청 쪽 지연·버퍼·최근 10초 품질을 보인다.
 */
export function compactStatRows(stats: WatchStats, opts: StatViewOptions): StatRow[] {
  const red = opts.audioRed === true;
  const r = opts.snapshot?.recent;
  const expanded = opts.bufferMs != null && opts.bufferMs > BUFFER_BASE_MS;

  const bufferText =
    opts.bufferMs != null
      ? t("watchStats.bufferValue", {
          video: fmt(stats.videoJitterMs),
          audio: fmt(stats.audioJitterMs),
          target: fmt(opts.bufferMs),
        })
      : `${fmt(stats.videoJitterMs)} / ${fmt(stats.audioJitterMs)} ms`;

  let qualityText = [t("watchStats.lossShort", { value: "–" }), t("watchStats.freezeShort", { count: 0 })].join(" · ");
  let qualityTone: StatTone | undefined;
  if (r) {
    const lossStr = r.videoLossRatePct === null ? "–" : `${fmt(r.videoLossRatePct, 1)}%`;
    const parts = [t("watchStats.lossShort", { value: lossStr }), t("watchStats.freezeShort", { count: r.freezes })];
    if (r.audioConcealMs > 0) parts.push(t("watchStats.concealShort", { ms: fmt(r.audioConcealMs) }));
    qualityText = parts.join(" · ");
    if (r.freezes > 0 || r.keyframeRequests > 0 || r.audioConcealMs >= AUDIO_GAP_MS || lossTone(opts) === "err") {
      qualityTone = "err";
    } else if (r.framesDropped > 0 || r.audioConcealMs > 0 || lossTone(opts) === "warn") {
      qualityTone = "warn";
    } else if (r.videoLossRatePct !== null) {
      qualityTone = "ok";
    }
  }

  return [
    {
      key: "resolution",
      label: t("watchStats.resolution"),
      value: `${stats.width}×${stats.height} · ${fmt(stats.fps)}fps`,
    },
    {
      key: "bitrate",
      label: t("watchStats.bitrate"),
      value: `${fmtMbps(stats.videoKbps)}${red ? " · RED" : ""}`,
      spark: opts.snapshot?.history.videoMbps,
      sparkLabel: t("watchStats.bitrateTrend"),
    },
    {
      key: "latency",
      label: t("watchStats.latency"),
      value: `${fmt(viewerLatencyMs(stats))} ms · RTT ${fmt(stats.rttMs)} ms`,
      title: viewerLatencyHint(),
    },
    {
      key: "jitterBuffer",
      label: t("watchStats.buffer"),
      value: bufferText,
      tone: expanded ? "warn" : undefined,
    },
    {
      key: "recentQuality",
      label: t("watchStats.recent10s"),
      value: qualityText,
      tone: qualityTone,
    },
  ];
}

/**
 * 상세 모드의 섹션별 통계: 영상 · 네트워크/지연 · 소리 · (개발 빌드) 개발용.
 * `audioRed`면 오디오 RED(중복 블록)를 받는 중이라 소리 비트레이트에 "· RED"를 붙이고 버림을 뺀다.
 */
export function detailedStatSections(stats: WatchStats, opts: StatViewOptions): StatSection[] {
  const red = opts.audioRed === true;
  const r = opts.snapshot?.recent;
  const avTone: StatTone | undefined =
    stats.avOffsetMs !== null && Math.abs(stats.avOffsetMs) >= 60 ? "warn" : undefined;
  const expanded = opts.bufferMs != null && opts.bufferMs > BUFFER_BASE_MS;

  const videoSection: StatSection = {
    id: "video",
    title: t("watchStats.sectionVideo"),
    rows: [
      {
        key: "resolution",
        label: t("watchStats.resolution"),
        value: `${stats.width}×${stats.height} · ${fmt(stats.fps)}fps`,
      },
      {
        key: "codec",
        label: t("watchStats.codec"),
        value: `${stats.codec ?? "–"}${stats.decoder ? ` (${stats.decoder})` : ""}`,
      },
      {
        key: "bitrate",
        label: t("watchStats.bitrate"),
        value: fmtMbps(stats.videoKbps),
        spark: opts.snapshot?.history.videoMbps,
        sparkLabel: t("watchStats.bitrateTrend"),
      },
      {
        key: "frames",
        label: t("watchStats.frames"),
        value: t("watchStats.framesValue", {
          dropped: fmt(stats.framesDropped),
          freezes: fmt(stats.freezeCount),
          duration: fmtSec(stats.totalFreezesDurationMs),
        }),
        tone: frameTone(opts),
      },
      {
        key: "decode",
        label: t("watchStats.decode"),
        value: t("watchStats.decodeValue", { ms: fmt(stats.decodeMsPerFrame, 1), keys: fmt(stats.keyFramesDecoded) }),
        tone: decodeTone(stats, opts.targetFps),
      },
    ],
  };

  const recentLoss =
    r && r.videoLossRatePct !== null ? t("watchStats.recentValue", { value: `${fmt(r.videoLossRatePct, 1)}%` }) : null;

  const networkSection: StatSection = {
    id: "network",
    title: t("watchStats.sectionNetwork"),
    rows: [
      {
        key: "rtt",
        label: "RTT",
        value: `${fmt(stats.rttMs)} ms`,
        spark: opts.snapshot?.history.rttMs,
        sparkLabel: t("watchStats.rttTrend"),
      },
      {
        key: "latency",
        label: t("watchStats.latency"),
        value: `${fmt(viewerLatencyMs(stats))} ms`,
        sub: t("watchStats.latencySub", {
          rtt: fmt(stats.rttMs === null ? null : stats.rttMs / 2, 1),
          buffer: fmt(stats.videoJitterMs),
          decode: fmt(stats.decodeMsPerFrame, 1),
        }),
        title: viewerLatencyHint(),
      },
      {
        key: "avOffset",
        label: t("watchStats.avOffset"),
        value: fmtSignedMs(stats.avOffsetMs),
        tone: avTone,
      },
      {
        key: "jitterBuffer",
        label: t("watchStats.jitterBuffer"),
        value: `${fmt(stats.videoJitterMs)} / ${fmt(stats.audioJitterMs)} ms`,
      },
      ...(opts.bufferMs != null
        ? [
            {
              key: "bufferTarget",
              label: t("watchStats.bufferTarget"),
              value: `${fmt(opts.bufferMs)} ms${expanded ? ` · ${t("watchStats.expanding")}` : ""}`,
              tone: expanded ? ("warn" as const) : undefined,
            },
          ]
        : []),
      {
        key: "loss",
        label: t("watchStats.loss"),
        value: [
          recentLoss,
          t("watchStats.lossValue", { video: fmt(stats.videoPacketsLost), audio: fmt(stats.audioPacketsLost) }),
        ]
          .filter(Boolean)
          .join(" · "),
        tone: lossTone(opts),
      },
      {
        key: "recovery",
        label: t("watchStats.recovery"),
        value: t("watchStats.recoveryValue", {
          nack: fmt(stats.nackCount),
          rtx: fmt(stats.retransmittedPacketsReceived),
          pli: fmt(stats.pliCount),
        }),
      },
    ],
  };

  const recentConceal = r ? t("watchStats.recentValue", { value: `${fmt(r.audioConcealMs)}ms` }) : null;
  const concealed = t("watchStats.concealCount", { count: fmt(stats.concealmentEvents) });
  const audioSection: StatSection = {
    id: "audio",
    title: t("watchStats.sectionAudio"),
    rows: [
      {
        key: "audioBitrate",
        label: t("watchStats.bitrate"),
        value: `${fmt(stats.audioKbps)} kbps${red ? " · RED" : ""}`,
      },
      {
        key: "audioStall",
        label: t("watchStats.audioStall"),
        value: [
          recentConceal,
          concealed,
          red ? null : t("watchStats.discarded", { count: fmt(stats.audioPacketsDiscarded) }),
        ]
          .filter(Boolean)
          .join(" · "),
        tone: audioStallTone(opts),
      },
    ],
  };

  const sections: StatSection[] = [videoSection, networkSection, audioSection];

  if (opts.dev) {
    const devRows: StatRow[] = [];
    if (stats.connectionRoute) {
      devRows.push({ key: "route", label: t("watchStats.route"), value: stats.connectionRoute });
    }
    devRows.push(
      {
        label: t("watchStats.netJitter"),
        value: t("watchStats.netJitterValue", {
          video: fmt(stats.videoNetJitterMs, 1),
          audio: fmt(stats.audioNetJitterMs, 1),
        }),
      },
      { label: t("watchStats.assembly"), value: t("watchStats.perFrame", { ms: fmt(stats.assemblyMsPerFrame, 1) }) },
      {
        label: t("watchStats.pauses"),
        value: t("watchStats.pausesValue", {
          count: fmt(stats.pauseCount),
          duration: fmtSec(stats.totalPausesDurationMs),
        }),
      },
      {
        label: t("watchStats.audioSpeed"),
        value: t("watchStats.audioSpeedValue", {
          inserted: fmt(stats.insertedSamplesForDeceleration),
          removed: fmt(stats.removedSamplesForAcceleration),
        }),
      },
      { label: t("watchStats.framesReceived"), value: fmt(stats.framesReceived) },
      { label: t("watchStats.audioCodec"), value: stats.audioCodec ?? "–" },
      { label: t("watchStats.targetDelay"), value: `${fmt(stats.videoTargetMs)} / ${fmt(stats.audioTargetMs)} ms` },
      { label: t("watchStats.streams"), value: opts.streamIds.join(" ") || "–" },
    );
    sections.push({ id: "dev", title: t("watchStats.sectionDev"), rows: devRows });
  }

  return sections;
}

/**
 * 개발 빌드가 2초마다 앱 로그에 남기는 한 줄(`dongsi_desktop_lib::webview: watch …`, AGENTS.md). 개발 빌드인지는 시청 페이지가
 * 보고 고른다(배포 빌드는 부르지 않는다). 10초 `watch-sum`(watchLog.ts)이 구간 증가량이라면 이 줄은 그 순간의 누적·지금 값이다.
 * `lost=`는 영상·소리 손실 합(없는 값은 0), `bufferMs`(시청 버퍼 B)를 주면 `buf=`가 붙고, 끝에 진단 값(`lost_va=영상/소리 nack rtx pli key dec`)이
 * 붙는다. `audioRed`를 주면 맨 끝에 `red=0|1`이 더 붙는다.
 */
export function devLogLine(stats: WatchStats, hidden: boolean, bufferMs?: number, audioRed?: boolean): string {
  const r = (n: number | null) => (n === null ? "-" : n.toFixed(0));
  const lost = (stats.videoPacketsLost ?? 0) + (stats.audioPacketsLost ?? 0);
  return (
    `watch ${stats.width}x${stats.height} fps=${r(stats.fps)} kbps=${r(stats.videoKbps)}+${r(stats.audioKbps)} ` +
    `viewer_latency=${r(viewerLatencyMs(stats))} av=${r(stats.avOffsetMs)} jb=${r(stats.videoJitterMs)}/${r(stats.audioJitterMs)} ` +
    `target=${r(stats.videoTargetMs)}/${r(stats.audioTargetMs)} lost=${lost} dropped=${stats.framesDropped} ` +
    `freeze=${stats.freezeCount} codec=${stats.codec} hidden=${hidden}` +
    (bufferMs === undefined ? "" : ` buf=${r(bufferMs)}`) +
    ` lost_va=${r(stats.videoPacketsLost)}/${r(stats.audioPacketsLost)} nack=${r(stats.nackCount)}` +
    ` rtx=${r(stats.retransmittedPacketsReceived)} pli=${r(stats.pliCount)} key=${r(stats.keyFramesDecoded)}` +
    ` dec=${stats.decodeMsPerFrame === null ? "-" : stats.decodeMsPerFrame.toFixed(1)}` +
    (audioRed === undefined ? "" : ` red=${audioRed ? 1 : 0}`)
  );
}
