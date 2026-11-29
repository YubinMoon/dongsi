// Discord 웹후크로 보내기: 요약은 embed, 전체 진단은 첨부 파일(report-<번호>.txt).
//
// - 멘션은 모두 막는다(allowed_mentions.parse = []). 사용자 글은 마크다운으로 읽히지 않게 풀어 쓴다(escapeMarkdown).
// - embed 한도(제목 256, 설명 4096, 칸 이름 256·값 1024, 합 6000자)를 넘지 않게 자른다.
// - ?wait=true로 보내 Discord가 메시지를 만든 것을 확인한다.
// - 429는 retry_after가 MAX_RETRY_WAIT_MS 안이면 기다렸다 한 번 더, 5xx·네트워크 오류는 1초 뒤 한 번 더 보낸다.
//   401·404(웹후크가 지워짐) 같은 다른 4xx는 다시 보내지 않는다.
// - 웹후크 주소와 본문은 로그에 남기지 않는다(상태 코드만).

import { SITUATIONS, type Report } from "./report";

export const USERNAME = "dongsi 제보";
/** 429에서 이만큼까지는 기다렸다 다시 보낸다. */
export const MAX_RETRY_WAIT_MS = 5000;
export const RETRY_DELAY_MS = 1000;
const COLOR = 0xe5383b;
/** 폭 없는 공백. @ 뒤에 두어 멘션처럼 읽히지 않게 한다. */
const ZWSP = String.fromCodePoint(0x200b);

/** embed 칸 상한. 다 채워도 합이 Discord 한도 6000자 안이다(시험으로 확인). */
export const EMBED_LIMITS = {
  title: 256,
  description: 1500,
  fieldValue: 1024,
  error: 600,
  gpu: 300,
  os: 200,
} as const;
export const EMBED_TOTAL_LIMIT = 6000;

export interface Embed {
  title: string;
  description: string;
  color: number;
  timestamp: string;
  fields: { name: string; value: string; inline?: boolean }[];
  footer: { text: string };
}

/** 코드 포인트 기준으로 자른다. 잘리면 끝에 "…". */
export function truncate(text: string, max: number): string {
  const chars = [...text];
  if (chars.length <= max) return text;
  return chars.slice(0, Math.max(0, max - 1)).join("") + "…";
}

/** Discord 마크다운으로 읽히지 않게 특수 문자 앞에 역슬래시를 붙이고, @ 뒤에 폭 없는 공백을 둔다(멘션 막기를 한 번 더). */
export function escapeMarkdown(text: string): string {
  return text.replace(/[\\*_~`|>#\[\]()<-]/g, (c) => "\\" + c).replaceAll("@", "@" + ZWSP);
}

/** embed 칸 하나(값이 비면 없음). 앱이 보낸 글(`escape`)은 마크다운을 풀어 쓴다. */
function field(name: string, value: string | undefined, max: number, inline = true, escape = true) {
  const v = value?.trim();
  return v ? [{ name, value: truncate(escape ? escapeMarkdown(v) : v, max), inline }] : [];
}

export function buildEmbed(report: Report, id: string, now: Date): Embed {
  const s = report.summary;
  const desc = report.description.trim();
  return {
    title: truncate(`제보 ${id}`, EMBED_LIMITS.title),
    description: desc ? truncate(escapeMarkdown(desc), EMBED_LIMITS.description) : "(설명 없음)",
    color: COLOR,
    timestamp: now.toISOString(),
    fields: [
      // 버전·상황은 검사를 거친 값이라 그대로 쓴다.
      ...field("앱 버전", `${report.app.version} (프로토콜 ${report.app.protocol})`, EMBED_LIMITS.fieldValue, true, false),
      ...field("상황", SITUATIONS[report.situation], EMBED_LIMITS.fieldValue, true, false),
      ...field("Windows", s.os, EMBED_LIMITS.os),
      ...field("인코더", s.encoder, EMBED_LIMITS.fieldValue),
      ...field("GPU", s.gpu, EMBED_LIMITS.gpu, false),
      ...field("오류 코드", s.errorCode, EMBED_LIMITS.fieldValue),
      ...field("오류", s.errorMessage, EMBED_LIMITS.error, false),
    ],
    footer: { text: `전체 진단: report-${id}.txt` },
  };
}

/** Discord가 세는 embed 글자 수(제목·설명·칸 이름·칸 값·바닥글). */
export function embedLength(e: Embed): number {
  const n = (t: string) => [...t].length;
  return n(e.title) + n(e.description) + n(e.footer.text) + e.fields.reduce((a, f) => a + n(f.name) + n(f.value), 0);
}

/**
 * 첨부 파일 내용: 머리(제보 번호·받은 시각·앱 버전·상황) + 사용자 설명 전체(자르지 않음) + 앱이 만든 진단 텍스트 그대로.
 * 개발자가 이 파일 하나만 넘겨도 되게 한다. 앱이 보내지 못해 저장하는 파일도 같은 머리를 쓴다(report.rs `file_text`).
 */
export function attachmentText(report: Report, id: string, now: Date): string {
  const desc = report.description.trim() || "(없음)";
  return [
    `dongsi 제보 ${id}`,
    `받은 시각: ${now.toISOString()} (UTC)`,
    `앱: ${report.app.version} (프로토콜 ${report.app.protocol}) · 상황: ${SITUATIONS[report.situation]}`,
    "",
    "=== 사용자 설명 ===",
    desc,
    "",
    report.diagnostics,
  ].join("\n");
}

/** 한 번 보낼 multipart 본문(보낼 때마다 새로 만든다: 본문은 한 번만 읽힌다). */
export function buildForm(report: Report, id: string, now: Date): FormData {
  const filename = `report-${id}.txt`;
  const payload = {
    username: USERNAME,
    allowed_mentions: { parse: [] },
    embeds: [buildEmbed(report, id, now)],
    attachments: [{ id: 0, filename }],
  };
  const form = new FormData();
  form.append("payload_json", JSON.stringify(payload));
  form.append(
    "files[0]",
    new Blob([attachmentText(report, id, now)], { type: "text/plain; charset=utf-8" }),
    filename,
  );
  return form;
}

export interface SendDeps {
  fetch: (input: string, init: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  log: (message: string) => void;
}

/** 429 응답에서 기다릴 시간(ms). 본문 retry_after(초) → Retry-After 머리(초) 순서. 모르면 null. */
export async function retryAfterMs(res: Response): Promise<number | null> {
  try {
    const body = (await res.clone().json()) as { retry_after?: unknown };
    if (typeof body.retry_after === "number" && Number.isFinite(body.retry_after) && body.retry_after >= 0) {
      return Math.ceil(body.retry_after * 1000);
    }
  } catch {
    // 본문이 JSON이 아니면 머리를 본다.
  }
  const header = res.headers.get("Retry-After");
  if (header === null) return null;
  const secs = Number(header);
  return Number.isFinite(secs) && secs >= 0 ? Math.ceil(secs * 1000) : null;
}

function waitUrl(webhook: string): string {
  const url = new URL(webhook);
  url.searchParams.set("wait", "true");
  return url.toString();
}

/** 웹후크로 보낸다. 성공하면 true. 두 번까지 보낸다. */
export async function sendToDiscord(
  webhook: string,
  report: Report,
  id: string,
  now: Date,
  deps: SendDeps,
): Promise<boolean> {
  let url: string;
  try {
    url = waitUrl(webhook);
  } catch {
    deps.log("discord: DISCORD_WEBHOOK_URL이 주소가 아닙니다");
    return false;
  }
  for (let attempt = 1; attempt <= 2; attempt++) {
    const last = attempt === 2;
    let res: Response;
    try {
      res = await deps.fetch(url, {
        method: "POST",
        body: buildForm(report, id, now),
        headers: { "User-Agent": "dongsi-report-relay (https://github.com/YubinMoon/dongsi, 1)" },
      });
    } catch {
      deps.log(`discord: 네트워크 오류 (시도 ${attempt})`);
      if (last) return false;
      await deps.sleep(RETRY_DELAY_MS);
      continue;
    }
    if (res.ok) return true;
    deps.log(`discord: HTTP ${res.status} (시도 ${attempt})`);
    if (last) return false;
    if (res.status === 429) {
      const wait = await retryAfterMs(res);
      if (wait === null || wait > MAX_RETRY_WAIT_MS) return false;
      await deps.sleep(wait);
    } else if (res.status >= 500) {
      await deps.sleep(RETRY_DELAY_MS);
    } else {
      return false;
    }
  }
  return false;
}
