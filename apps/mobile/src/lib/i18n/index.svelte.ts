/**
 * 화면 언어(한국어·영어)와 문구 조회. 데스크톱 앱(apps/desktop/src/lib/i18n/index.svelte.ts)과 같은 방식이다.
 *
 * - 문구는 ko.yml(정본)과 en.yml에 두고 `npm run i18n`으로 messages.gen.ts를 만든다.
 * - 화면은 `t("영역.키")`로 읽는다. 없는 키는 svelte-check가 실패한다. 템플릿·`$derived`에서 읽으면 언어를 바꿀 때 다시 그린다.
 * - 값이 들어가는 문구는 {name} 자리 표시로 쓰고 `t("영역.키", { name })`로 채운다. 한국어 조사는 {name:이/가}.
 * - Tip("~해 보아요")은 영어에서 "Try …" 같은 권유형으로 쓴다(AGENTS.md "화면 문구").
 *
 * 언어는 state.json(store.rs의 `language`)에 저장한다. 고른 적이 없으면 시스템 언어(`navigator.language`)가
 * `ko`로 시작할 때 한국어, 아니면 영어다.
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

export function language(): Language {
  return current.lang;
}

/** 지금 언어의 문구. 그 언어에 없는 키는 한국어 문구다. */
export function t<K extends MessageKey>(key: K, ...args: MessageArgs<K>): string {
  const template = tables[current.lang][key] ?? ko[key];
  const [params] = args as unknown as [Params?];
  return params === undefined ? template : format(template, params);
}

export function hasMessage(key: string): key is MessageKey {
  return Object.prototype.hasOwnProperty.call(ko, key);
}

/** 실행 중에 정해지는 키(백엔드 오류 코드 `backend.<code>` 등)의 문구. 사전에 없는 키면 null. */
export function tryT(key: string, params: Params = {}): string | null {
  if (!hasMessage(key)) return null;
  return format(tables[current.lang][key] ?? ko[key], params);
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

/** 시스템 언어 태그(예: "ko-KR")로 고른 언어: `ko`로 시작하면 한국어, 아니면 영어. */
export function detectLanguage(tag: string | null | undefined): Language {
  return /^ko(?:[-_]|$)/i.test(tag?.trim() ?? "") ? "ko" : "en";
}

/** 화면 언어를 바꾸고 `<html lang>`을 맞춘다(저장하지 않는다). */
export function applyLanguage(lang: Language): void {
  current.lang = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

/** 시작할 때 언어를 정한다: 저장한 언어, 없으면 시스템 언어. */
export function initLanguage(saved: Language | null | undefined): Language {
  const lang = isLanguage(saved) ? saved : detectLanguage(globalThis.navigator?.language);
  applyLanguage(lang);
  return lang;
}

/** 사용자가 언어를 골랐다: 화면을 바로 바꾸고 저장한다. 저장하지 못하면 이번 실행은 고른 언어 그대로 두고 알린다. */
export async function setLanguage(lang: Language): Promise<void> {
  if (lang === current.lang) return;
  applyLanguage(lang);
  try {
    await api.setLanguage(lang);
  } catch (e) {
    console.warn("언어를 저장하지 못했습니다", e);
    toast(t("language.saveFailed"));
  }
}
