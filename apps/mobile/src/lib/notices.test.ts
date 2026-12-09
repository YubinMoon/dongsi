import { describe, expect, it } from "vitest";
import { mobileNotices } from "./notices";
import notices from "../../../../THIRD_PARTY_NOTICES.md?raw";

const sample = [
  "# 제3자 고지",
  "",
  "머리말",
  "",
  "## 1. FFmpeg (LGPL)",
  "ffmpeg 본문",
  "## 2. Pretendard (글꼴)",
  "글꼴 본문",
  "## 3. npm 패키지 (화면 코드에 들어가는 것)",
  "npm 본문",
  "## 4. Rust 크레이트",
  "rust 본문",
].join("\r\n");

describe("오픈소스 고지", () => {
  it("FFmpeg 절은 빼고 나머지를 절마다 나눈다", () => {
    const parts = mobileNotices(sample);
    expect(parts.map((p) => p.section)).toEqual(["intro", "font", "npm", "crates"]);
    expect(parts.map((p) => p.text).join("\n")).not.toContain("ffmpeg");
    expect(parts[1].text).toBe("## 2. Pretendard (글꼴)\n글꼴 본문");
  });

  it("저장소의 고지에 세 절이 다 있다", () => {
    const sections = mobileNotices(notices).map((p) => p.section);
    for (const s of ["font", "npm", "crates"] as const) expect(sections).toContain(s);
  });
});
