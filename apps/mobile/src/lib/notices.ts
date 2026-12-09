/**
 * 오픈소스 고지(THIRD_PARTY_NOTICES.md)에서 모바일 앱에 들어가는 부분만 고른다.
 * 문서는 "## 1. FFmpeg …", "## 2. Pretendard …"처럼 번호 붙은 둘째 단계 제목으로 나뉜다(scripts/licenses/generate.mjs).
 * 모바일 앱에는 FFmpeg가 없으므로 그 절은 빼고, 머리말과 글꼴·화면 라이브러리·Rust 크레이트 절을 남긴다.
 */

export type NoticeSection = "intro" | "font" | "npm" | "crates" | "other";

export interface NoticePart {
  section: NoticeSection;
  text: string;
}

const NUMBERED = /^## \d+\. (.*)$/;

function classify(title: string): NoticeSection | null {
  if (/ffmpeg/i.test(title)) return null;
  if (/pretendard/i.test(title)) return "font";
  if (/npm/i.test(title)) return "npm";
  if (/rust/i.test(title)) return "crates";
  return "other";
}

export function mobileNotices(md: string): NoticePart[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const parts: NoticePart[] = [];
  let current: NoticePart | null = { section: "intro", text: "" };
  let buf: string[] = [];
  const flush = () => {
    if (current) parts.push({ ...current, text: buf.join("\n").trim() });
    buf = [];
  };
  for (const line of lines) {
    const m = NUMBERED.exec(line);
    if (m) {
      flush();
      const section = classify(m[1]);
      current = section ? { section, text: "" } : null;
    }
    if (current) buf.push(line);
  }
  flush();
  return parts.filter((p) => p.text !== "");
}
