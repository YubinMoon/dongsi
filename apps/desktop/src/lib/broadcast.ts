// 방송 화면(시작·방송 중)의 순수 로직: 계산·문구 고르기·안내 목록. 화면과 Tauri에 기대지 않는다.
import { fmtMbps } from "./bitrate";
import { errorMessage } from "./errors";
import { fmt } from "./format";
import { t } from "./i18n/index.svelte";
import type { IconName } from "./components/icons";
import type { QualityTarget } from "./bitrateZones";
import type { MessageKey } from "./i18n/messages.gen";
import type {
  AudioMode,
  AudioStats,
  BroadcastStatus,
  HostingKind,
  MonitorLabel,
  PublishStats,
  ServerLive,
  ServerView,
  SourceThumbnail,
  SourceView,
  VideoSettings,
  VideoStats,
  ViewerInfo,
} from "./types";

export const HOSTING_LABEL: Record<HostingKind, string> = {
  get lan() {
    return t("hosting.lan");
  },
  get direct() {
    return t("hosting.direct");
  },
  get server() {
    return t("hosting.server");
  },
};

export const HOSTING_ICON: Record<HostingKind, IconName> = {
  lan: "lan",
  direct: "globe",
  server: "server",
};

const HOSTING_HINT = {
  lan: "hosting.lanHint",
  direct: "hosting.directHint",
  server: "hosting.serverHint",
} as const satisfies Record<HostingKind, MessageKey>;

/** 호스팅 방식 아래 설명. "추가한 서버"인데 서버가 하나도 없으면 그 사실을 알린다. */
export function hostingHint(hosting: HostingKind, serverCount: number): string {
  if (hosting === "server" && serverCount === 0) return t("hosting.noServers");
  return t(HOSTING_HINT[hosting]);
}

export const AUDIO_LABELS: Record<AudioMode, string> = {
  get systemExceptDiscord() {
    return t("audioMode.systemExceptDiscord");
  },
  get app() {
    return t("audioMode.app");
  },
  get testTone() {
    return t("audioMode.testTone");
  },
};

// ---------- 캡처 대상 ----------

export interface SourceGroup {
  kind: SourceView["kind"];
  label: string;
  items: SourceView[];
}

const GROUP_LABEL = {
  monitor: "source.groupMonitor",
  window: "source.groupWindow",
  test: "source.groupTest",
} as const satisfies Record<SourceView["kind"], MessageKey>;

/** 화면 → 창 → 테스트 순으로 묶는다. 빈 묶음은 뺀다. */
export function groupSources(sources: SourceView[]): SourceGroup[] {
  return (["monitor", "window", "test"] as const)
    .map((kind) => ({ kind, label: t(GROUP_LABEL[kind]), items: sources.filter((s) => s.kind === kind) }))
    .filter((g) => g.items.length > 0);
}

/**
 * 캡처 대상의 보이는 이름. 모니터는 번호와 친숙한 이름("화면 1 (DELL U2720Q)"), 테스트 패턴은 문구 사전의 이름,
 * 창은 창 제목이다(백엔드 `name`은 모니터·테스트 패턴에서 영어라 쓰지 않는다).
 */
export function sourceLabel(s: { kind: SourceView["kind"]; name: string; monitor: MonitorLabel | null }): string {
  if (s.kind === "test") return t("source.testPattern");
  if (s.kind === "monitor" && s.monitor) {
    return s.monitor.name
      ? t("source.monitorNamed", { index: s.monitor.index, name: s.monitor.name })
      : t("source.monitorIndex", { index: s.monitor.index });
  }
  return s.name;
}

/** 소스 타일 아래 보조 줄: "주 화면 · 3840×2160", "화면 · 1920×1080", "eldenring.exe · 2560×1440". */
export function sourceSub(s: SourceView): string {
  const size = `${s.width}×${s.height}`;
  switch (s.kind) {
    case "monitor":
      return `${s.primary ? t("source.primaryMonitor") : t("source.monitor")} · ${size}`;
    case "test":
      return `${t("source.test")} · ${size}`;
    case "window":
      return `${s.processName ?? t("source.window")} · ${size}`;
  }
}

/**
 * 미리 보기를 찍은 실제 캡처 크기(SourceThumbnail의 width·height)로 대상 크기를 고친다. 목록은 화면을 열 때(와 새로 고침)
 * 한 번 읽으므로, 그 뒤 창이 전체 화면이 되거나 크기가 바뀌면 목록에 옛 크기가 남아 출력 크기·비트레이트 기본값이 작게
 * 나왔다. 방송도 이 캡처 크기로 인코딩한다. 크기를 모르는 미리 보기(찍지 못함, 최소화)는 목록 값을 둔다.
 * 바뀐 대상이 없으면 같은 배열을 돌려준다.
 */
export function withCapturedSizes(sources: SourceView[], shots: SourceThumbnail[]): SourceView[] {
  let changed = false;
  const out = sources.map((s) => {
    const t = shots.find((x) => x.id === s.id);
    const width = t?.width;
    const height = t?.height;
    if (typeof width !== "number" || typeof height !== "number" || width <= 0 || height <= 0) return s;
    if (width === s.width && height === s.height) return s;
    changed = true;
    return { ...s, width, height };
  });
  return changed ? out : sources;
}

/** 캡처 대상 미리 보기를 다시 찍는 간격(ms). 대상 10개 남짓을 찍는 데 0.3초쯤 걸린다. */
export const THUMBNAIL_REFRESH_MS = 3000;

/** 미리 보기를 찍을 대상 id. 테스트 패턴은 찍지 않는다. */
export function thumbnailIds(sources: SourceView[]): string[] {
  return sources.filter((s) => s.kind !== "test").map((s) => s.id);
}

/**
 * 새로 찍은 미리 보기를 합친다. ids에 없는 대상은 버린다.
 * 이번에 그림을 못 받았으면(최소화 아님) 지난 그림을 그대로 둔다(한 번 늦은 프레임에 깜빡이지 않게).
 */
export function mergeThumbnails(
  prev: Record<string, SourceThumbnail>,
  next: SourceThumbnail[],
  ids: string[],
): Record<string, SourceThumbnail> {
  const out: Record<string, SourceThumbnail> = {};
  for (const id of ids) {
    const t = next.find((x) => x.id === id);
    if (t && (t.image || t.minimized)) out[id] = t;
    else if (prev[id]?.image) out[id] = prev[id];
  }
  return out;
}

/** 이 대상에 "캡처하는 앱의 소리만"을 쓸 수 있나: 창이고, Discord 창이 아니다(Discord 소리는 넣지 않는다). */
export function appAudioAllowed(s: SourceView | null | undefined): boolean {
  return s?.kind === "window" && !s.discord;
}

/**
 * 캡처 대상의 소리 모드. 소리는 고르지 않는다(백엔드 `audio_mode_for`와 같은 규칙): 앱 소리를 쓸 수 있는 창이면
 * 그 앱의 소리만, 테스트 패턴이면 테스트 톤, 그 밖(화면·Discord 창)은 시스템 소리에서 Discord만 뺀다.
 */
export function audioForSource(s: SourceView | null | undefined): AudioMode {
  if (appAudioAllowed(s)) return "app";
  if (s?.kind === "test") return "testTone";
  return "systemExceptDiscord";
}

/** 게임 창 따라가기 안내(롤 창을 골랐을 때만). 소리는 앱 소리를 보낼 때(withAudio)만 같이 따라간다. */
export function followNote(s: SourceView | null | undefined, withAudio: boolean): string | null {
  if (s?.follow !== "lol") return null;
  return withAudio ? t("source.followLolWithAudio") : t("source.followLol");
}

/** 방송 중 화면 전환(D-086)에서 고를 수 있는 대상: 테스트 패턴은 뺀다(방송 도중 바꿀 수 없다). */
export function switchableSources(sources: SourceView[]): SourceView[] {
  return sources.filter((s) => s.kind !== "test");
}

/** 방송 중 화면을 바꿀 수 있나: 테스트 패턴 방송은 캡처 대상을 바꿀 수 없다. */
export function canSwitchSource(status: Pick<BroadcastStatus, "sourceId">): boolean {
  return status.sourceId !== "test";
}

/**
 * 화면 전환 대화 상자의 안내 줄(D-086). 소리는 백엔드가 새 대상에 맞춰 바꾼다(`audioForSource`):
 * 앱 소리를 쓸 수 있는 창이면 그 앱의 소리만, 앱 소리였는데 화면·Discord 창이면 시스템 − Discord.
 * current가 null이면 소리가 없는 방송(오디오가 시작되지 않음)이고, 테스트 톤도 그대로다. 롤 창이면 따라가기 안내를 더한다.
 */
export function switchNotes(s: SourceView | null | undefined, current: AudioMode | null): string[] {
  if (!s) return [];
  const next = current === null || current === "testTone" ? current : audioForSource(s);
  const notes: string[] = [];
  if (next === "app") notes.push(t("live.switchAudioApp"));
  else if (current === "app") notes.push(t("live.switchAudioSystem"));
  const follow = followNote(s, next === "app");
  if (follow) notes.push(follow);
  return notes;
}

/** 목록을 새로 읽은 뒤 고를 소스: 지금 것이 아직 있으면 그대로, 아니면 주 화면, 아니면 첫 번째. */
export function pickSourceId(sources: SourceView[], current: string): string {
  if (sources.some((s) => s.id === current)) return current;
  return (sources.find((s) => s.kind === "monitor" && s.primary) ?? sources[0])?.id ?? "";
}

// ---------- 인코더(D-103: 하드웨어 H.264만) ----------

/**
 * 방송에 쓸 하드웨어 H.264 인코더(`video_encoder`). undefined는 아직 확인하는 중,
 * null은 이 PC에 없어서 방송할 수 없음, 문자열은 ffmpeg 이름("h264_nvenc").
 */
export type EncoderCheck = string | null | undefined;

/**
 * 방송 시작을 막는 이유: 하드웨어 H.264 인코더가 없을 때만. 확인하는 중에는 막지 않는다
 * (그동안 시작하면 백엔드 `start_broadcast`가 같은 뜻의 문구로 거절한다).
 */
export function encoderBlock(encoder: EncoderCheck): string | null {
  return encoder === null ? t("quality.noEncoder") : null;
}

/**
 * 해상도·주사율 칩 아래 인코더 줄: "h264_nvenc · 출력 1920×1080 (원본 2560×1440)".
 * 확인하는 중이면 그 안내, 인코더가 없으면 짧은 안내(자세한 문구는 시작 단추 옆, `encoderBlock`).
 */
export function encoderLine(
  encoder: EncoderCheck,
  target: QualityTarget | null,
  source: Pick<SourceView, "width" | "height"> | null,
): string {
  if (encoder === undefined) return t("quality.encoderChecking");
  if (encoder === null) return t("quality.encoderMissing");
  const parts = [encoder];
  if (source && target) {
    const same = target.width === source.width && target.height === source.height;
    const size = { width: target.width, height: target.height };
    parts.push(
      same
        ? t("quality.output", size)
        : t("quality.outputScaled", { ...size, sourceWidth: source.width, sourceHeight: source.height }),
    );
  }
  return parts.filter(Boolean).join(" · ");
}

// ---------- 해상도·주사율(D-074) ----------

/** 화면이 고르는 화질(비트레이트 뺀 VideoSettings). 크기는 상자 상한(FHD·QHD), fps 30·60(D-101). */
export type QualityChoice = Omit<VideoSettings, "bitrateKbps">;

export interface ResolutionOption {
  value: string;
  label: string;
  width: number;
  height: number;
}

/** 출력 크기 상한(D-097, Rust `VideoSettings::MAX_WIDTH`·`MAX_HEIGHT`). 4K는 없다. */
export const MAX_WIDTH = 2560;
export const MAX_HEIGHT = 1440;

/** 해상도 칩(D-097: 원본 칩 없음. 원본에 상한을 걸면 QHD와 같아진다). */
export const RESOLUTIONS: ResolutionOption[] = [
  { value: "1920x1080", label: "FHD", width: 1920, height: 1080 },
  { value: "2560x1440", label: "QHD", width: MAX_WIDTH, height: MAX_HEIGHT },
];

/** 주사율 칩(D-101: 30·60만. 144·원본 칩 없음). 백엔드도 30·60만 받는다(다른 값은 60, D-107). */
export const FRAME_RATES: { value: string; label: string; fps: number }[] = [
  { value: "30", label: "30", fps: 30 },
  { value: "60", label: "60", fps: 60 },
];

/** 처음 고르는 화질: FHD · 60fps. */
export const DEFAULT_QUALITY: QualityChoice = { width: 1920, height: 1080, fps: 60 };

/** 해상도 칩 값("1920x1080"). 표에 없는 크기면 칩이 하나도 켜지지 않는다. */
export function resolutionValue(width: number, height: number): string {
  return `${width}x${height}`;
}

function even(v: number): number {
  return Math.max(2, v - (v % 2));
}

/** 상자 한 축: 0(제한 없음)이나 상한보다 큰 값은 상한으로. */
function capSide(v: number, max: number): number {
  return v === 0 ? max : Math.min(v, max);
}

/**
 * 원본 크기에서 실제 출력 크기. Rust `VideoSettings::output_size`와 같은 규칙:
 * 상자(2560×1440을 넘지 않음, 0이면 그 축은 상한) 안에 비율을 유지해 맞추고, 원본이 더 작으면 원본 그대로, 짝수로.
 */
export function outputSize(boxW: number, boxH: number, srcW: number, srcH: number): { width: number; height: number } {
  const sw = Math.max(2, srcW);
  const sh = Math.max(2, srcH);
  const maxW = capSide(boxW, MAX_WIDTH);
  const maxH = capSide(boxH, MAX_HEIGHT);
  if (sw <= maxW && sh <= maxH) return { width: even(sw), height: even(sh) };
  const scale = Math.min(maxW / sw, maxH / sh);
  return { width: even(Math.round(sw * scale)), height: even(Math.round(sh * scale)) };
}

/**
 * 실제로 나갈 fps. 방송 fps는 30·60뿐이라(D-107) Rust `VideoSettings::clamped`처럼 30이 아니면 60으로 본다.
 * 모니터보다 높게 골라도 캡처는 모니터 주사율까지만 나온다.
 */
export function resolvedFps(fps: number, refreshRate: number | null | undefined): number {
  const want = fps === 30 ? 30 : 60;
  const monitor = typeof refreshRate === "number" && refreshRate > 0 ? Math.round(refreshRate) : null;
  return monitor ? Math.min(want, monitor) : want;
}

/** 화질 계산에 쓰는 캡처 대상 정보. */
export type SourceShape = Pick<SourceView, "width" | "height" | "refreshRate">;

/**
 * 고른 화질 + 캡처 대상 → 실제로 나갈 크기·fps(비트레이트 구간 계산용).
 * 대상을 아직 모르면 상자 크기(0이면 FHD)와 고른 fps로 본다.
 */
export function qualityTarget(q: QualityChoice, source: SourceShape | null): QualityTarget {
  const size = source
    ? outputSize(q.width, q.height, source.width, source.height)
    : { width: q.width || DEFAULT_QUALITY.width, height: q.height || DEFAULT_QUALITY.height };
  return { ...size, fps: resolvedFps(q.fps, source?.refreshRate) };
}

/**
 * 방송 중 캡처 대상 정보. 크기는 원본 크기(통계의 sourceWidth, 첫 프레임 전이면 출력 크기).
 * 모니터 주사율은 방송 상태로 알 수 없어 null이다(방송 fps는 설정 그대로라 주사율을 드러내지 않는다, D-107).
 */
export function liveSource(
  s: Pick<BroadcastStatus, "width" | "height"> & { video: Pick<VideoStats, "sourceWidth" | "sourceHeight"> },
): SourceShape {
  return {
    width: s.video.sourceWidth > 0 ? s.video.sourceWidth : s.width,
    height: s.video.sourceHeight > 0 ? s.video.sourceHeight : s.height,
    refreshRate: null,
  };
}

/** 주사율 칩 아래 안내. 모니터보다 높게 골랐을 때만. */
export function fpsHint(fps: number, refreshRate: number | null | undefined): string | null {
  const monitor = typeof refreshRate === "number" && refreshRate > 0 ? Math.round(refreshRate) : null;
  if (monitor && fps > monitor) return t("quality.fpsCapped", { hz: monitor, fps });
  return null;
}

export function settingsFor(q: QualityChoice, kbps: number): VideoSettings {
  return { width: q.width, height: q.height, fps: q.fps, bitrateKbps: kbps };
}

/** 아래 막대 요약: "1920×1080 60fps · 로컬 랜". 서버에서 방송하면 서버 이름을 쓴다. */
export function setupSummary(target: QualityTarget | null, hosting: HostingKind, serverName: string | null): string {
  const place = hosting === "server" ? (serverName ?? HOSTING_LABEL.server) : HOSTING_LABEL[hosting];
  const size = target ? `${target.width}×${target.height} ${target.fps}fps` : null;
  return [size, place].filter(Boolean).join(" · ");
}

/**
 * 마지막 값만 보내는 직렬 보내기(방송 중 자동 적용). 보내는 중에 새 값이 오면 기다렸다가 마지막 것 하나만 보낸다.
 * 바로 전에 넣은 값과 같으면(Enter 뒤 포커스 빠짐 등) 다시 보내지 않는다. 보내기가 실패하면(send가 false)
 * 기다리던 값을 버리고 같은 값도 다시 보낼 수 있게 한다. 다 보내면 onIdle(마지막 보내기가 성공했나)을 부른다.
 */
export class LatestOnly<T> {
  private busy = false;
  private next: { value: T } | null = null;
  private last: string | null = null;

  constructor(
    private readonly send: (value: T) => Promise<boolean>,
    private readonly onIdle?: (ok: boolean) => void,
  ) {}

  get sending(): boolean {
    return this.busy;
  }

  /** 이미 적용된 값을 알려 둔다(같은 값을 다시 보내지 않게). */
  mark(value: T): void {
    if (!this.busy) this.last = JSON.stringify(value);
  }

  /** 값을 넣는다. 돌려주는 약속은 이번에 시작한 보내기가 모두 끝나면 풀린다(이미 보내는 중이면 바로). */
  async push(value: T): Promise<void> {
    const key = JSON.stringify(value);
    if (key === this.last) return;
    this.last = key;
    if (this.busy) {
      this.next = { value };
      return;
    }
    this.busy = true;
    let v: T | null = value;
    let ok = true;
    try {
      while (v !== null) {
        ok = await this.send(v).catch(() => false);
        if (!ok) {
          this.next = null;
          this.last = null;
        }
        v = this.next ? this.next.value : null;
        this.next = null;
      }
    } finally {
      this.busy = false;
    }
    this.onIdle?.(ok);
  }
}

/**
 * 방송 시작 화면을 열 때의 호스팅 방식과 미리 고를 서버. 위에 있는 것이 먼저다.
 * 1. 주소의 `server`가 저장한 서버면 그 서버로 서버 방송.
 * 2. 연결돼 있고 방송할 수 있는 서버(저장 순서 첫 번째)로 서버 방송.
 * 3. 방송 불가로 확인된 서버를 뺀 저장 순서 첫 서버로 서버 방송(아직 연결 전이면 시작할 때 접속한다).
 * 4. 서버가 없거나 모두 방송 불가면 로컬 랜. serverId는 직접 "추가한 서버"를 고를 때 보일 첫 서버(없으면 "").
 *
 * `live`는 연결된 서버의 상태(`conn.live`)다. 여기 없는 서버는 방송할 수 있는지 아직 모른다.
 */
export function initialHosting(
  servers: Pick<ServerView, "id">[],
  queryServer: string | null,
  live: Record<string, Pick<ServerLive, "canPublish"> | undefined>,
): { hosting: HostingKind; serverId: string } {
  const picked =
    servers.find((s) => s.id === queryServer) ??
    servers.find((s) => live[s.id]?.canPublish === true) ??
    servers.find((s) => live[s.id]?.canPublish !== false);
  if (picked) return { hosting: "server", serverId: picked.id };
  return { hosting: "lan", serverId: servers[0]?.id ?? "" };
}

/** 시작 전에 막을 오류. 없으면 null. */
export function startError(sourceId: string, hosting: HostingKind, serverId: string): string | null {
  if (!sourceId) return t("setup.pickSource");
  if (hosting === "server" && !serverId) return t("setup.pickServer");
  return null;
}

// ---------- 방송 중 ----------

/**
 * 방송 화면의 시청자 목록(들어온 순서). 같은 이름은 들어온 순서대로 "철수", "철수 (2)"로 구분한다.
 * `id`는 목록 항목의 키다.
 */
export function viewerRows(viewers: ViewerInfo[]): { id: number; label: string }[] {
  const seen = new Map<string, number>();
  return viewers.map(({ id, name }) => {
    const nth = (seen.get(name) ?? 0) + 1;
    seen.set(name, nth);
    return { id, label: nth > 1 ? `${name} (${nth})` : name };
  });
}

/** "공유 코드 복사"에 성공했을 때의 알림. 비밀번호 방송의 코드에는 비밀번호가 들어 있다. */
export function shareCopiedText(locked: boolean): string {
  return locked ? t("live.shareCopiedLocked") : t("live.shareCopied");
}

/**
 * 위쪽 바의 송출 방식 표시: "LAN", "직접 호스팅", 서버 방송이면 사용자가 붙인 서버 이름. `title`은 마우스를 올렸을 때의
 * 설명(내장 서버는 포트, 추가한 서버는 이름과 주소)이다. `server`는 방송 중인 서버의 목록 항목이고, 목록에 없으면
 * 백엔드가 알려 준 서버 이름을 쓴다.
 */
export function onAirRoute(
  s: Pick<BroadcastStatus, "hosting" | "serverName" | "port">,
  server: Pick<ServerView, "name" | "addrs"> | undefined,
): { icon: IconName; text: string; title: string } {
  const icon = HOSTING_ICON[s.hosting];
  const label = HOSTING_LABEL[s.hosting];
  if (s.hosting === "server") {
    const name = server?.name ?? s.serverName;
    return { icon, text: name, title: [label, name, server?.addrs.join(", ")].filter(Boolean).join(" · ") };
  }
  const text = s.hosting === "lan" ? "LAN" : t("hosting.directShort");
  return { icon, text, title: s.port ? t("hosting.withPort", { label, port: s.port }) : label };
}

export interface ShareNotice {
  id: "port" | "upnp" | "doubleNat" | "upnpError";
  tone: "ok" | "warn";
  text: string;
  /** 본문 뒤에 고정폭으로 붙는 값(UPnP 외부 주소) */
  code?: string;
}

/** 시청자 칸 아래에 쌓을 안내(포트 대체, UPnP 상태). 시안 순서: 포트 → UPnP → 이중 NAT. */
export function shareNotices(
  s: Pick<BroadcastStatus, "port" | "requestedPort" | "portFallback" | "upnp">,
): ShareNotice[] {
  const list: ShareNotice[] = [];
  // 일부러 다른 포트를 고른 경우(DONGSI_PORT)는 대체가 아니다. 백엔드가 알려 준 portFallback만 믿는다.
  if (s.portFallback && s.port && s.requestedPort) {
    list.push({
      id: "port",
      tone: "warn",
      text: t("live.portFallback", { requested: s.requestedPort, port: s.port }),
    });
  }
  const upnp = s.upnp;
  if (upnp) {
    if (upnp.external) {
      list.push({ id: "upnp", tone: "ok", text: t("live.upnpOpen"), code: upnp.external });
      if (upnp.doubleNat) {
        list.push({
          id: "doubleNat",
          tone: "warn",
          text: t("live.doubleNat"),
        });
      }
    } else if (upnp.error) {
      list.push({ id: "upnpError", tone: "warn", text: errorMessage(upnp.error) });
    }
  }
  return list;
}

/** 음량 막대 비율(0~1). -60 dBFS 이하는 0, 0 dBFS는 1. 값이 없으면 0. */
export function levelRatio(dbfs: number | null | undefined): number {
  if (typeof dbfs !== "number" || !Number.isFinite(dbfs)) return 0;
  return Math.min(1, Math.max(0, (dbfs + 60) / 60));
}

/** 음량 글자: "-18 dBFS". 값이 없으면 "–". */
/** 소리 증폭(%) 범위와 단위. 범위는 Rust `AUDIO_BOOST_MIN`·`AUDIO_BOOST_MAX`(broadcast.rs)와 같다. */
export const AUDIO_BOOST_MIN = 100;
export const AUDIO_BOOST_MAX = 300;
export const AUDIO_BOOST_STEP = 10;

/** 소리 증폭 값을 범위 안의 10% 단위로 맞춘다. 숫자가 아니면 100(그대로). */
export function normalizeAudioBoost(percent: number | null | undefined): number {
  if (typeof percent !== "number" || !Number.isFinite(percent)) return AUDIO_BOOST_MIN;
  const stepped = Math.round(percent / AUDIO_BOOST_STEP) * AUDIO_BOOST_STEP;
  return Math.min(AUDIO_BOOST_MAX, Math.max(AUDIO_BOOST_MIN, stepped));
}

export function levelText(dbfs: number | null | undefined): string {
  const t = fmt(dbfs);
  return t === "–" ? t : `${t} dBFS`;
}

export interface StatRow {
  label: string;
  value: string;
  tone?: "ok" | "warn" | "muted";
}

/** 영상 열. 버림은 인코더가 버린 것과 송출이 버린 것의 합. */
export function videoRows(
  s: Pick<BroadcastStatus, "sourceName" | "sourceKind" | "sourceMonitor" | "width" | "height"> & {
    sourceWaiting?: boolean;
    video: VideoStats;
    publish: PublishStats;
  },
): StatRow[] {
  const v = s.video;
  const name = sourceLabel({ kind: s.sourceKind, name: s.sourceName, monitor: s.sourceMonitor });
  const rows: StatRow[] = [
    s.sourceWaiting
      ? { label: t("stats.capture"), value: t("stats.captureWaiting", { name }), tone: "warn" }
      : { label: t("stats.capture"), value: name },
    { label: t("stats.output"), value: `${s.width}×${s.height}` },
    { label: t("stats.encoder"), value: v.encoder || "–" },
    {
      label: t("stats.frames"),
      value: t("stats.framesValue", {
        capture: fmt(v.captureFps),
        encode: fmt(v.encodeFps),
        dropped: v.droppedFrames + s.publish.droppedFrames,
      }),
    },
    {
      label: t("stats.encoding"),
      value: t("stats.encodingValue", { encode: fmt(v.avgEncodeMs, 1), convert: fmt(v.avgConvertMs, 1) }),
    },
    { label: t("stats.latency"), value: `${fmt(v.avgLatencyMs, 1)} ms` },
  ];
  return rows;
}

/** 송출 열. 손실은 비율(0~1)을 %로. 목표가 네트워크 때문에 설정보다 낮으면 경고 색으로(D-081). */
export function sendRows(p: PublishStats): StatRow[] {
  const estimate = p.estimateKbps === null ? "–" : fmtMbps(p.estimateKbps);
  const target: StatRow = p.limited
    ? { label: t("stats.target"), value: t("stats.targetLimited", { target: fmtMbps(p.targetKbps) }), tone: "warn" }
    : { label: t("stats.target"), value: fmtMbps(p.targetKbps) };
  const audioKbps = `${fmt(p.audioKbps)} kbps`;
  return [
    { label: t("stats.video"), value: fmtMbps(p.videoKbps) },
    target,
    { label: t("stats.estimate"), value: estimate },
    // audio_kbps는 RED 사본을 포함한 송신 바이트라 Opus 설정값의 약 3배로 보인다(D-087).
    { label: t("stats.audio"), value: p.audioKbps > 0 ? t("stats.withRed", { kbps: audioKbps }) : audioKbps },
    { label: "RTT", value: `${fmt(p.rttMs)} ms` },
    { label: t("stats.loss"), value: `${fmt((p.loss ?? 0) * 100, 1)}%` },
    { label: t("stats.keyframeRequests"), value: String(p.keyframeRequests) },
  ];
}

/** 화질 변경 패널의 안내: 네트워크 때문에 설정보다 낮게 보내는 중이면 알린다(D-081). 아니면 null. */
export function networkLimitHint(p: Pick<PublishStats, "limited" | "targetKbps" | "maxKbps">): string | null {
  if (!p.limited) return null;
  return t("live.networkLimited", { target: fmtMbps(p.targetKbps), max: fmtMbps(p.maxKbps) });
}

/** "Discord" 줄은 "Discord 제외" 모드에서만. 빼는 중이면 초록, 아니면 실행 중이 아니라는 안내. */
export function discordRow(mode: AudioMode, audio: Pick<AudioStats, "discordExcluded"> | null): StatRow | null {
  if (mode !== "systemExceptDiscord" || !audio) return null;
  return audio.discordExcluded
    ? { label: "Discord", value: t("stats.discordExcluding"), tone: "ok" }
    : { label: "Discord", value: t("stats.discordNotRunning"), tone: "muted" };
}

/** 소리 열 첫 줄. */
export function audioModeRow(mode: AudioMode): StatRow {
  return { label: t("stats.mode"), value: AUDIO_LABELS[mode] ?? mode };
}
