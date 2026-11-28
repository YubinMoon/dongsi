<script lang="ts">
  import { appUpdate, pressUpdate } from "$lib/stores/update.svelte";
  import { updateButton } from "$lib/update";
  import Icon from "../Icon.svelte";
  import Spinner from "../Spinner.svelte";

  const view = $derived(updateButton(appUpdate.status));
</script>

{#if view}
  <button
    type="button"
    class="btn update {view.kind}"
    class:danger-soft={view.kind === "failed"}
    title={view.title}
    aria-label={view.label}
    disabled={view.kind === "busy"}
    onclick={pressUpdate}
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
</style>
