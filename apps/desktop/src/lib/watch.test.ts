import { describe, expect, it } from "vitest";
import {
  backHref,
  cardFailure,
  cardFailureMessage,
  checkFrozen,
  checkStreamChange,
  classifyStartError,
  compactStatRows,
  detailedStatSections,
  devLogLine,
  effectiveMuted,
  endedDescription,
  FREEZE_AFTER_MS,
  FREEZE_INITIAL,
  freshRead,
  isPopoutHash,
  isTypingTarget,
  KEYFRAME_RETRY_MS,
  muteButtonLabel,
  passwordLabel,
  passwordSubtitle,
  shouldResume,
  showCapturePaused,
  showInfoBar,
  showLive,
  sparklineGeometry,
  statsIntervalMs,
  statusFromConnectionState,
  STATS_FAST_PHASE_MS,
  STREAM_SIG_INITIAL,
  toggleMute,
  viewersLabel,
  volumeIconName,
} from "./watch";
import type { WatchStats } from "./watchStats";
import { WatchStatsTracker } from "./watchStatsWindow";
import { viewerLatencyHint } from "./viewerLatency";

function stats(over: Partial<WatchStats> = {}): WatchStats {
  return {
    width: 1920,
    height: 1080,
    fps: 60,
    codec: "H264",
    decoder: null,
    videoKbps: 6842,
    audioKbps: 128,
    connectionRoute: "UDP · host→host",
    avOffsetMs: 12,
    videoJitterMs: 38,
    audioJitterMs: 42,
    rttMs: 3,
    framesDropped: 234,
    freezeCount: 42,
    framesDecoded: 100,
    audioPackets: 250,
    videoTargetMs: null,
    audioTargetMs: null,
    audioConcealedSamples: 0,
    videoPacketsLost: 4054,
    videoPacketsReceived: 90000,
    nackCount: 812,
    pliCount: 9,
    firCount: 0,
    retransmittedPacketsReceived: 640,
    keyFramesDecoded: 15,
    framesReceived: 3000,
    totalFreezesDurationMs: 31200,
    pauseCount: 0,
    totalPausesDurationMs: 0,
    videoPacketsDiscarded: 0,
    videoNetJitterMs: 12.5,
    decodeMsPerFrame: 3.14,
    assemblyMsPerFrame: 2,
    audioPacketsLost: 12,
    audioPacketsDiscarded: 4,
    concealmentEvents: 37,
    silentConcealedSamples: 0,
    insertedSamplesForDeceleration: 100,
    removedSamplesForAcceleration: 200,
    audioNetJitterMs: 4,
    totalSamplesReceived: 480000,
    audioCodec: "opus",
    ...over,
  };
}

describe("backHref·isPopoutHash", () => {
  it("나가기 대상은 0.1.0의 돌아가기와 같다", () => {
    expect(backHref("host")).toBe("#/broadcast");
    expect(backHref("local-abc")).toBe("#/");
    expect(backHref("srv-1")).toBe("#/server/srv-1");
  });
  it("분리 창은 해시의 popout=1로 안다", () => {
    expect(isPopoutHash("#/watch/a/b?popout=1")).toBe(true);
    expect(isPopoutHash("#/watch/a/b?x=1&popout=1")).toBe(true);
    expect(isPopoutHash("#/watch/a/b?popout=1&x=1")).toBe(true);
    expect(isPopoutHash("#/watch/a/b")).toBe(false);
    expect(isPopoutHash("#/watch/a/b?popout=10")).toBe(false);
  });
});

describe("표시 문자열", () => {
  it("viewersLabel", () => {
    expect(viewersLabel(3)).toBe("시청자 3명");
  });
  it("passwordSubtitle: 이름 · 세로 해상도 · fps", () => {
    expect(passwordSubtitle("도윤", { height: 1440, fps: 30 })).toBe("도윤 · 1440p · 30fps");
    expect(passwordSubtitle("하린", { height: 1080, fps: 60 })).toBe("하린 · 1080p · 60fps");
    expect(passwordSubtitle("하린", null)).toBe("하린");
  });
  it("endedDescription: 조사를 받침에 맞춘다", () => {
    expect(endedDescription("하린")).toBe("하린이 다시 방송을 시작하면 자동으로 다시 연결합니다.");
    expect(endedDescription("민수")).toBe("민수가 다시 방송을 시작하면 자동으로 다시 연결합니다.");
    expect(endedDescription("")).toBe("방송자가 다시 방송을 시작하면 자동으로 다시 연결합니다.");
  });
  it("passwordLabel", () => {
    expect(passwordLabel("도윤")).toBe("'도윤' 방송의 비밀번호");
  });
  it("cardFailureMessage: 접속 오류의 문장(제목·설명)", () => {
    expect(cardFailureMessage({ kind: "failed", error: { message: "연결 시간이 지났습니다" } })).toEqual({
      title: "연결 시간이 지났습니다",
      detail: null,
    });
    const refused = {
      message: "Could not connect",
      code: "connectFailed",
      detail: { addr: "127.0.0.1:8471", error: "연결을 거부했으므로 연결하지 못했습니다.", os: 10061 },
    };
    expect(cardFailureMessage({ kind: "failed", error: refused })).toEqual({
      title: "127.0.0.1:8471에 접속하지 못했습니다: 연결을 거부했으므로 연결하지 못했습니다.",
      detail: null,
    });
    // 지문이 다르면 둘째 문장이 설명으로 온다
    const fpErr = {
      message: "m",
      code: "fingerprintMismatch",
      detail: { stored: { short: "AA", full: "AA" }, actual: { short: "BB", full: "BB" } },
    };
    expect(cardFailureMessage({ kind: "fingerprint", error: fpErr, stored: null, actual: null }).detail).toBe(
      "서버를 다시 설치했다면 목록에서 삭제하고 새 초대 코드로 추가해 주세요.",
    );
    expect(cardFailureMessage({ kind: "connecting" })).toEqual({ title: "서버에 연결하지 못했습니다.", detail: null });
    expect(cardFailureMessage(undefined)).toEqual({ title: "서버에 연결하지 못했습니다.", detail: null });
  });
  it("cardFailure: 버전 불일치 카드에서 평서문과 Tip을 꺼낸다", () => {
    expect(
      cardFailure({
        kind: "version",
        error: { message: "x" },
        detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.3.0", serverProtocol: 7 },
      }),
    ).toEqual({
      message: { title: "서버(0.3.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.", detail: null },
      tip: "앱을 업데이트해 보아요.",
      appUpdate: true,
    });
    expect(
      cardFailure({
        kind: "version",
        error: { message: "x" },
        detail: { appVersion: "0.3.0", appProtocol: 7, serverVersion: "0.2.0", serverProtocol: 6 },
      }).appUpdate,
    ).toBe(false);
    expect(cardFailure({ kind: "failed", error: { message: "실패" } })).toEqual({
      message: { title: "실패", detail: null },
      tip: null,
    });
  });
});

describe("classifyStartError 오류 문장", () => {
  it("코드로 문장을 고르고 두 문장이면 제목·설명으로 나눈다", () => {
    expect(classifyStartError({ code: "rateLimited", message: "Too many attempts" }, false)).toEqual({
      status: "error",
      message: { title: "시도가 너무 많습니다.", detail: "잠시 뒤에 다시 시도해 주세요" },
      passwordError: null,
    });
  });
});

describe("classifyStartError", () => {
  it("처음 들어올 때 passwordRequired: 폼, 오류 줄 없음", () => {
    expect(classifyStartError({ code: "passwordRequired", message: "Password required" }, false)).toEqual({
      status: "password",
      message: { title: "비밀번호가 필요한 방송입니다", detail: null },
      passwordError: null,
    });
  });
  it("폼에서 보낸 뒤 passwordRequired·wrongPassword: 폼에 머물고 오류 줄", () => {
    expect(classifyStartError({ code: "passwordRequired", message: "m" }, true).passwordError).toBe(
      "비밀번호가 필요한 방송입니다",
    );
    const wrong = classifyStartError({ code: "wrongPassword", message: "Wrong password" }, true);
    expect(wrong.status).toBe("password");
    expect(wrong.passwordError).toBe("비밀번호가 맞지 않습니다");
  });
  it("기억한 비밀번호가 틀려도(처음 들어올 때) 폼 + 오류 줄", () => {
    expect(classifyStartError({ code: "wrongPassword", message: "x" }, false).status).toBe("password");
  });
  it("기억한 비밀번호가 바뀌었으면(passwordChanged) passwordRequired처럼 폼", () => {
    expect(classifyStartError({ code: "passwordChanged", message: "x" }, false)).toMatchObject({
      status: "password",
      passwordError: null,
    });
    expect(classifyStartError({ code: "passwordChanged", message: "x" }, true).passwordError).toBe(
      "비밀번호가 바뀌었습니다. 다시 입력해 주세요.",
    );
  });
  it("notFound는 끝남", () => {
    expect(classifyStartError({ code: "notFound", message: "없음" }, false)).toEqual({
      status: "ended",
      message: { title: "방송이 끝났습니다.", detail: null },
      passwordError: null,
    });
    expect(classifyStartError({ code: "notFound", message: "없음" }, true).status).toBe("ended");
  });
  it("ownBroadcast는 내 방송 안내(다시 시도 없음, D-065)", () => {
    expect(classifyStartError({ code: "ownBroadcast", message: "own" }, false).status).toBe("own");
    expect(classifyStartError({ code: "ownBroadcast", message: "own" }, true).status).toBe("own");
  });
  it("protocolMismatch는 버전 불일치 오류 문구와 Tip을 돌려준다", () => {
    expect(
      classifyStartError(
        {
          code: "protocolMismatch",
          message: "x",
          detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.1.0", serverProtocol: 5 },
        },
        false,
      ),
    ).toEqual({
      status: "error",
      message: { title: "서버(0.1.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.", detail: null },
      passwordError: null,
      tip: "서버를 운영하는 사람에게 서버 업데이트를 부탁해 보아요.",
      appUpdate: false,
    });
  });
  it("protocolMismatch: 서버가 앱보다 새 버전이면 업데이트 단추를 둔다", () => {
    expect(
      classifyStartError(
        {
          code: "protocolMismatch",
          message: "불일치",
          detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.3.0", serverProtocol: 7 },
        },
        false,
      ).appUpdate,
    ).toBe(true);
  });
  it("그 밖의 오류는 폼에서 보냈어도 오류 상태(연결하는 중에 머물지 않는다)", () => {
    expect(classifyStartError({ code: "badResponse", message: "bad" }, true)).toEqual({
      status: "error",
      message: { title: "서버 응답이 올바르지 않습니다", detail: null },
      passwordError: null,
    });
    expect(classifyStartError({ code: "other", message: "x" }, false)).toMatchObject({
      status: "error",
      message: { title: "x", detail: null },
    });
  });
});

describe("상태 전이", () => {
  it("연결 상태 → 화면 상태", () => {
    expect(statusFromConnectionState("connected")).toEqual({ status: "connected" });
    expect(statusFromConnectionState("failed")).toEqual({
      status: "error",
      message: { title: "미디어 연결에 실패했습니다.", detail: "방화벽에서 UDP가 막혀 있는지 확인해 주세요." },
    });
    expect(statusFromConnectionState("connecting")).toBeNull();
    expect(statusFromConnectionState("disconnected")).toBeNull();
    expect(statusFromConnectionState("closed")).toBeNull();
  });
  it("끝남·오류에서만 다시 접속", () => {
    expect(shouldResume("ended")).toBe(true);
    expect(shouldResume("error")).toBe(true);
    expect(shouldResume("connected")).toBe(false);
    expect(shouldResume("connecting")).toBe(false);
    expect(shouldResume("password")).toBe(false);
    expect(shouldResume("own")).toBe(false);
  });
  it("LIVE 배지·오른쪽 위 시청자 수", () => {
    expect(showLive("connected", true)).toBe(true);
    expect(showLive("connecting", true)).toBe(true);
    expect(showLive("password", true)).toBe(true);
    expect(showLive("error", true)).toBe(true);
    expect(showLive("ended", true)).toBe(false);
    expect(showLive("connected", false)).toBe(false);
    expect(showInfoBar("connected", true)).toBe(true);
    expect(showInfoBar("connecting", true)).toBe(true);
    expect(showInfoBar("error", true)).toBe(true);
    expect(showInfoBar("ended", true)).toBe(false);
    expect(showInfoBar("password", true)).toBe(false);
    expect(showInfoBar("connected", false)).toBe(false);
  });
  it("캡처 멈춤 문구: 재생 중이고 방송자가 멈춤을 알렸을 때만", () => {
    expect(showCapturePaused("connected", { capturePaused: true })).toBe(true);
    // 값이 꺼지면 바로 지운다.
    expect(showCapturePaused("connected", { capturePaused: false })).toBe(false);
    // 연결만 되면 보인다: 판정에 프레임 수가 없다(최소화 중에 들어와 첫 프레임이 없어도 `connected`가 된다).
    expect(statusFromConnectionState("connected")).toEqual({ status: "connected" });
    // 영상이 보이지 않는 상태(상태 화면이 덮는다)에서는 겹치지 않는다.
    for (const status of ["connecting", "password", "ended", "error", "own"] as const) {
      expect(showCapturePaused(status, { capturePaused: true })).toBe(false);
    }
    // 방송 정보가 없거나, 옛 서버·옛 방송자라 값이 없으면 겹치지 않는다.
    expect(showCapturePaused("connected", null)).toBe(false);
    expect(showCapturePaused("connected", undefined)).toBe(false);
    expect(showCapturePaused("connected", {} as { capturePaused: boolean })).toBe(false);
  });
  it("키 입력 가로채기 예외", () => {
    expect(isTypingTarget("INPUT", "password")).toBe(true);
    expect(isTypingTarget("input", "text")).toBe(true);
    expect(isTypingTarget("input", null)).toBe(true);
    expect(isTypingTarget("input", "range")).toBe(false);
    expect(isTypingTarget("input", "checkbox")).toBe(false);
    expect(isTypingTarget("textarea", null)).toBe(true);
    expect(isTypingTarget("button", null)).toBe(false);
    expect(isTypingTarget("div", null)).toBe(false);
  });
});

describe("freshRead(방송 정보 읽기 모으기)", () => {
  /** 부를 때마다 손으로 끝내는 읽기 */
  function manualRead() {
    const calls: ((value: string) => void)[] = [];
    const read = () => new Promise<string>((resolve) => calls.push(resolve));
    return { calls, read };
  }

  it("겹치지 않으면 부를 때마다 읽는다", async () => {
    const { calls, read } = manualRead();
    const load = freshRead(read);
    const a = load();
    calls[0]("v1");
    expect(await a).toBe("v1");
    const b = load();
    expect(calls.length).toBe(2);
    calls[1]("v2");
    expect(await b).toBe("v2");
  });

  it("읽는 중에 다시 부르면 끝난 뒤 한 번 더 읽고, 모두 새 값을 받는다(옛 값이 남지 않는다)", async () => {
    const { calls, read } = manualRead();
    const load = freshRead(read);
    const applied: string[] = [];
    const first = load().then((v) => applied.push(v));
    // 첫 읽기가 끝나기 전에 알림이 두 번 더 왔다. 읽기는 겹쳐 돌지 않는다.
    const second = load().then((v) => applied.push(v));
    const third = load().then((v) => applied.push(v));
    expect(calls.length).toBe(1);
    // 첫 읽기는 알림보다 먼저 읽은 낡은 값(capturePaused=true)으로 끝난다. 그 값은 아무에게도 가지 않는다.
    calls[0]("paused");
    await Promise.resolve();
    await Promise.resolve();
    expect(applied).toEqual([]);
    expect(calls.length).toBe(2);
    calls[1]("playing");
    await Promise.all([first, second, third]);
    expect(applied).toEqual(["playing", "playing", "playing"]);
    // 여러 번 겹쳐도 다시 읽기는 한 번이다.
    expect(calls.length).toBe(2);
  });

  it("다시 읽는 중에 또 부르면 한 번 더 읽는다", async () => {
    const { calls, read } = manualRead();
    const load = freshRead(read);
    const a = load();
    void load();
    calls[0]("v1");
    await Promise.resolve();
    await Promise.resolve();
    expect(calls.length).toBe(2);
    const c = load();
    calls[1]("v2");
    await Promise.resolve();
    await Promise.resolve();
    expect(calls.length).toBe(3);
    calls[2]("v3");
    expect(await a).toBe("v3");
    expect(await c).toBe("v3");
  });

  it("읽기가 실패하면 기다리던 쪽이 오류를 받고 다음에는 새로 읽는다", async () => {
    let n = 0;
    const load = freshRead(async () => {
      n += 1;
      if (n === 1) throw new Error("끊김");
      return n;
    });
    await expect(load()).rejects.toThrow("끊김");
    expect(await load()).toBe(2);
  });
});

describe("toggleMute", () => {
  it("켜진 상태에서 누르면 끈다", () => {
    expect(toggleMute({ muted: false, needsUnmute: false })).toEqual({
      muted: true,
      needsUnmute: false,
      unmute: false,
    });
  });
  it("꺼진 상태에서 누르면 켠다", () => {
    expect(toggleMute({ muted: true, needsUnmute: false })).toEqual({
      muted: false,
      needsUnmute: false,
      unmute: true,
    });
  });
  it("소리 막힘(needsUnmute)에서는 한 번 눌러 바로 켠다(0.1.0은 두 번 눌러야 했다)", () => {
    expect(toggleMute({ muted: false, needsUnmute: true })).toEqual({
      muted: false,
      needsUnmute: false,
      unmute: true,
    });
    expect(toggleMute({ muted: true, needsUnmute: true }).unmute).toBe(true);
  });
  it("두 번 누르면 원래대로", () => {
    let s = { muted: false, needsUnmute: false };
    const a = toggleMute(s);
    s = { muted: a.muted, needsUnmute: a.needsUnmute };
    const b = toggleMute(s);
    expect(b.muted).toBe(false);
    expect(b.unmute).toBe(true);
  });
  it("영상 요소에 적용할 음소거와 단추 모양", () => {
    expect(effectiveMuted({ muted: false, needsUnmute: false })).toBe(false);
    expect(effectiveMuted({ muted: true, needsUnmute: false })).toBe(true);
    expect(effectiveMuted({ muted: false, needsUnmute: true })).toBe(true);
    expect(volumeIconName({ muted: false, needsUnmute: false })).toBe("volume");
    expect(volumeIconName({ muted: false, needsUnmute: true })).toBe("volume-x");
    expect(muteButtonLabel({ muted: false, needsUnmute: false })).toBe("음소거 (M)");
    expect(muteButtonLabel({ muted: true, needsUnmute: false })).toBe("소리 켜기 (M)");
  });
});

describe("checkFrozen", () => {
  const connected = { connected: true, videoKbps: 5000 };
  it("멈춤 기준은 1초", () => {
    expect(FREEZE_AFTER_MS).toBe(1000);
    expect(KEYFRAME_RETRY_MS).toBe(1000);
  });
  it("프레임이 늘면 멈춤 아님", () => {
    const r = checkFrozen(FREEZE_INITIAL, { framesDecoded: 10, now: 1000, ...connected });
    expect(r.requestKeyframe).toBe(false);
    expect(r.state.lastFramesDecoded).toBe(10);
    expect(r.state.lastProgressAt).toBe(1000);
  });
  it("1초 주기 통계: 마지막 프레임 뒤 다음 주기에 첫 요청, 그 뒤 1초마다 재요청, 다시 흐르면 해제", () => {
    let r = checkFrozen(FREEZE_INITIAL, { framesDecoded: 10, now: 10_000, ...connected });
    // 11000에 프레임이 안 늘었다: 마지막 진행(10000)에서 1초 → 바로 요청
    r = checkFrozen(r.state, { framesDecoded: 10, now: 11_000, ...connected });
    expect(r.requestKeyframe).toBe(true);
    expect(r.state.lastKeyframeRequest).toBe(11_000);
    // 같은 주기 안(0.5초 뒤)에는 재요청 없음
    r = checkFrozen(r.state, { framesDecoded: 10, now: 11_500, ...connected });
    expect(r.requestKeyframe).toBe(false);
    r = checkFrozen(r.state, { framesDecoded: 10, now: 12_000, ...connected });
    expect(r.requestKeyframe).toBe(true);
    r = checkFrozen(r.state, { framesDecoded: 10, now: 13_000, ...connected });
    expect(r.requestKeyframe).toBe(true);
    // 다시 흐르면 멈춤 해제(진행 시각 갱신), 요청 없음
    r = checkFrozen(r.state, { framesDecoded: 11, now: 14_000, ...connected });
    expect(r.requestKeyframe).toBe(false);
    expect(r.state.lastProgressAt).toBe(14_000);
    r = checkFrozen(r.state, { framesDecoded: 11, now: 14_500, ...connected });
    expect(r.requestKeyframe).toBe(false);
    r = checkFrozen(r.state, { framesDecoded: 11, now: 15_000, ...connected });
    expect(r.requestKeyframe).toBe(true);
  });
  it("마지막 진행에서 잰다: 멈춘 지 오래된 뒤 처음 본 통계에서도 늦지 않다", () => {
    let r = checkFrozen(FREEZE_INITIAL, { framesDecoded: 10, now: 1000, ...connected });
    // 통계가 1초 주기인데 프레임이 1000 이후 안 늘었다. 2000에서 요청(처음 본 시각이 아니라 마지막 진행 기준)
    r = checkFrozen(r.state, { framesDecoded: 10, now: 1900, ...connected });
    expect(r.requestKeyframe).toBe(false);
    r = checkFrozen(r.state, { framesDecoded: 10, now: 2000, ...connected });
    expect(r.requestKeyframe).toBe(true);
  });
  it("0.5초 주기에서도 같은 동작", () => {
    let r = checkFrozen(FREEZE_INITIAL, { framesDecoded: 10, now: 5000, ...connected });
    const asked: number[] = [];
    for (let now = 5500; now <= 8000; now += 500) {
      r = checkFrozen(r.state, { framesDecoded: 10, now, ...connected });
      if (r.requestKeyframe) asked.push(now);
    }
    expect(asked).toEqual([6000, 7000, 8000]);
  });
  it("진행을 본 적 없으면 연결·수신 중으로 처음 본 시각부터 1초", () => {
    let r = checkFrozen(FREEZE_INITIAL, { framesDecoded: 0, now: 3000, ...connected });
    expect(r.requestKeyframe).toBe(false);
    expect(r.state.lastProgressAt).toBe(3000);
    r = checkFrozen(r.state, { framesDecoded: 0, now: 3999, ...connected });
    expect(r.requestKeyframe).toBe(false);
    r = checkFrozen(r.state, { framesDecoded: 0, now: 4000, ...connected });
    expect(r.requestKeyframe).toBe(true);
  });
  it("연결 상태(connected)가 아니거나 영상 패킷이 안 오면 요청하지 않는다", () => {
    expect(checkFrozen(FREEZE_INITIAL, { framesDecoded: 0, now: 10_000, connected: false, videoKbps: 5000 })).toEqual({
      state: FREEZE_INITIAL,
      requestKeyframe: false,
    });
    const idle = checkFrozen(FREEZE_INITIAL, { framesDecoded: 0, now: 10_000, connected: true, videoKbps: 0 });
    expect(idle.requestKeyframe).toBe(false);
    expect(idle.state.lastProgressAt).toBeNull();
    // 한참 진행이 없었어도 재생 중이 아니면 요청하지 않고 기준을 지운다(다시 재생되면 그때부터 잰다)
    let r = checkFrozen(FREEZE_INITIAL, { framesDecoded: 10, now: 1000, ...connected });
    r = checkFrozen(r.state, { framesDecoded: 10, now: 20_000, connected: false, videoKbps: 5000 });
    expect(r.requestKeyframe).toBe(false);
    expect(r.state.lastProgressAt).toBeNull();
    r = checkFrozen(r.state, { framesDecoded: 10, now: 20_500, ...connected });
    expect(r.requestKeyframe).toBe(false);
  });
});

describe("compactStatRows · detailedStatSections · sparklineGeometry", () => {
  const by = (rows: { label: string; value: string }[]) => Object.fromEntries(rows.map((r) => [r.label, r.value]));
  const flat = (sections: { rows: { label: string; value: string }[] }[]) => sections.flatMap((s) => s.rows);

  it("요약 모드: 5줄 + 비디오 비트레이트 스파크라인", () => {
    const tracker = new WatchStatsTracker();
    tracker.push({ now: 0, stats: stats({ videoKbps: 6500, videoPacketsLost: 0, videoPacketsReceived: 1000 }), bufferMs: 150 });
    const snapshot = tracker.push({
      now: 2000,
      stats: stats({ videoKbps: 6842, videoPacketsLost: 0, videoPacketsReceived: 2000 }),
      bufferMs: 150,
    });
    const rows = compactStatRows(stats(), { dev: false, streamIds: [], bufferMs: 150, snapshot });
    expect(rows.map((r) => r.label)).toEqual(["해상도", "비트레이트", "시청 쪽 지연", "버퍼", "최근 10초"]);
    expect(by(rows)).toEqual({
      해상도: "1920×1080 · 60fps",
      비트레이트: "6.84 Mbps",
      "시청 쪽 지연": "43 ms · RTT 3 ms",
      버퍼: "38/42 · 목표 150 ms",
      "최근 10초": "손실 0.0% · 멈춤 0",
    });
    expect(rows.find((r) => r.key === "bitrate")?.spark).toEqual([6.5, 6.842]);
    expect(rows.find((r) => r.key === "recentQuality")?.tone).toBe("ok");
  });

  it("상세 모드: 배포 빌드 섹션(영상·네트워크·소리)과 값", () => {
    const sections = detailedStatSections(stats({ decoder: "ExternalDecoder, HW" }), {
      dev: false,
      streamIds: [],
      bufferMs: 150,
    });
    expect(sections.map((s) => s.title)).toEqual(["영상", "네트워크 · 지연", "소리"]);
    expect(by(sections[0].rows)).toEqual({
      해상도: "1920×1080 · 60fps",
      코덱: "H264 (ExternalDecoder, HW)",
      비트레이트: "6.84 Mbps",
      프레임: "버림 234 · 멈춤 42회 31.2초",
      디코딩: "3.1 ms/프레임 · 키 15",
    });
    expect(by(sections[1].rows)).toEqual({
      RTT: "3 ms",
      "시청 쪽 지연": "43 ms",
      "A/V 차이": "+12 ms",
      "지터 버퍼": "38 / 42 ms",
      "버퍼 목표": "150 ms",
      손실: "영상 4054 · 소리 12",
      복구: "NACK 812 · 재전송 640 · PLI 9",
    });
    expect(by(sections[2].rows)).toEqual({
      비트레이트: "128 kbps",
      "소리 끊김": "은닉 37회 · 버림 4",
    });
  });

  it("시청 쪽 지연: latency 키에 구성 보조 표시와 설명을 붙인다", () => {
    const opts = { dev: false, streamIds: [] };
    const detailed = detailedStatSections(stats(), opts)[1].rows.find((r) => r.key === "latency");
    expect(detailed).toMatchObject({
      value: "43 ms",
      sub: "RTT/2 1.5 · 버퍼 38 · 디코딩 3.1",
      title: viewerLatencyHint(),
    });
    expect(detailed?.tone).toBeUndefined();
    expect(compactStatRows(stats(), opts).find((r) => r.key === "latency")?.title).toBe(viewerLatencyHint());

    const missing = stats({ decodeMsPerFrame: null });
    expect(detailedStatSections(missing, opts)[1].rows.find((r) => r.key === "latency")).toMatchObject({
      value: "– ms",
      sub: "RTT/2 1.5 · 버퍼 38 · 디코딩 –",
    });
    expect(compactStatRows(missing, opts).find((r) => r.key === "latency")?.value).toBe("– ms · RTT 3 ms");
  });

  it("audioRed: 소리 비트레이트에 · RED, 소리 끊김에서 버림을 뺀다", () => {
    const on = by(detailedStatSections(stats(), { dev: false, streamIds: [], audioRed: true })[2].rows);
    expect(on["비트레이트"]).toBe("128 kbps · RED");
    expect(on["소리 끊김"]).toBe("은닉 37회");
    const compactOn = by(compactStatRows(stats(), { dev: false, streamIds: [], audioRed: true }));
    expect(compactOn["비트레이트"]).toBe("6.84 Mbps · RED");
  });

  it("값이 없으면 –", () => {
    const sections = detailedStatSections(
      stats({
        fps: null,
        codec: null,
        videoKbps: null,
        audioKbps: null,
        avOffsetMs: null,
        rttMs: null,
        videoPacketsLost: null,
        audioPacketsLost: null,
        nackCount: null,
        retransmittedPacketsReceived: null,
        pliCount: null,
        totalFreezesDurationMs: null,
        keyFramesDecoded: null,
        decodeMsPerFrame: null,
        concealmentEvents: null,
        audioPacketsDiscarded: null,
      }),
      { dev: false, streamIds: [] },
    );
    const v = by(sections[0].rows);
    const net = by(sections[1].rows);
    const aud = by(sections[2].rows);
    expect(v["해상도"]).toBe("1920×1080 · –fps");
    expect(v["코덱"]).toBe("–");
    expect(v["비트레이트"]).toBe("– Mbps");
    expect(v["디코딩"]).toBe("– ms/프레임 · 키 –");
    expect(net["시청 쪽 지연"]).toBe("– ms");
    expect(net["A/V 차이"]).toBe("– ms");
    expect(net["RTT"]).toBe("– ms");
    expect(net["손실"]).toBe("영상 – · 소리 –");
    expect(net["복구"]).toBe("NACK – · 재전송 – · PLI –");
    expect(aud["비트레이트"]).toBe("– kbps");
    expect(aud["소리 끊김"]).toBe("은닉 –회 · 버림 –");
  });

  it("버퍼 확장은 warn 톤", () => {
    const net = detailedStatSections(stats(), {
      dev: false,
      streamIds: [],
      bufferMs: 220,
    })[1].rows;
    expect(net.find((r) => r.key === "bufferTarget")).toMatchObject({
      value: "220 ms · 확장 중",
      tone: "warn",
    });
  });

  it("개발 빌드에서만 개발용 섹션이 붙는다", () => {
    const sections = detailedStatSections(
      stats({ videoTargetMs: 20.4, audioTargetMs: null, pauseCount: 2, totalPausesDurationMs: 1500 }),
      { dev: true, streamIds: ["video:a", "audio:a"] },
    );
    expect(sections.map((s) => s.id)).toEqual(["video", "network", "audio", "dev"]);
    expect(by(sections[3].rows)).toEqual({
      "연결 경로": "UDP · host→host",
      "망 지터": "영상 12.5 / 소리 4.0 ms",
      조립: "2.0 ms/프레임",
      일시정지: "2회 1.5초",
      "소리 속도": "늘림 100 · 줄임 200",
      "수신 프레임": "3000",
      "오디오 코덱": "opus",
      "목표 지연": "20 / – ms",
      스트림: "video:a audio:a",
    });
    expect(flat(sections).length).toBeGreaterThan(15);
  });

  it("sparklineGeometry: 유효 점 2개 미만이면 null, 2개 이상이면 SVG 좌표 반환", () => {
    expect(sparklineGeometry([], 56, 16)).toBeNull();
    expect(sparklineGeometry([null, 5], 56, 16)).toBeNull();
    const g = sparklineGeometry([5, 6, 5.5, 7], 56, 16);
    expect(g).not.toBeNull();
    expect(g!.line.split(" ")).toHaveLength(4);
    expect(g!.area).toContain(g!.line);
  });
});

describe("통계 고리 간격(D-106)", () => {
  it("처음 15초는 0.5초, 그 뒤 1초", () => {
    expect(STATS_FAST_PHASE_MS).toBe(15_000);
    expect(statsIntervalMs(0)).toBe(500);
    expect(statsIntervalMs(14_999)).toBe(500);
    expect(statsIntervalMs(15_000)).toBe(1000);
    expect(statsIntervalMs(120_000)).toBe(1000);
  });
});

describe("checkStreamChange(D-106)", () => {
  const at = (width: number, height: number, framesDecoded: number) => ({ width, height, framesDecoded });
  it("해상도를 처음 보면 기준만 잡는다(바뀜 아님). 해상도를 모르는 통계는 판정하지 않는다", () => {
    let r = checkStreamChange(STREAM_SIG_INITIAL, at(0, 0, 0));
    expect(r).toEqual({ changed: false, state: { size: null, framesDecoded: 0 } });
    r = checkStreamChange(r.state, at(1920, 1080, 30));
    expect(r).toEqual({ changed: false, state: { size: "1920x1080", framesDecoded: 30 } });
    r = checkStreamChange(r.state, at(1920, 1080, 60));
    expect(r.changed).toBe(false);
  });
  it("해상도가 바뀌면 바뀜", () => {
    const base = checkStreamChange(STREAM_SIG_INITIAL, at(2560, 1440, 100)).state;
    const r = checkStreamChange(base, at(1920, 1080, 130));
    expect(r).toEqual({ changed: true, state: { size: "1920x1080", framesDecoded: 130 } });
    expect(checkStreamChange(r.state, at(1920, 1080, 160)).changed).toBe(false);
  });
  it("같은 해상도에서 framesDecoded가 줄면 바뀜(디코더를 새로 만듦)", () => {
    const base = checkStreamChange(STREAM_SIG_INITIAL, at(1920, 1080, 500)).state;
    expect(checkStreamChange(base, at(1920, 1080, 500)).changed).toBe(false);
    expect(checkStreamChange(base, at(1920, 1080, 3)).changed).toBe(true);
  });
  it("해상도를 모르는 통계(width 0)는 해상도 기준을 두고 프레임 수만 새로 적는다", () => {
    const base = checkStreamChange(STREAM_SIG_INITIAL, at(1920, 1080, 500)).state;
    const blank = checkStreamChange(base, at(0, 0, 2));
    expect(blank).toEqual({ changed: false, state: { size: "1920x1080", framesDecoded: 2 } });
    // 줄어든 값이 이미 기준이 됐으니 다음 통계는 바뀜이 아니다
    expect(checkStreamChange(blank.state, at(1920, 1080, 10)).changed).toBe(false);
  });
});

describe("devLogLine", () => {
  it("앱 로그 한 줄", () => {
    const line = devLogLine(stats({ videoTargetMs: 20, audioTargetMs: 30 }), false);
    expect(line).toBe(
      "watch 1920x1080 fps=60 kbps=6842+128 viewer_latency=43 av=12 jb=38/42 target=20/30 lost=4066 dropped=234 freeze=42 codec=H264 hidden=false lost_va=4054/12 nack=812 rtx=640 pli=9 key=15 dec=3.1",
    );
    expect(devLogLine(stats({ fps: null, avOffsetMs: null, rttMs: null }), true)).toContain("fps=- kbps=6842+128 viewer_latency=- av=- ");
  });
  it("시청 버퍼를 주면 hidden 뒤에 buf=", () => {
    expect(devLogLine(stats(), false, 115)).toContain(" hidden=false buf=115 lost_va=4054/12 ");
    expect(devLogLine(stats(), false, 115).includes(" red=")).toBe(false);
    expect(devLogLine(stats(), false, 115, true).endsWith(" red=1")).toBe(true);
    expect(devLogLine(stats(), false, undefined, false).endsWith(" red=0")).toBe(true);
  });
  it("값이 없는 진단 필드는 -", () => {
    const line = devLogLine(
      stats({ videoPacketsLost: null, nackCount: null, retransmittedPacketsReceived: null, pliCount: null, keyFramesDecoded: null, decodeMsPerFrame: null }),
      false,
    );
    expect(line).toMatch(/ lost_va=-\/12 nack=- rtx=- pli=- key=- dec=-$/);
  });
});
