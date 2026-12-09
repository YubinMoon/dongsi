import { t } from "./i18n/index.svelte";

/**
 * 방송한 시간(타일의 "30분", "1시간 30분"). 1분이 안 되면 "방금".
 * `startedAt`은 유닉스 초, `nowMs`는 밀리초.
 */
export function formatAge(startedAt: number, nowMs: number): string {
  const minutes = Math.max(0, Math.floor((nowMs / 1000 - startedAt) / 60));
  if (minutes < 1) return t("format.justNow");
  if (minutes < 60) return t("format.minutes", { m: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? t("format.hours", { h }) : t("format.hoursMinutes", { h, m });
}

/** 방송 화질("1080p · 60fps") */
export function qualityLabel(b: { height: number; fps: number }): string {
  return t("common.quality", { height: b.height, fps: b.fps });
}

/** 비트레이트("7.00 Mbps", 1 Mbps 미만도 Mbps로: "0.31 Mbps"). 모르면 "—". */
export function formatMbps(kbps: number | null): string {
  if (kbps === null || !Number.isFinite(kbps)) return "—";
  return (kbps / 1000).toFixed(2) + " Mbps";
}

/** 지연("43 ms", 1초 이상은 "1.9 s"). 모르면 "—". */
export function formatLatency(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "—";
  return ms >= 1000 ? (ms / 1000).toFixed(1) + " s" : Math.round(ms) + " ms";
}

/** 손실률("0.0%"). 모르면 "—". */
export function formatPercent(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "—";
  return pct.toFixed(1) + "%";
}

/** 지문(`AB:CD:…`)을 바이트 칸(32개)으로 나눈다. */
export function fingerprintBytes(full: string): string[] {
  return full.split(":").filter(Boolean);
}
