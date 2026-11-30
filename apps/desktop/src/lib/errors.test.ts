import { afterEach, describe, expect, it } from "vitest";
import {
  closedReasonDetail,
  connectFailure,
  errorCode,
  errorDetail,
  errorMessage,
  errorParts,
  fingerprintMismatch,
  joinSentence,
  protocolMismatch,
  versionMismatchCopy,
} from "./errors";
import { applyLanguage } from "./i18n/index.svelte";

afterEach(() => applyLanguage("ko"));

const fp = (n: string) => ({ short: n.slice(0, 4), full: n });

describe("errorMessage / errorCode / errorDetail", () => {
  it("CmdError 모양: 모르는 코드면 백엔드 글", () => {
    const err = { message: "failed", code: "x", detail: { a: 1 } };
    expect(errorMessage(err)).toBe("failed");
    expect(errorCode(err)).toBe("x");
    expect(errorDetail(err)).toEqual({ a: 1 });
    // 코드 없는 오류(OS·외부 라이브러리 글)도 그대로
    expect(errorMessage({ message: "액세스가 거부되었습니다." })).toBe("액세스가 거부되었습니다.");
  });

  it("문자열·Error·null", () => {
    expect(errorMessage("그냥 문자열")).toBe("그냥 문자열");
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage(null)).toBe("null");
    expect(errorCode("문자열")).toBeNull();
    expect(errorCode(null)).toBeNull();
    expect(errorCode({ message: "m" })).toBeNull();
    expect(errorDetail({ message: "m" })).toBeUndefined();
    expect(errorDetail(null)).toBeUndefined();
  });
});

describe("fingerprintMismatch", () => {
  const stored = fp("aaaa1111");
  const actual = fp("bbbb2222");

  it("코드와 detail이 맞으면 두 지문을 돌려준다", () => {
    const err = { message: "인증서가 다릅니다", code: "fingerprintMismatch", detail: { stored, actual } };
    expect(fingerprintMismatch(err)).toEqual({ stored, actual });
  });

  it("다른 코드면 null", () => {
    expect(fingerprintMismatch({ message: "m", code: "passwordRequired", detail: { stored, actual } })).toBeNull();
    expect(fingerprintMismatch({ message: "m" })).toBeNull();
    expect(fingerprintMismatch("fingerprintMismatch")).toBeNull();
    expect(fingerprintMismatch(null)).toBeNull();
  });

  it("코드는 맞는데 detail이 없거나 모양이 틀리면 null", () => {
    expect(fingerprintMismatch({ message: "m", code: "fingerprintMismatch" })).toBeNull();
    expect(fingerprintMismatch({ message: "m", code: "fingerprintMismatch", detail: null })).toBeNull();
    expect(fingerprintMismatch({ message: "m", code: "fingerprintMismatch", detail: "x" })).toBeNull();
    expect(fingerprintMismatch({ message: "m", code: "fingerprintMismatch", detail: { stored } })).toBeNull();
    expect(
      fingerprintMismatch({ message: "m", code: "fingerprintMismatch", detail: { stored, actual: { short: "a" } } }),
    ).toBeNull();
    expect(
      fingerprintMismatch({ message: "m", code: "fingerprintMismatch", detail: { stored: "s", actual: "a" } }),
    ).toBeNull();
  });
});

describe("protocolMismatch · versionMismatchCopy", () => {
  it("코드와 detail이 맞으면 버전·프로토콜 정보를 돌려준다", () => {
    const err = {
      message: "버전 다름",
      code: "protocolMismatch",
      detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.3.0", serverProtocol: 7 },
    };
    expect(protocolMismatch(err)).toEqual({
      appVersion: "0.2.0",
      appProtocol: 6,
      serverVersion: "0.3.0",
      serverProtocol: 7,
    });
  });

  it("옛 서버(serverVersion·serverProtocol 없음 또는 null)도 읽는다", () => {
    const err = {
      message: "버전 다름",
      code: "protocolMismatch",
      detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: null, serverProtocol: null },
    };
    expect(protocolMismatch(err)).toEqual({
      appVersion: "0.2.0",
      appProtocol: 6,
      serverVersion: null,
      serverProtocol: null,
    });
    expect(
      protocolMismatch({ message: "m", code: "protocolMismatch", detail: { appVersion: "0.2.0", appProtocol: 6 } }),
    ).toEqual({
      appVersion: "0.2.0",
      appProtocol: 6,
      serverVersion: null,
      serverProtocol: null,
    });
  });

  it("다른 코드거나 detail 모양이 틀리면 null", () => {
    expect(protocolMismatch({ message: "m", code: "other", detail: { appVersion: "0.2.0", appProtocol: 6 } })).toBeNull();
    expect(protocolMismatch({ message: "m", code: "protocolMismatch" })).toBeNull();
    expect(protocolMismatch({ message: "m", code: "protocolMismatch", detail: { appVersion: "0.2.0" } })).toBeNull();
    expect(
      protocolMismatch({
        message: "m",
        code: "protocolMismatch",
        detail: { appVersion: "0.2.0", appProtocol: 6, serverProtocol: "7" },
      }),
    ).toBeNull();
  });

  it("서버가 더 새것이면 앱 업데이트 Tip, 앱이 더 새것이거나 옛 서버면 서버 업데이트 Tip", () => {
    expect(
      versionMismatchCopy({ appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.3.0", serverProtocol: 7 }),
    ).toEqual({
      message: "서버(0.3.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.",
      tip: "앱을 업데이트해 보아요.",
      side: "app",
    });
    expect(
      versionMismatchCopy({ appVersion: "0.3.0", appProtocol: 7, serverVersion: "0.2.0", serverProtocol: 6 }),
    ).toEqual({
      message: "서버(0.2.0)와 앱(0.3.0)의 버전이 달라 연결할 수 없습니다.",
      tip: "서버를 운영하는 사람에게 서버 업데이트를 부탁해 보아요.",
      side: "server",
    });
    expect(
      versionMismatchCopy({ appVersion: "0.2.0", appProtocol: 6, serverVersion: null, serverProtocol: null }),
    ).toEqual({
      message: "서버와 앱의 버전이 달라 연결할 수 없습니다.",
      tip: "서버를 운영하는 사람에게 서버 업데이트를 부탁해 보아요.",
      side: "server",
    });
    expect(versionMismatchCopy(null)).toEqual({
      message: "서버와 앱의 버전이 달라 연결할 수 없습니다.",
      tip: "서버를 운영하는 사람에게 서버 업데이트를 부탁해 보아요.",
      side: "server",
    });
  });
});

describe("errorParts: 백엔드 코드 → 문장", () => {
  it("코드로 문장을 고르고 detail 값을 넣는다(서버가 보낸 글은 쓰지 않는다)", () => {
    expect(errorMessage({ message: "Server not found", code: "serverNotFound" })).toBe("서버를 찾을 수 없습니다");
    expect(errorMessage({ message: "Wrong password", code: "wrongPassword" })).toBe("비밀번호가 맞지 않습니다");
    expect(errorMessage({ message: "too long", code: "passwordTooLong", detail: { max: 128 } })).toBe(
      "비밀번호가 너무 깁니다(최대 128자)",
    );
  });

  it("영어를 고르면 영어 문장", () => {
    applyLanguage("en");
    expect(errorMessage({ message: "x", code: "serverNotFound" })).toBe("Server not found");
    expect(errorMessage({ message: "x", code: "connectTimeout", detail: { addr: "1.2.3.4:7884" } })).toBe(
      "Could not connect to 1.2.3.4:7884 (timed out)",
    );
  });

  it("두 문장은 제목과 설명으로 나눠 오고, 한 줄로는 잇는다", () => {
    const err = { message: "Too many attempts", code: "rateLimited" };
    expect(errorParts(err)).toEqual({
      title: "시도가 너무 많습니다.",
      detail: "잠시 뒤에 다시 시도해 주세요",
    });
    expect(errorMessage(err)).toBe("시도가 너무 많습니다. 잠시 뒤에 다시 시도해 주세요");
    expect(joinSentence({ title: "A.", detail: null })).toBe("A.");
  });

  it("감싼 오류(cause)도 문장으로 넣고, 지문은 짧은 표시로 넣는다", () => {
    const cause = { message: "x", code: "passwordTooLong", detail: { max: 128 } };
    expect(errorMessage({ message: "y", code: "inviteCreate", detail: { cause } })).toBe(
      "초대 코드를 만들지 못했습니다: 비밀번호가 너무 깁니다(최대 128자)",
    );
    const fpErr = {
      message: "m",
      code: "fingerprintMismatch",
      detail: { stored: fp("3A:9F:12:C4"), actual: fp("5C:21:00:11") },
    };
    expect(errorParts(fpErr)).toEqual({
      title: "서버 인증서 지문이 저장된 것과 다릅니다(저장 3A:9…, 받은 값 5C:2…).",
      detail: "서버를 다시 설치했다면 목록에서 삭제하고 새 초대 코드로 추가해 주세요.",
    });
  });

  it("버전 불일치는 versionMismatchCopy의 문장", () => {
    const err = {
      message: "x",
      code: "protocolMismatch",
      detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.3.0", serverProtocol: 7 },
    };
    expect(errorParts(err)).toEqual({ title: "서버(0.3.0)와 앱(0.2.0)의 버전이 달라 연결할 수 없습니다.", detail: null });
  });

  it("오류 모양이 아니면 글자로", () => {
    expect(errorParts("문자열")).toEqual({ title: "문자열", detail: null });
    expect(errorParts(null)).toEqual({ title: "null", detail: null });
  });
});

describe("closedReasonDetail", () => {
  it("기본 이유(connectionLost)면 null", () => {
    expect(closedReasonDetail({ message: "Lost connection to the server", code: "connectionLost" })).toBeNull();
  });

  it("다른 이유는 그 문장, 코드를 모르면 서버 글", () => {
    expect(closedReasonDetail({ message: "Server closed", code: "serverClosed" })).toBe("서버가 닫혔습니다.");
    expect(closedReasonDetail({ message: "Disconnected", code: "disconnected" })).toBe("연결을 끊었습니다");
    expect(closedReasonDetail({ message: "Maintenance" })).toBe("Maintenance");
  });

  it("비어 있으면 null", () => {
    expect(closedReasonDetail({ message: "" })).toBeNull();
    expect(closedReasonDetail({ message: "  " })).toBeNull();
  });
});

describe("connectFailure", () => {
  const failed = (os: number | undefined, error = "대상 컴퓨터에서 연결을 거부했으므로 연결하지 못했습니다.") => ({
    message: "Could not connect",
    code: "connectFailed",
    detail: { addr: "127.0.0.1:8471", error, ...(os === undefined ? {} : { os }) },
  });

  it("연결 거부(10061): OS 오류 번호로 고른다", () => {
    expect(connectFailure(failed(10061))).toEqual({
      short: "접속하지 못했습니다(연결 거부)",
      full: "127.0.0.1:8471에 접속하지 못했습니다: 대상 컴퓨터에서 연결을 거부했으므로 연결하지 못했습니다.",
    });
  });

  it("시간 초과(10060)와 주소에 닿을 수 없음(10065, 10051)", () => {
    expect(connectFailure(failed(10060)).short).toBe("접속하지 못했습니다(시간 초과)");
    for (const os of [10065, 10051]) expect(connectFailure(failed(os)).short).toBe("접속하지 못했습니다(주소에 닿을 수 없음)");
  });

  it("접속 시간 초과(connectTimeout)", () => {
    expect(connectFailure({ message: "x", code: "connectTimeout", detail: { addr: "100.88.12.7:7900" } })).toEqual({
      short: "접속하지 못했습니다(시간 초과)",
      full: "100.88.12.7:7900에 접속하지 못했습니다(시간 초과)",
    });
  });

  it("모르는 번호나 번호가 없으면 OS가 만든 이유만, 그것도 없으면 기본 문구", () => {
    expect(connectFailure(failed(10013, "권한이 없습니다.")).short).toBe("권한이 없습니다.");
    expect(connectFailure(failed(undefined, "알 수 없는 오류")).short).toBe("알 수 없는 오류");
    expect(connectFailure(failed(undefined, "  ")).short).toBe("접속하지 못했습니다");
  });

  it("접속 실패가 아니면 전체 문장", () => {
    expect(connectFailure({ message: "x", code: "noResponse" })).toEqual({
      short: "서버가 응답하지 않습니다",
      full: "서버가 응답하지 않습니다",
    });
    expect(
      connectFailure({ message: "x", code: "resolveFailed", detail: { host: "x", error: "알 수 없는 호스트입니다." } })
        .short,
    ).toBe("x의 주소를 찾지 못했습니다: 알 수 없는 호스트입니다.");
  });
});
