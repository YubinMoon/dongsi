import { invoke } from "@tauri-apps/api/core";
import type {
  AddResult,
  BroadcastStatus,
  SourceThumbnail,
  SourceView,
  StartOptions,
  VideoSettings,
  LocalServerView,
  ParsedInput,
  ServerLive,
  ServerView,
  Settings,
  WatchAnswer,
  Language,
  BroadcastThumbnail,
  DiscordJoin,
  UpdateActivity,
  UpdateStatus,
  ReportContext,
  ReportDraft,
  ReportOutcome,
} from "./types";

export { errorCode, errorDetail, errorMessage } from "./errors";
export { qualityLabel } from "./format";

export const api = {
  /** 첫 화면을 준비했다(레이아웃). 메인 창이 숨어 있으면 보이고 시작 창을 닫는다(splash.rs). */
  appReady: () => invoke<void>("app_ready"),
  getSettings: () => invoke<Settings>("get_settings"),
  setDisplayName: (name: string) => invoke<Settings>("set_display_name", { name }),
  /** 홈의 처음 실행 안내를 닫는다. 다시 보이지 않는다. */
  dismissFirstRun: () => invoke<void>("dismiss_first_run"),
  /** 화면 언어를 저장한다(KO/EN 스위치). */
  setLanguage: (language: Language) => invoke<void>("set_language", { language }),

  listServers: () => invoke<ServerView[]>("list_servers"),
  parseServerInput: (text: string) => invoke<ParsedInput>("parse_server_input", { text }),
  addServer: (text: string, name: string | null) => invoke<AddResult>("add_server", { text, name }),
  renameServer: (id: string, name: string) => invoke<ServerView>("rename_server", { id, name }),
  removeServer: (id: string) => invoke<void>("remove_server", { id }),

  connectServer: (key: string) => invoke<ServerLive>("connect_server", { key }),
  /** 그 서버 연결을 닫는다. 열려 있는 시청도 끝난다. */
  disconnectServer: (key: string) => invoke<void>("disconnect_server", { key }),
  /** 지금 연결돼 있는(닫히지 않은) 서버 key 목록 */
  connectedServers: () => invoke<string[]>("connected_servers"),
  watchBroadcast: (
    key: string,
    broadcasterId: string,
    password: string | null,
    remember: boolean,
    offer: string,
  ) => invoke<WatchAnswer>("watch_broadcast", { key, broadcasterId, password, remember, offer }),
  stopWatch: (key: string, session: number) => invoke<void>("stop_watch", { key, session }),
  requestKeyframe: (key: string, session: number) =>
    invoke<void>("request_keyframe", { key, session }),
  scanLocal: () => invoke<LocalServerView[]>("scan_local"),
  /** 방송 타일의 썸네일(D-076). 그림이 없거나 그 서버에 연결이 없으면 null. */
  broadcastThumbnail: (key: string, broadcasterId: string) =>
    invoke<BroadcastThumbnail | null>("broadcast_thumbnail", { key, broadcasterId }),
  openWatchWindow: (key: string, broadcasterId: string, title: string) =>
    invoke<void>("open_watch_window", { key, broadcasterId, title }),
  rememberPassword: (serverId: string, broadcasterId: string, password: string) =>
    invoke<void>("remember_password", { serverId, broadcasterId, password }),

  devSampleInvite: () => invoke<string>("dev_sample_invite"),
  /** 화면이 측정한 값을 앱 로그(배포 빌드는 로그 파일)에 한 줄 남긴다. 2000바이트까지. */
  watchLog: (message: string) => invoke<void>("watch_log", { message }),
  /** Discord "참가" 단추로 받은 방송(가져가면 비운다). */
  takeDiscordJoin: () => invoke<DiscordJoin | null>("take_discord_join"),

  listCaptureSources: () => invoke<SourceView[]>("list_capture_sources"),
  sourceThumbnails: (ids: string[]) => invoke<SourceThumbnail[]>("capture_source_thumbnails", { ids }),
  /**
   * 방송에 쓸 하드웨어 H.264 인코더의 ffmpeg 이름(h264_nvenc → h264_amf → h264_qsv 가운데 이 PC에서 열리는 첫 것, D-103).
   * null이면 하드웨어 H.264 인코더가 없어 방송할 수 없다. 처음 부를 때는 찾느라 몇 초 걸릴 수 있다.
   */
  videoEncoder: () => invoke<string | null>("video_encoder"),
  startBroadcast: (options: StartOptions) => invoke<BroadcastStatus>("start_broadcast", { options }),
  broadcastStatus: () => invoke<BroadcastStatus | null>("broadcast_status"),
  /** 송출 화면 미리 보기(바이너리, `livePreview.decodePreview`로 읽는다). `after`는 마지막으로 받은 번호. */
  broadcastPreview: (after: number, maxWidth: number, maxHeight: number) =>
    invoke<unknown>("broadcast_preview", { after, maxWidth, maxHeight }),
  updateBroadcast: (settings: VideoSettings) =>
    invoke<BroadcastStatus>("update_broadcast", { settings }),
  switchBroadcastSource: (source: string) =>
    invoke<BroadcastStatus>("switch_broadcast_source", { source }),
  setBroadcastAudioBoost: (percent: number) =>
    invoke<BroadcastStatus>("set_broadcast_audio_boost", { percent }),
  stopBroadcast: () => invoke<void>("stop_broadcast"),
  updateStatus: () => invoke<UpdateStatus>("update_status"),
  /** 새 버전을 지금 한 번 더 확인한다(최소 간격은 백엔드가 지킨다). 결과는 `update-status` 이벤트로 온다. */
  checkUpdate: () => invoke<void>("check_update"),
  /** 업데이트 단추. 방송·시청이 끊기는 것을 먼저 확인받아야 하면 그 일을 돌려준다(아무것도 하지 않은 채). */
  installUpdate: (acknowledged: UpdateActivity | null) =>
    invoke<UpdateActivity | null>("install_update", { acknowledged }),
  openReleasePage: () => invoke<void>("open_release_page"),
  /** 문제 제보: 진단 내용을 모아 가린 글자 그대로 돌려준다(미리 보기). 백엔드가 같은 내용을 `token`으로 들고 있다. */
  prepareReport: (context: ReportContext) => invoke<ReportDraft>("prepare_report", { context }),
  /** 진단 내용에 설명을 붙여 보낸다. 보내지 못하면 다운로드 폴더에 저장하고 그 경로를 돌려준다. */
  sendReport: (token: number, description: string) =>
    invoke<ReportOutcome>("send_report", { token, description }),
  /** 진단 내용과 설명을 다운로드 폴더에 저장하고 경로를 돌려준다. */
  saveReport: (token: number, description: string) => invoke<string>("save_report", { token, description }),
  /** 저장한 진단 파일을 탐색기에서 골라 보인다. */
  openReportFolder: (path: string) => invoke<void>("open_report_folder", { path }),
};
