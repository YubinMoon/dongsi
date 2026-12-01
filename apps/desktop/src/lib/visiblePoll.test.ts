import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pollWhileVisible, type VisibilityDocument } from "./visiblePoll";

function fakeDoc(hidden = false) {
  const listeners = new Set<() => void>();
  const doc = {
    hidden,
    addEventListener: (_type: "visibilitychange", listener: () => void) => void listeners.add(listener),
    removeEventListener: (_type: "visibilitychange", listener: () => void) => void listeners.delete(listener),
  };
  const setHidden = (next: boolean) => {
    doc.hidden = next;
    for (const listener of [...listeners]) listener();
  };
  return { doc: doc as VisibilityDocument, setHidden, listeners };
}

describe("창이 보이는 동안만 도는 폴링", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("보이는 동안 간격마다 부르고, 시작할 때는 부르지 않는다", () => {
    const { doc } = fakeDoc();
    const fn = vi.fn();
    const stop = pollWhileVisible(fn, 5000, doc);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(15_000);
    expect(fn).toHaveBeenCalledTimes(3);
    stop();
  });

  it("가려진 동안에는 부르지 않는다(홈 감지 기준 1분에 12번 → 0번)", () => {
    const { doc, setHidden } = fakeDoc();
    const fn = vi.fn();
    const stop = pollWhileVisible(fn, 5000, doc);
    setHidden(true);
    vi.advanceTimersByTime(60_000);
    expect(fn).not.toHaveBeenCalled();
    stop();
  });

  it("다시 보이면 바로 한 번 부르고 간격마다 이어 간다", () => {
    const { doc, setHidden } = fakeDoc(true);
    const fn = vi.fn();
    const stop = pollWhileVisible(fn, 5000, doc);
    vi.advanceTimersByTime(12_000);
    expect(fn).not.toHaveBeenCalled();
    setHidden(false);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(fn).toHaveBeenCalledTimes(2);
    stop();
  });

  it("멈추면 타이머와 이벤트 듣기를 모두 치운다", () => {
    const { doc, setHidden, listeners } = fakeDoc();
    const fn = vi.fn();
    const stop = pollWhileVisible(fn, 1000, doc);
    expect(listeners.size).toBe(1);
    stop();
    expect(listeners.size).toBe(0);
    setHidden(true);
    setHidden(false);
    vi.advanceTimersByTime(10_000);
    expect(fn).not.toHaveBeenCalled();
  });
});
