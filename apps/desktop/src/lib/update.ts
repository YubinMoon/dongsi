// 업데이트 단추의 문구와 모양: 위쪽 바의 아이콘 단추(shell/UpdateButton.svelte)와 버전 불일치 화면의 글자 단추
// (components/UpdateAction.svelte).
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
      const label = `업데이트 ${status.version}`;
      const effect = status.delivery === "page" ? "릴리스 페이지를 엽니다" : "설치하고 앱을 다시 시작합니다";
      return { label, title: `${label}: ${effect}`, kind: "highlight", icon: "download" };
    }
    case "downloading": {
      const progress = status.percent === null ? "내려받는 중" : `내려받는 중 ${status.percent}%`;
      return {
        label: `업데이트 ${progress}`,
        title: `업데이트 ${status.version} ${progress}`,
        kind: "busy",
        icon: null,
        progress: status.percent ?? 0,
      };
    }
    case "ready":
      return { label: "설치하고 다시 시작", title: "설치하고 다시 시작", kind: "highlight", icon: "refresh" };
    case "installing":
      return {
        label: "업데이트 설치하는 중",
        title: `업데이트 ${status.version} 설치하는 중`,
        kind: "busy",
        icon: null,
      };
    case "failed":
      return { label: "업데이트 실패", title: "업데이트 실패: 눌러서 이유를 봅니다", kind: "failed", icon: "alert" };
  }
}

/** 버전 불일치 화면의 단추가 새 버전을 알 때의 모양. 새 버전이 없으면 null. */
export function updateButton(status: UpdateStatus): UpdateButtonView | null {
  switch (status.phase) {
    case "idle":
      return null;
    case "available": {
      const page = status.delivery === "page";
      return {
        label: `업데이트 ${status.version}`,
        title: page ? "새 버전의 릴리스 페이지를 엽니다" : "새 버전을 설치하고 앱을 다시 시작합니다",
        kind: "highlight",
        icon: page ? "external" : "download",
      };
    }
    case "downloading": {
      const percent = status.percent === null ? "" : ` ${status.percent}%`;
      return {
        label: `내려받는 중${percent}`,
        title: `새 버전 ${status.version}`,
        kind: "busy",
        icon: null,
      };
    }
    case "ready":
      return {
        label: "설치하고 다시 시작",
        title: `새 버전 ${status.version}을 내려받았습니다`,
        kind: "highlight",
        icon: "download",
      };
    case "installing":
      return { label: "설치하는 중", title: `새 버전 ${status.version}`, kind: "busy", icon: null };
    case "failed":
      return { label: "업데이트 실패", title: "눌러서 이유를 봅니다", kind: "failed", icon: "alert" };
  }
}

/**
 * 버전 불일치 화면의 단추. 새 버전을 알면 [`updateButton`]이고, 모르면(확인 전, 확인 실패, 새 릴리스 없음)
 * 릴리스 페이지를 여는 단추다.
 */
export function updateAction(status: UpdateStatus): UpdateButtonView {
  return (
    updateButton(status) ?? {
      label: "릴리스 페이지 열기",
      title: "릴리스 페이지에서 새 버전을 확인합니다",
      kind: "highlight",
      icon: "external",
    }
  );
}

/** 방송·시청 중에 업데이트를 누르면 먼저 묻는 말 */
export function restartWarning(activity: UpdateActivity): string {
  const what = activity === "broadcast" ? "방송이" : "시청이";
  return `앱이 다시 시작되어 ${what} 끊깁니다.`;
}

type FailReason = Extract<UpdateStatus, { phase: "failed" }>["reason"];

/** 실패 대화 상자의 오류 문장과 조언(Tip) */
export function failureText(reason: FailReason): { message: string; tip: string } {
  switch (reason) {
    case "download":
      return { message: "새 버전을 내려받지 못했습니다.", tip: "인터넷 연결을 확인하고 다시 시도해 보아요." };
    case "verify":
      return {
        message: "내려받은 파일의 서명이 맞지 않아 설치하지 않았습니다.",
        tip: "릴리스 페이지에서 설치 파일을 직접 받아 보아요.",
      };
    case "install":
      return {
        message: "설치 프로그램을 실행하지 못했습니다.",
        tip: "릴리스 페이지에서 설치 파일을 직접 받아 보아요.",
      };
  }
}
