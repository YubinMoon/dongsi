import { describe, expect, it } from "vitest";
import {
  addConnected,
  computeTabs,
  mergeBackend,
  removeKey,
  serverMenu,
  serverStatus,
  tabStatusText,
  tabTooltip,
  type ConnSnapshot,
} from "./tabs";

const snap = (o: Partial<ConnSnapshot> = {}): ConnSnapshot => ({
  connected: [],
  card: {},
  trying: {},
  paused: {},
  closedReason: {},
  ...o,
});
const fp = (short: string) => ({ short, full: short + ":FULL" });
/** 코드 없는 백엔드 오류(OS 글 등): 화면은 글 그대로 보인다. */
const plain = (message: string) => ({ message });

describe("serverStatus", () => {
  it("연결돼 있으면 다른 기록이 있어도 connected", () => {
    expect(serverStatus("a", snap({ connected: ["a"], card: { a: { kind: "offline", error: plain("x") } } }))).toEqual({
      kind: "connected",
    });
  });

  it("아무 기록이 없으면 idle, 사용자가 끊었으면 paused", () => {
    expect(serverStatus("a", snap())).toEqual({ kind: "idle" });
    expect(serverStatus("a", snap({ paused: { a: true } }))).toEqual({ kind: "paused" });
  });

  it("시도 중: 사용자가 누른 시도, 또는 실패한 적 없는 자동 연결이면 connecting", () => {
    expect(serverStatus("a", snap({ card: { a: { kind: "connecting" } }, trying: { a: true } }))).toEqual({
      kind: "connecting",
    });
    expect(serverStatus("a", snap({ trying: { a: true } }))).toEqual({ kind: "connecting" });
    // 사용자가 끊었던 서버를 다시 시도하는 중이어도 connecting
    expect(serverStatus("a", snap({ trying: { a: true }, paused: { a: true } }))).toEqual({ kind: "connecting" });
  });

  it("자동 연결 실패(offline)는 짧은 이유와 전체 문장, 다시 시도하는 동안에도 offline(깜빡이지 않게)", () => {
    const error = {
      message: "Could not connect",
      code: "connectFailed",
      detail: { addr: "100.88.12.7:7900", error: "대상 컴퓨터에서 연결을 거부했으므로 연결하지 못했습니다.", os: 10061 },
    };
    expect(serverStatus("a", snap({ card: { a: { kind: "offline", error } } }))).toEqual({
      kind: "offline",
      message: "접속하지 못했습니다(연결 거부)",
      title: "100.88.12.7:7900에 접속하지 못했습니다: 대상 컴퓨터에서 연결을 거부했으므로 연결하지 못했습니다.",
      retrying: false,
    });
    expect(serverStatus("a", snap({ card: { a: { kind: "offline", error } }, trying: { a: true } }))).toMatchObject({
      kind: "offline",
      retrying: true,
    });
  });

  it("사용자가 눌러 실패(failed)", () => {
    const error = { message: "timed out", code: "connectTimeout", detail: { addr: "10.0.0.5:7884" } };
    expect(serverStatus("a", snap({ card: { a: { kind: "failed", error } } }))).toEqual({
      kind: "failed",
      message: "접속하지 못했습니다(시간 초과)",
      title: "10.0.0.5:7884에 접속하지 못했습니다(시간 초과)",
      retrying: false,
    });
  });

  it("지문 불일치: 두 지문이 다 있으면 비교, 하나라도 없으면 message만. 둘째 문장은 hint", () => {
    const error = { message: "m", code: "fingerprintMismatch", detail: { stored: fp("A"), actual: fp("B") } };
    const both = serverStatus("a", snap({ card: { a: { kind: "fingerprint", error, stored: fp("A"), actual: fp("B") } } }));
    expect(both).toEqual({
      kind: "fingerprint",
      message:
        "서버 인증서 지문이 저장된 것과 다릅니다(저장 A…, 받은 값 B…). 서버를 다시 설치했다면 목록에서 삭제하고 새 초대 코드로 추가해 주세요.",
      hint: "서버를 다시 설치했다면 목록에서 삭제하고 새 초대 코드로 추가해 주세요.",
      compare: { stored: fp("A"), actual: fp("B") },
    });
    const noActual = serverStatus(
      "a",
      snap({ card: { a: { kind: "fingerprint", error: plain("다릅니다"), stored: fp("A"), actual: null } } }),
    );
    expect(noActual).toEqual({ kind: "fingerprint", message: "다릅니다", hint: null, compare: null });
  });

  it("끊긴 서버: 이유가 기본(connectionLost)이면 null, 뒤의 자동 재시도 실패(offline)보다 먼저", () => {
    expect(serverStatus("a", snap({ closedReason: { a: { message: "Server closed", code: "serverClosed" } } }))).toEqual({
      kind: "closed",
      reason: "서버가 닫혔습니다.",
      retrying: false,
    });
    expect(
      serverStatus("a", snap({ closedReason: { a: { message: "Lost connection", code: "connectionLost" } } })),
    ).toMatchObject({ kind: "closed", reason: null });
    expect(
      serverStatus(
        "a",
        snap({ closedReason: { a: plain("x") }, card: { a: { kind: "offline", error: plain("거부") } }, trying: { a: true } }),
      ),
    ).toMatchObject({ kind: "closed", retrying: true });
    // 사용자가 눌러 실패하면 그 실패를 보인다
    expect(
      serverStatus("a", snap({ closedReason: { a: plain("x") }, card: { a: { kind: "failed", error: plain("거부") } } })).kind,
    ).toBe("failed");
  });

  it("버전 불일치: closedReason보다 우선하고, 서버가 새것/앱이 새것에 따라 Tip이 다르다", () => {
    const newerServer = { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.3.0", serverProtocol: 7 };
    expect(
      serverStatus(
        "a",
        snap({
          closedReason: { a: { message: "Server closed", code: "serverClosed" } },
          card: { a: { kind: "version", error: plain("불일치"), detail: newerServer } },
          trying: { a: true },
        }),
      ),
    ).toEqual({
      kind: "version",
      message: "서버(0.3.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.",
      tip: "앱을 업데이트해 보아요.",
      side: "app",
      detail: newerServer,
      retrying: true,
    });
    const legacy = serverStatus(
      "a",
      snap({ card: { a: { kind: "version", error: plain("불일치"), detail: null } } }),
    );
    expect(legacy).toEqual({
      kind: "version",
      message: "서버와 앱의 버전이 달라 연결할 수 없습니다.",
      tip: "서버를 운영하는 사람에게 서버 업데이트를 부탁해 보아요.",
      side: "server",
      detail: null,
      retrying: false,
    });
  });
});

describe("computeTabs", () => {
  const servers = [
    { id: "a", name: "우리집" },
    { id: "b", name: "민수 PC" },
    { id: "c", name: "회사" },
  ];

  it("저장한 서버를 저장 순서대로 모두, 연결 안 된 서버도", () => {
    const tabs = computeTabs(servers, snap({ connected: ["c"] }), null);
    expect(tabs.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(tabs.map((t) => t.status.kind)).toEqual(["idle", "idle", "connected"]);
  });

  it("저장하지 않은 서버(감지한 방송을 보느라 연결한 서버)는 탭에 없다", () => {
    const tabs = computeTabs(servers, snap({ connected: ["local-xyz", "a"] }), null);
    expect(tabs.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });

  it("active, 툴팁, 화면 읽기용 상태", () => {
    const tabs = computeTabs(
      servers,
      snap({ connected: ["a"], card: { b: { kind: "offline", error: { message: "no response", code: "noResponse" } } } }),
      "b",
    );
    expect(tabs[0]).toMatchObject({ id: "a", name: "우리집", active: false, tooltip: null, statusText: null });
    expect(tabs[1]).toMatchObject({
      id: "b",
      active: true,
      tooltip: "서버가 응답하지 않습니다",
      statusText: "연결 안 됨",
    });
  });

  it("비어 있으면 빈 배열", () => {
    expect(computeTabs([], snap({ connected: ["a"] }), null)).toEqual([]);
  });
});

describe("tabTooltip·tabStatusText", () => {
  it("상태마다 문구", () => {
    expect(tabTooltip({ kind: "connecting" })).toBe("연결하는 중…");
    expect(tabTooltip({ kind: "closed", reason: null, retrying: false })).toBe("서버와 연결이 끊어졌습니다.");
    expect(tabTooltip({ kind: "closed", reason: "서버가 닫혔습니다.", retrying: false })).toBe(
      "서버와 연결이 끊어졌습니다: 서버가 닫혔습니다.",
    );
    expect(tabTooltip({ kind: "fingerprint", message: "x", hint: null, compare: null })).toContain("지문");
    expect(
      tabTooltip({
        kind: "version",
        message: "서버(0.3.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.",
        tip: "앱을 업데이트해 보아요.",
        side: "app",
        detail: null,
        retrying: false,
      }),
    ).toBe("서버(0.3.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.");
    expect(tabTooltip({ kind: "idle" })).toBeNull();
    expect(tabStatusText({ kind: "connected" })).toBeNull();
    expect(tabStatusText({ kind: "paused" })).toBe("연결 끊음");
    expect(
      tabStatusText({
        kind: "version",
        message: "x",
        tip: "y",
        side: "server",
        detail: null,
        retrying: false,
      }),
    ).toBe("버전 다름");
  });
});

describe("serverMenu", () => {
  const actions = (kind: Parameters<typeof serverMenu>[0]) => serverMenu(kind).map((e) => e.action);
  it("연결돼 있으면 연결 끊기, 아니면 다시 연결, 연결하는 중이면 둘 다 없음", () => {
    expect(actions({ kind: "connected" })).toEqual(["disconnect", "rename", "remove"]);
    expect(actions({ kind: "offline", message: "", title: "", retrying: false })).toEqual(["reconnect", "rename", "remove"]);
    expect(actions({ kind: "paused" })).toEqual(["reconnect", "rename", "remove"]);
    expect(actions({ kind: "fingerprint", message: "", hint: null, compare: null })).toEqual(["reconnect", "rename", "remove"]);
    expect(actions({ kind: "connecting" })).toEqual(["rename", "remove"]);
  });
  it("글자와 삭제의 위험 표시", () => {
    const entries = serverMenu({ kind: "connected" });
    expect(entries.map((e) => e.label)).toEqual(["연결 끊기", "이름 변경", "삭제"]);
    expect(entries.find((e) => e.action === "remove")?.danger).toBe(true);
  });
});

describe("연결 목록", () => {
  it("addConnected: 맨 끝에, 중복 없이, 원본을 바꾸지 않는다", () => {
    const keys = ["a"];
    expect(addConnected(keys, "b")).toEqual(["a", "b"]);
    expect(addConnected(["a", "b"], "a")).toEqual(["a", "b"]);
    expect(keys).toEqual(["a"]);
    expect(addConnected(keys, "a")).not.toBe(keys);
  });

  it("removeKey: 없는 키는 그대로", () => {
    expect(removeKey(["a", "b"], "b")).toEqual(["a"]);
    expect(removeKey(["a"], "z")).toEqual(["a"]);
  });

  it("mergeBackend: 백엔드가 기준(아는 순서 유지, 없어진 것은 빼고, 새 것은 끝에)", () => {
    expect(mergeBackend(["a"], ["a", "b", "c"])).toEqual(["a", "b", "c"]);
    expect(mergeBackend(["a", "b"], ["b", "a"])).toEqual(["a", "b"]);
    expect(mergeBackend(["a", "b"], ["a"])).toEqual(["a"]);
    expect(mergeBackend(["a", "b"], ["c"])).toEqual(["c"]);
    expect(mergeBackend([], [])).toEqual([]);
  });
});
