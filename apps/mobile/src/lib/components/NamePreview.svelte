<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import { initial, normalizeNickname } from "$lib/nickname";
  import { hueFor } from "$lib/hue";
  import Icon from "./Icon.svelte";

  // "다른 사람에게는 이렇게 보입니다" 미리 보기(01·28). compact는 설정 화면의 작은 모양이다.
  let { name, compact = false }: { name: string; compact?: boolean } = $props();
  const shown = $derived(normalizeNickname(name));
  const h = $derived(hueFor(shown || "?"));
</script>

<div class="row" class:compact>
  <span class="avatar" aria-hidden="true" style:background="oklch(0.72 0.11 {h})" style:color="oklch(0.22 0.04 {h})"
    >{initial(shown)}</span
  >
  <span class="name">{shown || t("displayName.placeholder")}</span>
  <span class="watching"><Icon name="eye" size={15} /><span>{t("displayName.watching")}</span></span>
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .row.compact {
    padding: 0;
    background: none;
    box-shadow: none;
  }

  .avatar {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: 16px;
    font-weight: 700;
    line-height: 1;
  }

  .compact .avatar {
    width: 36px;
    height: 36px;
    font-size: 14px;
  }

  .name {
    min-width: 0;
    flex: 1;
    font-size: 16px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .compact .name {
    font-size: 15px;
  }

  .watching {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 13px;
    color: var(--text-2);
  }
</style>
