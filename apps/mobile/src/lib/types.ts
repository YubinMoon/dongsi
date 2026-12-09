/*
 * 백엔드(src-tauri/src/commands.rs, error.rs, screen.rs)와 주고받는 모양. Rust DTO와 손으로 맞춘다.
 */

export type Language = "ko" | "en";

/** 백엔드 오류(error.rs의 CmdError) */
export interface CmdError {
  message: string;
  code?: string;
  detail?: unknown;
}

/** 지문의 세 모양(error.rs의 FingerprintView) */
export interface FingerprintView {
  /** 저장·전달용 base64url */
  id: string;
  /** 전체 `AB:CD:…` (32바이트) */
  full: string;
  /** 앞 8바이트 `AB:CD:…` */
  short: string;
}

export interface FingerprintMismatchDetail {
  stored: FingerprintView;
  actual: FingerprintView;
}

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
  fingerprint: FingerprintView | null;
}

export interface AppInfo {
  version: string;
  displayName: string | null;
  needsDisplayName: boolean;
  language: Language | null;
  servers: ServerView[];
  /** 업데이트 팝업(30)에서 "나중에"로 건너뛴 버전 */
  skippedUpdate: string | null;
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
  /** 방송 시작 시각(유닉스 초) */
  startedAt: number;
  passwordSaved: boolean;
  capturePaused: boolean;
  thumbnail: number | null;
}

export interface ServerLive {
  key: string;
  conn: number;
  serverName: string;
  broadcasts: BroadcastView[];
}

export interface InvitePreview {
  kind: "broadcast" | "server";
  name: string;
  addrs: string[];
  fingerprint: FingerprintView;
}

export interface AddedInvite {
  serverId: string;
  broadcasterId: string | null;
}

export interface ProbeResult {
  /** 저장할 모양(기본 포트는 생략) */
  addr: string;
  /** 화면에 보일 모양(포트까지) */
  fullAddr: string;
  serverName: string;
  fingerprint: FingerprintView;
}

export interface WatchAnswer {
  session: number;
  answer: string;
  conn: number;
}

export interface BroadcastThumbnail {
  id: number;
  /** data:image/jpeg;base64,… */
  image: string;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** 이벤트 `server-closed` */
export interface ServerClosedEvent {
  key: string;
  conn: number;
  reason: CmdError;
}

/** 이벤트 `broadcast-ended` */
export interface BroadcastEndedEvent {
  key: string;
  broadcasterId: string;
}
