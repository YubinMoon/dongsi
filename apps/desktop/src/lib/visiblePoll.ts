/**
 * 창이 보이는 동안만 도는 폴링.
 *
 * 창이 가려져 있으면(`document.hidden`: 최소화, 숨김) 결과를 볼 사람이 없으므로 백엔드를 부르지 않는다.
 * 다시 보이면 간격을 기다리지 않고 바로 한 번 불러 화면을 최신으로 맞춘다.
 */

/** 폴링에 쓰는 문서의 최소 모양(시험에서 가짜를 넣는다). */
export interface VisibilityDocument {
  readonly hidden: boolean;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
}

/**
 * `intervalMs`마다 `fn`을 부르되 창이 가려져 있으면 건너뛴다. 가려졌다가 다시 보이면 바로 한 번 부른다.
 * 시작할 때는 부르지 않는다(처음 한 번은 부르는 쪽이 정한다). 돌려준 함수를 부르면 멈춘다.
 */
export function pollWhileVisible(
  fn: () => void,
  intervalMs: number,
  doc: VisibilityDocument = document,
): () => void {
  const tick = () => {
    if (!doc.hidden) fn();
  };
  const timer = setInterval(tick, intervalMs);
  doc.addEventListener("visibilitychange", tick);
  return () => {
    clearInterval(timer);
    doc.removeEventListener("visibilitychange", tick);
  };
}
