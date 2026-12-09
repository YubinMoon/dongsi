import { beforeEach, describe, expect, it } from "vitest";
import { errorCode, errorMessage, fingerprintMismatch, protocolMismatch, versionMismatchCopy } from "./errors";
import { applyLanguage } from "./i18n/index.svelte";

beforeEach(() => applyLanguage("ko"));

const fp = (short: string) => ({ id: "x", full: short + ":00", short });

describe("백엔드 오류", () => {
  it("코드가 있으면 사전 문구, 없으면 백엔드 글", () => {
    expect(errorCode({ message: "m", code: "wrongPassword" })).toBe("wrongPassword");
    expect(errorCode({ message: "m" })).toBeNull();
    expect(errorMessage({ message: "m", code: "wrongPassword" })).not.toBe("m");
    expect(errorMessage({ message: "그대로" })).toBe("그대로");
    expect(errorMessage({ message: "모르는 코드", code: "nope" })).toBe("모르는 코드");
    expect(errorMessage(new Error("e"))).toBe("e");
  });

  it("지문 불일치", () => {
    const e = { message: "m", code: "fingerprintMismatch", detail: { stored: fp("AA"), actual: fp("BB") } };
    expect(fingerprintMismatch(e)?.actual.short).toBe("BB");
    expect(fingerprintMismatch({ message: "m", code: "fingerprintMismatch" })).toBeNull();
    expect(fingerprintMismatch({ message: "m", code: "other" })).toBeNull();
  });

  it("버전 불일치: 서버 프로토콜이 크면 앱을, 아니면 서버를 업데이트", () => {
    const e = (serverProtocol: number) => ({
      message: "m",
      code: "protocolMismatch",
      detail: { appVersion: "0.2.2", appProtocol: 5, serverVersion: "0.3.0", serverProtocol },
    });
    const newer = versionMismatchCopy(protocolMismatch(e(6)));
    const older = versionMismatchCopy(protocolMismatch(e(4)));
    expect(newer.message).toContain("0.3.0");
    expect(newer.tip).not.toBe(older.tip);
    expect(errorMessage(e(6))).toBe(newer.message);
  });
});
