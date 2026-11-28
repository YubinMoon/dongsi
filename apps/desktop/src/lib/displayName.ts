/**
 * 사용자 이름 규칙. 백엔드(src-tauri/src/display_name.rs)와 같은 규칙이고 최종 검증은 백엔드가 한다.
 * 앞뒤 공백은 지우고 연속 공백은 하나로 줄인 뒤, 2자 이상 9자 이하(문자 단위)의
 * 한글(완성형·호환 자모)·영어·숫자·공백·-·_만 쓴다.
 */

import type { Settings } from "./types";

export const NAME_MIN_CHARS = 2;
export const NAME_MAX_CHARS = 9;

export type DisplayNameError = "chars" | "length";

/** 오류(무엇이 일어났는지)와 그 아래 Tip(해 볼 일) */
export const DISPLAY_NAME_ERRORS: Record<DisplayNameError, { message: string; tip: string }> = {
  chars: {
    message: "한글·영어·숫자·공백·하이픈(-)·언더바(_)만 쓸 수 있습니다.",
    tip: "특수문자와 이모지는 빼고 적어 보아요.",
  },
  length: {
    message: "이름은 2자 이상 9자 이하로 적어야 합니다.",
    tip: "친구들이 알아보기 쉬운 이름을 2~9자로 적어 보아요.",
  },
};

const ALLOWED = /^[가-힣ㄱ-ㅣA-Za-z0-9 _-]*$/;

/** 앞뒤 공백을 지우고 연속 공백을 하나로 줄인다(공백의 범위는 Rust `split_whitespace`와 같다). */
export function normalizeDisplayName(raw: string): string {
  return raw
    .split(/\p{White_Space}+/u)
    .filter(Boolean)
    .join(" ");
}

/** 규칙에 맞지 않는 이유. 맞으면 null. 문자 오류를 길이 오류보다 먼저 알린다. */
export function displayNameError(raw: string): DisplayNameError | null {
  const name = normalizeDisplayName(raw);
  if (!ALLOWED.test(name)) return "chars";
  const length = [...name].length;
  return length < NAME_MIN_CHARS || length > NAME_MAX_CHARS ? "length" : null;
}

/**
 * 입력란 아래에 지금 보일 오류. 쓸 수 없는 문자와 긴 이름은 치는 동안 바로 보이고,
 * 짧은 이름은 확인·저장을 누른 뒤(`submitted`)에만 보인다(첫 글자를 치자마자 오류가 뜨지 않게).
 */
export function shownDisplayNameError(raw: string, submitted: boolean): DisplayNameError | null {
  const error = displayNameError(raw);
  if (error === "length" && !submitted && [...normalizeDisplayName(raw)].length < NAME_MIN_CHARS) return null;
  return error;
}

/** 이름 입력 화면에 처음 채워 둘 값: 기본 이름(`사용자-<설치 ID 앞 4자>`)이면 비우고, 아니면 지금 이름. */
export function initialDisplayName(settings: Pick<Settings, "displayName" | "installId">): string {
  return settings.displayName === `사용자-${settings.installId.slice(0, 4)}` ? "" : settings.displayName;
}
