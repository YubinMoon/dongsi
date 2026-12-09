/*
 * 자체 업데이트(30~35 화면)의 순수 판단: 버전 비교·건너뛰기, 실패 코드 → 다음 화면, 진행률·크기 글, 바뀐 점 줄.
 * 상태와 흐름은 update.svelte.ts, 화면은 components/UpdateSheet.svelte와 설정(routes/settings).
 */

/** 업데이트 시트가 보이는 단계. null이면 닫혀 있다. */
export type UpdateStep =
  | "prompt" // 30 새 버전 팝업
  | "allow" // 32 설치 허용 안내
  | "downloading" // 31 내려받는 중
  | "installing" // 31(100%) 뒤 33 시스템 설치 확인을 기다림
  | "failDownload" // 34 내려받기 실패
  | "failVerify" // 35 파일 검증 실패
  | "failInstall"; // 시스템이 설치를 거절함(34·35와 같은 모양)

interface ParsedVersion {
  core: number[];
  pre: string[];
}

function parseVersion(text: string): ParsedVersion | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text.trim());
  if (!m) return null;
  return { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split(".") : [] };
}

/**
 * semver 비교(플러그인의 Rust semver와 같은 순서): a가 낮으면 음수, 같으면 0, 높으면 양수. 형식이 틀리면 null.
 * 시험판(0.2.3-beta.1)은 같은 번호의 정식판보다 낮다.
 */
export function compareVersions(a: string, b: string): number | null {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) {
    if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
  }
  if (x.pre.length === 0 || y.pre.length === 0) return y.pre.length - x.pre.length;
  for (let i = 0; i < Math.min(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) - Number(q);
    if (pn !== qn) return pn ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return x.pre.length - y.pre.length;
}

/**
 * 새 버전을 팝업(30)으로 알릴까: "나중에"로 건너뛴 버전보다 새 버전일 때만(같거나 낮으면 묻지 않는다).
 * 건너뛴 버전이 없거나 읽을 수 없는 값이면 알린다.
 */
export function shouldPrompt(version: string, skipped: string | null | undefined): boolean {
  if (!skipped) return true;
  const c = compareVersions(version, skipped);
  return c === null ? version.trim() !== skipped.trim() : c > 0;
}

/**
 * 플러그인 오류 코드(guest-js의 UpdateErrorCode) 뒤에 보일 단계. null이면 시트를 닫는다.
 * - verify → 35, install → 시스템이 거절(34·35 모양), notAllowed → 32 안내
 * - cancelled(31 취소)·aborted(33 시스템 창에서 취소) → 닫기
 * - 그 밖(network·io·manifest·noUpdate·notDownloaded·config·native·unsupported, 모르는 오류) → 34
 */
export function stepAfterError(code: string | null | undefined): UpdateStep | null {
  switch (code) {
    case "verify":
      return "failVerify";
    case "install":
      return "failInstall";
    case "notAllowed":
      return "allow";
    case "cancelled":
    case "aborted":
      return null;
    default:
      return "failDownload";
  }
}

/** 마지막으로 새 버전을 확인한 뒤 이만큼 지나면 홈에서 다시 확인한다. */
export const RECHECK_MS = 6 * 60 * 60 * 1000;

/** 홈에 돌아왔을 때 다시 확인할 때가 되었나. 확인한 적이 없으면(0) 확인한다. */
export function checkDue(lastChecked: number, now: number, interval = RECHECK_MS): boolean {
  return lastChecked <= 0 || now - lastChecked >= interval || now < lastChecked;
}

/** 바이트 → MB 숫자 글(소수 한 자리, 1 MB = 1,000,000 바이트. 안드로이드 설정 화면과 같은 단위). */
export function mbNumber(bytes: number): string {
  return (Math.max(0, bytes) / 1_000_000).toFixed(1);
}

export interface ProgressView {
  /** 0~100 정수. 전체 크기를 모르면 null. */
  percent: number | null;
  done: string;
  /** 전체 MB. 모르면 null. */
  total: string | null;
}

/**
 * 내려받기 진행(31). total은 서버가 알려 준 크기, 없으면 latest.json의 size(fallback)를 쓴다.
 */
export function progressView(downloaded: number, total: number | null, fallback: number | null = null): ProgressView {
  const all = total ?? fallback;
  const percent = all && all > 0 ? Math.max(0, Math.min(100, Math.floor((downloaded / all) * 100))) : null;
  return { percent, done: mbNumber(all ? Math.min(downloaded, all) : downloaded), total: all ? mbNumber(all) : null };
}

/**
 * latest.json의 notes(바뀐 점)를 줄 목록으로. 빈 줄과 Markdown 제목(#)은 빼고 앞의 목록 표시(-, *, •, 1.)를 뗀다.
 * 너무 길면 앞의 max줄만.
 */
export function noteLines(notes: string | null | undefined, max = 6): string[] {
  if (!notes) return [];
  return notes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"))
    .map((l) => l.replace(/^(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter((l) => l !== "")
    .slice(0, max);
}
