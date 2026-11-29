import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerView } from "$lib/types";

const mocks = vi.hoisted(() => ({
  dismissFirstRun: vi.fn(),
  listServers: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("$lib/api", () => ({ api: mocks }));
vi.mock("$lib/toast.svelte", () => ({ toast: mocks.toast }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));

import { applyFirstRun, dismissFirstRun, firstRunStore } from "./firstRun.svelte";
import { refreshServers, serverStore } from "./servers.svelte";

const server: ServerView = { id: "a", name: "a", addrs: ["1.2.3.4"], fingerprint: null, savedPasswords: 0 };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.dismissFirstRun.mockResolvedValue(undefined);
  firstRunStore.done = null;
  serverStore.list = [];
  serverStore.loaded = false;
  serverStore.error = null;
});

describe("applyFirstRun", () => {
  it("백엔드에서 읽은 값을 따른다", () => {
    applyFirstRun(false);
    expect(firstRunStore.done).toBe(false);
    applyFirstRun(true);
    expect(firstRunStore.done).toBe(true);
  });

  it("끝난 안내를 늦게 온 false로 되살리지 않는다", () => {
    applyFirstRun(true);
    applyFirstRun(false);
    expect(firstRunStore.done).toBe(true);
  });
});

describe("dismissFirstRun", () => {
  it("백엔드에 저장하고 끝낸다", async () => {
    applyFirstRun(false);
    await dismissFirstRun();
    expect(mocks.dismissFirstRun).toHaveBeenCalledOnce();
    expect(firstRunStore.done).toBe(true);
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("저장하지 못하면 그대로 두고 알린다", async () => {
    mocks.dismissFirstRun.mockRejectedValue({ message: "설정을 저장하지 못했습니다" });
    applyFirstRun(false);
    await dismissFirstRun();
    expect(firstRunStore.done).toBe(false);
    expect(mocks.toast).toHaveBeenCalledWith("설정을 저장하지 못했습니다", "error");
  });
});

describe("서버 목록", () => {
  it("비어 있으면 안내를 그대로 둔다", async () => {
    mocks.listServers.mockResolvedValue([]);
    applyFirstRun(false);
    await refreshServers();
    expect(firstRunStore.done).toBe(false);
  });

  it("서버가 생기면 끝내고, 모두 지워도 다시 보이지 않는다", async () => {
    applyFirstRun(false);
    mocks.listServers.mockResolvedValueOnce([server]).mockResolvedValueOnce([]);
    await refreshServers();
    expect(firstRunStore.done).toBe(true);
    await refreshServers();
    expect(serverStore.list).toEqual([]);
    expect(firstRunStore.done).toBe(true);
  });
});
