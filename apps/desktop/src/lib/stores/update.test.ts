import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  installUpdate: vi.fn(),
  openReleasePage: vi.fn(),
  checkUpdate: vi.fn(),
  updateStatus: vi.fn(),
}));

vi.mock("$lib/api", () => ({ api: mocks }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));

import { appUpdate, installUpdate, pressUpdate, recheckUpdate } from "./update.svelte";

const version = "9.8.7";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.installUpdate.mockResolvedValue(null);
  mocks.openReleasePage.mockResolvedValue(undefined);
  mocks.checkUpdate.mockResolvedValue(undefined);
  mocks.updateStatus.mockResolvedValue({ phase: "idle" });
  appUpdate.status = { phase: "idle" };
  appUpdate.confirmOpen = false;
  appUpdate.failureOpen = false;
});

describe("pressUpdate", () => {
  it("새 버전을 모르면 릴리스 페이지를 연다", () => {
    pressUpdate();
    expect(mocks.openReleasePage).toHaveBeenCalledOnce();
    expect(mocks.installUpdate).not.toHaveBeenCalled();
  });

  it("새 버전이 있거나 설치를 미뤘으면 확인받은 것 없이 설치를 부른다", () => {
    appUpdate.status = { phase: "available", version, delivery: "install" };
    pressUpdate();
    appUpdate.status = { phase: "ready", version };
    pressUpdate();
    expect(mocks.installUpdate.mock.calls).toEqual([[null], [null]]);
    expect(mocks.openReleasePage).not.toHaveBeenCalled();
  });

  it("실패했으면 이유를 먼저 보인다", () => {
    appUpdate.status = { phase: "failed", version, reason: "verify" };
    pressUpdate();
    expect(appUpdate.failureOpen).toBe(true);
    expect(mocks.installUpdate).not.toHaveBeenCalled();
  });
});

describe("installUpdate", () => {
  it("끊기는 일이 있으면 확인을 묻고, 확인한 일을 담아 다시 부른다", async () => {
    mocks.installUpdate.mockResolvedValueOnce("broadcast");
    await installUpdate(null);
    expect(appUpdate.confirmOpen).toBe(true);
    expect(appUpdate.activity).toBe("broadcast");
    await installUpdate(appUpdate.activity);
    expect(appUpdate.confirmOpen).toBe(false);
    expect(mocks.installUpdate).toHaveBeenLastCalledWith("broadcast");
  });

  it("실패 대화 상자에서 다시 시도하면 대화 상자를 닫는다", async () => {
    appUpdate.failureOpen = true;
    await installUpdate(null);
    expect(appUpdate.failureOpen).toBe(false);
    expect(appUpdate.confirmOpen).toBe(false);
  });
});

describe("recheckUpdate", () => {
  // 상태는 모듈마다 한 번 읽으므로 이 시험이 파일에서 recheckUpdate를 처음 불러야 한다.
  it("처음에는 상태를 다 읽은 뒤에 확인해, 읽기 응답이 확인 결과를 덮지 않는다", async () => {
    let answer = (_status: unknown) => {};
    mocks.updateStatus.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const done = recheckUpdate();
    await new Promise((resolve) => setTimeout(resolve));
    expect(mocks.checkUpdate).not.toHaveBeenCalled();
    answer({ phase: "idle" });
    await done;
    expect(mocks.checkUpdate).toHaveBeenCalledOnce();
  });

  it("새 버전을 모를 때만 다시 확인한다", async () => {
    await recheckUpdate();
    appUpdate.status = { phase: "available", version, delivery: "install" };
    await recheckUpdate();
    expect(mocks.checkUpdate).toHaveBeenCalledOnce();
  });

  it("확인에 실패해도 던지지 않는다", async () => {
    mocks.checkUpdate.mockRejectedValue(new Error("x"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(recheckUpdate()).resolves.toBeUndefined();
  });
});
