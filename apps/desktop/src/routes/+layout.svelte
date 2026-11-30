<script lang="ts">
  import "pretendard/dist/web/variable/pretendardvariable.css";
  import "../app.css";
  import { onMount, untrack } from "svelte";
  import { goto, preloadCode } from "$app/navigation";
  import { page } from "$app/state";
  import { listen } from "@tauri-apps/api/event";
  import { api } from "$lib/api";
  import { hideBootScreenWhenReady, labelBootScreen } from "$lib/boot";
  import AddServerDialog from "$lib/components/AddServerDialog.svelte";
  import NameSetup from "$lib/components/NameSetup.svelte";
  import { initLanguage, t } from "$lib/i18n/index.svelte";
  import ReportDialog from "$lib/components/ReportDialog.svelte";
  import TopBar from "$lib/components/shell/TopBar.svelte";
  import UpdateDialogs from "$lib/components/shell/UpdateDialogs.svelte";
  import Toasts from "$lib/components/Toasts.svelte";
  import { warmUpWebRtc } from "$lib/rtcWarmup";
  import { initBroadcastState, refreshBroadcastStatus } from "$lib/stores/broadcast.svelte";
  import { initConnections, startAutoConnect, syncConnected } from "$lib/stores/connections.svelte";
  import { watchHref } from "$lib/serverScreen";
  import { applyFirstRun } from "$lib/stores/firstRun.svelte";
  import { initServerEvents, refreshServers } from "$lib/stores/servers.svelte";
  import { ui } from "$lib/stores/ui.svelte";
  import type { Settings } from "$lib/types";
  import { isPopoutWindow } from "$lib/watch";

  let { children } = $props();

  /** 새 창으로 연 시청 화면: 이 창은 다른 화면으로 가지 않는다. */
  const popout = isPopoutWindow();

  const routeId = $derived(page.route.id);
  /** 시청 화면과 분리 창은 위쪽 바 없이 창을 꽉 채운다. */
  const full = $derived(popout || routeId?.startsWith("/watch") === true);

  /** 이름을 정해야 하면 그 설정. 이름 입력 화면이 다른 화면 대신 뜬다. */
  let nameSetup = $state<Settings | null>(null);
  /** 화면을 그려도 된다(언어를 정한 뒤). 분리 창은 메인 창에서 열리므로 이름을 다시 묻지 않는다. */
  let entered = $state(false);
  /** 화면에 들어간 뒤에 시작할 일(onMount가 채운다) */
  let afterEnter = () => {};

  function enter() {
    nameSetup = null;
    entered = true;
    afterEnter();
  }

  /**
   * Discord "참가" 단추로 받은 방송의 시청 화면을 연다(discord.rs). 시청 화면은 처음 열릴 때만 방송을 고르므로
   * 다른 방송을 보던 중이면 홈을 거쳐 연다.
   */
  async function openDiscordJoin() {
    const join = await api.takeDiscordJoin().catch(() => null);
    if (!join) return;
    await refreshServers();
    if (location.hash.startsWith("#/watch")) await goto("#/");
    await goto(watchHref(join.serverId, join.broadcasterId));
  }

  onMount(() => {
    void initConnections();
    void initBroadcastState();
    void initServerEvents();
    const serversRead = refreshServers();
    let disposed = false;
    let unlistenJoin: (() => void) | undefined;
    // 서버에 접속하는 일(Hello에 이름이 들어간다)은 이름이 정해진 뒤에 시작한다. 분리 시청 창은 메인 창과 같은
    // 연결(백엔드 허브)을 쓰므로 하지 않는다.
    afterEnter = () => {
      if (popout || disposed) return;
      // 저장한 서버에 알아서 연결해 둔다(홈 "방송 중", D-071).
      void serversRead.then(startAutoConnect);
      // Discord가 dongsi를 띄웠다면 참가가 첫 화면보다 먼저 와 있으므로(백엔드가 가져갈 때까지 둔다),
      // 듣기 시작한 뒤 한 번 가져와 본다.
      void listen("discord-join", () => void openDiscordJoin()).then((unlisten) => {
        if (disposed) return unlisten();
        unlistenJoin = unlisten;
        void openDiscordJoin();
      });
    };
    // 화면 언어(저장한 값, 없으면 시스템 언어)를 정한 뒤에 첫 화면을 그린다(문구가 한 번 바뀌어 보이지 않게, 분리 창도).
    // 이름을 정해야 하면 이름 입력 화면부터 띄운다. 설정을 읽지 못하면 시스템 언어로 하고 막지 않는다.
    const nameRead = api.getSettings().then(
      (settings) => {
        initLanguage(settings.language);
        labelBootScreen(t("boot.loading"));
        if (popout) return enter();
        applyFirstRun(settings.firstRunDone);
        if (settings.needsDisplayName) nameSetup = settings;
        else enter();
      },
      (e: unknown) => {
        console.warn("설정을 읽지 못했습니다", e);
        initLanguage(null);
        labelBootScreen(t("boot.loading"));
        enter();
      },
    );

    // 시작 화면(app.html의 #boot)을 걷고 메인 창을 보인다(숨겨서 만든다, splash.rs). 서버 목록, 언어·이름을 물을지,
    // 글꼴을 기다려(최대 0.8초, src/lib/boot.ts) 첫 화면이 "불러오는 중…"·대체 글꼴로 한 번 바뀌어 보이지 않게 한다.
    void hideBootScreenWhenReady([serversRead, nameRead, document.fonts?.load('15px "Pretendard Variable"')])
      .then(() => api.appReady())
      .catch((e: unknown) => console.warn("app_ready를 부르지 못했습니다", e));

    // 첫 시청 예열: 첫 RTCPeerConnection 생성이 약 350ms 걸리므로(src/lib/rtcWarmup.ts) 앱이 한가할 때 미리 한 번 만든다.
    // 시청 화면 코드도 미리 불러 둔다(첫 이동 때 모듈을 받아 해석하는 시간. 개발 모드에서는 vite가 처음 변환하느라 1초 넘게 걸렸다).
    // 해시 라우터라 경로를 해시로 준다(`get_url_path`가 url.hash를 본다). 매개변수 값은 아무것이나 된다.
    // 화면 표시를 늦추지 않는 것이 목적이라 시작하고 1.5초 뒤, 브라우저가 한가할 때(requestIdleCallback, 없으면 바로) 한다.
    // 분리 창이거나 시작 경로가 시청 화면이면 그 화면이 바로 PC를 만들 테니 하지 않는다.
    let warmTimer: ReturnType<typeof setTimeout> | undefined;
    if (!popout && !location.hash.startsWith("#/watch")) {
      warmTimer = setTimeout(() => {
        const warm = () => {
          warmUpWebRtc();
          preloadCode("/#/watch/_/_").catch(() => {});
        };
        if (typeof requestIdleCallback === "function") requestIdleCallback(warm);
        else warm();
      }, 1500);
    }

    return () => {
      disposed = true;
      clearTimeout(warmTimer);
      unlistenJoin?.();
    };
  });

  // 화면을 옮길 때마다: 백엔드의 연결 목록·방송 상태와 맞춘다.
  $effect(() => {
    void page.url.href;
    untrack(() => {
      void syncConnected();
      void refreshBroadcastStatus();
    });
  });
</script>

{#if nameSetup}
  <NameSetup settings={nameSetup} ondone={enter} />
{:else if entered}
  <div class="shell" class:full>
    {#if !full}
      <TopBar />
    {/if}
    <main>
      {@render children()}
    </main>
  </div>

  <AddServerDialog bind:open={ui.addServerOpen} />
  <UpdateDialogs />
  <ReportDialog />
{/if}
<Toasts />

<style>
  .shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  main {
    flex: 1;
    min-width: 0;
  }

  /* 위쪽 바가 없는 화면: 여백 없이 창을 채운다. */
  .shell.full main {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }
</style>
