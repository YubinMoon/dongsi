// 문제 제보 화면의 순수 도우미(ReportDialog.svelte). 보내는 일은 백엔드(report.rs)가 한다.
import { t } from "./i18n/index.svelte";
import type { ReportFailure } from "./types";

/** 사용자 설명 상한(문자). 백엔드·중계와 같은 값. */
export const MAX_DESCRIPTION_CHARS = 1000;
/** 화면이 넘기는 줄 수 상한(백엔드와 같은 값). */
export const MAX_CONTEXT_LINES = 80;

/** 글자 수(서로게이트 쌍은 한 글자). */
export function charCount(text: string): number {
  return [...text].length;
}

/** 설명을 상한까지 자른다(textarea의 maxlength는 UTF-16 단위라 이모지가 섞이면 조금 다르다). */
export function clipDescription(text: string): string {
  const chars = [...text];
  return chars.length <= MAX_DESCRIPTION_CHARS ? text : chars.slice(0, MAX_DESCRIPTION_CHARS).join("");
}

/** 미리 보기 크기 "12.3KB"(1024 단위). */
export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  const kb = bytes / 1024;
  return kb < 10 ? `${kb.toFixed(1)}KB` : `${Math.round(kb)}KB`;
}

/** 여러 줄 글을 상황 줄로 나눈다(빈 줄 제외, 끝 공백 제거, 상한까지). */
export function contextLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== "")
    .slice(0, MAX_CONTEXT_LINES);
}

export interface FailureCopy {
  /** 무엇이 일어났는지(짧은 평서문) */
  message: string;
  /** 해 볼 일(`Tip`) */
  tip: string;
  /** 같은 내용으로 다시 보내 볼 만하다. */
  retry: boolean;
}

/** 보내지 못한 이유의 문구. */
export function failureCopy(reason: ReportFailure): FailureCopy {
  const handOver = t("report.handOverTip");
  switch (reason) {
    case "noEndpoint":
      return { message: t("report.noEndpoint"), tip: handOver, retry: false };
    case "offline":
      return { message: t("report.offline"), tip: t("report.offlineTip"), retry: true };
    case "rateLimited":
      return { message: t("report.rateLimited"), tip: t("report.laterTip"), retry: true };
    case "tooLarge":
      return { message: t("report.tooLarge"), tip: handOver, retry: false };
    case "rejected":
      return { message: t("report.rejected"), tip: handOver, retry: false };
    case "unavailable":
      return { message: t("report.unavailable"), tip: t("report.laterTip"), retry: true };
  }
}
