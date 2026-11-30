<script lang="ts">
  import FirstRunBox from "$lib/components/home/FirstRunBox.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import { t } from "$lib/i18n/index.svelte";
  import LiveBroadcasts from "$lib/components/home/LiveBroadcasts.svelte";
  import { firstRunStore } from "$lib/stores/firstRun.svelte";
  import { refreshServers, serverStore } from "$lib/stores/servers.svelte";

  // 홈에는 "방송 중" 목록만 둔다(D-073). 저장한 서버는 위쪽 바 탭에 모두 있다(이름 변경·삭제·다시 연결은 탭 메뉴).
  /** 목록을 읽었고 비어 있으면 처음 실행 상자를 맨 위에 보인다. 닫았거나 서버를 추가한 적이 있으면 보이지 않는다. */
  const firstRun = $derived(
    firstRunStore.done === false && serverStore.loaded && serverStore.error === null && serverStore.list.length === 0,
  );
</script>

<div class="page stack" class:first-run={firstRun}>
  {#if firstRun}
    <FirstRunBox />
  {/if}

  {#if serverStore.error}
    <div class="load-error" role="alert">
      <span>{t("home.loadFailed", { error: serverStore.error })}</span>
      <button type="button" class="btn sm" onclick={refreshServers}>
        <Icon name="refresh" size={13} />{t("home.reload")}
      </button>
    </div>
  {/if}

  <LiveBroadcasts />
</div>

<style>
  .page {
    --gap: 32px;
  }

  /* b-first-run은 위 여백 32, 구획 간격 36 */
  .page.first-run {
    --gap: 36px;
    padding-top: 32px;
  }

  .load-error {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 13px;
    color: var(--red-text);
  }
</style>
