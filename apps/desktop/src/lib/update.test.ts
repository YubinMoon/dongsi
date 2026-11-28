import { describe, expect, it } from "vitest";
import type { UpdateStatus } from "./types";
import { failureText, restartWarning, updateAction, updateButton } from "./update";

const version = "9.8.7";

describe("업데이트 단추", () => {
  it("새 버전이 없으면 숨긴다", () => {
    expect(updateButton({ phase: "idle" })).toBeNull();
  });

  it("새 버전이 있으면 버전을 보이며 강조한다", () => {
    expect(updateButton({ phase: "available", version, delivery: "install" })).toMatchObject({
      label: "업데이트 9.8.7",
      short: "9.8.7",
      kind: "highlight",
      icon: "download",
    });
    expect(updateButton({ phase: "available", version, delivery: "page" })).toMatchObject({
      label: "업데이트 9.8.7",
      kind: "highlight",
      icon: "external",
    });
  });

  it("진행 상태를 보인다", () => {
    expect(updateButton({ phase: "downloading", version, percent: null })).toMatchObject({
      label: "내려받는 중",
      kind: "busy",
    });
    expect(updateButton({ phase: "downloading", version, percent: 0 })?.label).toBe("내려받는 중 0%");
    expect(updateButton({ phase: "downloading", version, percent: 42 })?.label).toBe("내려받는 중 42%");
    expect(updateButton({ phase: "installing", version })).toMatchObject({ label: "설치하는 중", kind: "busy" });
  });

  it("좁은 창에서는 짧은 글자를 보인다", () => {
    expect(updateButton({ phase: "downloading", version, percent: null })?.short).toBe("받는 중");
    expect(updateButton({ phase: "downloading", version, percent: 42 })?.short).toBe("42%");
    expect(updateButton({ phase: "installing", version })?.short).toBe("설치 중");
    expect(updateButton({ phase: "ready", version })?.short).toBe("다시 시작");
    expect(updateButton({ phase: "failed", version, reason: "verify" })?.short).toBe("실패");
  });

  it("설치를 미뤘으면 다시 누를 수 있게 한다", () => {
    expect(updateButton({ phase: "ready", version })).toMatchObject({
      label: "설치하고 다시 시작",
      kind: "highlight",
    });
  });

  it("실패를 알린다", () => {
    const status: UpdateStatus = { phase: "failed", version, reason: "download" };
    expect(updateButton(status)).toMatchObject({ label: "업데이트 실패", kind: "failed" });
  });
});

describe("버전 불일치 화면의 업데이트 단추", () => {
  it("새 버전을 모르면 릴리스 페이지를 연다", () => {
    expect(updateAction({ phase: "idle" })).toMatchObject({
      label: "릴리스 페이지 열기",
      kind: "highlight",
      icon: "external",
    });
  });

  it("그 밖의 상태는 위쪽 바 단추와 같다", () => {
    const statuses: UpdateStatus[] = [
      { phase: "available", version, delivery: "install" },
      { phase: "available", version, delivery: "page" },
      { phase: "downloading", version, percent: 42 },
      { phase: "ready", version },
      { phase: "installing", version },
      { phase: "failed", version, reason: "download" },
    ];
    for (const status of statuses) expect(updateAction(status)).toEqual(updateButton(status));
  });
});

describe("업데이트 안내 문구", () => {
  it("끊기는 일을 알린다", () => {
    expect(restartWarning("broadcast")).toBe("앱이 다시 시작되어 방송이 끊깁니다.");
    expect(restartWarning("watch")).toBe("앱이 다시 시작되어 시청이 끊깁니다.");
  });

  it("실패마다 해 볼 일을 조언한다", () => {
    for (const reason of ["download", "verify", "install"] as const) {
      const { message, tip } = failureText(reason);
      expect(message).toMatch(/습니다\.$/);
      expect(tip).toMatch(/보아요\.$/);
    }
  });
});
