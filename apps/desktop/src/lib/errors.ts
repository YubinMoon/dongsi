import { t, tryT, type MessageKey } from "./i18n/index.svelte";
import type { Params } from "./i18n/format";
import type { CmdError, FingerprintMismatchDetail, FingerprintView, ProtocolMismatchDetail } from "./types";

/*
 * 백엔드 오류(`CmdError`: `{ message, code?, detail? }`)를 화면 문장으로 바꾼다.
 * - `code`가 있으면 문구 사전의 `backend.<code>`(두 문장이면 `backend.<code>Detail`이 둘째 문장)에 `detail`의 값을 넣는다.
 *   값이 다시 오류면(`cause`) 그것도 문장으로 바꿔 넣는다. 문장을 글자로 맞춰 보거나 자르지 않는다.
 * - 화면이 모르는 코드(더 새 백엔드)거나 코드가 없는 오류(OS·외부 라이브러리 글)는 백엔드가 보낸 `message`를 그대로 보인다.
 */

/** 제목(첫 문장)과 설명(둘째 문장, 없으면 null). 상태 화면이 둘을 따로 그린다. */
export interface Sentence {
  title: string;
  detail: string | null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** 백엔드 오류 모양(`message`가 글자)인가 */
export function isCmdError(err: unknown): err is CmdError {
  return isObject(err) && typeof err.message === "string";
}

/** 화면에서 따로 처리하는 오류 코드(`passwordRequired`, `fingerprintMismatch` 등). */
export function errorCode(err: unknown): string | null {
  if (isObject(err) && "code" in err) {
    const code = err.code;
    return code === undefined || code === null ? null : String(code);
  }
  return null;
}

/** 오류에 딸린 자세한 정보(`CmdError.detail`). 없으면 undefined. */
export function errorDetail(err: unknown): unknown {
  if (isObject(err) && "detail" in err) return err.detail;
  return undefined;
}

function isFingerprintView(value: unknown): value is FingerprintView {
  return isObject(value) && typeof value.short === "string" && typeof value.full === "string";
}

/**
 * 문장에 넣을 값: `detail`의 글자·숫자는 그대로, 오류(`cause`)는 그 문장, 지문은 짧은 표시.
 * 그 밖의 값(목록·null 등)은 넣지 않는다.
 */
function sentenceParams(detail: unknown): Params {
  if (!isObject(detail)) return {};
  const out: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(detail)) {
    if (typeof value === "string" || typeof value === "number") out[name] = value;
    else if (isCmdError(value)) out[name] = errorMessage(value);
    else if (isFingerprintView(value)) out[name] = value.short;
  }
  return out;
}

/**
 * 오류의 문장(제목과 설명). 문구 사전에 없는 코드나 코드 없는 오류는 백엔드 글을 제목으로 둔다.
 * 버전 불일치는 `versionMismatchCopy`의 문장이다(Tip은 따로 고른다).
 */
export function errorParts(err: unknown): Sentence {
  if (!isCmdError(err)) return { title: String(err), detail: null };
  const code = errorCode(err);
  if (code === "protocolMismatch") return { title: versionMismatchCopy(protocolMismatch(err)).message, detail: null };
  if (code !== null) {
    const params = sentenceParams(err.detail);
    const title = tryT("backend." + code, params);
    if (title !== null) return { title, detail: tryT("backend." + code + "Detail", params) };
  }
  return { title: err.message, detail: null };
}

/** 제목과 설명을 한 줄로 잇는다(알림·툴팁·제보). */
export function joinSentence(s: Sentence): string {
  return s.detail ? s.title + " " + s.detail : s.title;
}

/** Rust 명령이 돌려준 오류(`CmdError`)나 그 밖의 예외에서 보여 줄 한 줄 문장. */
export function errorMessage(err: unknown): string {
  return joinSentence(errorParts(err));
}

/**
 * 지문 불일치 오류면 저장한 지문과 실제 지문을 돌려준다.
 * 코드가 맞아도 detail 모양이 틀리거나 없으면 null이다(화면은 message만 보인다).
 */
export function fingerprintMismatch(err: unknown): FingerprintMismatchDetail | null {
  if (errorCode(err) !== "fingerprintMismatch") return null;
  const detail = errorDetail(err);
  if (!isObject(detail)) return null;
  const { stored, actual } = detail;
  if (!isFingerprintView(stored) || !isFingerprintView(actual)) return null;
  return { stored, actual };
}

/**
 * 프로토콜 버전 불일치 오류면 앱·서버 버전과 프로토콜 정보를 돌려준다.
 * 코드가 맞아도 detail 모양이 틀리거나 없으면 null이다(옛 서버 문구로 처리한다).
 */
export function protocolMismatch(err: unknown): ProtocolMismatchDetail | null {
  if (errorCode(err) !== "protocolMismatch") return null;
  const d = errorDetail(err);
  if (!isObject(d)) return null;
  if (typeof d.appVersion !== "string" || typeof d.appProtocol !== "number" || !Number.isFinite(d.appProtocol)) {
    return null;
  }
  let serverVersion: string | null = null;
  if (d.serverVersion !== undefined && d.serverVersion !== null) {
    if (typeof d.serverVersion !== "string") return null;
    serverVersion = d.serverVersion.trim() || null;
  }
  let serverProtocol: number | null = null;
  if (d.serverProtocol !== undefined && d.serverProtocol !== null) {
    if (typeof d.serverProtocol !== "number" || !Number.isFinite(d.serverProtocol)) return null;
    serverProtocol = d.serverProtocol;
  }
  return {
    appVersion: d.appVersion,
    appProtocol: d.appProtocol,
    serverVersion,
    serverProtocol,
  };
}

export interface VersionMismatchCopy {
  /** 짧은 평서문 오류 */
  message: string;
  /** 아래에 붙이는 조언(`Tip`) */
  tip: string;
  /** 어느 쪽을 업데이트해야 하는지. 서버 프로토콜이 더 크면 앱, 아니면 서버(옛 서버 포함). */
  side: "app" | "server";
}

/** 서버·앱 버전 불일치 문구와 Tip. `detail`이 없거나 서버 버전을 모르면 옛 서버로 본다. */
export function versionMismatchCopy(detail: ProtocolMismatchDetail | null): VersionMismatchCopy {
  const serverVersion = detail?.serverVersion?.trim() || null;
  const message =
    serverVersion && detail?.appVersion
      ? t("errors.versionMismatch", { server: serverVersion, app: detail.appVersion })
      : t("errors.versionMismatchUnknown");
  const side =
    detail !== null && detail.serverProtocol !== null && detail.serverProtocol > detail.appProtocol
      ? "app"
      : "server";
  const tip = side === "app" ? t("errors.updateAppTip") : t("errors.updateServerTip");
  return { message, tip, side };
}

/** Windows 소켓 오류 번호(백엔드가 `detail.os`로 넘긴다)별 접속 실패 이유(문구 키). */
const SOCKET_REASONS: Record<number, MessageKey> = {
  10061: "errors.socketRefused",
  10060: "errors.socketTimeout",
  10065: "errors.socketUnreachable",
  10051: "errors.socketUnreachable",
};

/**
 * 접속 실패를 탭·서버 화면용으로 줄인다.
 * - `short`: 한 줄. 주소에 접속하지 못한 오류(`connectFailed`)는 OS 오류 번호로 "접속하지 못했습니다(연결 거부)"처럼,
 *   번호를 모르면 OS가 만든 이유만. 시간 초과(`connectTimeout`)는 "접속하지 못했습니다(시간 초과)". 그 밖은 전체 문장.
 * - `full`: 툴팁에 두는 전체 문장.
 */
export function connectFailure(err: unknown): { short: string; full: string } {
  const full = errorMessage(err);
  const detail = errorDetail(err);
  switch (errorCode(err)) {
    case "connectTimeout":
      return { short: t("errors.connectFailedWith", { reason: t("errors.socketTimeout") }), full };
    case "connectFailed": {
      const os = isObject(detail) && typeof detail.os === "number" ? SOCKET_REASONS[detail.os] : undefined;
      if (os) return { short: t("errors.connectFailedWith", { reason: t(os) }), full };
      const reason = isObject(detail) && typeof detail.error === "string" ? detail.error.trim() : "";
      return { short: reason || t("errors.connectFailed"), full };
    }
    default:
      return { short: full, full };
  }
}

/**
 * 끊김 이유를 따로 보일 필요가 있는가: 기본 이유(`connectionLost`, "서버와 연결이 끊어졌습니다")거나
 * 비어 있으면 null, 아니면 그 문장.
 */
export function closedReasonDetail(reason: unknown): string | null {
  if (errorCode(reason) === "connectionLost") return null;
  const text = errorMessage(reason).trim();
  return text === "" ? null : text;
}
