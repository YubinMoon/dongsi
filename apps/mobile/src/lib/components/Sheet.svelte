<script lang="ts">
  import type { Snippet } from "svelte";
  import { t } from "$lib/i18n/index.svelte";

  // 아래에서 올라오는 시트(25·27)와 가운데 대화 상자(26). 바깥(어두운 막)을 누르면 닫는다.
  let {
    label,
    role = "dialog",
    center = false,
    onclose,
    children,
  }: { label: string; role?: "dialog" | "alertdialog"; center?: boolean; onclose: () => void; children: Snippet } =
    $props();

  function onkey(e: KeyboardEvent) {
    if (e.key === "Escape") onclose();
  }
</script>

<svelte:window onkeydown={onkey} />

<button type="button" class="scrim" aria-label={t("common.close")} onclick={onclose}></button>
<div class="panel" class:center {role} aria-label={label} aria-modal="true">
  {#if !center}<span class="handle" aria-hidden="true"></span>{/if}
  {@render children()}
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 30;
    background: var(--scrim);
  }

  .panel {
    position: fixed;
    z-index: 31;
    left: var(--sa-left);
    right: var(--sa-right);
    bottom: 0;
    display: flex;
    flex-direction: column;
    padding: 8px 16px calc(16px + var(--sa-bottom));
    border-radius: 20px 20px 0 0;
    background: var(--s2);
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.1),
      0 -24px 64px rgba(0, 0, 0, 0.55);
    animation: up 160ms ease-out;
  }

  .panel.center {
    left: calc(16px + var(--sa-left));
    right: calc(16px + var(--sa-right));
    bottom: auto;
    top: calc(76px + var(--sa-top));
    gap: 14px;
    padding: 6px 20px 20px;
    border-radius: 16px;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.12),
      0 24px 64px rgba(0, 0, 0, 0.55);
    animation: none;
  }

  .handle {
    align-self: center;
    width: 36px;
    height: 4px;
    margin: 2px 0 10px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.22);
  }

  @keyframes up {
    from {
      transform: translateY(24px);
      opacity: 0.6;
    }
  }
</style>
