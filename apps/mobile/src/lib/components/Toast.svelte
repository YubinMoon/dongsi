<script lang="ts">
  import { toastState } from "$lib/toast.svelte";
</script>

{#if toastState.text}
  {#key toastState.seq}
    <div class="toast" role="status">{toastState.text}</div>
  {/key}
{/if}

<style>
  .toast {
    position: fixed;
    left: 50%;
    bottom: calc(88px + var(--sa-bottom));
    transform: translateX(-50%);
    z-index: 50;
    max-width: calc(100vw - 48px);
    padding: 10px 16px;
    border-radius: 12px;
    background: var(--s3);
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.12),
      0 12px 32px rgba(0, 0, 0, 0.5);
    font-size: 14px;
    color: var(--text);
    pointer-events: none;
  }
</style>
