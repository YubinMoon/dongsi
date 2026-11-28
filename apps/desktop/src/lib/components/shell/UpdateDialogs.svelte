<script lang="ts">
  import { onMount } from "svelte";
  import { appUpdate, initUpdateState, installUpdate, openUpdatePage } from "$lib/stores/update.svelte";
  import { failureText, restartWarning } from "$lib/update";
  import Dialog from "../Dialog.svelte";
  import Icon from "../Icon.svelte";
  import Tip from "../Tip.svelte";

  // 업데이트의 확인·실패 대화 상자. 단추가 여러 곳에 있어 레이아웃에 하나만 둔다(분리 시청 창 포함).
  const failure = $derived(
    appUpdate.status.phase === "failed" ? failureText(appUpdate.status.reason) : null,
  );

  onMount(() => void initUpdateState());
</script>

<Dialog bind:open={appUpdate.confirmOpen} title="업데이트하고 다시 시작" width={420}>
  <p class="main">{restartWarning(appUpdate.activity)}</p>

  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (appUpdate.confirmOpen = false)}>취소</button>
    <button type="button" class="btn danger" onclick={() => installUpdate(appUpdate.activity)}>업데이트</button>
  {/snippet}
</Dialog>

<Dialog bind:open={appUpdate.failureOpen} title="업데이트 실패" width={420}>
  {#if failure}
    <p class="main" role="alert">{failure.message}</p>
    <Tip>{failure.tip}</Tip>
  {/if}

  {#snippet actions()}
    <button type="button" class="btn" onclick={openUpdatePage}>
      <Icon name="external" size={15} />릴리스 페이지 열기
    </button>
    <button type="button" class="btn primary" onclick={() => installUpdate(null)}>다시 시도</button>
  {/snippet}
</Dialog>

<style>
  .main {
    font-size: 14px;
    text-wrap: pretty;
  }
</style>
