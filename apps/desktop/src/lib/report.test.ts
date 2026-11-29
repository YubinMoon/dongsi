import { describe, expect, it } from "vitest";
import {
  charCount,
  clipDescription,
  contextLines,
  failureCopy,
  MAX_CONTEXT_LINES,
  MAX_DESCRIPTION_CHARS,
  sizeLabel,
} from "./report";
import type { ReportFailure } from "./types";

describe("report", () => {
  it("글자 수는 서로게이트 쌍을 한 글자로 센다", () => {
    expect(charCount("가나😀")).toBe(3);
    expect(charCount("")).toBe(0);
  });

  it("설명은 상한까지 자른다", () => {
    expect(clipDescription("짧다")).toBe("짧다");
    const long = "😀".repeat(MAX_DESCRIPTION_CHARS + 5);
    expect(charCount(clipDescription(long))).toBe(MAX_DESCRIPTION_CHARS);
  });

  it("크기 표시", () => {
    expect(sizeLabel(512)).toBe("512B");
    expect(sizeLabel(1536)).toBe("1.5KB");
    expect(sizeLabel(200 * 1024 + 300)).toBe("200KB");
  });

  it("상황 줄은 빈 줄을 빼고 상한까지", () => {
    expect(contextLines("a  \n\n  \r\nb\n")).toEqual(["a", "b"]);
    const many = Array.from({ length: 200 }, (_, i) => `줄 ${i}`).join("\n");
    expect(contextLines(many)).toHaveLength(MAX_CONTEXT_LINES);
  });

  it("실패 문구는 평서문, Tip은 ~해 보아요", () => {
    const reasons: ReportFailure[] = ["noEndpoint", "offline", "rateLimited", "tooLarge", "rejected", "unavailable"];
    for (const reason of reasons) {
      const copy = failureCopy(reason);
      expect(copy.message).toMatch(/니다\.$/);
      expect(copy.tip).toMatch(/보아요\.$/);
    }
    expect(reasons.filter((r) => failureCopy(r).retry)).toEqual(["offline", "rateLimited", "unavailable"]);
  });
});
