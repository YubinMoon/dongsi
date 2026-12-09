<script lang="ts">
  import "pretendard/dist/web/variable/pretendardvariable.css";
  import "../app.css";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { api } from "$lib/api";
  import { app, connectAll, loadApp, startEvents } from "$lib/app.svelte";
  import NameSetup from "$lib/components/NameSetup.svelte";
  import Toast from "$lib/components/Toast.svelte";
  import UpdateSheet from "$lib/components/UpdateSheet.svelte";
  import { initLanguage, t } from "$lib/i18n/index.svelte";
  import { watchInsets } from "$lib/insets";
  import { checkForUpdate, checkIfDue } from "$lib/update.svelte";

  let { children } = $props();

  /** 앱 정보를 읽었다(언어를 정한 뒤 화면을 그린다). */
  let ready = $state(false);
  let loadError = $state<string | null>(null);

  const watching = $derived(page.route.id?.startsWith("/watch") === true);

  // 시청 화면 밖은 세로로 고정하고 시스템 바를 보인다(시청 화면은 스스로 정한다).
  $effect(() => {
    if (watching) return;
    void api.orientation("portrait").catch(() => {});
    void api.immersive(false).catch(() => {});
  });

  function hideBoot() {
    const el = document.getElementById("boot");
    if (!el || el.classList.contains("hide")) return;
    el.setAttribute("aria-label", t("boot.loading"));
    el.classList.add("hide");
    setTimeout(() => el.remove(), 220);
  }

  onMount(() => {
    const stopInsets = watchInsets();
    loadApp()
      .then((info) => {
        initLanguage(info.language);
        ready = true;
        void startEvents();
        if (!info.needsDisplayName) connectAll();
        // 새 버전 확인(30 팝업은 홈에서 뜬다). 앱이 오래 백그라운드에 있다가 홈으로 돌아오면 다시 확인한다.
        void checkForUpdate();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible" && page.route.id === "/") checkIfDue();
        });
      })
      .catch((err) => {
        loadError = String(err?.message ?? err);
      })
      .finally(() => requestAnimationFrame(hideBoot));
    return stopInsets;
  });

  function nameDone(name: string) {
    if (app.info) app.info = { ...app.info, displayName: name, needsDisplayName: false };
    connectAll();
  }
</script>

{#if loadError}
  <main class="screen fatal"><p>{loadError}</p></main>
{:else if ready && app.info}
  {#if app.info.needsDisplayName}
    <NameSetup done={nameDone} />
  {:else}
    {@render children()}
  {/if}
  <UpdateSheet />
{/if}
<Toast />

<style>
  .fatal {
    justify-content: center;
    padding: 24px;
    color: var(--red-text);
  }
</style>
