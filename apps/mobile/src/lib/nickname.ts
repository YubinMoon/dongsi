/**
 * 닉네임 규칙. 백엔드(src-tauri/src/name.rs)와 같은 규칙이고 최종 검증은 백엔드가 한다(데스크톱 앱 displayName.ts와 같다).
 * 앞뒤 공백은 지우고 연속 공백은 하나로 줄인 뒤, 2자 이상 9자 이하(문자 단위)의 한글(완성형·호환 자모)·영어·숫자·공백·-·_만 쓴다.
 */

import { t } from "./i18n/index.svelte";

export const NAME_MIN_CHARS = 2;
export const NAME_MAX_CHARS = 9;

export type NicknameError = "chars" | "length";

const ALLOWED = /^[가-힣ㄱ-ㅣA-Za-z0-9 _-]*$/;

export function normalizeNickname(raw: string): string {
  return raw
    .split(/\p{White_Space}+/u)
    .filter(Boolean)
    .join(" ");
}

/** 규칙에 맞지 않는 이유. 맞으면 null. 문자 오류를 길이 오류보다 먼저 알린다. */
export function nicknameError(raw: string): NicknameError | null {
  const name = normalizeNickname(raw);
  if (!ALLOWED.test(name)) return "chars";
  const length = [...name].length;
  return length < NAME_MIN_CHARS || length > NAME_MAX_CHARS ? "length" : null;
}

export function nicknameErrorText(error: NicknameError): string {
  return error === "chars" ? t("displayName.chars") : t("displayName.length");
}

/** 아바타에 쓰는 첫 글자. 비었으면 "?". */
export function initial(name: string): string {
  const first = [...name.trim()][0];
  return first === undefined ? "?" : first;
}
