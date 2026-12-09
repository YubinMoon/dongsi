/*
 * 백엔드 명령과 이벤트. 이름과 인자는 src-tauri/src/lib.rs의 invoke_handler와 같다.
 */

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AddedInvite,
  AppInfo,
  BroadcastEndedEvent,
  BroadcastThumbnail,
  Insets,
  InvitePreview,
  Language,
  ProbeResult,
  ServerClosedEvent,
  ServerLive,
  ServerView,
  WatchAnswer,
} from "./types";

/** 화면 방향(screen.rs의 screen_orientation) */
export type OrientationMode = "portrait" | "auto" | "landscape" | "portraitOnce";

export const api = {
  appInfo: () => invoke<AppInfo>("app_info"),
  setDisplayName: (name: string) => invoke<string>("set_display_name", { name }),
  setLanguage: (language: Language) => invoke<void>("set_language", { language }),
  /** 업데이트 팝업(30)의 "나중에": 이 버전을 건너뛴다. */
  skipUpdate: (version: string) => invoke<void>("skip_update", { version }),
  listServers: () => invoke<ServerView[]>("list_servers"),

  parseInvite: (code: string) => invoke<InvitePreview>("parse_invite", { code }),
  addInvite: (code: string) => invoke<AddedInvite>("add_invite", { code }),
  checkAddr: (addr: string) => invoke<string>("check_addr", { addr }),
  probeServer: (addr: string) => invoke<ProbeResult>("probe_server", { addr }),
  addServer: (addr: string, name: string | null, fingerprint: string) =>
    invoke<string>("add_server", { addr, name, fingerprint }),
  renameServer: (id: string, name: string) => invoke<void>("rename_server", { id, name }),
  removeServer: (id: string) => invoke<void>("remove_server", { id }),

  connectServer: (key: string) => invoke<ServerLive>("connect_server", { key }),
  reconnectServer: (key: string) => invoke<ServerLive>("reconnect_server", { key }),
  watchBroadcast: (args: {
    key: string;
    broadcasterId: string;
    password: string | null;
    remember: boolean;
    offer: string;
  }) => invoke<WatchAnswer>("watch_broadcast", args),
  stopWatch: (key: string, session: number) => invoke<void>("stop_watch", { key, session }),
  requestKeyframe: (key: string, session: number) => invoke<void>("request_keyframe", { key, session }),
  broadcastThumbnail: (key: string, broadcasterId: string) =>
    invoke<BroadcastThumbnail | null>("broadcast_thumbnail", { key, broadcasterId }),

  keepScreenOn: (on: boolean) => invoke<void>("screen_keep_on", { on }),
  immersive: (on: boolean) => invoke<void>("screen_immersive", { on }),
  orientation: (mode: OrientationMode) => invoke<void>("screen_orientation", { mode }),
  insets: () => invoke<Insets>("screen_insets"),
  clipboardRead: () => invoke<string | null>("clipboard_read"),
  clipboardWrite: (text: string) => invoke<boolean>("clipboard_write", { text }),
};

export const events = {
  serverChanged: (fn: (e: { key: string }) => void): Promise<UnlistenFn> =>
    listen<{ key: string }>("server-changed", (e) => fn(e.payload)),
  serverClosed: (fn: (e: ServerClosedEvent) => void): Promise<UnlistenFn> =>
    listen<ServerClosedEvent>("server-closed", (e) => fn(e.payload)),
  broadcastEnded: (fn: (e: BroadcastEndedEvent) => void): Promise<UnlistenFn> =>
    listen<BroadcastEndedEvent>("broadcast-ended", (e) => fn(e.payload)),
};

/** 클립보드 읽기: 안드로이드는 앱 명령, 그 밖(데스크톱에서 화면 확인)은 navigator.clipboard. */
export async function readClipboard(): Promise<string | null> {
  try {
    const text = await api.clipboardRead();
    if (text !== null) return text;
  } catch {
    // 아래로
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

/** 클립보드 쓰기. 성공하면 true. */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (await api.clipboardWrite(text)) return true;
  } catch {
    // 아래로
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
