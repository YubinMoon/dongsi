import { describe, expect, it } from "vitest";
import {
  AUDIO_STALL_MS,
  classifyStartError,
  FLOW_INITIAL,
  FREEZE_AFTER_MS,
  FREEZE_BADGE_MS,
  healthOf,
  LOST_AFTER_MS,
  LossWindow,
  observeFlow,
  reconnectStep,
  retryDelayMs,
  showSpinner,
  sparklinePoints,
  unmuteVolume,
  type FlowState,
} from "./watch";

const err = (code: string | null) => (code === null ? { message: "x" } : { message: "x", code });

describe("시작 오류 나누기", () => {
  it("비밀번호", () => {
    expect(classifyStartError(err("passwordRequired"))).toEqual({ kind: "password", reason: "required" });
    expect(classifyStartError(err("wrongPassword"))).toEqual({ kind: "password", reason: "wrong" });
    expect(classifyStartError(err("passwordChanged"))).toEqual({ kind: "password", reason: "changed" });
  });

  it("방송이 없으면 끝남", () => {
    expect(classifyStartError(err("notFound")).kind).toBe("ended");
    expect(classifyStartError(err("broadcasterNotFound")).kind).toBe("ended");
  });

  it("망·서버 일시 문제는 다시 연결", () => {
    for (const code of ["connectFailed", "connectTimeout", "connectionLost", "noResponse", "serverClosed", "serverFull", null]) {
      expect(classifyStartError(err(code)).kind, String(code)).toBe("retry");
    }
    expect(classifyStartError(new Error("boom")).kind).toBe("retry");
  });

  it("그 밖(버전·지문·권한)은 오류 화면", () => {
    for (const code of ["protocolMismatch", "fingerprintMismatch", "notAllowed", "badRequest"]) {
      expect(classifyStartError(err(code)).kind, code).toBe("fatal");
    }
  });
});

describe("다시 연결", () => {
  it("1, 2, 3초 뒤 5초 간격", () => {
    expect([0, 1, 2, 3, 4, 10].map(retryDelayMs)).toEqual([1000, 2000, 3000, 5000, 5000, 5000]);
  });

  it("1분 안이면 다시, 다음 시도가 1분을 넘으면 끊김", () => {
    expect(reconnectStep({ startedAt: 0, now: 10_000, failures: 1 })).toEqual({ action: "retry", delayMs: 2000 });
    expect(reconnectStep({ startedAt: 0, now: LOST_AFTER_MS - 6000, failures: 5 })).toEqual({ action: "retry", delayMs: 5000 });
    expect(reconnectStep({ startedAt: 0, now: LOST_AFTER_MS - 4000, failures: 5 })).toEqual({ action: "lost" });
    expect(reconnectStep({ startedAt: 0, now: LOST_AFTER_MS + 1, failures: 0 })).toEqual({ action: "lost" });
  });
});

describe("흐름 감시", () => {
  const step = (state: FlowState, now: number, frames: number, kbps: number | null, audio: number, hasAudio = true) =>
    observeFlow(state, { framesDecoded: frames, videoKbps: kbps, audioPackets: audio, hasAudio, now });

  it("프레임이 늘면 멈춤이 아니다", () => {
    let r = step(FLOW_INITIAL, 0, 10, 5000, 50);
    r = step(r.state, 1000, 70, 5000, 100);
    expect(r.frozen).toBe(false);
    expect(r.requestKeyframe).toBe(false);
  });

  it("화면이 그대로라 패킷도 프레임도 없으면 멈춤이 아니다", () => {
    let r = step(FLOW_INITIAL, 0, 10, 5000, 50);
    r = step(r.state, 1000, 10, 0, 100);
    r = step(r.state, 5000, 10, 0, 300);
    expect(r.frozen).toBe(false);
  });

  it("패킷은 오는데 프레임이 1초 넘게 늘지 않으면 멈춤 + 키프레임 요청(1초에 한 번)", () => {
    let r = step(FLOW_INITIAL, 0, 10, 5000, 50);
    r = step(r.state, 500, 10, 5000, 75);
    expect(r.frozen).toBe(false);
    r = step(r.state, FREEZE_AFTER_MS, 10, 5000, 100);
    expect(r.frozen).toBe(true);
    expect(r.requestKeyframe).toBe(true);
    expect(r.state.lastFreezeAt).toBe(FREEZE_AFTER_MS);
    r = step(r.state, FREEZE_AFTER_MS + 500, 10, 5000, 125);
    expect(r.requestKeyframe).toBe(false);
    r = step(r.state, FREEZE_AFTER_MS + 1000, 10, 5000, 150);
    expect(r.requestKeyframe).toBe(true);
    r = step(r.state, FREEZE_AFTER_MS + 2000, 12, 5000, 175);
    expect(r.frozen).toBe(false);
  });

  it("오디오가 있는 방송에서 오디오 패킷이 1.5초 끊기면 망 멈춤", () => {
    let r = step(FLOW_INITIAL, 0, 10, 5000, 50);
    r = step(r.state, 1000, 70, 0, 50);
    expect(r.audioStalled).toBe(false);
    r = step(r.state, AUDIO_STALL_MS, 70, 0, 50);
    expect(r.audioStalled).toBe(true);
    r = step(r.state, AUDIO_STALL_MS + 1000, 80, 100, 60);
    expect(r.audioStalled).toBe(false);
  });

  it("오디오가 없는 방송은 오디오로 판단하지 않는다", () => {
    let r = step(FLOW_INITIAL, 0, 10, 5000, 0, false);
    r = step(r.state, 5000, 10, 0, 0, false);
    expect(r.audioStalled).toBe(false);
  });

  it("카운터가 줄면(새 PeerConnection) 기준을 새로 잡는다", () => {
    let r = step(FLOW_INITIAL, 0, 500, 5000, 500);
    r = step(r.state, 1000, 3, 5000, 2);
    expect(r.state.lastFramesDecoded).toBe(3);
    expect(r.state.lastAudioPackets).toBe(2);
    expect(r.frozen).toBe(false);
  });
});

describe("스피너", () => {
  const base = { reconnecting: false, iceDisconnected: false, frozen: false, audioStalled: false, capturePaused: false };
  it("다시 연결·ICE 끊김은 언제나", () => {
    expect(showSpinner({ ...base, reconnecting: true, capturePaused: true })).toBe(true);
    expect(showSpinner({ ...base, iceDisconnected: true })).toBe(true);
  });
  it("멈춤·오디오 끊김은 캡처 멈춤(16)이 아닐 때만", () => {
    expect(showSpinner({ ...base, frozen: true })).toBe(true);
    expect(showSpinner({ ...base, audioStalled: true })).toBe(true);
    expect(showSpinner({ ...base, frozen: true, capturePaused: true })).toBe(false);
    expect(showSpinner(base)).toBe(false);
  });
});

describe("손실·상태 배지", () => {
  it("최근 10초의 증가량으로 잰다", () => {
    const w = new LossWindow();
    expect(w.value()).toBeNull();
    w.push(0, 0, 0);
    w.push(1000, 2, 98);
    expect(w.value()).toEqual({ pct: 2, lost: 2 });
    w.push(11_500, 2, 1098);
    w.push(12_000, 2, 1198);
    expect(w.value()?.lost).toBe(0);
  });

  it("값이 없으면 넣지 않고, 카운터가 줄면 다시 잰다", () => {
    const w = new LossWindow();
    w.push(0, null, 10);
    expect(w.value()).toBeNull();
    w.push(0, 50, 1000);
    w.push(1000, 1, 10);
    expect(w.value()).toBeNull();
  });

  it("멈춤 > 손실 > 정상", () => {
    expect(healthOf({ now: 0, lastFreezeAt: null, spinner: false, loss: null })).toEqual({ tone: "ok", key: "healthOk" });
    expect(healthOf({ now: 5000, lastFreezeAt: 0, spinner: false, loss: { pct: 5, lost: 9 } }).key).toBe("healthFreeze");
    expect(healthOf({ now: FREEZE_BADGE_MS, lastFreezeAt: 0, spinner: false, loss: { pct: 5, lost: 9 } }).key).toBe("healthLoss");
    expect(healthOf({ now: 0, lastFreezeAt: null, spinner: true, loss: null }).tone).toBe("warn");
    expect(healthOf({ now: 0, lastFreezeAt: null, spinner: false, loss: { pct: 1.9, lost: 1 } }).key).toBe("healthOk");
  });
});

describe("소리·꺾은선", () => {
  it("음량 0에서 소리를 켜면 50", () => {
    expect(unmuteVolume(0)).toBe(50);
    expect(unmuteVolume(80)).toBe(80);
  });

  it("꺾은선 점", () => {
    expect(sparklinePoints([5])).toBe("");
    expect(sparklinePoints([0, 10])).toBe("0.0,18.0 56.0,2.0");
  });
});
