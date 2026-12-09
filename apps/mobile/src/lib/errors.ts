import { t, tryT } from "./i18n/index.svelte";
import type { Params } from "./i18n/format";
import type { CmdError, FingerprintMismatchDetail, FingerprintView, ProtocolMismatchDetail } from "./types";

/*
 * 백엔드 오류(`CmdError`: `{ message, code?, detail? }`)를 화면 문장으로 바꾼다. 데스크톱 앱(apps/desktop/src/lib/errors.ts)을 줄였다.
 * - `code`가 있으면 문구 사전의 `backend.<code>`(두 문장이면 `backend.<code>Detail`이 둘째 문장)에 `detail`의 값을 넣는다.
 * - 화면이 모르는 코드거나 코드가 없는 오류는 백엔드가 보낸 `message`를 그대로 보인다.
 */

export interface Sentence {
  title: string;
  detail: string | null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isCmdError(err: unknown): err is CmdError {
  return isObject(err) && typeof err.message === "string";
}

export function errorCode(err: unknown): string | null {
  if (isObject(err) && "code" in err) {
    const code = err.code;
    return code === undefined || code === null ? null : String(code);
  }
  return null;
}

export function errorDetail(err: unknown): unknown {
  if (isObject(err) && "detail" in err) return err.detail;
  return undefined;
}

function isFingerprintView(value: unknown): value is FingerprintView {
  return isObject(value) && typeof value.short === "string" && typeof value.full === "string";
}

function sentenceParams(detail: unknown): Params {
  if (!isObject(detail)) return {};
  const out: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(detail)) {
    if (typeof value === "string" || typeof value === "number") out[name] = value;
    else if (isFingerprintView(value)) out[name] = value.short;
  }
  return out;
}

export function errorParts(err: unknown): Sentence {
  if (!isCmdError(err)) return { title: err instanceof Error ? err.message : String(err), detail: null };
  const code = errorCode(err);
  if (code === "protocolMismatch") return { title: versionMismatchCopy(protocolMismatch(err)).message, detail: null };
  if (code !== null) {
    const params = sentenceParams(err.detail);
    const title = tryT("backend." + code, params);
    if (title !== null) return { title, detail: tryT("backend." + code + "Detail", params) };
  }
  return { title: err.message, detail: null };
}

export function errorMessage(err: unknown): string {
  const s = errorParts(err);
  return s.detail ? s.title + " " + s.detail : s.title;
}

/** 지문 불일치 오류면 저장한 지문과 실제 지문. 아니면 null. */
export function fingerprintMismatch(err: unknown): FingerprintMismatchDetail | null {
  if (errorCode(err) !== "fingerprintMismatch") return null;
  const detail = errorDetail(err);
  if (!isObject(detail)) return null;
  const { stored, actual } = detail;
  if (!isFingerprintView(stored) || !isFingerprintView(actual)) return null;
  return { stored, actual };
}

export function protocolMismatch(err: unknown): ProtocolMismatchDetail | null {
  if (errorCode(err) !== "protocolMismatch") return null;
  const d = errorDetail(err);
  if (!isObject(d)) return null;
  if (typeof d.appVersion !== "string" || typeof d.appProtocol !== "number") return null;
  const serverVersion = typeof d.serverVersion === "string" ? d.serverVersion.trim() || null : null;
  const serverProtocol = typeof d.serverProtocol === "number" ? d.serverProtocol : null;
  return { appVersion: d.appVersion, appProtocol: d.appProtocol, serverVersion, serverProtocol };
}

export interface VersionMismatchCopy {
  message: string;
  tip: string;
}

/** 서버·앱 버전 불일치 문구와 Tip. 서버 프로토콜이 더 크면 앱을, 아니면 서버를 업데이트하라고 권한다. */
export function versionMismatchCopy(detail: ProtocolMismatchDetail | null): VersionMismatchCopy {
  const message =
    detail?.serverVersion && detail.appVersion
      ? t("errors.versionMismatch", { server: detail.serverVersion, app: detail.appVersion })
      : t("errors.versionMismatchUnknown");
  const appSide = detail !== null && detail.serverProtocol !== null && detail.serverProtocol > detail.appProtocol;
  return { message, tip: appSide ? t("errors.updateAppTip") : t("errors.updateServerTip") };
}

/** OS가 만든 접속 실패 글(영어, 리눅스·윈도)에서 고른 짧은 이유. 모르면 null. */
export function socketReason(text: string): string | null {
  if (/refused/i.test(text)) return t("errors.socketRefused");
  if (/timed out|timeout/i.test(text)) return t("errors.socketTimeout");
  if (/unreachable/i.test(text)) return t("errors.socketUnreachable");
  return null;
}

/**
 * 홈의 접속 실패 카드(04)에 보일 한 줄. 시간 초과·연결 거부처럼 이유가 분명하면 "접속하지 못했습니다(시간 초과)",
 * 아니면 전체 문장.
 */
export function connectFailureLine(err: unknown): string {
  const detail = errorDetail(err);
  switch (errorCode(err)) {
    case "connectTimeout":
      return t("errors.connectFailedWith", { reason: t("errors.socketTimeout") });
    case "connectFailed": {
      const raw = isObject(detail) && typeof detail.error === "string" ? detail.error : "";
      const reason = socketReason(raw);
      return reason ? t("errors.connectFailedWith", { reason }) : errorMessage(err);
    }
    default:
      return errorMessage(err);
  }
}
