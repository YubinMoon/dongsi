/**
 * 안전 영역(시스템 바·펀치홀·키보드). 안드로이드 WebView(Chrome 113 등)는 env(safe-area-inset-*)가 0이라,
 * Kotlin ScreenPlugin이 알려 준 값을 CSS 변수 --ni-*로 둔다(app.css가 env()와 큰 값을 쓴다).
 * 값이 바뀌면(회전, 시스템 바 숨김, 키보드) Kotlin이 `window.__dongsiInsets(top, right, bottom, left)`를 부른다.
 */

import { api } from "./api";
import type { Insets } from "./types";

export function applyInsets(i: Insets): void {
  const s = document.documentElement.style;
  s.setProperty("--ni-top", i.top + "px");
  s.setProperty("--ni-right", i.right + "px");
  s.setProperty("--ni-bottom", i.bottom + "px");
  s.setProperty("--ni-left", i.left + "px");
}

declare global {
  interface Window {
    __dongsiInsets?: (top: number, right: number, bottom: number, left: number) => void;
  }
}

/** 처음 값을 읽고, 바뀔 때마다 받는다. 화면 크기가 바뀌어도(회전) 한 번 더 읽는다. */
export function watchInsets(): () => void {
  window.__dongsiInsets = (top, right, bottom, left) => applyInsets({ top, right, bottom, left });
  const refresh = () => {
    api
      .insets()
      .then(applyInsets)
      .catch(() => {});
  };
  refresh();
  const onResize = () => setTimeout(refresh, 150);
  window.addEventListener("resize", onResize);
  return () => {
    window.removeEventListener("resize", onResize);
    delete window.__dongsiInsets;
  };
}
