import { describe, expect, it } from "vitest";
import { addrList, looksLikeAddress, withPort } from "./addr";

describe("주소", () => {
  it("포트가 없으면 7884", () => {
    expect(withPort("example.com")).toBe("example.com:7884");
    expect(withPort("example.com:7885")).toBe("example.com:7885");
    expect(withPort("[::1]")).toBe("[::1]:7884");
    expect(withPort("[::1]:9000")).toBe("[::1]:9000");
    expect(withPort("fe80::1")).toBe("[fe80::1]:7884");
  });

  it("주소처럼 보이는가", () => {
    for (const s of ["192.168.0.4", "192.168.0.4:7884", "limeskin.kr:7885", "localhost", "[::1]:7884", "https://x.y"]) {
      expect(looksLikeAddress(s), s).toBe(true);
    }
    for (const s of ["", "dongsi1:abc", "hello world", "abc"]) expect(looksLikeAddress(s), s).toBe(false);
  });

  it("주소 목록", () => {
    expect(addrList(["a", "b"])).toBe("a, b");
  });
});
