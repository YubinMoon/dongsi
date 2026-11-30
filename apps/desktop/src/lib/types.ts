// Rust 쪽 응답 구조체(src-tauri/src/commands.rs)와 맞춘 타입.

export interface Settings {
  displayName: string;
  /** 앱을 쓰기 전에 이름을 물어야 한다(정한 적이 없거나 저장된 이름이 규칙에 맞지 않음). */
  needsDisplayName: boolean;
  /** 홈의 처음 실행 안내가 끝났다(닫았거나 서버를 저장한 적이 있다). */
  firstRunDone: boolean;
  installId: string;
  /** 화면 언어(store.rs `language`). 고른 적이 없으면 null(화면이 시스템 언어로 고른다, `$lib/i18n`). */
  language: Language | null;
}

/** 화면 언어(store.rs `Language`). */
export type Language = "ko" | "en";

export interface FingerprintView {
  short: string;
  full: string;
}

/**
 * Rust 명령이 돌려주는 오류(src-tauri/src/error.rs의 CmdError).
 * `code`와 `detail`은 화면이 따로 처리해야 하는 오류에만 있다.
 */
export interface CmdError {
  message: string;
  code?: string;
  detail?: unknown;
}

/** `code: "fingerprintMismatch"` 오류의 `detail`. 저장해 둔 지문과 지금 서버가 보낸 지문. */
export interface FingerprintMismatchDetail {
  stored: FingerprintView;
  actual: FingerprintView;
}

/** `code: "protocolMismatch"` 오류의 `detail`. `serverVersion`·`serverProtocol`이 null이면 0.1.x 같은 옛 서버. */
export interface ProtocolMismatchDetail {
  appVersion: string;
  appProtocol: number;
  serverVersion: string | null;
  serverProtocol: number | null;
}

export interface ServerView {
  id: string;
  name: string;
  addrs: string[];
  /** null이면 아직 첫 접속 전이라 지문을 확인하지 않았다. */
  fingerprint: FingerprintView | null;
  savedPasswords: number;
}

export interface ExistingServer {
  id: string;
  name: string;
}

export type ParsedInput =
  | { kind: "address"; addr: string; existing: ExistingServer | null }
  | {
      kind: "invite";
      name: string | null;
      addrs: string[];
      fingerprint: FingerprintView;
      broadcast: boolean;
      hasPassword: boolean;
      existing: ExistingServer | null;
    };

export interface AddResult {
  outcome: "added" | "updated" | "alreadyExists";
  server: ServerView;
}

export interface BroadcastView {
  broadcasterId: string;
  broadcasterName: string;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  locked: boolean;
  viewers: number;
  /** 유닉스 시각(초) */
  startedAt: number;
  passwordSaved: boolean;
  /** 내 방송 */
  mine: boolean;
}

/** 접속한 서버의 상태(connect_server). */
export interface ServerLive {
  key: string;
  serverName: string;
  canPublish: boolean;
  hostOnly: boolean;
  fingerprint: FingerprintView;
  broadcasts: BroadcastView[];
}

export interface WatchAnswer {
  session: number;
  answer: string;
  /** 감지된 방송(`local-…`)에서 비밀번호를 기억해 서버를 목록에 저장·기억했을 때만 있다(D-057). 목록 갱신은 `servers-changed`로 한다. */
  savedServerId?: string;
}

export interface LocalBroadcastItem {
  broadcasterId: string;
  broadcasterName: string;
  width: number;
  height: number;
  fps: number;
  locked: boolean;
  /** 그 감지 서버가 저장한 서버이고 이 방송자의 비밀번호를 기억해 뒀다. */
  passwordSaved: boolean;
}

/** 로컬 감지로 찾은 서버(scan_local). */
export interface LocalServerView {
  key: string;
  name: string;
  addr: string;
  via: "lan" | "tailscale" | "local";
  hostOnly: boolean;
  saved: boolean;
  /** 서버 프로토콜이 이 앱과 달라 연결할 수 없다(옛 서버 포함). */
  protocolMismatch: boolean;
  broadcasts: LocalBroadcastItem[];
}

/** 서버 이벤트 페이로드 */
export interface KeyEvent {
  key: string;
}

export interface BroadcastEndedEvent {
  key: string;
  broadcasterId: string;
}

export interface ServerClosedEvent {
  key: string;
  reason: string;
}

/** 내 방송을 보고 있는 시청자 한 명(`proto.rs`의 `ViewerInfo`). 시청 세션 하나가 항목 하나다. */
export interface ViewerInfo {
  /** 서버가 시청 세션마다 붙인 번호. 늦게 들어올수록 크다. */
  id: number;
  /** 시청자의 표시 이름. 겹칠 수 있다. */
  name: string;
}

/** `viewers` 이벤트: 내 방송의 시청자 목록(들어온 순서). 같은 목록이 반복해서 올 수 있다. */
export interface ViewersEvent {
  key: string;
  viewers: ViewerInfo[];
}

// ---------- 방송 ----------

export type HostingKind = "server" | "lan" | "direct";
/** 소리는 고르지 않고 캡처 대상으로 정해진다: 창은 그 앱의 소리만, 화면·Discord 창은 시스템 − Discord, 테스트 패턴은 테스트 톤. */
export type AudioMode = "systemExceptDiscord" | "app" | "testTone";
export type SourceKind = "monitor" | "window" | "test";

export interface SourceView {
  id: string;
  kind: SourceKind;
  name: string;
  width: number;
  height: number;
  primary: boolean;
  processName: string | null;
  /** Discord 창. 앱 소리를 쓰면 Discord 소리가 들어가므로 시스템 − Discord로 보낸다. */
  discord: boolean;
  /** 게임 창 따라가기 규칙(롤 클라이언트·게임 창이면 "lol", D-069). */
  follow: FollowKind | null;
  /** 캡처 대상 모니터의 주사율(Hz). 창이면 창이 있는 모니터. 모르면 null(D-074). */
  refreshRate: number | null;
}

export type FollowKind = "lol";

/** 캡처 대상 미리 보기(capture_source_thumbnails). */
export interface SourceThumbnail {
  id: string;
  /** "data:image/jpeg;base64,…". 찍지 못했으면 null. */
  image: string | null;
  /** 최소화된 창(찍지 않는다). */
  minimized: boolean;
  /**
   * 찍은 프레임의 원본 크기(물리 픽셀, 방송이 인코딩하는 원본 크기와 같다). 찍지 못했으면 null.
   * 목록을 읽은 뒤 창이 전체 화면이 되거나 크기가 바뀌면 목록의 크기(SourceView)와 다르다(withCapturedSizes).
   */
  width: number | null;
  height: number | null;
}

/** 영상은 하드웨어 H.264로만 보낸다(D-103). 코덱은 고르지 않는다. */
export interface VideoSettings {
  /** 출력 크기 상한(상자, D-074: FHD 1920×1080, QHD 2560×1440). 0×0이나 더 큰 상자는 백엔드가 2560×1440으로 맞춘다(D-097). */
  width: number;
  height: number;
  /** 30 또는 60(D-107). 다른 값은 백엔드가 60으로 한다. 캡처 대상의 주사율을 따르지 않는다. */
  fps: number;
  bitrateKbps: number;
}

export interface StartOptions {
  hosting: HostingKind;
  serverId: string | null;
  source: string;
  settings: VideoSettings;
  password: string | null;
}

export interface PublishStats {
  connected: boolean;
  closed: string | null;
  videoKbps: number;
  audioKbps: number;
  rttMs: number | null;
  loss: number | null;
  nacks: number;
  keyframeRequests: number;
  droppedFrames: number;
  /** 지금 비디오 목표(kbps). 네트워크 추정값에 맞춰 `maxKbps` 아래로 낮출 수 있다(D-081). */
  targetKbps: number;
  /** 방송 설정의 비디오 비트레이트(kbps). */
  maxKbps: number;
  /** 쓸 수 있는 대역폭 추정값(kbps, 송출 BWE(TWCC)). 아직 없으면 null. */
  estimateKbps: number | null;
  /** 네트워크 때문에 목표가 설정보다 낮다. */
  limited: boolean;
}

export interface VideoStats {
  /** 쓰는 하드웨어 H.264 인코더의 ffmpeg 이름(h264_nvenc·h264_amf·h264_qsv). 열기 전에는 빈 문자열. */
  encoder: string;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  captureFps: number;
  encodeFps: number;
  avgEncodeMs: number;
  bitrateKbps: number;
  droppedFrames: number;
  avgConvertMs: number;
  avgLatencyMs: number;
  frames: number;
  keyframes: number;
}

export interface AudioStats {
  mode: string;
  discordExcluded: boolean;
  levelDbfs: number;
  packets: number;
  encoderDelaySamples: number;
  silenceFilledMs: number;
  droppedMs: number;
  lastError: string | null;
}

export interface UpnpView {
  external: string | null;
  doubleNat: boolean;
  error: string | null;
}

export interface BroadcastStatus {
  hosting: HostingKind;
  key: string;
  broadcasterId: string;
  serverName: string;
  /** 지금 캡처 대상의 id(`SourceView.id`). 게임 창 따라가기·화면 전환(D-086)으로 바뀐다. */
  sourceId: string;
  sourceName: string;
  /** 캡처 대상이 닫혀 다음 창을 기다리는 중(게임 창 따라가기). */
  sourceWaiting: boolean;
  audio: AudioMode;
  /** 소리 증폭(%, 100~300). 시청자에게 보내는 소리에 곱하는 배율. 마지막으로 정한 값을 다음 방송에도 쓴다. */
  audioBoost: number;
  settings: VideoSettings;
  width: number;
  height: number;
  /** 지금 쓰는 fps. `settings.fps`(30 또는 60) 그대로다(D-107). */
  fps: number;
  locked: boolean;
  /** 지금 보고 있는 시청자(들어온 순서). 길이가 시청자 수다. */
  viewers: ViewerInfo[];
  startedAt: number;
  invite: string;
  port: number | null;
  /** 내장 서버가 열려고 한 포트(`DONGSI_PORT` 또는 7884). 전용 서버로 하는 방송이면 null. */
  requestedPort: number | null;
  /** 요청한 포트를 못 써서 다른 포트로 열었다. */
  portFallback: boolean;
  upnp: UpnpView | null;
  publish: PublishStats;
  video: VideoStats;
  audioStats: AudioStats | null;
  videoError: string | null;
}

/** Discord "참가" 단추로 연 방송(`take_discord_join`, discord.rs `JoinTarget`) */
export interface DiscordJoin {
  serverId: string;
  broadcasterId: string;
}

/** 방송 목록 썸네일(D-076, `broadcast_thumbnail` 응답) */
export interface BroadcastThumbnail {
  /** 서버가 붙인 그림 번호 */
  id: number;
  /** `data:image/jpeg;base64,…` */
  image: string;
}

/** `broadcast-thumbnail` 이벤트: 그 방송의 그림 번호가 바뀌었다(null이면 그림·방송이 없어짐). */
export interface ThumbnailEvent {
  key: string;
  broadcasterId: string;
  id: number | null;
}

/**
 * 새 버전 상태(`update_status` 응답과 `update-status` 이벤트, update.rs `UpdateStatus`).
 * `delivery`가 `page`면 앱이 스스로 설치하지 못해(포터블 폴더 등) 릴리스 페이지를 연다.
 */
export type UpdateStatus =
  | { phase: "idle" }
  | { phase: "available"; version: string; delivery: "install" | "page" }
  | { phase: "downloading"; version: string; percent: number | null }
  | { phase: "ready"; version: string }
  | { phase: "installing"; version: string }
  | { phase: "failed"; version: string; reason: "download" | "verify" | "install" };

/** 업데이트로 앱을 다시 시작하면 끊기는 일(update.rs `Activity`) */
export type UpdateActivity = "watch" | "broadcast";

// 문제 제보(src-tauri/src/report.rs)

/** 제보를 연 곳(`report::Situation`, 중계의 `situation`). */
export type ReportSituation = "watchError" | "watching" | "broadcastStart" | "broadcasting" | "server" | "settings";

/** 화면이 넘기는 상황(`report::ReportContext`). 백엔드가 가린 뒤 진단 내용의 "상황" 절에 넣는다. */
export interface ReportContext {
  situation: ReportSituation;
  errorCode?: string | null;
  errorMessage?: string | null;
  tip?: string | null;
  /** 화면이 가진 값(시청 통계 등) 한 줄씩. 80줄까지. */
  lines?: string[];
}

/** `prepare_report`의 결과(`report::ReportDraftView`). */
export interface ReportDraft {
  token: number;
  /** 보낼 진단 텍스트 그대로(가린 뒤) */
  text: string;
  bytes: number;
  /** 중계 주소가 있어 보낼 수 있다. 없으면 파일로만 저장한다. */
  canSend: boolean;
}

/** 보내지 못한 이유(`report::Failure`). */
export type ReportFailure = "noEndpoint" | "offline" | "rateLimited" | "tooLarge" | "rejected" | "unavailable";

/** `send_report`의 결과(`report::ReportOutcome`). 보내지 못하면 파일로 저장한 경로. */
export type ReportOutcome = { outcome: "sent"; id: string } | { outcome: "saved"; reason: ReportFailure; path: string };
