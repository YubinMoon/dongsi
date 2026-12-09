/*
 * 앱 전체 상태: 앱 정보(버전·닉네임·언어), 저장한 서버 목록, 서버별 연결 상태와 방송 목록, 썸네일.
 *
 * 서버 연결: 홈이 서버마다 `connect_server`를 부르고 결과(방송 목록)를 둔다. 백엔드 이벤트로 목록을 새로 받고
 * (`server-changed`), 연결이 닫히면(`server-closed`, 같은 연결 번호일 때만) "연결 끊어짐"으로 둔다.
 * 지문이 다르면(`fingerprintMismatch`) 접속하지 않고 경고(20)를 보인다.
 */

import { api, events } from "./api";
import { errorCode, fingerprintMismatch } from "./errors";
import type {
  AppInfo,
  BroadcastEndedEvent,
  FingerprintMismatchDetail,
  ProbeResult,
  ServerClosedEvent,
  ServerLive,
  ServerView,
} from "./types";

export type ServerStatus = "idle" | "connecting" | "connected" | "failed" | "lost" | "mismatch";

export interface ServerEntry {
  status: ServerStatus;
  live: ServerLive | null;
  error: unknown;
  mismatch: FingerprintMismatchDetail | null;
}

export const app = $state({
  info: null as AppInfo | null,
  servers: [] as ServerView[],
  entries: {} as Record<string, ServerEntry>,
  thumbs: {} as Record<string, { id: number; image: string }>,
});

/** 다음에 여는 시청 화면을 소리 끈 채로 시작할지(방송 초대 코드로 바로 열 때). 시청 화면이 읽고 지운다. */
export const watchIntent = { muted: false };

/** 주소로 추가: 처음 접속해 받은 지문(19 화면이 보인다)과 사용자가 적은 이름. */
export const pendingAdd = $state({ probe: null as ProbeResult | null, name: "" });

/** 앞 화면으로 돌아간다. 돌아갈 곳이 없으면 홈으로. */
export function goBack(): void {
  if (history.length > 1) history.back();
  else location.hash = "#/";
}

export async function loadApp(): Promise<AppInfo> {
  const info = await api.appInfo();
  app.info = info;
  app.servers = info.servers;
  return info;
}

export async function refreshServers(): Promise<void> {
  app.servers = await api.listServers();
  for (const key of Object.keys(app.entries)) {
    if (!app.servers.some((s) => s.id === key)) delete app.entries[key];
  }
}

export function serverById(id: string): ServerView | undefined {
  return app.servers.find((s) => s.id === id);
}

export function entry(key: string): ServerEntry {
  return app.entries[key] ?? { status: "idle", live: null, error: null, mismatch: null };
}

/** 연결 결과(시청 화면의 다시 연결 포함)를 반영한다. */
export function applyLive(live: ServerLive): void {
  app.entries[live.key] = { status: "connected", live, error: null, mismatch: null };
}

function applyError(key: string, err: unknown): void {
  const mismatch = fingerprintMismatch(err);
  app.entries[key] = {
    status: mismatch ? "mismatch" : "failed",
    live: null,
    error: err,
    mismatch,
  };
}

const inflight = new Map<string, Promise<void>>();

/** 서버에 접속하고 방송 목록을 받는다. 이미 접속 중이면 그 시도를 기다린다. */
export function connect(key: string, opts: { quiet?: boolean } = {}): Promise<void> {
  const running = inflight.get(key);
  if (running) return running;
  if (!opts.quiet || entry(key).status !== "connected") {
    app.entries[key] = { ...entry(key), status: "connecting", error: null, mismatch: null };
  }
  const p = api
    .connectServer(key)
    .then(applyLive)
    .catch((err) => {
      if (errorCode(err) === "serverNotFound") {
        delete app.entries[key];
        return;
      }
      applyError(key, err);
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** 저장한 서버 중 아직 접속하지 않았거나 끊긴 서버에 접속한다. */
export function connectAll(opts: { includeLost?: boolean } = {}): void {
  for (const s of app.servers) {
    const status = entry(s.id).status;
    if (status === "idle" || (opts.includeLost && (status === "lost" || status === "failed"))) void connect(s.id);
  }
}

/** 방송 타일 썸네일. 목록의 그림 번호가 바뀌었을 때만 다시 받는다. */
export async function ensureThumb(key: string, broadcasterId: string, want: number | null): Promise<void> {
  const k = key + "/" + broadcasterId;
  if (want === null) {
    delete app.thumbs[k];
    return;
  }
  if (app.thumbs[k]?.id === want) return;
  try {
    const thumb = await api.broadcastThumbnail(key, broadcasterId);
    if (thumb) app.thumbs[k] = thumb;
  } catch {
    // 썸네일은 없어도 된다(무늬 타일)
  }
}

const endedListeners = new Set<(e: BroadcastEndedEvent) => void>();
const closedListeners = new Set<(e: ServerClosedEvent) => void>();
const changedListeners = new Set<(key: string) => void>();

export function onBroadcastEnded(fn: (e: BroadcastEndedEvent) => void): () => void {
  endedListeners.add(fn);
  return () => endedListeners.delete(fn);
}

export function onServerClosed(fn: (e: ServerClosedEvent) => void): () => void {
  closedListeners.add(fn);
  return () => closedListeners.delete(fn);
}

export function onServerChanged(fn: (key: string) => void): () => void {
  changedListeners.add(fn);
  return () => changedListeners.delete(fn);
}

let started = false;

/** 백엔드 이벤트를 받기 시작한다(한 번만). */
export async function startEvents(): Promise<void> {
  if (started) return;
  started = true;
  await events.serverChanged(({ key }) => {
    if (entry(key).status === "connected") void connect(key, { quiet: true });
    for (const fn of changedListeners) fn(key);
  });
  await events.serverClosed((e) => {
    const cur = entry(e.key);
    if (cur.live?.conn === e.conn && cur.status === "connected") {
      app.entries[e.key] = { status: "lost", live: null, error: e.reason, mismatch: null };
    }
    for (const fn of closedListeners) fn(e);
  });
  await events.broadcastEnded((e) => {
    for (const fn of endedListeners) fn(e);
  });
  // 앱이 다시 보이면 끊긴 서버에 다시 접속한다(백그라운드에서 망이 바뀌었을 수 있다).
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") connectAll({ includeLost: true });
  });
}
