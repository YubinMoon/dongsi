# 제보 중계 (Cloudflare Worker)

앱의 "문제 알리기"가 보내는 제보를 전용 Discord 서버의 채널(웹후크)로 넘기는 작은 Worker다. 앱에는 웹후크 주소를 넣지 않고 이 Worker의 주소만 넣는다(앱 배포물이 공개라 앱 안의 비밀은 지킬 수 없다). 웹후크 주소는 Worker의 비밀 값 `DISCORD_WEBHOOK_URL`로만 둔다. **저장소·로그·시험에 실제 웹후크 주소를 쓰지 않는다.**

앱 쪽은 `apps/desktop/src-tauri/src/report.rs`(진단 묶음·가리기·보내기)다.

## API

`POST /v1/report` 하나만 받는다(`Content-Type: application/json`, 512KB까지).

```json
{
  "schema": 1,
  "app": { "version": "0.2.0", "protocol": 6 },
  "situation": "watchError",
  "summary": { "os": "…", "gpu": "…", "encoder": "h264_nvenc", "errorCode": "…", "errorMessage": "…" },
  "description": "사용자가 쓴 설명(1000자까지, 비어도 됨)",
  "diagnostics": "앱이 가린 진단 텍스트 전체"
}
```

- `situation`: `watchError` · `watching` · `broadcastStart` · `broadcasting` · `server` · `settings`
- `summary` 칸은 모두 선택(상한: os 200, gpu 500, encoder 200, errorCode 100, errorMessage 2000자)
- 앱 버전은 `a.b.c` 또는 `a.b.c-xxx`

| 응답 | 뜻 |
|---|---|
| `200 {"id":"K7Q2XM"}` | Discord에 올렸다. `id`는 제보 번호(Crockford base32 6자) |
| `404 notFound` · `405 method` | 다른 경로·메서드 |
| `413 tooLarge` | 본문이 512KB를 넘는다 |
| `400 badRequest` · `400 badVersion` | JSON·필수 칸·길이, 앱 버전 형식이 틀렸다 |
| `429 rateLimited` | 횟수 제한(`Retry-After: 60`) |
| `503 unavailable` | 비밀 값 `DISCORD_WEBHOOK_URL`이 없다 |
| `502 upstream` | Discord에 올리지 못했다 |

오류 본문은 `{"error":"<코드>"}`다.

## 하는 일

- **횟수 제한**: Workers Rate Limiting 바인딩 두 개(`wrangler.jsonc`). IP(`CF-Connecting-IP`)마다 1분 3번, 전체 1분 20번. 위치별 근사치다. 바인딩이 없으면 제한 없이 돈다(이 기능을 못 쓰는 계정이면 `ratelimits`를 지운다).
- **Discord**: `?wait=true`, multipart(`payload_json` + `files[0]` = `report-<번호>.txt`). 요약은 embed 하나(앱 버전·상황·Windows·인코더·GPU·오류 코드·오류, 설명 앞부분), 첨부 파일은 머리(제보 번호·받은 시각 UTC·앱 버전·상황) + 사용자 설명 전체 + 앱이 보낸 진단 그대로라 이 파일 하나만 넘기면 된다. `allowed_mentions: { parse: [] }`로 멘션을 막고 사용자 글은 마크다운을 풀어 쓴다. embed는 Discord 한도(합 6000자) 안으로 자른다.
- **다시 보내기**: 429는 `retry_after`가 5초 안이면 기다렸다 한 번, 5xx·네트워크 오류는 1초 뒤 한 번. 401·404(웹후크가 지워짐)는 다시 보내지 않는다.
- 로그(`console.log`)에는 상태 코드와 제보 번호만 남긴다. 웹후크 주소·본문은 남기지 않는다.

## 시험

```sh
npm ci
npm test          # vitest(Node): 검사·전달·다시 보내기·횟수 제한. 웹후크는 가짜 fetch
npm run check     # tsc --noEmit
```

로컬로 띄우려면 이 폴더에 `.dev.vars`(git 제외)를 만들고 **가짜** 웹후크 주소(예: 127.0.0.1에 띄운 시험용 서버)를 넣은 뒤 `npm run dev`(`http://127.0.0.1:8787/v1/report`). 앱은 `DONGSI_REPORT_ENDPOINT=http://127.0.0.1:8787/v1/report`로 이 주소에 보낸다(개발 빌드만 http 허용).

```
DISCORD_WEBHOOK_URL="http://127.0.0.1:8790/webhook"
```

(`.dev.vars` 대신 `npx wrangler dev --var DISCORD_WEBHOOK_URL:http://127.0.0.1:8790/webhook`도 된다.) 앱 쪽에서 끝까지 보내 보려면 저장소 루트에서(창 없음):

```sh
DONGSI_REPORT_E2E=http://127.0.0.1:8787/v1/report cargo test -p dongsi-desktop --lib report::tests::live_relay -- --ignored --nocapture
```

진입점 `src/index.ts`에는 `default` export만 둔다. Workers 런타임은 main 모듈의 이름 있는 export를 모두 진입점으로 읽어 함수가 아닌 값(상수 등)이 있으면 시작하지 못한다(`wrangler deploy --dry-run`은 이것을 잡지 못한다). 로직은 `src/handler.ts`에 둔다.

## 배포 (사용자가 직접)

1. 이 폴더에서 `npm ci`, `npx wrangler login`(Cloudflare 계정 로그인).
2. `npx wrangler deploy` → `https://dongsi-report.<계정 하위 도메인>.workers.dev`가 생긴다. 비밀 값을 넣기 전에는 제보가 `503 unavailable`로 거절된다. 계정에 workers.dev 하위 도메인이 없으면 wrangler가 비대화형 실행에서 묻지 않고 하나를 등록하니(계정 전체에 걸리는 이름), 이름을 정하고 싶으면 먼저 대시보드 Workers → 하위 도메인에서 등록한다. 새 하위 도메인의 인증서는 몇 분 뒤에 붙는다(그 전에는 TLS 핸드셰이크 실패).
3. 비밀 값은 대시보드에서 직접 넣는다: Workers & Pages → `dongsi-report` → Settings → Variables and Secrets → Add → 종류 **Secret**, 이름 `DISCORD_WEBHOOK_URL`, 값은 Discord 채널 설정에서 만든 웹후크 주소 → Deploy. (CLI로는 `npx wrangler secret put DISCORD_WEBHOOK_URL`. 값은 터미널 기록·파일에 남기지 않는다.)
4. 앱의 `REPORT_ENDPOINT`(`apps/desktop/src-tauri/src/report.rs`)에 `<주소>/v1/report`를 넣고 앱을 릴리스한다.

지금 배포: `https://dongsi-report.dongsi-report-relay.workers.dev`(앱 `REPORT_ENDPOINT`에 넣음). 개발 빌드도 이 주소로 보내므로 시험은 `DONGSI_REPORT_ENDPOINT`로 로컬 중계에 보낸다.

웹후크를 바꾸면 3번만 다시 한다. 웹후크가 새어 나갔으면 Discord 채널 설정에서 웹후크를 지우고 새로 만든다.

## 라이선스

MIT(저장소와 같음). 런타임 의존성은 없고 `devDependencies`(wrangler·typescript·vitest·@cloudflare/workers-types, MIT 또는 Apache-2.0)만 쓴다. wrangler가 끌어오는 선택 의존성에 LGPL-3.0(`@img/sharp-libvips-*`)이 있지만 개발 도구일 뿐 Worker 묶음에 들어가지 않는다. 이 Worker는 앱 배포물에 들어가지 않으므로 `THIRD_PARTY_NOTICES.md` 대상이 아니다(생성기는 `Cargo.lock`과 `apps/desktop/package-lock.json`만 본다).
