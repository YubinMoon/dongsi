// 문제 제보 화면의 순수 도우미(ReportDialog.svelte). 보내는 일은 백엔드(report.rs)가 한다.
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

const HAND_OVER = "저장한 파일을 개발자에게 직접 전해 보아요.";

/** 보내지 못한 이유의 문구. */
export function failureCopy(reason: ReportFailure): FailureCopy {
  switch (reason) {
    case "noEndpoint":
      return { message: "이 빌드에는 제보를 받을 곳이 정해져 있지 않습니다.", tip: HAND_OVER, retry: false };
    case "offline":
      return { message: "제보 서버에 연결하지 못했습니다.", tip: "인터넷 연결을 확인하고 다시 보내 보아요.", retry: true };
    case "rateLimited":
      return { message: "제보가 잠시 많이 몰려 받지 못했습니다.", tip: "잠시 뒤 다시 보내 보아요.", retry: true };
    case "tooLarge":
      return { message: "진단 내용이 너무 커서 보내지 못했습니다.", tip: HAND_OVER, retry: false };
    case "rejected":
      return { message: "제보 서버가 이 제보를 받지 않았습니다.", tip: HAND_OVER, retry: false };
    case "unavailable":
      return { message: "제보 서버가 지금 제보를 받지 못합니다.", tip: "잠시 뒤 다시 보내 보아요.", retry: true };
  }
}
