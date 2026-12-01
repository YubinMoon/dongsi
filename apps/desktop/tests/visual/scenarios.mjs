// 화면 상태 하나당 시나리오 하나. 이름(b-xxx)은 예전 B 디자인 시안(지금은 지움)의 화면 이름에서 왔다.
//
// 시나리오 모양:
//   {
//     name, viewport: { width, height }, hash: "#/...",
//     mock:  { 명령: 항목 },     // 기본 표(baseTable) 위에 덮어쓴다. 항목 종류는 mock-ipc.js 머리말 참고.
//     state: { ... },            // fn 항목이 ctx.state로 읽고 쓰는 값
//     steps: [ ... ],            // 할 동작(아래 "동작"). 맨 앞의 waitFor가 화면이 떴는지 확인한다.
//     note:  "무엇을 찍는지",
//     koOnly: true,              // 한국어 화면에서 시작해야 해서 `--lang en`에서는 뺀다
//   }
//
// `--lang en`은 같은 시나리오를 영어 화면으로 찍는다. 아래 대상의 한국어 이름은 문구 사전으로 영어를 찾는다(lang.mjs).
//
// 대상(target) — 하네스 계약의 이름만 쓴다(화면 구현 방식에 기대지 않는다):
//   { role, name, exact? }     접근 가능한 역할 + 이름(기본은 부분 일치)
//   { label, exact? }          입력란 label
//   { text, exact? }           글자
//   { css }                    CSS 선택자
//   { card: id }               위쪽 바 서버 탭(data-server-id, D-073). 이름은 홈 서버 카드 때 그대로다(shots.mjs).
//   { cardButton: id, name }   서버 탭 안 링크(⋯ 메뉴 단추 제외, 접근 이름에 서버 이름). 누르면 서버 화면
//   { cardMenu: name }         서버 탭 ⋯ 단추(aria-label "'이름' 서버 메뉴")
//   아래의 tab()·tabIn()·tabLink()·tabMenu()가 이것들을 탭 이름으로 감싼다.
//   { menuitem: "글자" }       role=menuitem
//   { tile: "방송자 이름" }    방송 타일 링크
//   { or: [대상, 대상] }       앞의 것이 없으면 뒤의 것
//
// 동작: { waitFor: 대상 } { click: 대상 } { fill: 대상, value } { press: "Enter" } { hover: 대상 }
//       { wait: ms } { emit: [이벤트, 페이로드] } { hash: "#/..." } { eval: "js 소스" }
// (함수 항목 fn(...)은 직렬화되어 브라우저에서 실행되므로 바깥 변수를 쓸 수 없다. 필요한 값은 data로 넘긴다.)

import { buildFixtures } from "./fixtures.mjs";

export const value = (v, delay) => ({ __mock: "value", value: v, delay });
export const reject = (v, delay) => ({ __mock: "error", value: v, delay });
export const pending = () => ({ __mock: "pending" });
/** f는 (args, ctx, data) => 값. throw하면 거절. */
export const fn = (f, data) => ({ __mock: "fn", source: f.toString(), data });

/**
 * connect_server: 서버마다 다르게. `overrides`의 key는 { pending: true }(끝나지 않음) 또는 { error }(거절),
 * 나머지는 fx.live에 있으면 성공. 앱이 저장한 서버 모두에 자동으로 연결하므로(D-071) 한 서버만 실패시킬 때 쓴다.
 * `ctx.state.down`(서버 key 배열)에 든 서버는 꺼진 것으로 보고 거절한다(시나리오가 { eval }로 넣는다).
 */
/**
 * 접속 실패(error.rs `connectFailed`): 화면은 코드로 문장을 만들고 OS 오류 번호(`os`)로 짧은 이유를 고른다.
 * `error`는 OS가 만든 글(한국어 Windows면 한국어)이다.
 */
const connectRefused = (addr) => ({
  message: "Could not connect to " + addr + ": 대상 컴퓨터에서 연결을 거부했으므로 연결하지 못했습니다.",
  code: "connectFailed",
  detail: { addr, error: "대상 컴퓨터에서 연결을 거부했으므로 연결하지 못했습니다.", os: 10061 },
});

const connectPerServer = (live, overrides) =>
  fn(
    (args, ctx, d) => {
      const o = d.overrides[args.key];
      if (o && o.pending) return new Promise(() => {});
      if (o) throw o.error;
      if ((ctx.state.down || []).includes(args.key)) {
        throw connectRefused("127.0.0.1:7884");
      }
      if (!d.live[args.key]) throw { message: "Server not found", code: "serverNotFound" };
      // connected_servers가 이 연결을 알게 한다(실제 백엔드처럼).
      ctx.state.connectedNow = [...new Set([...(ctx.state.connectedNow || []), args.key])];
      ctx.state.disconnected = (ctx.state.disconnected || []).filter((k) => k !== args.key);
      return d.live[args.key];
    },
    { live, overrides },
  );

/** 거의 모든 화면이 부르는 명령의 기본 표. 시나리오가 덮어쓴다. */
function baseTable(fx, { connected }) {
  const { home, minsu, corp } = fx.servers;
  return {
    get_settings: fx.settings,
    list_servers: [home, minsu, corp],
    scan_local: fx.localServers,
    // 시나리오의 connected(앱을 켜기 전부터 연결돼 있던 서버) + 앱이 connect_server로 연결한 서버 − 끊은·꺼진 서버
    connected_servers: fn(
      (_a, ctx, ids) =>
        [...new Set([...ids, ...(ctx.state.connectedNow || [])])].filter(
          (k) => !(ctx.state.down || []).includes(k) && !(ctx.state.disconnected || []).includes(k),
        ),
      connected.map((s) => s.id),
    ),
    // 끊은 서버는 connected_servers에서 뺀다(실제 백엔드처럼). 다시 연결하면 connect_server가 되살린다.
    disconnect_server: fn((args, ctx) => {
      ctx.state.connectedNow = (ctx.state.connectedNow || []).filter((k) => k !== args.key);
      ctx.state.disconnected = [...(ctx.state.disconnected || []), args.key];
      return null;
    }),
    connect_server: connectPerServer(fx.live, {}),
    broadcast_status: null,
    broadcast_preview: null,
    list_capture_sources: fx.sources,
    capture_source_thumbnails: fx.thumbnails,
    // 방송 타일 썸네일(D-076). 그림이 없는 방송은 null(자리 표시).
    broadcast_thumbnail: fn((args, _ctx, pics) => pics[args.key + "/" + args.broadcasterId] ?? null, fx.broadcastThumbnails),
    // 하드웨어 H.264 인코더(D-103). null이면 방송 시작을 막는다(b-broadcast-setup-no-encoder).
    video_encoder: fx.videoEncoder,
    stop_watch: null,
    request_keyframe: null,
    // 새 버전 확인(update.rs). 기본은 새 버전 없음(위쪽 바에 업데이트 단추가 없다).
    update_status: { phase: "idle" },
    // 버전 불일치 화면에서 새 버전을 모를 때 다시 확인한다. 기본은 아무 일도 없다.
    check_update: null,
  };
}

export function createScenarios(fx = buildFixtures()) {
  const { home, minsu, corp, friend, study, club } = fx.servers;
  const { harin, doyun } = fx.broadcasts;
  const two = [home, minsu]; // 앱을 켜기 전부터 "우리집 서버", "민수 PC"가 연결돼 있는 시안
  const DEFAULT = { width: 1100, height: 720 };

  /** @returns {object} 시나리오(기본 값을 채운다) */
  const s = (name, o) => ({
    viewport: DEFAULT,
    hash: "#/",
    connected: two,
    mock: {},
    state: {},
    steps: [],
    ...o,
    name,
    table: { ...baseTable(fx, { connected: o.connected ?? two }), ...(o.mock ?? {}) },
  });

  // 위쪽 바 서버 탭(D-073: 저장한 서버를 모두 탭으로). 대상 이름은 shots.mjs의 card·cardButton·cardMenu를 쓴다.
  /** 서버 탭 */
  const tab = (server) => ({ card: server.id });
  /** 상태(data-status)가 `status`인 서버 탭: connected·connecting·offline·closed·failed·fingerprint·paused·idle */
  const tabIn = (server, status) => ({ css: '[data-server-id="' + server.id + '"][data-status="' + status + '"]' });
  /** 서버 탭의 링크(누르면 서버 화면) */
  const tabLink = (server) => ({ cardButton: server.id, name: server.name });
  /** 서버 탭의 ⋯ 단추 */
  const tabMenu = (server) => ({ cardMenu: server.name });
  /** 서버 탭을 오른쪽 클릭한다(이름 위, 탭 왼쪽에서 40px). */
  const rightClickTab = (server) => ({
    eval:
      "(() => { const a = document.querySelector('[data-server-id=\"" +
      server.id +
      "\"] a'); const r = a.getBoundingClientRect();" +
      " a.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.bottom - 6 })); })()",
  });

  /** 홈 화면이 떴는지: 우리집 서버 탭과 "방송 중"의 같은 네트워크 타일 */
  const homeReady = [{ waitFor: tab(home) }, { waitFor: { text: "준호" } }];
  /** 위쪽 바가 두 줄로 접히거나 창 너비를 넘으면 실패한다. */
  const topBarOneRow = {
    eval: `(() => {
      const bar = document.querySelector("header");
      const width = document.documentElement.scrollWidth;
      if (bar.offsetHeight > 60 || width > innerWidth) throw new Error("위쪽 바가 넘침: 높이 " + bar.offsetHeight + ", 너비 " + width);
    })()`,
  };

  /** 위쪽 바의 고리가 멈춘 채 `percent`만큼 채워져 있지 않으면 실패한다. 고리는 `window.__ring`에 남긴다. */
  const topUpdateRing = (percent) => ({
    eval: `(() => {
      const ring = document.querySelector("header button.update svg.ring");
      if (!ring || ring.classList.contains("spin")) throw new Error("진행 고리가 아니다");
      const offset = Number(ring.querySelector(".arc").getAttribute("stroke-dashoffset"));
      if (offset !== 100 - ${percent}) throw new Error("진행 고리가 다르게 채워졌다: " + (100 - offset) + "%");
      window.__ring = ring;
    })()`,
  });
  /** 아까의 진행 고리(`window.__ring`)가 그대로 짧은 호를 돌리고 있지 않으면 실패한다. */
  const topUpdateSameRingSpins = {
    eval: `(() => {
      const ring = document.querySelector("header button.update svg.ring");
      if (ring !== window.__ring) throw new Error("다른 고리로 바뀌었다");
      if (!ring.classList.contains("spin") || getComputedStyle(ring).animationName === "none")
        throw new Error("고리가 돌지 않는다");
      const offset = Number(ring.querySelector(".arc").getAttribute("stroke-dashoffset"));
      if (offset !== 72) throw new Error("도는 호의 길이가 다르다: " + (100 - offset) + "%");
    })()`,
  };
  /** 업데이트를 누르면 상태가 `status`로 바뀌고, 위쪽 바에 접근 이름이 `label`인 누를 수 없는 단추가 뜬다. */
  const pressTopUpdate = (status, label) => ({
    mock: {
      update_status: { phase: "available", version: "0.2.0", delivery: "install" },
      install_update: fn(
        (_args, ctx, next) => {
          ctx.emit("update-status", next);
          return null;
        },
        { version: "0.2.0", ...status },
      ),
    },
    steps: [
      ...homeReady,
      { click: topUpdateIs("업데이트 0.2.0") },
      { waitFor: { css: 'header button[aria-label="' + label + '"]:disabled' } },
      { wait: 300 },
      topUpdateIconOnly,
    ],
  });
  /** 위쪽 바에서 누른 업데이트가 `percent`(크기를 모르면 null)를 내려받는 중 */
  const topDownloading = (percent) => {
    const label = "업데이트 내려받는 중" + (percent === null ? "" : " " + percent + "%");
    const base = pressTopUpdate({ phase: "downloading", percent }, label);
    return { ...base, steps: [...base.steps, topUpdateRing(percent ?? 0)] };
  };

  /** 지문 불일치(error.rs `fingerprint_mismatch`): 화면은 detail의 두 지문으로 문장을 만든다. */
  const fingerprintError = (stored, actual) => ({
    message:
      "The server certificate fingerprint differs from the saved one (saved " +
      stored.short +
      "…, received " +
      actual.short +
      "…). If the server was reinstalled, remove it from the list and add it again with a new invite code.",
    code: "fingerprintMismatch",
    detail: { stored, actual },
  });
  const homeFingerprintError = fingerprintError(fx.fingerprints.home, fx.fingerprints.actual);
  const versionMismatchNewerServer = {
    message: "The server (0.3.0) and the app (0.2.0) have different versions and cannot connect.",
    code: "protocolMismatch",
    detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.3.0", serverProtocol: 7 },
  };
  const versionMismatchOlderServer = {
    message: "The server (0.1.0) and the app (0.2.0) have different versions and cannot connect.",
    code: "protocolMismatch",
    detail: { appVersion: "0.2.0", appProtocol: 6, serverVersion: "0.1.0", serverProtocol: 5 },
  };
  /** 우리집 서버만 앱보다 새 버전이라 연결할 수 없다. */
  const serverIsNewer = {
    connect_server: connectPerServer(fx.live, { [home.id]: { error: versionMismatchNewerServer } }),
  };
  const updateAvailable = { phase: "available", version: "0.3.0", delivery: "install" };
  /** 버전 불일치 화면의 업데이트 단추(위쪽 바 단추와 이름이 같아 속성으로 고른다) */
  const updateActionIs = (label) => ({ css: '[data-update-action]:has-text("' + label + '")' });
  /** 위쪽 바의 업데이트 아이콘 단추(접근 이름으로 고른다) */
  const topUpdateIs = (label) => ({ css: 'header button[aria-label="' + label + '"]' });
  /** 위쪽 바 업데이트 단추가 글자·바탕 없이 설정 단추와 같은 크기로 바로 왼쪽에 있지 않으면 실패한다. */
  const topUpdateIconOnly = {
    eval: `(() => {
      const button = document.querySelector("header button.update");
      const gear = document.querySelector('header a[aria-label="설정"]');
      const text = button.innerText.trim();
      const background = getComputedStyle(button).backgroundColor;
      const a = button.getBoundingClientRect();
      const b = gear.getBoundingClientRect();
      if (text) throw new Error("업데이트 단추에 글자가 있다: " + text);
      if (background !== "rgba(0, 0, 0, 0)") throw new Error("업데이트 단추에 바탕이 있다: " + background);
      if (button.nextElementSibling !== gear || a.width !== b.width || a.height !== b.height || a.top !== b.top)
        throw new Error("업데이트 단추가 설정 단추와 다르게 놓였다");
    })()`,
  };
  const corpRefused = connectRefused("100.88.12.7:7900");

  /** b-tabs: 탭 다섯 개의 상태가 모두 다르다(연결됨·연결 중·자동 연결 실패·사용자가 눌러 실패·지문 다름). */
  const mixedTabs = {
    connected: [home],
    mock: {
      list_servers: [home, minsu, corp, study, club],
      connect_server: connectPerServer(fx.live, {
        [minsu.id]: { pending: true },
        [corp.id]: { error: corpRefused },
        [study.id]: {
          error: {
            message: "Could not connect to study.example.org:7884: 연결된 구성원으로부터 응답이 없어 연결하지 못했습니다.",
            code: "connectFailed",
            detail: {
              addr: "study.example.org:7884",
              error: "연결된 구성원으로부터 응답이 없어 연결하지 못했습니다.",
              os: 10060,
            },
          },
        },
        [club.id]: { error: fingerprintError(fx.fingerprints.club, fx.fingerprints.clubActual) },
      }),
    },
    steps: [
      ...homeReady,
      { waitFor: tabIn(corp, "offline") },
      { waitFor: tabIn(club, "fingerprint") },
      { waitFor: tabIn(study, "offline") },
      // 스터디 서버는 사용자가 탭 메뉴 "다시 연결"로 시도해 실패했다(빨간 점, D-054)
      { click: tabMenu(study) },
      { click: { menuitem: "다시 연결" } },
      { waitFor: tabIn(study, "failed") },
      { waitFor: tabIn(minsu, "connecting") },
    ],
  };

  /** 탭이 넘칠 때 + 단추는 탭의 가로 스크롤 밖, 탭 목록 오른쪽에 그대로 보여야 한다. */
  const addButtonPinned = {
    eval: `(() => {
      const add = document.querySelector('header nav button[aria-label="서버 추가"]');
      const strip = add.previousElementSibling;
      const fail = (why) => {
        throw new Error("+ 단추: " + why);
      };
      if (!strip || strip.scrollWidth <= strip.clientWidth) fail("탭만 스크롤되는 칸이 넘치지 않음");
      const check = () => {
        const r = add.getBoundingClientRect();
        if (!add.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) fail("보이지 않음");
        const gap = r.x - strip.getBoundingClientRect().right;
        if (gap < 0 || gap > 8 || r.right > innerWidth) fail("탭 목록 오른쪽 끝이 아님: 간격 " + gap);
        return r.x;
      };
      const start = check();
      strip.scrollLeft = strip.scrollWidth;
      if (strip.scrollLeft === 0 || check() !== start) fail("탭을 스크롤하면 움직임");
      strip.scrollLeft = 0;
    })()`,
  };

  const openAddServer = [
    { click: { role: "button", name: "서버 추가" } },
    {
      fill: { or: [{ label: "주소 또는 초대 코드" }, { css: "[role=dialog] input, dialog input" }] },
      value: fx.sampleInvite,
    },
    { waitFor: { text: "방송 초대 코드" } },
  ];

  /** 처음 실행(이름 입력 화면): 앱을 막 켜서 연결한 서버가 없다. 저장하면 정한 이름을 돌려준다. */
  const nameSetup = {
    connected: [],
    mock: {
      get_settings: fx.newSettings,
      set_display_name: fn(
        (args, _ctx, settings) => ({ ...settings, displayName: args.name.trim().replace(/ +/g, " "), needsDisplayName: false }),
        fx.newSettings,
      ),
    },
  };
  const nameInput = { label: "닉네임" };
  const nameSetupReady = [{ waitFor: { css: "[data-name-setup]" } }, { waitFor: nameInput }];
  /** 화면 언어 KO/EN 스위치(LanguageSwitch). 접근 이름은 지금 언어의 문구다. */
  const languageSwitch = (lang) => ({ role: "switch", name: lang === "en" ? "Show in English" : "영어로 보기", exact: true });
  /** 문서 언어(<html lang>)가 `lang`인지 확인한다. */
  const htmlLang = (lang) =>
    "(() => { const l = document.documentElement.lang; if (l !== " +
    JSON.stringify(lang) +
    ") throw new Error('html lang: ' + l); })()";
  /** set_language를 이 순서의 값으로만 불렀는지 확인한다. */
  const savedLanguages = (...langs) =>
    "(() => { const got = window.__mock.calls.filter((c) => c.cmd === 'set_language').map((c) => c.args.language); if (JSON.stringify(got) !== " +
    JSON.stringify(JSON.stringify(langs)) +
    ") throw new Error('set_language: ' + JSON.stringify(got)); })()";
  /** 처음 실행(영어를 저장해 둔 상태). */
  const nameSetupEn = {
    ...nameSetup,
    mock: { ...nameSetup.mock, get_settings: { ...fx.newSettings, language: "en" } },
  };
  /** 이름 입력란의 오류에는 Tip을 붙이지 않는다. */
  const noTip = "(() => { if (document.querySelector('.tip')) throw new Error('Tip이 보임'); })()";
  /** 이 명령들을 앱이 아직 부르지 않았는지 확인한다(불렀으면 그 단계가 실패). */
  const notCalled = (...cmds) =>
    "(() => { const hit = window.__mock.calls.filter((c) => " +
    JSON.stringify(cmds) +
    ".includes(c.cmd)); if (hit.length) throw new Error('부르면 안 되는 명령: ' + hit.map((c) => c.cmd).join(', ')); })()";

  const calledOnce = (cmd) =>
    "(() => { const n = window.__mock.calls.filter((c) => c.cmd === " +
    JSON.stringify(cmd) +
    ").length; if (n !== 1) throw new Error(" +
    JSON.stringify(cmd) +
    " + ' 호출 ' + n + '번'); })()";

  /** 처음 실행의 홈: 저장한 서버가 없고 안내가 아직 끝나지 않았다. */
  const firstRun = {
    connected: [],
    mock: {
      get_settings: { ...fx.settings, firstRunDone: false },
      list_servers: [],
      scan_local: [],
      connected_servers: [],
      dismiss_first_run: null,
    },
  };
  const firstRunClose = { role: "button", name: "닫기", exact: true };
  const noFirstRun =
    "(() => { if (document.getElementById('first-run-title')) throw new Error('처음 실행 안내가 보임'); })()";

  /** 시청자 40명(긴 이름·같은 이름 포함)인 방송 */
  const viewerNames = ["민수", "하늘", "도윤", "서연", "아주아주아주 긴 닉네임을 쓰는 시청자", "Faker_1", "민수", "롤 하는 지우"];
  const manyViewers = {
    ...fx.broadcastLive,
    viewers: Array.from({ length: 40 }, (_, i) => ({ id: 100 + i, name: viewerNames[i % viewerNames.length] })),
  };
  /** 첫 줄에 블록이 둘 이상이고 줄이 여럿이며, 목록이 칸 안에서 스크롤한다. */
  const viewerChipsWrapAndScroll =
    "(() => { const ul = document.querySelector('ul[aria-label=\"시청자 목록\"]'); const tops = [...ul.children].map((li) => li.offsetTop); " +
    "if (tops[0] !== tops[1]) throw new Error('블록이 옆으로 쌓이지 않음'); if (new Set(tops).size < 2) throw new Error('줄 바꿈 없음'); " +
    "if (ul.scrollHeight <= ul.clientHeight) throw new Error('칸 안 스크롤 없음'); " +
    "if (ul.scrollWidth > ul.clientWidth) throw new Error('목록이 가로로 넘침'); })()";
  /** 미리 보기 카드에 빈 제목 줄이 없다(캔버스가 든 section의 첫 자식이 화면 칸). */
  const noLookPanelHead =
    "(() => { const first = document.querySelector('canvas[aria-label=\"송출 중인 화면\"]').closest('section').firstElementChild; " +
    "if (!first.querySelector('canvas')) throw new Error('미리 보기 위에 제목 줄이 있음'); })()";

  const watchHash = (b) => "#/watch/" + home.id + "/" + b.broadcasterId;
  /** 시청 화면: connect_server는 성공(방송 정보를 읽는다), watch_broadcast만 시나리오마다 다르다. */
  const watchMock = (watchBroadcast) => ({ watch_broadcast: watchBroadcast });
  /**
   * 재생 중 시청 화면(b-watch-playing*, D-077): 하네스에는 실제 미디어가 없으므로 watch_broadcast가 이 페이지의
   * RTCPeerConnection을 흉내 낸다. offer는 진짜로 만들고, setRemoteDescription은 바로 끝내며 캔버스 무늬 영상 트랙을 주고
   * "connected"를 알린다. getStats는 고정 통계(1920×1080 60fps H264, A/V 12ms, 손실·복구·멈춤 작은 값)를 돌려준다.
   * Date는 멈춰 있으므로(shots.mjs) 시각은 performance.now()로 센다. 실제 재생 화면은 여전히 e2e(실제 앱)에서 찍는다.
   */
  const watchPlaying = fn(() => {
    const P = window.RTCPeerConnection.prototype;
    if (!P.__fakePlaying) {
      P.__fakePlaying = true;
      P.setRemoteDescription = async function () {
        const pc = this;
        const canvas = document.createElement("canvas");
        canvas.width = 1280;
        canvas.height = 720;
        const g = canvas.getContext("2d");
        // 테스트 패턴처럼 어두운 색 막대 일곱 개와 움직이는 상자
        const bars = ["#b4b4b4", "#b4b400", "#00b4b4", "#00b400", "#b400b4", "#b40000", "#0000b4"];
        const draw = () => {
          bars.forEach((c, i) => {
            g.fillStyle = c;
            g.fillRect((i * 1280) / 7, 0, 1280 / 7 + 1, 560);
          });
          g.fillStyle = "#101114";
          g.fillRect(0, 560, 1280, 160);
          const x = ((performance.now() / 8) % 1180) | 0;
          g.fillStyle = "#f3f4f6";
          g.fillRect(x, 600, 100, 80);
        };
        draw();
        setInterval(draw, 100);
        const stream = canvas.captureStream(30);
        const track = stream.getVideoTracks()[0];
        Object.defineProperty(pc, "connectionState", { value: "connected", configurable: true });
        setTimeout(() => {
          if (pc.ontrack) pc.ontrack({ track, streams: [stream], receiver: { track } });
          if (pc.onconnectionstatechange) pc.onconnectionstatechange(new Event("connectionstatechange"));
        }, 50);
      };
      let statTick = 0;
      let totalVideoBytes = 0;
      let lastMs = 0;
      const kbpsWave = [780, 845, 920, 860, 890, 960, 840, 875, 910, 855];
      const rttWave = [0.003, 0.004, 0.003, 0.006, 0.004, 0.003, 0.005, 0.003, 0.004, 0.003];
      P.getStats = async function () {
        const ms = performance.now();
        const dt = lastMs > 0 ? Math.max(1, ms - lastMs) : ms;
        lastMs = ms;
        const rate = kbpsWave[statTick % kbpsWave.length];
        const rtt = rttWave[statTick % rttWave.length];
        statTick += 1;
        totalVideoBytes += Math.round(dt * rate);
        const t = 1.7e12 + ms;
        const NTP = 2208988800000;
        const frames = Math.floor(ms / 16.67);
        const samples = Math.floor(ms * 48);
        const list = [
          {
            id: "V",
            type: "inbound-rtp",
            kind: "video",
            timestamp: t,
            codecId: "C",
            frameWidth: 1920,
            frameHeight: 1080,
            framesPerSecond: 60,
            decoderImplementation: "ExternalDecoder",
            powerEfficientDecoder: true,
            bytesReceived: totalVideoBytes,
            framesDecoded: frames,
            jitterBufferDelay: frames * 0.038,
            jitterBufferEmittedCount: frames,
            estimatedPlayoutTimestamp: t - 84 + NTP,
            // 진단 통계(D-088): 그럴듯한 작은 누적 값
            packetsLost: 12,
            packetsReceived: Math.floor(ms / 1.5),
            nackCount: 9,
            pliCount: 1,
            retransmittedPacketsReceived: 8,
            keyFramesDecoded: 3,
            framesDropped: 3,
            freezeCount: 1,
            totalFreezesDuration: 0.4,
            totalDecodeTime: frames * 0.0031,
            packetsDiscarded: 0,
            jitter: 0.004,
          },
          {
            id: "A",
            type: "inbound-rtp",
            kind: "audio",
            timestamp: t,
            bytesReceived: Math.round(ms * 16),
            packetsReceived: Math.floor(ms / 20),
            jitterBufferDelay: samples * 0.042,
            jitterBufferEmittedCount: samples,
            estimatedPlayoutTimestamp: t - 96 + NTP,
            concealedSamples: 0,
            packetsLost: 2,
            packetsDiscarded: 0,
            concealmentEvents: 3,
            jitter: 0.002,
            codecId: "CA",
          },
          { id: "C", type: "codec", timestamp: t, mimeType: "video/H264" },
          { id: "CA", type: "codec", timestamp: t, mimeType: "audio/opus" },
          {
            id: "P",
            type: "candidate-pair",
            timestamp: t,
            nominated: true,
            state: "succeeded",
            currentRoundTripTime: rtt,
            localCandidateId: "LC",
            remoteCandidateId: "RC",
          },
          { id: "LC", type: "local-candidate", timestamp: t, protocol: "udp", candidateType: "host" },
          { id: "RC", type: "remote-candidate", timestamp: t, protocol: "udp", candidateType: "host" },
        ];
        return new Map(list.map((s) => [s.id, s]));
      };
    }
    return { session: 1, answer: "v=0\r\n" };
  });
  /** 미디어 연결 실패(b-watch-error): 협상은 끝나지만 RTCPeerConnection이 "failed"가 된다. */
  const watchMediaFailed = fn(() => {
    window.RTCPeerConnection.prototype.setRemoteDescription = async function () {
      const pc = this;
      Object.defineProperty(pc, "connectionState", { value: "failed", configurable: true });
      setTimeout(() => {
        if (pc.onconnectionstatechange) pc.onconnectionstatechange(new Event("connectionstatechange"));
      }, 50);
    };
    return { session: 1, answer: "v=0\r\n" };
  });
  /** 재생이 시작되고 영상 위로 마우스를 옮긴 뒤(막대가 보인 채로 3초를 새로 잰다) */
  const watchPlayingReady = [{ waitFor: { css: "video.shown" } }, { hover: { css: "video" } }];

  return [
    // ---------- 홈(방송 목록만, D-073)·위쪽 바 탭 ----------
    s("b-home", {
      note: "서버 3개(모두 자동 연결, 탭 3개), 방송 중: 우리집 서버 3개 + 같은 네트워크 2개. 홈에 서버 카드 없음",
      steps: [...homeReady, { waitFor: { tile: "하린" } }, { waitFor: tabIn(corp, "connected") }],
    }),
    s("b-tabs", {
      note: "탭 상태 섞임: 우리집 서버 연결됨, 민수 PC 연결하는 중(스피너), 회사 테일넷 자동 연결 실패(회색 점), 스터디 서버 눌러서 실패(빨간 점), 동아리 서버 지문 다름(호박색 경고)",
      ...mixedTabs,
    }),
    s("b-tabs-narrow", {
      note: "b-tabs를 좁은 창(760px)에서: 탭이 넘치면 가로 스크롤",
      viewport: { width: 760, height: 560 },
      ...mixedTabs,
      steps: [...mixedTabs.steps, addButtonPinned],
    }),
    s("b-first-run", {
      note: "처음 실행: 서버 0개(탭 없음), 닫기(X) 단추가 있는 안내, 방송 중 없음(찾는 중…)",
      ...firstRun,
      steps: [{ waitFor: firstRunClose }, { wait: 600 }],
    }),
    s("b-first-run-narrow", {
      note: "b-first-run을 좁은 창(560px)에서: 닫기 단추가 안내 내용과 겹치지 않는다",
      viewport: { width: 560, height: 720 },
      ...firstRun,
      steps: [{ waitFor: firstRunClose }, { wait: 600 }],
    }),
    s("b-first-run-closed", {
      note: "처음 실행 안내를 X로 닫은 홈: 서버 0개, '방송 중' 자리 표시만",
      ...firstRun,
      steps: [
        { click: firstRunClose },
        { wait: 600 },
        { eval: calledOnce("dismiss_first_run") },
        { eval: noFirstRun },
      ],
    }),
    s("b-home-no-servers", {
      note: "서버를 추가한 적이 있고 모두 지운 홈(또는 안내를 닫고 다시 켠 앱): 처음 실행 안내가 없다",
      ...firstRun,
      mock: { ...firstRun.mock, get_settings: fx.settings },
      steps: [{ waitFor: { text: "방송이 시작되면 여기에 바로 나타납니다" } }, { wait: 600 }, { eval: noFirstRun }],
    }),
    s("b-tab-menu", {
      note: "연결된 우리집 서버 탭의 ⋯ 메뉴: 연결 끊기·이름 변경·삭제",
      steps: [...homeReady, { waitFor: tabIn(home, "connected") }, { click: tabMenu(home) }, { waitFor: { menuitem: "연결 끊기" } }],
    }),
    s("b-tab-menu-offline", {
      note: "자동 연결에 실패한 회사 테일넷 탭을 오른쪽 클릭: 그 자리에 메뉴(다시 연결·이름 변경·삭제)",
      mock: { connect_server: connectPerServer(fx.live, { [corp.id]: { error: corpRefused } }) },
      steps: [...homeReady, { waitFor: tabIn(corp, "offline") }, rightClickTab(corp), { waitFor: { menuitem: "다시 연결" } }],
    }),
    s("b-rename", {
      note: "회사 테일넷 탭 메뉴 → 이름 변경 대화 상자(입력란에 현재 이름)",
      steps: [
        ...homeReady,
        { click: tabMenu(corp) },
        { click: { menuitem: "이름 변경" } },
        { waitFor: { role: "dialog" } },
        { wait: 200 },
      ],
    }),
    s("b-remove", {
      note: "회사 테일넷 탭 메뉴 → 삭제 확인 대화 상자",
      steps: [
        ...homeReady,
        { click: tabMenu(corp) },
        { click: { menuitem: "삭제" } },
        { waitFor: { role: "dialog" } },
        { wait: 200 },
      ],
    }),
    s("b-home-toast", {
      note: "초대 코드로 '친구의 서버'를 추가한 직후(알림이 떠 있음, 탭 4개)",
      state: { servers: [home, minsu, corp] },
      mock: {
        list_servers: fn((_a, ctx) => ctx.state.servers),
        // 추가한 서버에도 자동으로 연결된다(D-071).
        connect_server: connectPerServer(
          {
            ...fx.live,
            [friend.id]: {
              key: friend.id,
              serverName: friend.name,
              canPublish: true,
              hostOnly: false,
              fingerprint: friend.fingerprint,
              broadcasts: [],
            },
          },
          {},
        ),
        parse_server_input: fx.parsedInvite,
        add_server: fn((_a, ctx, data) => {
          ctx.state.servers.push(data.server);
          return data;
        }, fx.addResult),
      },
      steps: [
        ...homeReady,
        ...openAddServer,
        { click: { role: "button", name: "추가", exact: true } },
        { waitFor: { text: "서버를 추가했습니다" } },
        { waitFor: { card: friend.id } },
        { wait: 300 },
      ],
    }),
    s("b-add-server", {
      note: "서버 추가 대화 상자: 방송 초대 코드를 붙여 넣어 해석된 상태",
      mock: { parse_server_input: fx.parsedInvite },
      steps: [...homeReady, ...openAddServer, { wait: 200 }],
    }),

    // ---------- 서버 ----------
    s("b-server", {
      note: "우리집 서버 화면: 방송 3개(하린·도윤·서연)",
      hash: "#/server/" + home.id,
      steps: [
        { waitFor: { tile: "하린" } },
        { waitFor: { tile: "도윤" } },
        { waitFor: { tile: "서연" } },
      ],
    }),
    s("b-server-empty", {
      note: "회사 테일넷 서버 화면: 방송 없음(탭 3개)",
      hash: "#/server/" + corp.id,
      connected: [home, minsu, corp],
      steps: [{ waitFor: { text: "진행 중인 방송이 없습니다" } }],
    }),
    s("b-server-disconnected", {
      note: "우리집 서버 화면을 띄운 뒤 server-closed로 끊김. 2초 뒤 자동 재시도도 실패해 '끊어졌습니다'가 그대로(탭은 회색 점)",
      hash: "#/server/" + home.id,
      steps: [
        { waitFor: { tile: "하린" } },
        { eval: "window.__mock.state.down = [" + JSON.stringify(home.id) + "]" },
        // 서버가 닫힐 때 오는 이유(Closing { code: shutdown }): 화면은 코드로 문장을 고른다.
        { emit: ["server-closed", { key: home.id, reason: { message: "Server closed", code: "serverClosed" } }] },
        { waitFor: { text: "연결이 끊어졌습니다" } },
        { waitFor: tabIn(home, "closed") },
        { wait: 2600 },
        { waitFor: { text: "연결이 끊어졌습니다" } },
      ],
    }),
    s("b-server-offline", {
      note: "자동 연결에 실패한 회사 테일넷 탭을 눌러 들어간 서버 화면: 이유 + 다시 연결(D-073)",
      mock: { connect_server: connectPerServer(fx.live, { [corp.id]: { error: corpRefused } }) },
      steps: [
        ...homeReady,
        { waitFor: tabIn(corp, "offline") },
        { click: tabLink(corp) },
        { waitFor: { text: "서버에 연결하지 못했습니다" } },
        { wait: 300 },
      ],
    }),
    s("b-server-failed", {
      note: "회사 테일넷 서버 화면에서 '다시 연결'을 눌러 또 실패: 빨간 안내, 탭은 빨간 점",
      hash: "#/server/" + corp.id,
      mock: { connect_server: connectPerServer(fx.live, { [corp.id]: { error: corpRefused } }) },
      steps: [
        { waitFor: { text: "서버에 연결하지 못했습니다" } },
        { click: { role: "button", name: "다시 연결" } },
        { waitFor: tabIn(corp, "failed") },
        { wait: 200 },
      ],
    }),
    s("b-server-fingerprint", {
      note: "우리집 서버: 인증서 지문 불일치(자동 연결에서 바로 보임). 탭은 호박색 경고, 서버 화면은 저장·실제 지문과 다시 연결",
      hash: "#/server/" + home.id,
      connected: [minsu],
      mock: { connect_server: connectPerServer(fx.live, { [home.id]: { error: homeFingerprintError } }) },
      steps: [{ waitFor: { text: "인증서 지문이 다릅니다" } }, { waitFor: tabIn(home, "fingerprint") }, { wait: 200 }],
    }),
    s("b-server-version", {
      note: "우리집 서버: 서버(0.3.0)가 앱(0.2.0)보다 새 버전이라 연결 불가. 탭은 호박색 경고(version), 서버 화면은 평서문 + Tip + 릴리스 페이지 열기(새 버전 확인 전·실패) + 다시 연결",
      hash: "#/server/" + home.id,
      connected: [minsu],
      mock: { connect_server: connectPerServer(fx.live, { [home.id]: { error: versionMismatchNewerServer } }) },
      steps: [
        { waitFor: { text: "버전이 달라 연결할 수 없습니다." } },
        { waitFor: { text: "앱을 업데이트해 보아요." } },
        { waitFor: updateActionIs("릴리스 페이지 열기") },
        { waitFor: tabIn(home, "version") },
        { wait: 200 },
        { eval: calledOnce("check_update") },
      ],
    }),

    // ---------- 버전 불일치 화면의 업데이트 단추(서버가 앱보다 새 버전일 때) ----------
    s("b-server-version-update", {
      note: "서버 화면 버전 불일치 + 새 버전 있음: Tip 아래 '업데이트 0.3.0'(위쪽 바에는 초록 내려받기 아이콘), '다시 연결'은 보조",
      hash: "#/server/" + home.id,
      connected: [minsu],
      mock: { ...serverIsNewer, update_status: updateAvailable },
      steps: [
        { waitFor: updateActionIs("업데이트 0.3.0") },
        { waitFor: topUpdateIs("업데이트 0.3.0") },
        { wait: 200 },
        topUpdateIconOnly,
      ],
    }),
    s("b-server-version-checked", {
      note: "서버 화면 버전 불일치: 확인 전이라 다시 확인했더니 새 버전 발견(포터블이라 delivery=page, 화면 단추는 릴리스 페이지 아이콘, 위쪽 바는 내려받기 아이콘)",
      hash: "#/server/" + home.id,
      connected: [minsu],
      mock: {
        ...serverIsNewer,
        check_update: fn((_args, ctx) => {
          ctx.emit("update-status", { phase: "available", version: "0.3.0", delivery: "page" });
          return null;
        }),
      },
      steps: [
        { waitFor: updateActionIs("업데이트 0.3.0") },
        { waitFor: topUpdateIs("업데이트 0.3.0") },
        { wait: 200 },
        topUpdateIconOnly,
      ],
    }),
    s("b-server-version-downloading", {
      note: "서버 화면 버전 불일치에서 업데이트를 누른 뒤: 화면 단추는 '내려받는 중 42%', 위쪽 바는 42% 진행 고리(둘 다 누를 수 없음)",
      hash: "#/server/" + home.id,
      connected: [minsu],
      mock: {
        ...serverIsNewer,
        update_status: updateAvailable,
        install_update: fn((_args, ctx) => {
          ctx.emit("update-status", { phase: "downloading", version: "0.3.0", percent: 42 });
          return null;
        }),
      },
      steps: [
        { click: updateActionIs("업데이트 0.3.0") },
        { waitFor: { css: "[data-update-action]:disabled:has-text('내려받는 중 42%')" } },
        { waitFor: { css: 'header button[aria-label="업데이트 내려받는 중 42%"]:disabled' } },
        { wait: 200 },
        topUpdateIconOnly,
        topUpdateRing(42),
      ],
    }),
    s("b-server-version-old", {
      note: "서버가 앱보다 옛 버전: 운영자에게 부탁하는 Tip만 있고 업데이트 단추는 없다",
      hash: "#/server/" + home.id,
      connected: [minsu],
      mock: {
        connect_server: connectPerServer(fx.live, { [home.id]: { error: versionMismatchOlderServer } }),
        update_status: updateAvailable,
      },
      steps: [
        { waitFor: { text: "서버를 운영하는 사람에게 서버 업데이트를 부탁해 보아요." } },
        { wait: 200 },
        { eval: "if (document.querySelector('[data-update-action]')) throw new Error('업데이트 단추가 있다')" },
        { eval: notCalled("check_update") },
      ],
    }),
    s("b-watch-version-update", {
      note: "시청 화면 버전 불일치 + 새 버전 있음: Tip 아래 '업데이트 0.3.0'과 보조 '다시 시도'",
      hash: watchHash(harin),
      connected: [minsu],
      mock: { ...serverIsNewer, update_status: updateAvailable },
      steps: [{ waitFor: updateActionIs("업데이트 0.3.0") }, { wait: 200 }],
    }),
    s("b-watch-version-popout-failed", {
      note: "분리 시청 창(위쪽 바 없음) 버전 불일치: '업데이트 실패'를 누르면 같은 실패 대화 상자",
      viewport: { width: 1280, height: 760 },
      hash: watchHash(harin) + "?popout=1",
      connected: [minsu],
      mock: { ...serverIsNewer, update_status: { phase: "failed", version: "0.3.0", reason: "download" } },
      steps: [
        { click: updateActionIs("업데이트 실패") },
        { waitFor: { text: "새 버전을 내려받지 못했습니다." } },
        { wait: 200 },
      ],
    }),
    s("b-broadcast-setup-version", {
      note: "방송 시작이 버전 불일치로 실패(창 최소 크기 800×560): 아래 막대에 오류 + Tip + '업데이트 0.3.0'",
      viewport: { width: 800, height: 560 },
      hash: "#/broadcast",
      mock: { start_broadcast: reject(versionMismatchNewerServer), update_status: updateAvailable },
      steps: [
        { waitFor: { text: "ELDEN RING™" } },
        { click: { text: "ELDEN RING™" } },
        { click: { role: "button", name: "방송 시작", exact: true } },
        { waitFor: updateActionIs("업데이트 0.3.0") },
        { waitFor: { text: "앱을 업데이트해 보아요." } },
        { wait: 200 },
      ],
    }),
    s("b-home-version-mismatch", {
      note: "홈 화면: 같은 네트워크 LAN 타일 중 버전이 다른 방송('버전 다름' 배지, 클릭·썸네일 차단)",
      mock: {
        scan_local: [
          { ...fx.localServers[0], protocolMismatch: true },
          fx.localServers[1],
        ],
      },
      steps: [...homeReady, { waitFor: { text: "버전 다름" } }, { wait: 200 }],
    }),
    s("b-server-connecting", {
      note: "회사 테일넷 서버 화면: connect_server가 끝나지 않는 '연결하는 중'(탭은 스피너)",
      hash: "#/server/" + corp.id,
      mock: { connect_server: connectPerServer(fx.live, { [corp.id]: { pending: true } }) },
      steps: [{ waitFor: { text: "서버에 연결하는 중" } }, { waitFor: tabIn(corp, "connecting") }, { wait: 200 }],
    }),
    s("b-server-paused", {
      note: "우리집 서버 화면에서 탭 ⋯ 메뉴 '연결 끊기' 뒤: 탭은 흐리게 남고 화면은 '연결을 끊었습니다' + 다시 연결(서버 화면에는 ⋯ 메뉴 없음, D-079)",
      hash: "#/server/" + home.id,
      steps: [
        { waitFor: { tile: "하린" } },
        { click: tabMenu(home) },
        { click: { menuitem: "연결 끊기" } },
        { waitFor: { text: "연결을 끊었습니다" } },
        { waitFor: tabIn(home, "paused") },
        { wait: 200 },
      ],
    }),

    // ---------- 설정 ----------
    s("b-settings", {
      note: "설정: 닉네임 지우, 설치 ID, 버전 0.1.0, 라이선스·FFmpeg(LGPL 고지, 소스 위치 복사)·제3자 고지 행",
      hash: "#/settings",
      steps: [{ waitFor: { label: "닉네임" } }, { waitFor: { text: "LGPL 2.1 이상" } }, { wait: 200 }],
    }),
    s("b-report", {
      note: "설정의 문제 알리기: 설명 입력란, 보낼 진단 내용 미리 보기(가린 값), 취소·파일로 저장·보내기",
      hash: "#/settings",
      viewport: { width: 1100, height: 900 },
      mock: { prepare_report: value(fx.reportDraft, 150) },
      steps: [
        { waitFor: { label: "닉네임" } },
        { click: { role: "button", name: "문제 알리기" } },
        { waitFor: { text: "설명과 아래 진단 내용이 함께 전송됩니다." } },
        { fill: { label: "무슨 일이 있었나요?" }, value: "하린 방송을 열면 연결하는 중에서 멈춰요." },
        { wait: 200 },
      ],
    }),
    s("b-report-file-only", {
      note: "중계 주소가 없는 빌드: 보내기 단추 없이 파일로 저장만, Tip",
      hash: "#/settings",
      viewport: { width: 1100, height: 900 },
      mock: { prepare_report: { ...fx.reportDraft, canSend: false } },
      steps: [
        { waitFor: { label: "닉네임" } },
        { click: { role: "button", name: "문제 알리기" } },
        { waitFor: { text: "설명과 아래 진단 내용을 파일로 저장합니다." } },
        { wait: 200 },
      ],
    }),
    s("b-report-sent", {
      note: "제보를 보냄: 제보 번호와 복사, Tip",
      hash: "#/settings",
      mock: {
        prepare_report: fx.reportDraft,
        send_report: value({ outcome: "sent", id: "K7Q2XM" }, 150),
      },
      steps: [
        { waitFor: { label: "닉네임" } },
        { click: { role: "button", name: "문제 알리기" } },
        { click: { role: "button", name: "보내기", exact: true } },
        { waitFor: { text: "제보했습니다." } },
        { wait: 200 },
      ],
    }),
    s("b-report-failed", {
      note: "보내지 못함(오프라인): 다운로드 폴더에 저장한 경로, 폴더 열기, 다시 보내기, Tip",
      hash: "#/settings",
      mock: {
        prepare_report: fx.reportDraft,
        send_report: {
          outcome: "saved",
          reason: "offline",
          path: "C:\\Users\\jiwoo\\Downloads\\dongsi-report-20261129-060000.txt",
        },
        open_report_folder: null,
      },
      steps: [
        { waitFor: { label: "닉네임" } },
        { click: { role: "button", name: "문제 알리기" } },
        { click: { role: "button", name: "보내기", exact: true } },
        { waitFor: { text: "제보를 보내지 못했습니다." } },
        { click: { role: "button", name: "폴더 열기" } },
        { waitFor: { role: "button", name: "다시 보내기" } },
        { wait: 200 },
      ],
    }),
    s("b-report-saved", {
      note: "파일로 저장: 저장한 경로와 폴더 열기, Tip",
      hash: "#/settings",
      mock: {
        prepare_report: fx.reportDraft,
        save_report: "C:\\Users\\jiwoo\\Downloads\\dongsi-report-20261129-060000.txt",
      },
      steps: [
        { waitFor: { label: "닉네임" } },
        { click: { role: "button", name: "문제 알리기" } },
        { click: { role: "button", name: "파일로 저장" } },
        { waitFor: { text: "진단 파일을 저장했습니다." } },
        { wait: 200 },
      ],
    }),
    s("b-settings-licenses", {
      note: "설정 > 제3자 고지(#/settings/licenses): THIRD_PARTY_NOTICES.md를 고정폭·스크롤로 보여 줌(시안 없음)",
      hash: "#/settings/licenses",
      steps: [{ waitFor: { css: "pre.notices" } }, { waitFor: { text: "제3자 고지", exact: true } }, { wait: 300 }],
    }),

    // ---------- 이름 입력(처음 실행) ----------
    s("b-name-setup", {
      note: "처음 실행: 이름 입력 화면만 뜬다(위쪽 바 없음, 빈 입력란). 이름을 정하기 전에는 서버에 연결하지 않는다",
      ...nameSetup,
      steps: [
        ...nameSetupReady,
        { wait: 600 },
        { eval: notCalled("connect_server", "take_discord_join") },
      ],
    }),
    s("b-name-setup-error", {
      note: "이름 입력: 쓸 수 없는 문자는 치는 동안 바로 오류(Tip 없음)",
      ...nameSetup,
      steps: [
        ...nameSetupReady,
        { fill: nameInput, value: "하늘!" },
        { waitFor: { text: "만 쓸 수 있습니다" } },
        { eval: noTip },
        { wait: 200 },
      ],
    }),
    s("b-name-setup-short", {
      note: "이름 입력: 한 글자는 확인을 누른 뒤 길이 오류(Tip 없음). 저장하지 않고 화면에 남는다",
      ...nameSetup,
      steps: [
        ...nameSetupReady,
        { fill: nameInput, value: "하" },
        { click: { role: "button", name: "확인", exact: true } },
        { waitFor: { text: "2자 이상 9자 이하로 적어야 합니다" } },
        { waitFor: { css: "[data-name-setup]" } },
        { eval: notCalled("set_display_name") },
        { eval: noTip },
        { wait: 200 },
      ],
    }),
    s("b-name-setup-done", {
      note: "이름 입력: 올바른 이름을 넣고 Enter → 홈(위쪽 바, 자동 연결)",
      ...nameSetup,
      steps: [
        ...nameSetupReady,
        { fill: nameInput, value: "  하늘   바다 " },
        { press: "Enter" },
        ...homeReady,
        { waitFor: { tile: "하린" } },
        { wait: 200 },
      ],
    }),
    s("b-name-setup-join", {
      note: "Discord 참가로 처음 연 앱: 이름을 먼저 받고, 확인하면 그 방송의 시청 화면(연결하는 중)",
      ...nameSetup,
      mock: {
        ...nameSetup.mock,
        take_discord_join: fn(
          (_a, ctx, join) => {
            if (ctx.state.joinTaken) return null;
            ctx.state.joinTaken = true;
            return join;
          },
          { serverId: home.id, broadcasterId: harin.broadcasterId },
        ),
        watch_broadcast: pending(),
      },
      steps: [
        ...nameSetupReady,
        { wait: 300 },
        { eval: notCalled("take_discord_join", "watch_broadcast") },
        { fill: nameInput, value: "하늘" },
        { click: { role: "button", name: "확인", exact: true } },
        { waitFor: { text: "연결하는 중" } },
        { wait: 200 },
      ],
    }),
    s("b-name-setup-en", {
      note: "처음 실행(영어를 저장해 둠): 이름 입력 화면이 처음부터 영어, 오른쪽 위 KO/EN 스위치는 EN",
      ...nameSetupEn,
      steps: [
        { waitFor: { css: "[data-name-setup]" } },
        { waitFor: { label: "Nickname" } },
        { waitFor: { role: "heading", name: "Choose a nickname" } },
        { waitFor: { css: '[role=switch][aria-checked="true"]' } },
        { eval: htmlLang("en") },
        { eval: savedLanguages() },
        { wait: 200 },
      ],
    }),
    s("b-name-setup-switch", {
      koOnly: true,
      note: "이름 입력: 스위치에 초점을 두고 Space → 다시 시작하지 않고 바로 영어(<html lang>도), 저장. 짧은 이름 오류도 영어",
      ...nameSetup,
      mock: { ...nameSetup.mock, set_language: null },
      steps: [
        ...nameSetupReady,
        { eval: htmlLang("ko") },
        { eval: "document.querySelector('[role=switch]').focus()" },
        { press: "Space" },
        { waitFor: { label: "Nickname" } },
        { waitFor: languageSwitch("en") },
        { eval: htmlLang("en") },
        { eval: savedLanguages("en") },
        { fill: { label: "Nickname" }, value: "하" },
        { click: { role: "button", name: "Continue", exact: true } },
        { waitFor: { text: "Names must be 2 to 9 characters long." } },
        { eval: notCalled("set_display_name") },
        { wait: 200 },
      ],
    }),
    s("b-settings-language", {
      koOnly: true,
      note: "설정: 이 앱 > 언어 줄의 스위치를 누르면 그 줄 문구가 바로 영어(Language), 저장. 다른 문구는 아직 한국어",
      hash: "#/settings",
      mock: { set_language: null },
      steps: [
        { waitFor: { label: "닉네임" } },
        { waitFor: { text: "언어", exact: true } },
        { click: languageSwitch("ko") },
        { waitFor: { text: "Language", exact: true } },
        { waitFor: { css: '[role=switch][aria-checked="true"]' } },
        { eval: htmlLang("en") },
        { eval: savedLanguages("en") },
        { hover: { css: "h1" } },
        { wait: 200 },
      ],
    }),
    s("b-settings-name-error", {
      note: "설정: 10자를 넘긴 이름은 바로 길이 오류(Tip 없음, 미리 보기는 치는 값)",
      hash: "#/settings",
      steps: [
        { waitFor: { label: "닉네임" } },
        { fill: { label: "닉네임" }, value: "아주아주 긴 사용자 이름" },
        { waitFor: { text: "2자 이상 9자 이하로 적어야 합니다" } },
        { eval: noTip },
        { wait: 200 },
      ],
    }),

    // ---------- 시청 상태 화면(재생 화면은 아래 b-watch-playing*: 가짜 미디어. 실제 재생 화면 b-watch·b-watch-popout은 e2e에서 찍는다) ----------
    s("b-watch-password", {
      note: "도윤 방송: 영상 자리의 비밀번호 입력 폼",
      hash: watchHash(doyun),
      mock: watchMock(
        reject({ message: "Password required", code: "passwordRequired" }),
      ),
      steps: [{ waitFor: { label: "'도윤' 방송의 비밀번호" } }, { wait: 200 }],
    }),
    s("b-watch-connecting", {
      note: "하린 방송: watch_broadcast가 끝나지 않는 '연결하는 중' 상태",
      hash: watchHash(harin),
      mock: watchMock(pending()),
      steps: [{ waitFor: { text: "연결하는 중" } }, { wait: 200 }],
    }),
    s("b-watch-ended", {
      note: "하린 방송: 연결하는 중에 broadcast-ended 이벤트가 와서 끝난 상태",
      hash: watchHash(harin),
      mock: watchMock(pending()),
      steps: [
        { waitFor: { text: "연결하는 중" } },
        { emit: ["broadcast-ended", { key: home.id, broadcasterId: harin.broadcasterId }] },
        { waitFor: { text: "방송이 끝났습니다" } },
        { wait: 200 },
      ],
    }),
    s("b-watch-error", {
      note: "하린 방송: 미디어 연결 실패 오류(RTCPeerConnection이 failed)",
      hash: watchHash(harin),
      mock: watchMock(watchMediaFailed),
      steps: [{ waitFor: { text: "미디어 연결에 실패했습니다" } }, { wait: 200 }],
    }),
    s("b-watch-error-en", {
      note: "영어 화면: 백엔드 오류 코드(rateLimited)로 만든 두 문장(제목·설명). 한국어가 섞이지 않는다(en.yml에 없는 키는 한국어로 보인다)",
      hash: watchHash(harin),
      mock: {
        ...watchMock(reject({ message: "Too many attempts. Try again in a moment.", code: "rateLimited" })),
        get_settings: { ...fx.settings, language: "en" },
      },
      steps: [{ waitFor: { text: "Too many attempts." } }, { wait: 200 }],
    }),

    // ---------- 시청 재생 중(가짜 RTCPeerConnection + 캔버스 무늬, D-077) ----------
    s("b-watch-playing", {
      note: "하린 방송 재생 중: 왼쪽 위 빨간 '나가기', 오른쪽 위는 시청자 수(눈 + 3)만, 통계·새 창 단추는 아이콘만. 배포 빌드라 통계 패널은 꺼진 채 시작",
      hash: watchHash(harin),
      mock: watchMock(watchPlaying),
      steps: [...watchPlayingReady, { waitFor: { role: "button", name: "통계" } }, { wait: 300 }],
    }),
    s("b-watch-capture-paused", {
      note: "하린 방송 재생 중에 방송자의 창이 최소화됨(capturePaused): 멈춘 영상 위에 '창이 다시 올라오기를 기다리고 있습니다.' 문구가 겹친다(위·아래 막대는 그대로)",
      hash: watchHash(harin),
      mock: {
        ...watchMock(watchPlaying),
        connect_server: connectPerServer(
          {
            ...fx.live,
            [home.id]: {
              ...fx.live[home.id],
              broadcasts: fx.live[home.id].broadcasts.map((b) =>
                b.broadcasterId === harin.broadcasterId ? { ...b, capturePaused: true } : b,
              ),
            },
          },
          {},
        ),
      },
      steps: [...watchPlayingReady, { waitFor: { css: ".capture-paused [role=status]" } }, { wait: 300 }],
    }),
    s("b-watch-playing-idle", {
      note: "b-watch-playing에서 마우스를 4초 움직이지 않음: 위·아래 막대가 사라지고 영상 위 커서도 숨김",
      hash: watchHash(harin),
      mock: watchMock(watchPlaying),
      steps: [...watchPlayingReady, { wait: 4000 }, { waitFor: { css: ".root.idle" } }],
    }),
    s("b-watch-playing-stats", {
      note: "통계를 처음 켠 요약 모드 + 영상 위에서 4초 기다림: 막대는 사라지고 요약 통계 패널(스파크라인 포함)은 남는다",
      hash: watchHash(harin),
      mock: watchMock(watchPlaying),
      steps: [
        { waitFor: { css: "video.shown" } },
        { click: { role: "button", name: "통계" } },
        { waitFor: { css: "section.stats" } },
        { hover: { css: "video" } },
        { wait: 4000 },
        { waitFor: { css: ".root.idle" } },
      ],
    }),
    s("b-watch-playing-stats-detailed", {
      note: "통계 패널에서 '상세'를 눌러 펼친 상태: 영상·네트워크·소리 섹션과 비트레이트·RTT 스파크라인",
      hash: watchHash(harin),
      mock: watchMock(watchPlaying),
      steps: [
        { waitFor: { css: "video.shown" } },
        { click: { role: "button", name: "통계" } },
        { waitFor: { css: "section.stats" } },
        { click: { role: "button", name: "상세", exact: true } },
        { waitFor: { css: "section.stats.detailed" } },
        { hover: { css: "video" } },
        { wait: 4000 },
        { waitFor: { css: ".root.idle" } },
      ],
    }),
    s("b-watch-playing-popout", {
      note: "새 창으로 연 시청 창(해시 popout=1): 빨간 '창 닫기', 새 창 단추 없음",
      viewport: { width: 1280, height: 760 },
      hash: watchHash(harin) + "?popout=1",
      mock: watchMock(watchPlaying),
      steps: [...watchPlayingReady, { waitFor: { role: "button", name: "창 닫기" } }, { wait: 300 }],
    }),

    // ---------- 방송 ----------
    s("b-broadcast-setup", {
      note: "방송 시작: 'ELDEN RING™' 창을 고르고 로컬 랜 호스팅인 상태",
      viewport: { width: 1100, height: 860 },
      hash: "#/broadcast",
      steps: [
        { waitFor: { text: "ELDEN RING™" } },
        { click: { text: "ELDEN RING™" } },
        { click: { text: "로컬 랜", exact: true } },
        { wait: 300 },
      ],
    }),
    s("b-broadcast-setup-server", {
      note: "방송 시작 기본 선택: 첫 서버(우리집)는 연결 실패, '민수 PC'만 연결 → 추가한 서버 · 민수 PC가 골라진 상태",
      viewport: { width: 1100, height: 860 },
      connected: [minsu],
      mock: {
        connect_server: connectPerServer(fx.live, {
          [home.id]: { error: corpRefused },
          [corp.id]: { error: corpRefused },
        }),
      },
      steps: [
        // 홈에서 연결 상태가 정해진 뒤 방송 화면으로 간다.
        { waitFor: tabIn(home, "offline") },
        { waitFor: tabIn(minsu, "connected") },
        { wait: 300 },
        { hash: "#/broadcast" },
        { waitFor: { text: "ELDEN RING™" } },
        { waitFor: { text: "60fps · 민수 PC" } },
        { wait: 300 },
      ],
    }),
    s("b-broadcast-setup-no-encoder", {
      note: "방송 시작: 하드웨어 H.264 인코더가 없는 PC(video_encoder null) → 시작 단추를 막고 안내(시안 없음, D-103)",
      viewport: { width: 1100, height: 860 },
      hash: "#/broadcast",
      mock: { video_encoder: null },
      steps: [
        { waitFor: { text: "ELDEN RING™" } },
        { click: { text: "ELDEN RING™" } },
        { waitFor: { text: "찾지 못해 방송할 수 없습니다" } },
        { wait: 200 },
      ],
    }),
    s("b-broadcast-setup-low", {
      note: "방송 시작: 비트레이트 1.5 Mbps를 쳐서 '부족' 구간과 뭉개짐 경고(시안 없음, D-074)",
      viewport: { width: 1100, height: 980 },
      hash: "#/broadcast",
      steps: [
        { waitFor: { text: "ELDEN RING™" } },
        { click: { text: "ELDEN RING™" } },
        { fill: { label: "비트레이트", exact: true }, value: "1.5" },
        { press: "Enter" },
        { waitFor: { text: "뭉개지고" } },
        { wait: 200 },
      ],
    }),
    s("b-broadcast-setup-high", {
      note: "방송 시작: QHD + 60 + 20 Mbps '충분'(바 끝 25 Mbps), 로컬 랜 업로드 경고(시안 없음, D-074)",
      viewport: { width: 1100, height: 980 },
      hash: "#/broadcast",
      steps: [
        { waitFor: { text: "ELDEN RING™" } },
        { click: { text: "ELDEN RING™" } },
        { click: { text: "로컬 랜", exact: true } },
        { click: { text: "QHD", exact: true } },
        { fill: { label: "비트레이트", exact: true }, value: "20" },
        { press: "Tab" },
        { waitFor: { text: "업로드가 20 Mbps" } },
        { wait: 200 },
      ],
    }),
    s("b-live", {
      note: "방송 중: 직접 호스팅, 포트 7884, UPnP 열림, Discord 빼는 중, 시청자 2명, 비밀번호 걸림",
      viewport: { width: 1100, height: 900 },
      hash: "#/broadcast",
      mock: { broadcast_status: fx.broadcastLive },
      steps: [{ waitFor: { text: "공유 코드 복사" } }, { wait: 300 }],
    }),
    s("b-live-empty", {
      note: "방송 중: 시청자 없음(안내와 Tip), '공유 코드 복사' 단추",
      viewport: { width: 1100, height: 900 },
      hash: "#/broadcast",
      mock: { broadcast_status: { ...fx.broadcastLive, viewers: [] } },
      steps: [{ waitFor: { text: "아직 시청자가 없습니다." } }, { wait: 300 }],
    }),
    s("b-live-viewers-many", {
      note: "방송 중: 시청자가 많음. 닉네임 블록이 옆으로 쌓이다 줄을 바꾸고, 칸 높이를 늘리지 않고 안에서 스크롤. 긴 이름은 말줄임",
      viewport: { width: 1100, height: 900 },
      hash: "#/broadcast",
      mock: { broadcast_status: manyViewers },
      steps: [{ waitFor: { text: "시청자 40명", exact: true } }, { wait: 300 }, { eval: viewerChipsWrapAndScroll }],
    }),
    s("b-live-viewers-narrow", {
      note: "b-live-viewers-many를 창 최소 너비(800)에서",
      viewport: { width: 800, height: 900 },
      hash: "#/broadcast",
      mock: { broadcast_status: manyViewers },
      steps: [{ waitFor: { text: "시청자 40명", exact: true } }, { wait: 300 }, { eval: viewerChipsWrapAndScroll }],
    }),
    s("b-live-test-source", {
      note: "방송 중(테스트 패턴, 시청자 6명): 화면 전환 단추가 없으면 미리 보기 카드에 제목 줄이 없다. 블록이 칸에 다 들어간다",
      viewport: { width: 1100, height: 900 },
      hash: "#/broadcast",
      mock: {
        broadcast_status: {
          ...fx.broadcastLive,
          sourceId: "test",
          sourceName: "Test pattern",
          sourceKind: "test",
          viewers: manyViewers.viewers.slice(0, 6),
        },
      },
      steps: [{ waitFor: { text: "시청자 6명", exact: true } }, { wait: 300 }, { eval: noLookPanelHead }],
    }),
    s("b-live-server", {
      note: "방송 중: 추가한 서버(위쪽 바에 서버 이름, 포트·UPnP 안내 없음)",
      viewport: { width: 1100, height: 900 },
      hash: "#/broadcast",
      mock: {
        broadcast_status: {
          ...fx.broadcastLive,
          hosting: "server",
          key: fx.servers.home.id,
          serverName: fx.servers.home.name,
          port: null,
          requestedPort: null,
          upnp: null,
        },
      },
      steps: [{ waitFor: { text: "공유 코드 복사" } }, { wait: 300 }],
    }),
    s("b-live-quality", {
      note: "방송 중 화질 변경: 비트레이트 20 Mbps를 치고 Enter → 바로 적용(적용됨), '충분' + 시청자 2명 업로드 경고(시안 없음, D-074)",
      viewport: { width: 1100, height: 1240 },
      hash: "#/broadcast",
      mock: {
        broadcast_status: fx.broadcastLive,
        update_broadcast: fn((args, _ctx, d) => ({ ...d, settings: args.settings }), fx.broadcastLive),
      },
      steps: [
        { waitFor: { text: "공유 코드 복사" } },
        { fill: { label: "비트레이트", exact: true }, value: "20" },
        { press: "Enter" },
        { waitFor: { text: "적용됨" } },
        { waitFor: { text: "지금 2명이면 40 Mbps" } },
        { wait: 200 },
      ],
    }),
    s("b-live-switch", {
      note: "방송 중 화면 전환(D-086): '화면 전환'을 눌러 대화 상자를 열고 Chrome 창을 고른 상태(앱 소리 안내)",
      viewport: { width: 1100, height: 900 },
      hash: "#/broadcast",
      mock: { broadcast_status: fx.broadcastLive },
      steps: [
        { waitFor: { text: "공유 코드 복사" } },
        { click: { text: "화면 전환", exact: true } },
        { waitFor: { text: "YouTube - Chrome" } },
        { click: { text: "YouTube - Chrome" } },
        { waitFor: { text: "소리는 이 앱의 소리만 보냅니다." } },
        { wait: 300 },
      ],
    }),
    s("b-live-capture-paused", {
      note: "방송 중인 창이 최소화됨(capturePaused): 미리 보기 아래에 '방송 중인 창이 최소화되어 시청자 화면이 멈췄습니다.' 안내와 Tip '창을 다시 띄워 보아요.'",
      viewport: { width: 1100, height: 900 },
      hash: "#/broadcast",
      mock: { broadcast_status: { ...fx.broadcastLive, capturePaused: true } },
      steps: [{ waitFor: { text: "공유 코드 복사" } }, { waitFor: { text: "창을 다시 띄워 보아요." } }, { wait: 300 }],
    }),
    s("b-live-notices", {
      note: "방송 중: 포트 7885 대체, UPnP 이중 NAT, Discord 실행 중 아님",
      viewport: { width: 1100, height: 1000 },
      hash: "#/broadcast",
      mock: { broadcast_status: fx.broadcastNotices },
      steps: [{ waitFor: { text: "공유 코드 복사" } }, { wait: 300 }],
    }),
    s("b-update-available", {
      note: "새 버전 있음: 위쪽 바 설정 왼쪽에 초록 내려받기 아이콘 단추(창 최소 너비 800, 방송 중)",
      viewport: { width: 800, height: 560 },
      mock: {
        broadcast_status: fx.broadcastLive,
        update_status: { phase: "available", version: "0.2.0", delivery: "install" },
      },
      steps: [
        ...homeReady,
        { waitFor: topUpdateIs("업데이트 0.2.0") },
        { wait: 200 },
        topUpdateIconOnly,
        topBarOneRow,
      ],
    }),
    s("b-update-narrow", {
      note: "창 최소 너비 800에서 위쪽 바가 가장 붐빌 때: 탭 여럿, 이름이 긴 서버로 10시간째 방송 중, 설치를 기다리는 업데이트 단추(다시 시작 아이콘). 한 줄이고 + 단추가 보여야 한다.",
      viewport: { width: 800, height: 560 },
      mock: {
        ...mixedTabs.mock,
        broadcast_status: {
          ...fx.broadcastLive,
          hosting: "server",
          key: "unsaved",
          serverName: "이름이 아주 아주 긴 우리 동아리 방송 서버",
          startedAt: fx.broadcastLive.startedAt - 36_000,
          port: null,
          requestedPort: null,
          upnp: null,
        },
        update_status: { phase: "ready", version: "10.20.30" },
      },
      steps: [
        ...homeReady,
        { waitFor: tabIn(club, "fingerprint") },
        { waitFor: topUpdateIs("설치하고 다시 시작") },
        { wait: 200 },
        topUpdateIconOnly,
        topBarOneRow,
        addButtonPinned,
      ],
    }),
    s("b-update-confirm", {
      note: "방송 중에 업데이트를 누름: 다시 시작하면 끊긴다는 확인",
      mock: {
        broadcast_status: fx.broadcastLive,
        update_status: { phase: "available", version: "0.2.0", delivery: "install" },
        install_update: fn((args) => (args.acknowledged === "broadcast" ? null : "broadcast")),
      },
      steps: [
        ...homeReady,
        { click: topUpdateIs("업데이트 0.2.0") },
        { waitFor: { text: "앱이 다시 시작되어 방송이 끊깁니다." } },
        { wait: 200 },
      ],
    }),
    s("b-update-downloading", {
      note: "업데이트를 누른 뒤: 위쪽 바에 42%만큼 채운 누를 수 없는 진행 고리(진행률 글자는 접근 이름·설명)",
      ...topDownloading(42),
    }),
    s("b-update-downloading-start", {
      note: "내려받기 시작(크기를 아직 모름): 비어 있는 진행 고리",
      ...topDownloading(null),
    }),
    s("b-update-downloading-end", {
      note: "내려받기 끝 무렵: 거의 다 채운 진행 고리(96%)",
      ...topDownloading(96),
    }),
    s("b-update-installing", {
      note: "다 내려받고(100%) 설치하는 중: 같은 고리의 짧은 호가 돈다(누를 수 없음)",
      ...(() => {
        const base = topDownloading(100);
        return {
          ...base,
          steps: [
            ...base.steps,
            { emit: ["update-status", { phase: "installing", version: "0.2.0" }] },
            { waitFor: { css: 'header button[aria-label="업데이트 설치하는 중"]:disabled' } },
            { wait: 300 },
            topUpdateIconOnly,
            topUpdateSameRingSpins,
          ],
        };
      })(),
    }),
    s("b-update-failed", {
      note: "위쪽 바의 빨간 경고 아이콘을 누르면 업데이트 실패 대화 상자: 서명이 맞지 않음, 조언(Tip)과 릴리스 페이지·다시 시도",
      mock: { update_status: { phase: "failed", version: "0.2.0", reason: "verify" } },
      steps: [
        ...homeReady,
        { waitFor: topUpdateIs("업데이트 실패") },
        topUpdateIconOnly,
        { click: topUpdateIs("업데이트 실패") },
        { waitFor: { text: "내려받은 파일의 서명이 맞지 않아 설치하지 않았습니다." } },
        { wait: 200 },
      ],
    }),
  ];
}
