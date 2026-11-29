import { describe, expect, it } from "vitest";
import { failureText, restartWarning, updateAction, updateIconButton } from "./update";

const version = "9.8.7";

describe("위쪽 바 업데이트 아이콘 단추", () => {
  it("새 버전이 없으면 숨긴다", () => {
    expect(updateIconButton({ phase: "idle" })).toBeNull();
  });

  it("새 버전이 있으면 설치형·포터블 모두 강조한 내려받기 아이콘이다", () => {
    expect(updateIconButton({ phase: "available", version, delivery: "install" })).toEqual({
      label: "업데이트 9.8.7",
      title: "업데이트 9.8.7: 설치하고 앱을 다시 시작합니다",
      kind: "highlight",
      icon: "download",
    });
    expect(updateIconButton({ phase: "available", version, delivery: "page" })).toEqual({
      label: "업데이트 9.8.7",
      title: "업데이트 9.8.7: 릴리스 페이지를 엽니다",
      kind: "highlight",
      icon: "download",
    });
  });

  it("내려받는 중에는 진행률만큼 채운 고리이고 버전과 진행률을 알린다", () => {
    expect(updateIconButton({ phase: "downloading", version, percent: null })).toEqual({
      label: "업데이트 내려받는 중",
      title: "업데이트 9.8.7 내려받는 중",
      kind: "busy",
      icon: null,
      progress: 0,
    });
    expect(updateIconButton({ phase: "downloading", version, percent: 0 })).toMatchObject({
      label: "업데이트 내려받는 중 0%",
      progress: 0,
    });
    expect(updateIconButton({ phase: "downloading", version, percent: 42 })).toMatchObject({
      title: "업데이트 9.8.7 내려받는 중 42%",
      progress: 42,
    });
    expect(updateIconButton({ phase: "downloading", version, percent: 100 })?.progress).toBe(100);
  });

  it("설치하는 중에는 진행률 없이 고리가 돈다", () => {
    expect(updateIconButton({ phase: "installing", version })).toEqual({
      label: "업데이트 설치하는 중",
      title: "업데이트 9.8.7 설치하는 중",
      kind: "busy",
      icon: null,
    });
  });

  it("설치를 미뤘으면 다시 시작 아이콘을 누를 수 있게 한다", () => {
    expect(updateIconButton({ phase: "ready", version })).toEqual({
      label: "설치하고 다시 시작",
      title: "설치하고 다시 시작",
      kind: "highlight",
      icon: "refresh",
    });
  });

  it("실패는 경고 아이콘이다", () => {
    expect(updateIconButton({ phase: "failed", version, reason: "download" })).toMatchObject({
      label: "업데이트 실패",
      kind: "failed",
      icon: "alert",
    });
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

  it("새 버전이 있으면 버전을 보인다", () => {
    expect(updateAction({ phase: "available", version, delivery: "install" })).toMatchObject({
      label: "업데이트 9.8.7",
      kind: "highlight",
      icon: "download",
    });
    expect(updateAction({ phase: "available", version, delivery: "page" })).toMatchObject({
      label: "업데이트 9.8.7",
      kind: "highlight",
      icon: "external",
    });
  });

  it("진행 상태와 실패를 글자로 보인다", () => {
    expect(updateAction({ phase: "downloading", version, percent: null })).toMatchObject({
      label: "내려받는 중",
      kind: "busy",
    });
    expect(updateAction({ phase: "downloading", version, percent: 42 }).label).toBe("내려받는 중 42%");
    expect(updateAction({ phase: "installing", version })).toMatchObject({ label: "설치하는 중", kind: "busy" });
    expect(updateAction({ phase: "ready", version })).toMatchObject({
      label: "설치하고 다시 시작",
      kind: "highlight",
    });
    expect(updateAction({ phase: "failed", version, reason: "download" })).toMatchObject({
      label: "업데이트 실패",
      kind: "failed",
    });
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
