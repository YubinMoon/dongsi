# 화면 비교 하네스

Rust 앱(Tauri) 없이 프런트엔드를 브라우저에서 띄워, 정해 둔 상태(시나리오)의 화면을 **늘 같은 크기**로 찍는 도구다. 화면을 고친 뒤 모양을 확인하거나, 고치기 전에 찍은 PNG와 나란히 비교할 때 쓴다.

- Tauri IPC(`window.__TAURI_INTERNALS__`)를 가짜로 바꿔 서버 3~5개·탭 상태(연결 중·연결 실패·지문 다름·연결 끊음)·방송 3개·방송 중 같은 상태를 재현한다.
- 설치된 Microsoft Edge를 헤드리스로 쓴다(`playwright-core`, `channel: "msedge"`). 브라우저를 따로 내려받지 않는다.
- 찍은 화면을 시나리오별로 모아 보여 주는 `compare.html`을 만든다. `--design`으로 기준 PNG 폴더를 주면 나란히 비교한다.

## 쓰는 법

`apps/desktop`에서:

```sh
npm run build                                   # build/를 만든다(화면 코드를 고칠 때마다)
npm run shots -- --out <출력 폴더> [--design <기준 PNG 폴더>]
```

| 인자 | 뜻 |
|---|---|
| `--out <폴더>` | 결과 폴더. 기본 `tests/visual/out`(git 제외). |
| `--design <폴더>` | 비교할 기준 PNG 폴더(`<시나리오 이름>.png`, 예: 고치기 전에 찍은 `out`). 없으면 `compare.html`에 앱 화면만 나온다. |
| `--only a,b` | 이 이름의 시나리오만 돌린다. |
| `--lang en` | 같은 시나리오를 영어 화면으로 찍는다(기본 `ko`). 저장한 언어를 영어로 두고, 시나리오의 한국어 대상 이름은 문구 사전으로 영어를 찾는다(`lang.mjs`). 한국어에서 시작해야 하는 시나리오(`koOnly`)는 뺀다. |
| `--url <주소>` | build/를 직접 서빙하지 않고 이 주소(예: 떠 있는 vite dev 서버)를 쓴다. |
| `--headed` | 브라우저 창을 보이게 한다(디버깅). |

결과:

- `<out>/<시나리오>.png` — 시나리오의 창 크기(기본 1100×720, 기기 배율 1)로 찍은 화면. 동작이 실패해도 그 시점의 화면을 찍는다.
- `<out>/compare.html` — 시나리오마다 기준 | 앱을 나란히(기준이 없으면 앱만), 크기·성공 여부·콘솔 오류, "겹쳐 보기(차이)" 단추(두 그림을 `difference`로 겹침).
- `<out>/results.json` — 같은 내용을 기계가 읽는 형태로.
- 실행 끝에 시나리오별 성공·실패 표를 찍고, 실패가 하나라도 있으면 종료 코드 1(하네스 자체 오류는 2).

### 서빙과 포트

`--url`이 없으면 `build/`(adapter-static 결과, Tauri가 읽는 것과 같은 파일)를 작은 정적 서버로 **8150~8159 중 비어 있는 포트**에서 서빙하고 끝나면 닫는다. 1420(`tauri dev`)은 쓰지 않는다. 브라우저도 시나리오마다 새 임시 컨텍스트라 사용자 프로필을 건드리지 않는다.

### 성공·실패의 뜻

- **실패**: 동작을 못 했다(대상 요소를 5초 안에 못 찾음 — 보통 화면이 하네스 계약을 아직 안 지킨 것), 시나리오 표에 없는 명령을 앱이 불렀다, 처리 안 된 예외가 났다.
- **참고**(실패 아님): `console.error` 출력, 문서 높이가 창보다 긴 경우, 글꼴 로드 실패.
- 화면이 옛 모양이어도 하네스는 돈다. 계약 요소가 없는 시나리오만 실패하고, 그 시점의 화면은 찍힌다.

## 파일

| 파일 | 역할 |
|---|---|
| `shots.mjs` | 실행기(서버·브라우저·시나리오 실행·비교 HTML). |
| `scenarios.mjs` | 시나리오(화면 상태 하나당 하나. 이름 `b-xxx`는 예전 B 디자인 시안의 화면 이름에서 왔다). |
| `fixtures.mjs` | 고정 데이터. 예전 시안에 있던 이름·주소·숫자, Rust DTO(`src/lib/types.ts`) 모양. |
| `mock-ipc.js` | 브라우저에 `addInitScript`로 넣는 가짜 Tauri IPC. |
| `lang.mjs` | `--lang en`의 대상 이름 번역(문구 사전의 ko → en). |

## 하네스 계약(화면이 지켜야 하는 이름)

시나리오는 화면 구현 방식이 아니라 아래 이름에만 기댄다.

- 위쪽 바 서버 탭(저장한 서버를 저장 순서대로 모두, 홈에는 서버 카드가 없다): 탭 요소에 `data-server-id="<id>"`와 `data-status="<상태>"`. 상태는 `connected`·`connecting`·`offline`(자동 연결 실패, 회색 점)·`closed`(연결돼 있다가 끊김, 회색 점)·`failed`(사용자가 눌러 실패, 빨간 점)·`fingerprint`(지문 다름, 호박색 경고)·`paused`(사용자가 끊음)·`idle`(시도 전). 탭 안의 링크(누르면 서버 화면 `#/server/<id>`)의 접근 이름에 서버 이름이 든다(연결 안 됐으면 뒤에 화면 읽기용 상태가 붙는다).
- 탭 ⋯ 단추: aria-label `'<서버 이름>' 서버 메뉴`. 탭 링크를 오른쪽 클릭해도 같은 메뉴가 그 자리에 열린다. 메뉴 항목은 role `menuitem`: 연결돼 있으면 "연결 끊기", 연결하는 중이 아니면 "다시 연결", 그리고 "이름 변경"·"삭제". 서버 화면에는 ⋯ 메뉴가 없다.
- 연결 안 된 서버 화면: 방송 목록 자리에 이유와 단추 "다시 연결"(지문 다름이면 "인증서 지문이 다릅니다"와 저장·실제 지문).
- 대상 `{ card }`·`{ cardButton }`·`{ cardMenu }`는 이름이 홈 서버 카드 시절 그대로지만 위 탭을 가리킨다. `scenarios.mjs`는 `tab()`·`tabIn(서버, 상태)`·`tabLink()`·`tabMenu()`로 감싸 쓴다.
- 방송 타일: `BroadcastTile`이 만든 링크(접근 이름에 방송자 이름).
- 시청 비밀번호 입력란: label `'<이름>' 방송의 비밀번호`, 확인 단추 "확인".
- 위쪽 바 + 단추 aria-label "서버 추가".
- 방송 시작 화면 최종 단추 "방송 시작", 개발용 단추 "개발용: 테스트 패턴으로 바로 시작".
- 위쪽 바 업데이트 단추(새 버전이 있을 때만, 글자 없는 아이콘 단추): 접근 이름 "업데이트 <버전>", "업데이트 내려받는 중 <퍼센트>%", "업데이트 설치하는 중", "설치하고 다시 시작", "업데이트 실패". `scenarios.mjs`는 `topUpdateIs(이름)`으로 고른다. 내려받는 중·설치하는 중에는 단추 안의 고리 `svg.ring`이 진행률만큼 차고(`.arc`의 `stroke-dashoffset`), 설치하는 중에는 `.spin`이 붙어 돈다.
- 버전 불일치 화면(서버가 앱보다 새 버전)의 업데이트 단추: 속성 `[data-update-action]`. 글자는 새 버전을 모르면 "릴리스 페이지 열기", 알면 "업데이트 <버전>", "내려받는 중 <퍼센트>%", "업데이트 실패" 등이다.
- 처음 실행의 이름 입력 화면: 요소 `[data-name-setup]`, 입력란 label "닉네임", 확인 단추 "확인". 설정 화면의 이름 입력란 label도 "닉네임".
- 화면 언어 KO/EN 스위치(이름 입력 화면 카드 오른쪽 위, 설정 "언어" 줄): role `switch`, 접근 이름 "영어로 보기"(영어 화면에서는 "Show in English"), 영어면 `aria-checked="true"`. 누르면 `set_language`를 부른다. 영어 화면의 이름 입력은 label "Nickname", 확인 단추 "Continue".

## 시나리오 더하는 법

`scenarios.mjs`의 `createScenarios` 배열에 `s("이름", { ... })`를 더한다. `--design`을 주면 `compare.html`이 같은 이름의 기준 PNG(`<design>/<이름>.png`)와 짝지어 준다.

```js
s("b-server-empty", {
  note: "회사 테일넷 서버 화면: 방송 없음",
  viewport: { width: 1100, height: 720 },        // 창 크기(기본 1100×720)
  hash: "#/server/" + corp.id,                    // 시작 해시
  connected: [home, minsu, corp],                 // 앱을 켜기 전부터 연결돼 있던 서버(connected_servers가 돌려줌 = 탭)
  mock: { connect_server: value(...) },           // 기본 표(baseTable) 위에 덮어쓸 명령
  state: { ... },                                 // fn 항목이 쓰는 가변 상태
  steps: [ { waitFor: { text: "진행 중인 방송이 없습니다" } } ],
})
```

### mock 표(명령 이름 → 항목)

| 항목 | 만드는 함수 | 뜻 |
|---|---|---|
| 태그 없는 값 | — | 그 값으로 성공 |
| `value(v, delay?)` | | `v`로 성공(delay ms 뒤) |
| `reject(v, delay?)` | | `v`로 거절. Rust `CmdError` 모양 `{ message, code?, detail? }` |
| `pending()` | | 영원히 대기(연결하는 중 상태) |
| `fn((args, ctx, data) => 값, data?)` | | 함수. `throw`하면 거절. `ctx.state`(가변), `ctx.emit(이벤트, 페이로드)`, `ctx.calls`. **함수는 소스로 직렬화되어 브라우저에서 돌므로 바깥 변수를 쓸 수 없다** — 필요한 값은 `data`로 넘긴다. |

기본 `get_settings`는 화면 언어가 한국어(`language: "ko"`, 없으면 브라우저 언어를 따른다)이고 이름을 정한 상태(`needsDisplayName: false`)라 시나리오가 이름 입력 화면에 막히지 않는다. 이름 입력 화면 시나리오(`b-name-setup*`)는 `fx.newSettings`를 돌려주게 덮어쓰고 `set_display_name`을 더한다. 기본값은 홈의 처음 실행 안내도 끝난 상태(`firstRunDone: true`)라, 안내가 보이는 시나리오(`b-first-run*`)는 `firstRunDone: false`와 빈 `list_servers`를 준다(닫기까지 누르면 `dismiss_first_run`도).

표에 없는 명령을 앱이 부르면 콘솔 경고(`[mock] 처리하지 않은 명령`) + 거절하고, 그 시나리오는 실패로 표시된다(표에 명령을 더하라는 뜻). 기본 표(`baseTable`)에는 `get_settings`, `list_servers`, `scan_local`, `connected_servers`, `disconnect_server`, `connect_server`, `broadcast_status`, `list_capture_sources`, `capture_source_thumbnails`, `video_encoder`(`"h264_nvenc"`), `stop_watch`, `request_keyframe`, `update_status`(새 버전 없음), `check_update`(아무 일 없음)가 있고, `plugin:app|version`(0.1.0)·`watch_log`·`app_ready`·`take_discord_join`(null)은 내장이다. `add_server`·`rename_server`·`watch_broadcast` 등은 시나리오가 직접 준다.

앱은 저장한 서버 모두에 자동으로 연결한다. 그래서 기본 `connect_server`(`connectPerServer(fx.live, {})`)는 `fx.live`에 있는 서버면 성공하고 그 key를 `ctx.state.connectedNow`에 적으며, 기본 `connected_servers`는 시나리오의 `connected`와 `connectedNow`를 합쳐 돌려준다(실제 백엔드처럼). 한 서버만 실패·대기시키려면 `connectPerServer(fx.live, { [id]: { error } | { pending: true } })`를 쓴다. 기본 `disconnect_server`는 그 key를 `ctx.state.disconnected`에 적어 `connected_servers`에서 뺀다. 서버가 꺼진 것을 흉내 내려면 `{ eval: "window.__mock.state.down = [id]" }`: 그 서버는 `connect_server`가 거절하고 `connected_servers`에서 빠진다(`b-server-disconnected`).

### 동작(steps)

`{ waitFor: 대상 }`, `{ click: 대상 }`, `{ fill: 대상, value }`, `{ hover: 대상 }`, `{ press: "Enter" }`, `{ wait: ms }`, `{ emit: [이벤트, 페이로드] }`(= `window.__mockEmit`), `{ hash: "#/..." }`, `{ eval: "js 소스" }`.

대상: `{ role, name, exact? }`, `{ label }`, `{ text, exact? }`, `{ css }`, `{ card: id }`(서버 탭), `{ cardButton: id, name }`(서버 탭 링크), `{ cardMenu: 이름 }`(서버 탭 ⋯), `{ menuitem: 글자 }`, `{ tile: 방송자 이름 }`, `{ or: [대상, 대상] }`. 자세한 뜻은 `scenarios.mjs` 머리말. 오른쪽 클릭은 `{ eval }`로 `contextmenu` 이벤트를 보낸다(`rightClickTab`).

맨 앞에 `waitFor`를 두어 화면이 뜬 것을 확인하고, 끝에 찍는다. 찍기 직전에 글꼴(`document.fonts.ready`)과 두 프레임을 기다리고, CSS 애니메이션은 끈다(스피너는 처음 모양).

## 하네스가 고정하는 것

- **시각**: `Date`를 실행 시각으로 멈춘다(타이머는 그대로). 방송 시작 시각을 "지금 − N초"로 만들어 방송 시간이 항상 "30분", "1시간 30분", "1분", "12분", 위쪽 바 "12:34"로 찍힌다.
- **창 레이블**: `getCurrentWindow().label` = `main`. `isTauri` = true. `import.meta.env.DEV`는 build/에서 false라 개발용 단추는 안 보인다.
- 지문 `short`는 Rust(`Fingerprint::short`)처럼 앞 8바이트(`3A:9F:12:C4:7B:E0:55:D1`)다. 화면에서는 "3A:9F:12:C4…"처럼 줄여 보인다.
- 서연 방송자 이름은 "서연 · 엘든 링 보스전"이다(이름이 긴 경우를 보이려고 `broadcasterName`에 그대로 넣었다).

## 한계

- **실제 재생 화면은 실제 앱에서 찍는다.** 실제 WebRTC 미디어가 필요한 `b-watch`, `b-watch-popout`은 CDP 하네스(`e2e`, 테스트 패턴)에서 찍는다. 여기의 재생 중 화면 `b-watch-playing*`(막대 숨김·통계·분리 창)은 `watch_broadcast`가 이 페이지의 `RTCPeerConnection`을 흉내 내 캔버스 무늬 영상과 고정 통계를 주는 가짜다. 시청의 상태 화면(비밀번호·연결하는 중·끝남·오류)도 `watch_broadcast`를 가짜로 만들어 재현한다. 연결하는 중 상태는 `RTCPeerConnection`이 진짜(offer만 만들고 끝)다.
- Rust 쪽 동작(실제 연결·캡처·인코딩·UPnP)은 확인하지 않는다. 가짜 IPC가 DTO 모양대로 값을 줄 뿐이라, DTO가 바뀌면 `fixtures.mjs`를 `src/lib/types.ts`와 손으로 맞춰야 한다.
- 이벤트는 `window.__mockEmit`으로 시나리오가 직접 쏜 것만 온다(`broadcast-stopped`, `server-changed` 같은 주기 이벤트는 없다). 찍는 순간 `scan_local`·`broadcast_status` 같은 폴링은 항상 같은 값을 돌려준다.
- 다른 글꼴·OS의 Edge로 찍으면 글자 가장자리가 조금 달라질 수 있다. 기준 PNG와 비교할 때는 완전히 같은 픽셀이 아니라 배치·수치를 본다.
