<script lang="ts">
  import { appUpdate, pressUpdate } from "$lib/stores/update.svelte";
  import { updateIconButton } from "$lib/update";
  import Icon from "../Icon.svelte";

  /** 진행률이 없을 때(설치하는 중) 돌리는 호의 길이(원둘레의 %) */
  const SPIN_ARC = 28;

  const view = $derived(updateIconButton(appUpdate.status));
</script>

<!-- 위쪽 바에는 글자 없이 아이콘만 둔다. 버전·진행률은 aria-label과 title로 알린다. -->
{#if view}
  <button
    type="button"
    class="icon-btn update {view.kind}"
    title={view.title}
    aria-label={view.label}
    disabled={view.kind === "busy"}
    onclick={pressUpdate}
  >
    {#if view.kind === "busy"}
      <!-- 고리 하나로: 내려받는 중에는 12시 방향부터 받은 만큼 채우고, 진행률이 없으면 짧은 호가 돈다. -->
      <svg
        class="ring"
        class:spin={view.progress === undefined}
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <circle class="track" cx="12" cy="12" r="9" />
        <circle
          class="arc"
          cx="12"
          cy="12"
          r="9"
          pathLength="100"
          stroke-dasharray="100"
          stroke-dashoffset={100 - (view.progress ?? SPIN_ARC)}
        />
      </svg>
    {:else if view.icon}
      <Icon name={view.icon} size={18} strokeWidth={2.2} />
    {/if}
  </button>
{/if}

<style>
  /* 배경 칠 없이 아이콘 색으로 강조한다. hover 바탕과 focus 고리는 다른 아이콘 단추와 같다. */
  .update.highlight {
    color: var(--green);
  }

  .update.highlight:hover:not(:disabled) {
    color: var(--green-text);
  }

  /* 새 버전: 아이콘 둘레에 은은한 빛 */
  .update.highlight :global(svg) {
    filter: drop-shadow(0 0 4px rgba(76, 195, 138, 0.7));
  }

  .update.failed,
  .update.failed:hover:not(:disabled) {
    color: var(--red-dot-2);
  }

  /* 진행 중에는 누를 수 없지만 고리는 흐리게 하지 않는다. */
  .update.busy:disabled {
    opacity: 1;
  }

  .ring {
    transform: rotate(-90deg);
  }

  .ring circle {
    stroke-width: 3;
  }

  .track {
    stroke: var(--line-input);
  }

  .arc {
    stroke: var(--green);
    transition: stroke-dashoffset 0.2s linear;
  }

  .spin {
    animation: spin 0.9s linear infinite;
  }

  @keyframes spin {
    from {
      transform: rotate(-90deg);
    }
    to {
      transform: rotate(270deg);
    }
  }

  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }

  /* 움직임을 줄이는 설정이면 돌지 않고 천천히 깜빡인다(Spinner.svelte와 같다). */
  @media (prefers-reduced-motion: reduce) {
    .arc {
      transition: none;
    }

    .spin {
      animation: pulse 1.8s ease-in-out infinite;
    }
  }
</style>
