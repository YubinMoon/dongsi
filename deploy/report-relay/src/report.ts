// 앱이 보내는 제보 요청의 모양과 검사(앱 쪽은 apps/desktop/src-tauri/src/report.rs).

/** 요청 본문 상한(바이트). 앱은 진단 텍스트를 400KB 안으로 만든다. */
export const MAX_BODY_BYTES = 512 * 1024;
/** 사용자 설명 상한(문자). */
export const MAX_DESCRIPTION_CHARS = 1000;
export const MAX_VERSION_CHARS = 32;

/** 앱이 제보를 연 곳. */
export const SITUATIONS = {
  watchError: "시청 오류",
  watching: "시청 중",
  broadcastStart: "방송 시작 실패",
  broadcasting: "방송 중",
  server: "서버 연결",
  settings: "설정",
} as const;

export type Situation = keyof typeof SITUATIONS;

/** `summary`의 칸과 각 칸의 상한(문자). 모두 선택. */
export const SUMMARY_LIMITS = {
  os: 200,
  gpu: 500,
  encoder: 200,
  errorCode: 100,
  errorMessage: 2000,
} as const;

export type Summary = Partial<Record<keyof typeof SUMMARY_LIMITS, string>>;

export interface Report {
  schema: 1;
  app: { version: string; protocol: number };
  situation: Situation;
  summary: Summary;
  description: string;
  /** 앱이 가린 진단 텍스트 전체(첨부 파일이 된다). */
  diagnostics: string;
}

/** 짧은 오류 코드(응답 `{ "error": … }`). */
export type ErrorCode =
  | "notFound"
  | "method"
  | "tooLarge"
  | "badRequest"
  | "badVersion"
  | "rateLimited"
  | "unavailable"
  | "upstream";

const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/;

/** 코드 포인트 수(한글·이모지 모두 한 글자). */
export function charCount(text: string): number {
  let n = 0;
  for (const _ of text) n++;
  return n;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** JSON으로 읽은 값을 검사한다. 맞으면 `Report`, 아니면 오류 코드. */
export function parseReport(value: unknown): Report | ErrorCode {
  if (!isObject(value) || value.schema !== 1) return "badRequest";
  const { app, situation, summary, description, diagnostics } = value;
  if (!isObject(app)) return "badRequest";
  if (
    typeof app.version !== "string" ||
    app.version.length > MAX_VERSION_CHARS ||
    !VERSION.test(app.version)
  ) {
    return "badVersion";
  }
  if (
    typeof app.protocol !== "number" ||
    !Number.isInteger(app.protocol) ||
    app.protocol < 0 ||
    app.protocol > 1_000_000
  ) {
    return "badRequest";
  }
  if (typeof situation !== "string" || !Object.hasOwn(SITUATIONS, situation)) return "badRequest";
  const sum: Summary = {};
  if (summary !== undefined) {
    if (!isObject(summary)) return "badRequest";
    for (const [key, limit] of Object.entries(SUMMARY_LIMITS) as [keyof Summary, number][]) {
      const v = summary[key];
      if (v === undefined || v === null) continue;
      if (typeof v !== "string" || charCount(v) > limit) return "badRequest";
      if (v.trim() !== "") sum[key] = v;
    }
  }
  if (typeof description !== "string" || charCount(description) > MAX_DESCRIPTION_CHARS) return "badRequest";
  if (typeof diagnostics !== "string" || diagnostics.trim() === "") return "badRequest";
  return {
    schema: 1,
    app: { version: app.version, protocol: app.protocol },
    situation: situation as Situation,
    summary: sum,
    description,
    diagnostics,
  };
}
