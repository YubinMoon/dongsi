import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerLive, ServerView } from "$lib/types";

/** 서버가 닫힐 때 오는 이유(`Closing { code: shutdown }`) */
const SHUTDOWN = { message: "Server closed", code: "serverClosed" };

const mocks = vi.hoisted(() => ({
  connectServer: vi.fn(),
  disconnectServer: vi.fn(),
  connectedServers: vi.fn(),
  listServers: vi.fn(),
  handlers: {} as Record<string, (e: { payload: unknown }) => void>,
}));

vi.mock("$lib/api", () => ({
  api: {
    connectServer: mocks.connectServer,
    disconnectServer: mocks.disconnectServer,
    connectedServers: mocks.connectedServers,
    listServers: mocks.listServers,
  },
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (name: string, cb: (e: { payload: unknown }) => void) => {
    mocks.handlers[name] = cb;
    return () => {};
  },
}));

import {
  autoConnectTick,
  conn,
  connect,
  connectSoon,
  disconnect,
  initConnections,
  isConnected,
  MISMATCH_RETRY_MS,
  resetAutoConnect,
  retryDelay,
  statusOf,
  syncConnected,
} from "./connections.svelte";
import { initServerEvents, refreshServers, serverStore } from "./servers.svelte";

const live = (key: string): ServerLive => ({
  key,
  serverName: key,
  canPublish: true,
  hostOnly: false,
  fingerprint: { short: "ab", full: "abcd" },
  broadcasts: [],
});
const saved = (id: string, withFp: boolean): ServerView => ({
  id,
  name: id,
  addrs: ["1.2.3.4"],
  fingerprint: withFp ? { short: "ab", full: "abcd" } : null,
  savedPasswords: 0,
});

beforeEach(() => {
  conn.connected = [];
  for (const k of Object.keys(conn.card)) delete conn.card[k];
  for (const k of Object.keys(conn.trying)) delete conn.trying[k];
  for (const k of Object.keys(conn.live)) delete conn.live[k];
  for (const k of Object.keys(conn.closedReason)) delete conn.closedReason[k];
  mocks.connectServer.mockReset();
  mocks.disconnectServer.mockReset().mockResolvedValue(undefined);
  mocks.connectedServers.mockReset().mockResolvedValue([]);
  mocks.listServers.mockReset().mockResolvedValue([]);
  vi.stubGlobal("location", { hash: "" });
  resetAutoConnect();
  serverStore.loaded = true;
  serverStore.error = null;
  serverStore.list = [];
});

describe("connect", () => {
  it("성공하면 연결 목록과 live를 채우고 시도 기록을 지운다", async () => {
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    const result = await connect("a");
    expect(result?.key).toBe("a");
    expect(conn.connected).toEqual(["a"]);
    expect(statusOf("a")).toEqual({ kind: "connected" });
    expect(conn.live.a.key).toBe("a");
    expect(conn.card.a).toBeUndefined();
    expect(mocks.listServers).not.toHaveBeenCalled();
  });

  it("지문이 아직 없던 서버는 성공 뒤 목록을 다시 읽는다", async () => {
    mocks.connectServer.mockResolvedValue(live("a"));
    mocks.listServers.mockResolvedValue([saved("a", true)]);
    serverStore.list = [saved("a", false)];
    await connect("a");
    expect(mocks.listServers).toHaveBeenCalledTimes(1);
    expect(serverStore.list[0].fingerprint).not.toBeNull();
  });

  it("같은 key를 동시에 부르면 하나로 합친다", async () => {
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    const [x, y] = await Promise.all([connect("a"), connect("a")]);
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
    expect(x).toBe(y);
  });

  it("연결 중에는 connecting(탭·서버 화면)", async () => {
    let resolve!: (v: ServerLive) => void;
    mocks.connectServer.mockReturnValue(new Promise<ServerLive>((r) => (resolve = r)));
    serverStore.list = [saved("a", true)];
    const p = connect("a");
    expect(conn.card.a).toEqual({ kind: "connecting" });
    expect(conn.trying.a).toBe(true);
    expect(statusOf("a")).toEqual({ kind: "connecting" });
    resolve(live("a"));
    await p;
    expect(conn.card.a).toBeUndefined();
    expect(conn.trying.a).toBeUndefined();
  });

  it("일반 실패는 failed(빨강), 연결 목록 없음, null", async () => {
    mocks.connectServer.mockRejectedValue({ message: "연결하지 못했습니다" });
    serverStore.list = [saved("a", true)];
    expect(await connect("a")).toBeNull();
    expect(conn.card.a).toEqual({ kind: "failed", error: { message: "연결하지 못했습니다" } });
    expect(conn.connected).toEqual([]);
    expect(statusOf("a").kind).toBe("failed");
    expect(conn.trying.a).toBeUndefined();
  });

  it("지문 불일치는 detail의 두 지문을 카드에 담는다", async () => {
    const stored = { short: "aaaa", full: "aaaa1111" };
    const actual = { short: "bbbb", full: "bbbb2222" };
    mocks.connectServer.mockRejectedValue({
      message: "지문이 다릅니다",
      code: "fingerprintMismatch",
      detail: { stored, actual },
    });
    serverStore.list = [saved("a", true)];
    await connect("a");
    expect(conn.card.a).toEqual({
      kind: "fingerprint",
      error: { message: "지문이 다릅니다", code: "fingerprintMismatch", detail: { stored, actual } },
      stored,
      actual,
    });
    expect(statusOf("a")).toMatchObject({
      kind: "fingerprint",
      hint: "서버를 다시 설치했다면 목록에서 삭제하고 새 초대 코드로 추가해 주세요.",
      compare: { stored, actual },
    });
  });

  it("지문 불일치인데 detail이 없으면 저장된 지문만 담는다", async () => {
    mocks.connectServer.mockRejectedValue({ message: "지문이 다릅니다", code: "fingerprintMismatch" });
    serverStore.list = [saved("a", true)];
    await connect("a");
    expect(conn.card.a).toEqual({
      kind: "fingerprint",
      error: { message: "지문이 다릅니다", code: "fingerprintMismatch" },
      stored: { short: "ab", full: "abcd" },
      actual: null,
    });
  });
});

describe("disconnect", () => {
  it("연결 목록과 live를 지우고 백엔드를 부른다. 상태는 '연결 끊음'(탭은 남는다)", async () => {
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    await connect("a");
    await disconnect("a");
    expect(conn.connected).toEqual([]);
    expect(conn.live.a).toBeUndefined();
    expect(mocks.disconnectServer).toHaveBeenCalledWith("a");
    expect(statusOf("a")).toEqual({ kind: "paused" });
  });

  it("보던 서버여도 화면을 옮기지 않는다(서버 화면이 '연결을 끊었습니다'를 보인다)", async () => {
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    await connect("a");
    location.hash = "#/server/a";
    await disconnect("a");
    expect(location.hash).toBe("#/server/a");
  });

  it("끊김 이유와 실패 기록도 지운다", async () => {
    conn.closedReason.a = SHUTDOWN;
    conn.card.a = { kind: "failed", error: { message: "x" } };
    await disconnect("a");
    expect(conn.closedReason.a).toBeUndefined();
    expect(conn.card.a).toBeUndefined();
    expect(statusOf("a")).toEqual({ kind: "paused" });
  });

  it("방송 중이라 거절되면 연결을 그대로 두고 false", async () => {
    mocks.connectServer.mockResolvedValue(live("a"));
    mocks.disconnectServer.mockRejectedValue({
      message: "Cannot disconnect from the server you are broadcasting on. End the broadcast first.",
      code: "broadcastingNoDisconnect",
    });
    serverStore.list = [saved("a", true)];
    await connect("a");
    location.hash = "#/server/a";
    await expect(disconnect("a")).resolves.toBe(false);
    expect(conn.connected).toEqual(["a"]);
    expect(isConnected("a")).toBe(true);
    expect(location.hash).toBe("#/server/a");
  });

  it("localOnly면 백엔드를 부르지 않고 이쪽 상태만 지운다(서버 삭제)", async () => {
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    await connect("a");
    await disconnect("a", { localOnly: true });
    expect(mocks.disconnectServer).not.toHaveBeenCalled();
    expect(conn.connected).toEqual([]);
  });

  it("끊는 동안 먼저 온 server-closed는 끊김으로 보이지 않는다", async () => {
    await initConnections();
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    await connect("a");
    mocks.disconnectServer.mockImplementation(async () => {
      mocks.handlers["server-closed"]({ payload: { key: "a", reason: { message: "Disconnected", code: "disconnected" } } });
    });
    await disconnect("a");
    expect(conn.connected).toEqual([]);
    expect(conn.closedReason.a).toBeUndefined();
    expect(statusOf("a")).toEqual({ kind: "paused" });
  });
});

describe("server-closed", () => {
  it("서버가 끊기면 연결 목록에서 빼고 이유를 남긴다(closed). 다시 연결되면 이유를 지운다", async () => {
    await initConnections();
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    await connect("a");
    mocks.handlers["server-closed"]({ payload: { key: "a", reason: SHUTDOWN } });
    expect(conn.connected).toEqual([]);
    expect(conn.closedReason.a).toEqual(SHUTDOWN);
    expect(isConnected("a")).toBe(false);
    // 이유는 코드로 문장을 고른다(서버가 보낸 영어 글은 쓰지 않는다).
    expect(statusOf("a")).toEqual({ kind: "closed", reason: "서버가 닫혔습니다.", retrying: false });
    await connect("a");
    expect(conn.closedReason.a).toBeUndefined();
    expect(statusOf("a").kind).toBe("connected");
  });

  it("끊긴 뒤 자동 재시도가 실패해도 '끊어졌습니다'를 그대로 보인다", async () => {
    await initConnections();
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    await connect("a");
    mocks.handlers["server-closed"]({ payload: { key: "a", reason: SHUTDOWN } });
    mocks.connectServer.mockRejectedValue({ message: "연결 거부" });
    await connect("a", { quiet: true });
    expect(conn.card.a).toEqual({ kind: "offline", error: { message: "연결 거부" } });
    expect(statusOf("a").kind).toBe("closed");
  });

  it("직접 끊은 서버의 뒤늦은 알림은 무시한다", async () => {
    await initConnections();
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    await connect("a");
    await disconnect("a");
    mocks.handlers["server-closed"]({ payload: { key: "a", reason: { message: "Disconnected", code: "disconnected" } } });
    expect(conn.connected).toEqual([]);
    expect(conn.closedReason.a).toBeUndefined();
  });
});

describe("자동 연결(D-071)", () => {
  /** 기다리는 약속을 모두 흘려보낸다. */
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it("retryDelay: 5초에서 두 배씩, 최대 60초", () => {
    expect([1, 2, 3, 4, 5, 6, 9].map(retryDelay)).toEqual([5000, 10000, 20000, 40000, 60000, 60000, 60000]);
  });

  it("quiet 연결은 시도 기록을 남기지 않지만 처음에는 connecting으로 보이고, 성공하면 연결 목록과 live를 채운다", async () => {
    let resolve!: (v: ServerLive) => void;
    mocks.connectServer.mockReturnValue(new Promise<ServerLive>((r) => (resolve = r)));
    serverStore.list = [saved("a", true)];
    const p = connect("a", { quiet: true });
    expect(conn.card.a).toBeUndefined();
    expect(statusOf("a")).toEqual({ kind: "connecting" });
    resolve(live("a"));
    await p;
    expect(conn.connected).toEqual(["a"]);
    expect(conn.live.a.key).toBe("a");
  });

  it("quiet 연결 실패는 offline(사용자가 직접 실패한 failed는 그대로 둔다)", async () => {
    mocks.connectServer.mockRejectedValue({ message: "서버가 응답하지 않습니다" });
    serverStore.list = [saved("a", true)];
    expect(await connect("a", { quiet: true })).toBeNull();
    expect(conn.card.a).toEqual({ kind: "offline", error: { message: "서버가 응답하지 않습니다" } });
    expect(statusOf("a").kind).toBe("offline");
    await connect("a");
    expect(conn.card.a).toEqual({ kind: "failed", error: { message: "서버가 응답하지 않습니다" } });
    await connect("a", { quiet: true });
    expect(conn.card.a.kind).toBe("failed");
  });

  it("offline 서버를 다시 시도하는 동안에도 offline으로 보인다(탭이 깜빡이지 않게)", async () => {
    mocks.connectServer.mockRejectedValue({ message: "서버가 응답하지 않습니다" });
    serverStore.list = [saved("a", true)];
    await connect("a", { quiet: true });
    let reject!: (e: unknown) => void;
    mocks.connectServer.mockReturnValue(new Promise<ServerLive>((_, r) => (reject = r)));
    const p = connect("a", { quiet: true });
    expect(statusOf("a")).toMatchObject({ kind: "offline", retrying: true });
    reject({ message: "서버가 응답하지 않습니다" });
    await p;
    expect(statusOf("a")).toMatchObject({ kind: "offline", retrying: false });
  });

  it("자동 연결 중에 '다시 연결'을 누르면 같은 시도를 기다리고, 실패는 failed로 보인다", async () => {
    let reject!: (e: unknown) => void;
    mocks.connectServer.mockReturnValue(new Promise<ServerLive>((_, r) => (reject = r)));
    serverStore.list = [saved("a", true)];
    const quiet = connect("a", { quiet: true });
    const clicked = connect("a");
    expect(conn.card.a).toEqual({ kind: "connecting" });
    reject({ message: "접속하지 못했습니다" });
    expect(await clicked).toBeNull();
    await quiet;
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
    expect(conn.card.a).toEqual({ kind: "failed", error: { message: "접속하지 못했습니다" } });
  });

  it("목록을 읽기 전에는 하지 않고, 읽은 뒤에는 연결 안 된 저장한 서버에 모두 연결한다", async () => {
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    serverStore.list = [saved("a", true), saved("b", true)];
    serverStore.loaded = false;
    autoConnectTick();
    expect(mocks.connectServer).not.toHaveBeenCalled();
    serverStore.loaded = true;
    autoConnectTick();
    await flush();
    expect(mocks.connectServer.mock.calls.map((c) => c[0])).toEqual(["a", "b"]);
    expect(isConnected("a") && isConnected("b")).toBe(true);
    // 이미 연결된 서버는 다시 부르지 않는다
    autoConnectTick();
    expect(mocks.connectServer).toHaveBeenCalledTimes(2);
  });

  it("실패한 서버는 retryDelay가 지난 뒤에만 다시 시도한다", async () => {
    mocks.connectServer.mockRejectedValue({ message: "연결 거부" });
    serverStore.list = [saved("a", true)];
    autoConnectTick();
    await flush();
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
    autoConnectTick(Date.now() + 1000);
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
    autoConnectTick(Date.now() + retryDelay(1) + 10);
    await flush();
    expect(mocks.connectServer).toHaveBeenCalledTimes(2);
    // 두 번째 실패 뒤에는 10초
    autoConnectTick(Date.now() + retryDelay(1) + 10);
    expect(mocks.connectServer).toHaveBeenCalledTimes(2);
    autoConnectTick(Date.now() + retryDelay(2) + 10);
    await flush();
    expect(mocks.connectServer).toHaveBeenCalledTimes(3);
  });

  it("connectSoon은 기다리던 서버를 바로 다시 시도한다", async () => {
    mocks.connectServer.mockRejectedValue({ message: "연결 거부" });
    serverStore.list = [saved("a", true), saved("b", true)];
    autoConnectTick();
    await flush();
    expect(mocks.connectServer).toHaveBeenCalledTimes(2);
    connectSoon(["b"]);
    await flush();
    expect(mocks.connectServer.mock.calls.map((c) => c[0])).toEqual(["a", "b", "b"]);
  });

  it("지문 경고가 있는 서버는 자동으로 다시 시도하지 않는다", async () => {
    mocks.connectServer.mockRejectedValue({ message: "지문이 다릅니다", code: "fingerprintMismatch" });
    serverStore.list = [saved("a", true)];
    autoConnectTick();
    await flush();
    expect(conn.card.a.kind).toBe("fingerprint");
    autoConnectTick(Date.now() + 3_600_000);
    connectSoon();
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
  });

  it("버전 불일치는 closedReason보다 우선하고, 60초 간격으로 느리게 자동 재시도한다", async () => {
    await initConnections();
    mocks.connectServer.mockResolvedValue(live("a"));
    serverStore.list = [saved("a", true)];
    await connect("a");
    mocks.handlers["server-closed"]({ payload: { key: "a", reason: SHUTDOWN } });
    expect(statusOf("a").kind).toBe("closed");

    mocks.connectServer.mockRejectedValue({
      message: "서버(0.3.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.",
      code: "protocolMismatch",
      detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.3.0", serverProtocol: 7 },
    });
    const t0 = Date.now() + 2500;
    autoConnectTick(t0);
    await flush();
    expect(conn.card.a.kind).toBe("version");
    // closedReason이 남아 있어도 version이 우선해 보인다
    expect(statusOf("a")).toMatchObject({
      kind: "version",
      message: "서버(0.3.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.",
      tip: "앱을 업데이트해 보아요.",
      side: "app",
    });

    mocks.connectServer.mockClear();
    // 5초·30초 뒤에는 아직 재시도하지 않는다(60초 간격)
    autoConnectTick(Date.now() + 5000);
    autoConnectTick(Date.now() + 30_000);
    expect(mocks.connectServer).not.toHaveBeenCalled();

    // 60초가 지나면 다시 시도하고, 서버가 업데이트됐으면 자동으로 다시 연결된다
    mocks.connectServer.mockResolvedValue(live("a"));
    autoConnectTick(Date.now() + MISMATCH_RETRY_MS + 10);
    await flush();
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
    expect(isConnected("a")).toBe(true);
    expect(statusOf("a").kind).toBe("connected");
  });

  it("사용자가 끊은 서버는 자동 연결하지 않고, '다시 연결'로 연결하면 다시 대상이 된다", async () => {
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    serverStore.list = [saved("a", true)];
    await connect("a");
    await disconnect("a");
    autoConnectTick(Date.now() + 3_600_000);
    connectSoon();
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
    await connect("a");
    expect(isConnected("a")).toBe(true);
    mocks.connectServer.mockClear();
    // 다시 끊기지 않고 서버 쪽에서 끊기면 자동으로 다시 연결된다
    await initConnections();
    mocks.handlers["server-closed"]({ payload: { key: "a", reason: SHUTDOWN } });
    expect(isConnected("a")).toBe(false);
    autoConnectTick();
    expect(mocks.connectServer).not.toHaveBeenCalled();
    autoConnectTick(Date.now() + 2500);
    await flush();
    expect(mocks.connectServer).toHaveBeenCalledWith("a");
    expect(isConnected("a")).toBe(true);
  });

  it("방송 중이라 끊지 못하면 자동 연결 대상으로 남는다", async () => {
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    mocks.disconnectServer.mockRejectedValue({ message: "busy", code: "broadcastingNoDisconnect" });
    serverStore.list = [saved("a", true)];
    await connect("a");
    await disconnect("a");
    await initConnections();
    mocks.handlers["server-closed"]({ payload: { key: "a", reason: SHUTDOWN } });
    mocks.connectServer.mockClear();
    autoConnectTick(Date.now() + 2500);
    await flush();
    expect(mocks.connectServer).toHaveBeenCalledWith("a");
  });

  it("자동 연결을 기다리는 사이에 끊으면 결과를 버리고 늦게 열린 연결도 닫는다", async () => {
    let resolve!: (v: ServerLive) => void;
    mocks.connectServer.mockReturnValue(new Promise<ServerLive>((r) => (resolve = r)));
    serverStore.list = [saved("a", true)];
    const p = connect("a", { quiet: true });
    await disconnect("a");
    mocks.disconnectServer.mockClear();
    resolve(live("a"));
    expect(await p).toBeNull();
    expect(isConnected("a")).toBe(false);
    expect(conn.live.a).toBeUndefined();
    expect(mocks.disconnectServer).toHaveBeenCalledWith("a");
  });
});

describe("syncConnected", () => {
  it("백엔드 목록에 맞추고, 백엔드에서 사라진 연결은 곧 다시 자동 연결한다", async () => {
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    serverStore.list = [saved("a", true), saved("b", true)];
    await connect("a");
    mocks.connectedServers.mockResolvedValue(["b"]);
    await syncConnected();
    expect(conn.connected).toEqual(["b"]);
    expect(conn.live.a).toBeUndefined();
    mocks.connectServer.mockClear();
    autoConnectTick(Date.now() + 2500);
    await flushAll();
    expect(mocks.connectServer).toHaveBeenCalledWith("a");
  });
});

const flushAll = () => new Promise((r) => setTimeout(r, 0));

describe("server-changed(방송 목록 다시 읽기)", () => {
  /** 부른 순서대로 쌓이는 `connect_server` 응답. 시험이 원하는 순서로 돌려준다. */
  function deferredReads() {
    const resolvers: ((v: ServerLive) => void)[] = [];
    mocks.connectServer.mockImplementation(() => new Promise<ServerLive>((r) => resolvers.push(r)));
    return resolvers;
  }
  const named = (key: string, serverName: string): ServerLive => ({ ...live(key), serverName });

  it("잇달아 온 알림의 응답 순서가 뒤집혀도 늦게 읽은 값이 남는다", async () => {
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    await initConnections();
    await connect("a");
    const reads = deferredReads();
    mocks.handlers["server-changed"]({ payload: { key: "a" } });
    mocks.handlers["server-changed"]({ payload: { key: "a" } });
    expect(reads).toHaveLength(2);
    reads[1](named("a", "new"));
    await flushAll();
    expect(conn.live.a.serverName).toBe("new");
    reads[0](named("a", "old"));
    await flushAll();
    expect(conn.live.a.serverName).toBe("new");
  });

  it("시청 화면의 connect와 겹쳐도 먼저 시작한 읽기가 새 값을 덮지 않는다", async () => {
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    await initConnections();
    await connect("a");
    const reads = deferredReads();
    const connecting = connect("a", { quiet: true });
    mocks.handlers["server-changed"]({ payload: { key: "a" } });
    expect(reads).toHaveLength(2);
    reads[1](named("a", "new"));
    await flushAll();
    reads[0](named("a", "old"));
    // connect를 부른 쪽(시청 화면)은 제 읽기의 값을 그대로 받는다.
    expect((await connecting)?.serverName).toBe("old");
    expect(conn.live.a.serverName).toBe("new");
  });

  it("늦게 시작한 읽기가 실패하면 먼저 시작한 읽기의 값을 쓴다", async () => {
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    await initConnections();
    await connect("a");
    const rejecters: ((e: unknown) => void)[] = [];
    const resolvers: ((v: ServerLive) => void)[] = [];
    mocks.connectServer.mockImplementation(
      () =>
        new Promise<ServerLive>((res, rej) => {
          resolvers.push(res);
          rejecters.push(rej);
        }),
    );
    mocks.handlers["server-changed"]({ payload: { key: "a" } });
    mocks.handlers["server-changed"]({ payload: { key: "a" } });
    rejecters[1]({ message: "끊김" });
    resolvers[0](named("a", "first"));
    await flushAll();
    expect(conn.live.a.serverName).toBe("first");
  });

  it("분리 시청 창은 방송 목록을 읽지 않는다(연결 목록만 맞춘다)", async () => {
    vi.stubGlobal("location", { hash: "#/watch/a/b?popout=1" });
    await initConnections();
    mocks.connectedServers.mockResolvedValue(["a", "b"]);
    await syncConnected();
    mocks.handlers["server-changed"]({ payload: { key: "a" } });
    mocks.handlers["server-changed"]({ payload: { key: "b" } });
    await flushAll();
    expect(conn.connected).toEqual(["a", "b"]);
    expect(mocks.connectServer).not.toHaveBeenCalled();
    // 시청 화면이 부르는 connect는 그대로 읽고 값을 돌려준다.
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    expect((await connect("a"))?.key).toBe("a");
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
  });

  it("메인 창은 모르던 연결과 알림마다 방송 목록을 읽는다", async () => {
    mocks.connectServer.mockImplementation(async (key: string) => live(key));
    await initConnections();
    mocks.connectedServers.mockResolvedValue(["a"]);
    await syncConnected();
    await flushAll();
    expect(mocks.connectServer).toHaveBeenCalledTimes(1);
    expect(conn.live.a.key).toBe("a");
    mocks.handlers["server-changed"]({ payload: { key: "a" } });
    await flushAll();
    expect(mocks.connectServer).toHaveBeenCalledTimes(2);
  });
});

describe("servers-changed", () => {
  it("이벤트가 오면 목록을 다시 읽는다", async () => {
    await initServerEvents();
    mocks.listServers.mockResolvedValue([saved("new", true)]);
    mocks.handlers["servers-changed"]({ payload: {} });
    await vi.waitFor(() => expect(serverStore.list.map((s) => s.id)).toEqual(["new"]));
  });
});

describe("refreshServers", () => {
  it("실패하면 error를 남기고 loaded는 true", async () => {
    mocks.listServers.mockRejectedValue({ message: "읽지 못했습니다" });
    await refreshServers();
    expect(serverStore.error).toBe("읽지 못했습니다");
    expect(serverStore.loaded).toBe(true);
  });
});
