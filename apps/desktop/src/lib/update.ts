// 업데이트 단추의 문구와 모양: 위쪽 바의 아이콘 단추(shell/UpdateButton.svelte)와 버전 불일치 화면의 글자 단추
// (components/UpdateAction.svelte).
import { t } from "./i18n/index.svelte";
import type { UpdateActivity, UpdateStatus } from "./types";

export interface UpdateButtonView {
  /** 버전 불일치 화면에서는 보이는 글자, 위쪽 바에서는 접근 이름(aria-label) */
  label: string;
  /** 마우스를 올리면 보이는 설명 */
  title: string;
  /** highlight: 눌러 달라고 강조, busy: 진행 중(누를 수 없음), failed: 눌러서 이유를 본다 */
  kind: "highlight" | "busy" | "failed";
  /** null이면 아이콘 모양이 따로 없다(진행 중). */
  icon: "download" | "external" | "refresh" | "alert" | null;
}

export interface UpdateIconButtonView extends UpdateButtonView {
  /** 진행 중(busy) 고리를 채울 비율(0~100, 내려받을 크기를 아직 모르면 0). 없으면 고리의 짧은 호가 돈다. */
  progress?: number;
}

/**
 * 위쪽 바의 아이콘 단추. 글자가 보이지 않으므로 버전·진행률은 접근 이름과 설명에 담는다.
 * 새 버전이 없으면 null(단추를 숨긴다). 진행 중(busy)이면 icon 대신 원형 고리를 보인다.
 */
export function updateIconButton(status: UpdateStatus): UpdateIconButtonView | null {
  switch (status.phase) {
    case "idle":
      return null;
    case "available": {
      const label = t("update.label", { version: status.version });
      const title =
        status.delivery === "page"
          ? t("update.iconTitlePage", { version: status.version })
          : t("update.iconTitleInstall", { version: status.version });
      return { label, title, kind: "highlight", icon: "download" };
    }
    case "downloading": {
      const progress = downloadingText(status.percent);
      return {
        label: t("update.iconDownloading", { progress }),
        title: t("update.iconDownloadingTitle", { version: status.version, progress }),
        kind: "busy",
        icon: null,
        progress: status.percent ?? 0,
      };
    }
    case "ready":
      return { label: t("update.restart"), title: t("update.restart"), kind: "highlight", icon: "refresh" };
    case "installing":
      return {
        label: t("update.iconInstalling"),
        title: t("update.iconInstallingTitle", { version: status.version }),
        kind: "busy",
        icon: null,
      };
    case "failed":
      return { label: t("update.failed"), title: t("update.iconFailedTitle"), kind: "failed", icon: "alert" };
  }
}

/** "내려받는 중", 진행률을 알면 "내려받는 중 42%" */
function downloadingText(percent: number | null): string {
  return percent === null ? t("update.downloading") : t("update.downloadingPercent", { percent });
}

/** 버전 불일치 화면의 단추가 새 버전을 알 때의 모양. 새 버전이 없으면 null. */
export function updateButton(status: UpdateStatus): UpdateButtonView | null {
  switch (status.phase) {
    case "idle":
      return null;
    case "available": {
      const page = status.delivery === "page";
      return {
        label: t("update.label", { version: status.version }),
        title: page ? t("update.titlePage") : t("update.titleInstall"),
        kind: "highlight",
        icon: page ? "external" : "download",
      };
    }
    case "downloading": {
      return {
        label: downloadingText(status.percent),
        title: t("update.newVersion", { version: status.version }),
        kind: "busy",
        icon: null,
      };
    }
    case "ready":
      return {
        label: t("update.restart"),
        title: t("update.downloaded", { version: status.version }),
        kind: "highlight",
        icon: "download",
      };
    case "installing":
      return { label: t("update.installing"), title: t("update.newVersion", { version: status.version }), kind: "busy", icon: null };
    case "failed":
      return { label: t("update.failed"), title: t("update.failedTitle"), kind: "failed", icon: "alert" };
  }
}

/**
 * 버전 불일치 화면의 단추. 새 버전을 알면 [`updateButton`]이고, 모르면(확인 전, 확인 실패, 새 릴리스 없음)
 * 릴리스 페이지를 여는 단추다.
 */
export function updateAction(status: UpdateStatus): UpdateButtonView {
  return (
    updateButton(status) ?? {
      label: t("update.openPage"),
      title: t("update.openPageTitle"),
      kind: "highlight",
      icon: "external",
    }
  );
}

/** 방송·시청 중에 업데이트를 누르면 먼저 묻는 말 */
export function restartWarning(activity: UpdateActivity): string {
  return activity === "broadcast" ? t("update.restartBreaksBroadcast") : t("update.restartBreaksWatch");
}

type FailReason = Extract<UpdateStatus, { phase: "failed" }>["reason"];

/** 실패 대화 상자의 오류 문장과 조언(Tip) */
export function failureText(reason: FailReason): { message: string; tip: string } {
  switch (reason) {
    case "download":
      return { message: t("update.downloadFailed"), tip: t("update.downloadFailedTip") };
    case "verify":
      return {
        message: t("update.verifyFailed"),
        tip: t("update.manualInstallTip"),
      };
    case "install":
      return {
        message: t("update.installFailed"),
        tip: t("update.manualInstallTip"),
      };
  }
}
