<script lang="ts">
  import { onMount } from "svelte";
  import { api } from "$lib/api";
  import { errorMessage } from "$lib/errors";
  import { appUpdate, initUpdateState } from "$lib/stores/update.svelte";
  import { toast } from "$lib/toast.svelte";
  import type { UpdateActivity } from "$lib/types";
  import { failureText, restartWarning, updateButton } from "$lib/update";
  import Dialog from "../Dialog.svelte";
  import Icon from "../Icon.svelte";
  import Spinner from "../Spinner.svelte";
  import Tip from "../Tip.svelte";

  const view = $derived(updateButton(appUpdate.status));
  const failure = $derived(
    appUpdate.status.phase === "failed" ? failureText(appUpdate.status.reason) : null,
  );

  let confirmOpen = $state(false);
  let failureOpen = $state(false);
  /** 확인 대화 상자가 묻는 것: 다시 시작하면 끊기는 일 */
  let activity = $state<UpdateActivity>("watch");

  onMount(() => void initUpdateState());

  async function install(acknowledged: UpdateActivity | null) {
    confirmOpen = false;
    failureOpen = false;
    try {
      const needs = await api.installUpdate(acknowledged);
      if (needs) {
        activity = needs;
        confirmOpen = true;
      }
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function openPage() {
    failureOpen = false;
    try {
      await api.openReleasePage();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  function onclick() {
    if (appUpdate.status.phase === "failed") failureOpen = true;
    else void install(null);
  }
</script>

{#if view}
  <button
    type="button"
    class="btn update {view.kind}"
    class:danger-soft={view.kind === "failed"}
    title={view.title}
    aria-label={view.label}
    disabled={view.kind === "busy"}
    {onclick}
  >
    {#if view.kind === "busy"}
      <Spinner size={14} />
    {:else if view.icon}
      <Icon name={view.icon} size={15} />
    {/if}
    <span class="full num">{view.label}</span>
    <span class="short num">{view.short}</span>
  </button>
{/if}

<Dialog bind:open={confirmOpen} title="업데이트하고 다시 시작" width={420}>
  <p class="main">{restartWarning(activity)}</p>

  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (confirmOpen = false)}>취소</button>
    <button type="button" class="btn danger" onclick={() => install(activity)}>업데이트</button>
  {/snippet}
</Dialog>

<Dialog bind:open={failureOpen} title="업데이트 실패" width={420}>
  {#if failure}
    <p class="main" role="alert">{failure.message}</p>
    <Tip>{failure.tip}</Tip>
  {/if}

  {#snippet actions()}
    <button type="button" class="btn" onclick={openPage}>
      <Icon name="external" size={15} />릴리스 페이지 열기
    </button>
    <button type="button" class="btn primary" onclick={() => install(null)}>다시 시도</button>
  {/snippet}
</Dialog>

<style>
  /* 새 버전이 있다: 초록 바탕과 천천히 퍼지는 고리로 눈에 띄게 한다. */
  .update.highlight,
  .update.highlight:hover:not(:disabled) {
    background: var(--green);
    box-shadow: 0 0 0 3px rgba(76, 195, 138, 0.28);
    color: var(--bg);
    font-weight: 650;
  }

  .update.highlight:hover:not(:disabled) {
    background: var(--green-text);
  }

  .update.highlight {
    animation: attention 2.4s ease-in-out infinite;
  }

  @keyframes attention {
    50% {
      box-shadow: 0 0 0 5px rgba(76, 195, 138, 0.1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .update.highlight {
      animation: none;
    }
  }

  .short {
    display: none;
  }

  /* 좁은 창: 방송 중이면 위쪽 바에 송출 방식·방송 시간도 있어 버전(또는 상태)만 보인다. */
  @media (max-width: 960px) {
    .full {
      display: none;
    }

    .short {
      display: inline;
    }
  }

  .main {
    font-size: 14px;
    text-wrap: pretty;
  }
</style>
