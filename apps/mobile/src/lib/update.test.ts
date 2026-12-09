import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkDue, compareVersions, mbNumber, noteLines, progressView, RECHECK_MS, shouldPrompt, stepAfterError } from "./update";

describe("버전 비교(compareVersions)", () => {
  it("숫자로 비교하고 시험판은 같은 번호의 정식판보다 낮다", () => {
    expect(compareVersions("0.2.3", "0.2.2")).toBeGreaterThan(0);
    expect(compareVersions("0.10.0", "0.9.9")).toBeGreaterThan(0);
    expect(compareVersions("v0.2.2", "0.2.2")).toBe(0);
    expect(compareVersions("0.2.3-beta.1", "0.2.3")).toBeLessThan(0);
    expect(compareVersions("0.2.3-beta.2", "0.2.3-beta.10")).toBeLessThan(0);
    expect(compareVersions("0.2.3-beta", "0.2.3-beta.1")).toBeLessThan(0);
    expect(compareVersions("0.2.3-1", "0.2.3-alpha")).toBeLessThan(0);
    expect(compareVersions("0.2.3+build", "0.2.3")).toBe(0);
  });

  it("형식이 틀리면 null", () => {
    expect(compareVersions("0.2", "0.2.2")).toBeNull();
    expect(compareVersions("0.2.2", "abc")).toBeNull();
  });
});

describe("건너뛰기(shouldPrompt)", () => {
  it("건너뛴 버전이 없으면 알린다", () => {
    expect(shouldPrompt("0.2.3", null)).toBe(true);
    expect(shouldPrompt("0.2.3", undefined)).toBe(true);
    expect(shouldPrompt("0.2.3", "")).toBe(true);
  });

  it("건너뛴 버전과 같거나 낮으면 묻지 않고, 더 새 버전이 나오면 다시 묻는다", () => {
    expect(shouldPrompt("0.2.3", "0.2.3")).toBe(false);
    expect(shouldPrompt("0.2.3", "0.2.4")).toBe(false);
    expect(shouldPrompt("0.2.4", "0.2.3")).toBe(true);
    expect(shouldPrompt("0.3.0", "0.2.9")).toBe(true);
    expect(shouldPrompt("0.2.3", "0.2.3-beta.1")).toBe(true);
  });

  it("읽을 수 없는 건너뛴 값은 글자가 같을 때만 묻지 않는다", () => {
    expect(shouldPrompt("0.2.3", "nonsense")).toBe(true);
    expect(shouldPrompt("weird", "weird")).toBe(false);
  });
});

describe("실패 뒤 화면(stepAfterError)", () => {
  it("서명 실패는 35, 설치 거절은 설치 실패, 허용 없음은 32, 취소는 닫기, 나머지는 34", () => {
    expect(stepAfterError("verify")).toBe("failVerify");
    expect(stepAfterError("install")).toBe("failInstall");
    expect(stepAfterError("notAllowed")).toBe("allow");
    expect(stepAfterError("cancelled")).toBeNull();
    expect(stepAfterError("aborted")).toBeNull();
    for (const code of ["network", "io", "manifest", "noUpdate", "notDownloaded", "config", "native", "unsupported", "???", null, undefined]) {
      expect(stepAfterError(code), String(code)).toBe("failDownload");
    }
  });
});

describe("다시 확인할 때(checkDue)", () => {
  it("확인한 적이 없거나 RECHECK_MS가 지났을 때만", () => {
    const now = 1_000_000_000;
    expect(checkDue(0, now)).toBe(true);
    expect(checkDue(now - 1000, now)).toBe(false);
    expect(checkDue(now - RECHECK_MS, now)).toBe(true);
    expect(checkDue(now + 5000, now), "시계가 뒤로 갔다").toBe(true);
  });
});

describe("진행률·크기", () => {
  it("MB는 소수 한 자리(1 MB = 1,000,000 바이트)", () => {
    expect(mbNumber(43_800_000)).toBe("43.8");
    expect(mbNumber(0)).toBe("0.0");
    expect(mbNumber(-5)).toBe("0.0");
  });

  it("서버가 크기를 알려 주지 않으면 latest.json의 size를 쓰고, 둘 다 없으면 백분율이 없다", () => {
    expect(progressView(18_400_000, 43_800_000)).toEqual({ percent: 42, done: "18.4", total: "43.8" });
    expect(progressView(43_800_000, null, 43_800_000)).toEqual({ percent: 100, done: "43.8", total: "43.8" });
    expect(progressView(50_000_000, 43_800_000).percent).toBe(100);
    expect(progressView(5_000_000, null, null)).toEqual({ percent: null, done: "5.0", total: null });
  });
});

describe("바뀐 점(noteLines)", () => {
  it("빈 줄·제목을 빼고 목록 표시를 뗀다", () => {
    expect(noteLines("## 0.2.3\n\n- 다시 연결이 더 빨라졌습니다.\r\n* 가로 화면 수정\n1. 목록\n•  점\n그냥 줄")).toEqual([
      "다시 연결이 더 빨라졌습니다.",
      "가로 화면 수정",
      "목록",
      "점",
      "그냥 줄",
    ]);
    expect(noteLines(null)).toEqual([]);
    expect(noteLines("a\nb\nc", 2)).toEqual(["a", "b"]);
  });
});

// ---------- 흐름(update.svelte.ts): 플러그인과 백엔드를 흉내 낸다 ----------

const plugin = vi.hoisted(() => ({
  check: vi.fn(),
  download: vi.fn(),
  cancelDownload: vi.fn(),
  canInstall: vi.fn(),
  openInstallSettings: vi.fn(),
  install: vi.fn(),
  openReleasePage: vi.fn(),
}));
const backend = vi.hoisted(() => ({ skipUpdate: vi.fn() }));
const appState = vi.hoisted(() => ({ app: { info: null as null | Record<string, unknown> } }));

vi.mock("tauri-plugin-dongsi-update-api", () => ({
  ...plugin,
  isUpdateError: (e: unknown) => typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string",
}));
vi.mock("./api", () => ({ api: backend }));
vi.mock("./app.svelte", () => appState);

const INFO = { currentVersion: "0.2.2", version: "0.2.3", notes: "- 고침", pubDate: null, size: 43_800_000 };
const err = (code: string) => ({ code, message: code });

async function fresh(skipped: string | null = null) {
  vi.resetModules();
  appState.app.info = { version: "0.2.2", skippedUpdate: skipped };
  const mod = await import("./update.svelte");
  return mod;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  plugin.check.mockResolvedValue(INFO);
  plugin.canInstall.mockResolvedValue(true);
  plugin.download.mockImplementation(async (on?: (p: { downloaded: number; total: number | null }) => void) => {
    on?.({ downloaded: 43_800_000, total: 43_800_000 });
    return { version: "0.2.3", size: 43_800_000 };
  });
  plugin.install.mockResolvedValue(undefined);
  plugin.openInstallSettings.mockResolvedValue(true);
  backend.skipUpdate.mockResolvedValue(undefined);
});

describe("업데이트 흐름", () => {
  it("새 버전이 있으면 팝업으로 알리고, '나중에'는 그 버전을 저장해 팝업과 설정 표시를 끈다", async () => {
    const u = await fresh();
    await u.checkForUpdate();
    expect(u.promptInfo()?.version).toBe("0.2.3");
    expect(u.settingsInfo()?.version).toBe("0.2.3");
    await u.skipVersion();
    expect(backend.skipUpdate).toHaveBeenCalledWith("0.2.3");
    expect(appState.app.info?.skippedUpdate).toBe("0.2.3");
    expect(u.promptInfo()).toBeNull();
    expect(u.settingsInfo(), "설정은 직접 확인하기 전에는 건너뛴 버전을 보이지 않는다").toBeNull();
    await u.checkForUpdate({ manual: true });
    expect(u.settingsInfo()?.version, "설정의 [업데이트 확인]은 건너뛴 버전도 보인다").toBe("0.2.3");
    expect(u.promptInfo(), "팝업은 여전히 띄우지 않는다").toBeNull();
  });

  it("건너뛴 버전보다 새 버전이 나오면 다시 알리고, 같은 버전이면 알리지 않는다", async () => {
    let u = await fresh("0.2.3");
    await u.checkForUpdate();
    expect(u.promptInfo()).toBeNull();
    plugin.check.mockResolvedValue({ ...INFO, version: "0.2.4" });
    u = await fresh("0.2.3");
    await u.checkForUpdate();
    expect(u.promptInfo()?.version).toBe("0.2.4");
  });

  it("새 버전이 없거나 확인에 실패하면 알리지 않는다", async () => {
    plugin.check.mockResolvedValue(null);
    let u = await fresh();
    await u.checkForUpdate();
    expect(u.update.checked).toBe(true);
    expect(u.promptInfo()).toBeNull();
    plugin.check.mockRejectedValue(err("network"));
    u = await fresh();
    await u.checkForUpdate();
    expect(u.update.failed).toBe(true);
    expect(u.update.lastChecked).toBeGreaterThan(0);
    expect(u.promptInfo()).toBeNull();
  });

  it("설치가 허용돼 있으면 바로 내려받고 설치한다(32 없음)", async () => {
    const u = await fresh();
    await u.checkForUpdate();
    await u.beginUpdate();
    expect(plugin.openInstallSettings).not.toHaveBeenCalled();
    expect(plugin.download).toHaveBeenCalledTimes(1);
    expect(plugin.install).toHaveBeenCalledTimes(1);
    expect(u.update.downloaded).toBe(43_800_000);
  });

  it("처음에는 32 안내 → 설정에서 허용하고 돌아오면 바로 내려받기 → 설치", async () => {
    plugin.canInstall.mockResolvedValue(false);
    const u = await fresh();
    await u.checkForUpdate();
    await u.beginUpdate();
    expect(u.update.step).toBe("allow");
    expect(u.promptInfo(), "흐름 중에는 팝업이 없다").toBeNull();
    expect(plugin.download).not.toHaveBeenCalled();
    await u.openInstallSettings();
    expect(plugin.download).toHaveBeenCalledTimes(1);
    expect(plugin.install).toHaveBeenCalledTimes(1);
  });

  it("허용하지 않고 돌아오면 32에 머문다", async () => {
    plugin.canInstall.mockResolvedValue(false);
    plugin.openInstallSettings.mockResolvedValue(false);
    const u = await fresh();
    await u.checkForUpdate();
    await u.beginUpdate();
    await u.openInstallSettings();
    expect(u.update.step).toBe("allow");
    expect(plugin.download).not.toHaveBeenCalled();
  });

  it("서명이 맞지 않으면 35, 내려받기 실패는 34, 다시 시도하면 다시 내려받는다", async () => {
    plugin.download.mockRejectedValueOnce(err("verify"));
    const u = await fresh();
    await u.checkForUpdate();
    await u.beginUpdate();
    expect(u.update.step).toBe("failVerify");
    expect(plugin.install).not.toHaveBeenCalled();
    plugin.download.mockRejectedValueOnce(err("network"));
    await u.retryUpdate();
    expect(u.update.step).toBe("failDownload");
    await u.retryUpdate();
    expect(plugin.install).toHaveBeenCalledTimes(1);
  });

  it("31 취소·33 시스템 창 취소는 시트를 닫고 이번 실행에서는 팝업을 다시 띄우지 않는다", async () => {
    plugin.download.mockRejectedValueOnce(err("cancelled"));
    let u = await fresh();
    await u.checkForUpdate();
    await u.beginUpdate();
    expect(u.update.step).toBeNull();
    expect(u.promptInfo()).toBeNull();
    plugin.install.mockRejectedValueOnce(err("aborted"));
    u = await fresh();
    await u.checkForUpdate();
    await u.beginUpdate();
    expect(u.update.step).toBeNull();
    expect(u.promptInfo()).toBeNull();
    expect(backend.skipUpdate, "건너뛰기로 저장하지는 않는다").not.toHaveBeenCalled();
  });

  it("내려받은 뒤 설치가 허용되지 않으면 32로 가고, 허용하면 다시 내려받지 않고 설치한다", async () => {
    plugin.install.mockRejectedValueOnce(err("notAllowed"));
    const u = await fresh();
    await u.checkForUpdate();
    await u.beginUpdate();
    expect(u.update.step).toBe("allow");
    await u.openInstallSettings();
    expect(plugin.download).toHaveBeenCalledTimes(1);
    expect(plugin.install).toHaveBeenCalledTimes(2);
  });

  it("시스템이 설치를 거절하면 설치 실패, [닫기]는 이번 실행에서만 팝업을 끈다", async () => {
    plugin.install.mockRejectedValueOnce(err("install"));
    const u = await fresh();
    await u.checkForUpdate();
    await u.beginUpdate();
    expect(u.update.step).toBe("failInstall");
    u.closeUpdate();
    expect(u.update.step).toBeNull();
    expect(u.promptInfo()).toBeNull();
    expect(u.settingsInfo()?.version, "설정에는 그대로 보인다").toBe("0.2.3");
  });

  it("홈 다시 확인은 오래됐을 때만 한다", async () => {
    const u = await fresh();
    u.checkIfDue();
    await vi.waitFor(() => expect(u.update.checking).toBe(false));
    expect(plugin.check).toHaveBeenCalledTimes(1);
    u.checkIfDue();
    expect(plugin.check).toHaveBeenCalledTimes(1);
    u.checkIfDue(Date.now() + RECHECK_MS + 1);
    await vi.waitFor(() => expect(u.update.checking).toBe(false));
    expect(plugin.check).toHaveBeenCalledTimes(2);
  });
});
