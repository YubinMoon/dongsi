/**
 * 화면 언어(한국어·영어)와 문구 조회.
 *
 * 문구를 옮기는 규칙:
 * - 문구는 ko.yml(정본)과 en.yml에 둔다. 맨 위 키는 화면·영역(nameSetup, settings, 여럿이 쓰는 common …)이고
 *   그 아래가 문구다. 영역마다 짧은 주석을 단다. 고친 뒤 `npm run i18n`으로 messages.gen.ts를 다시 만든다.
 * - 화면은 `t("영역.키")`로 읽는다. 없는 키는 svelte-check가 실패한다. 템플릿·`$derived`에서 읽으면 언어를 바꿀 때 다시 그린다.
 *   모듈이 처음 읽힐 때 한 번만 만드는 값(상수 표 등)에 문구를 넣지 말고, 쓸 때 t()를 부르는 함수·getter로 둔다.
 * - 값이 들어가는 문구는 {name} 자리 표시로 쓰고 `t("영역.키", { name })`로 채운다(값의 이름·개수도 타입이 확인한다).
 *   한국어 조사는 ko.yml에서 {name:이/가}처럼 쓴다(format.ts → josa.ts). 작은따옴표로 감싼 이름 뒤 조사는 {name:'(으)로}.
 *   문장을 코드에서 이어 붙이지 않는다.
 * - en.yml은 ko.yml 키의 부분집합이다. 없는 키는 영어 화면에서도 한국어 문구가 보인다. 자리 표시 이름은 같아야 한다.
 * - Tip("~해 보아요")은 영어에서 "Try …" 같은 권유형으로 쓴다(AGENTS.md "화면 문구").
 *
 * 언어는 state.json(store.rs의 `language`)에 저장한다. 고른 적이 없으면 시스템 언어(`navigator.language`)가
 * `ko`로 시작할 때 한국어, 아니면 영어다. 레이아웃이 첫 화면을 그리기 전에 `initLanguage`로 정한다.
 */

import { api } from "$lib/api";
import { toast } from "$lib/toast.svelte";
import type { Language } from "$lib/types";
import { format, type Params } from "./format";
import { en, ko, type MessageKey, type MessageParams } from "./messages.gen";

export type { Language, MessageKey, MessageParams };

export const LANGUAGES: readonly Language[] = ["ko", "en"];

const tables: Record<Language, Readonly<Partial<Record<MessageKey, string>>>> = { ko, en };

const current = $state({ lang: "ko" as Language });

/** 자리 표시가 있는 문구면 그 값, 없으면 인자 없음 */
export type MessageArgs<K extends MessageKey> = K extends keyof MessageParams ? [params: MessageParams[K]] : [];

/** 지금 화면 언어. */
export function language(): Language {
  return current.lang;
}

/**
 * 지금 언어의 문구. 그 언어에 없는 키는 한국어 문구다. 템플릿·`$derived`에서 부르면 언어가 바뀔 때 다시 그린다.
 * 예: t("nameSetup.title"), t("home.watching", { name })
 */
export function t<K extends MessageKey>(key: K, ...args: MessageArgs<K>): string {
  const template = tables[current.lang][key] ?? ko[key];
  const [params] = args as unknown as [Params?];
  return params === undefined ? template : format(template, params);
}

/** 문구 사전에 있는 키인가 */
export function hasMessage(key: string): key is MessageKey {
  return Object.prototype.hasOwnProperty.call(ko, key);
}

/**
 * 실행 중에 정해지는 키(백엔드 오류 코드 `backend.<code>` 등)의 문구. 사전에 없는 키면 null.
 * 값의 이름은 타입이 확인하지 못하므로, 없는 값의 자리 표시는 그대로 남는다(format.ts).
 */
export function tryT(key: string, params: Params = {}): string | null {
  if (!hasMessage(key)) return null;
  return format(tables[current.lang][key] ?? ko[key], params);
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

/** 시스템 언어 태그(`navigator.language`, 예: "ko-KR")로 고른 언어: `ko`로 시작하면 한국어, 아니면 영어. */
export function detectLanguage(tag: string | null | undefined): Language {
  return /^ko(?:[-_]|$)/i.test(tag?.trim() ?? "") ? "ko" : "en";
}

/** 화면 언어를 바꾸고 `<html lang>`을 맞춘다(저장하지 않는다). */
export function applyLanguage(lang: Language): void {
  current.lang = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

/** 시작할 때 언어를 정한다: 저장한 언어, 없으면(처음 실행·옛 상태 파일) 시스템 언어. */
export function initLanguage(saved: Language | null | undefined): Language {
  const lang = isLanguage(saved) ? saved : detectLanguage(globalThis.navigator?.language);
  applyLanguage(lang);
  return lang;
}

/**
 * 사용자가 언어를 골랐다(KO/EN 스위치): 화면을 바로 바꾸고 저장한다.
 * 저장하지 못하면 이번 실행은 고른 언어 그대로 두고 알린다(다음 실행은 전에 저장한 언어).
 */
export async function setLanguage(lang: Language): Promise<void> {
  if (lang === current.lang) return;
  applyLanguage(lang);
  try {
    await api.setLanguage(lang);
  } catch (e) {
    console.warn("언어를 저장하지 못했습니다", e);
    toast(t("language.saveFailed"), "error");
  }
}
