<script lang="ts">
  import { app, ensureThumb } from "$lib/app.svelte";
  import { formatAge, qualityLabel } from "$lib/format";
  import { hueFor } from "$lib/hue";
  import { t } from "$lib/i18n/index.svelte";
  import type { BroadcastView } from "$lib/types";
  import Icon from "./Icon.svelte";

  // 홈의 방송 타일(02): 16:9 썸네일(없으면 무늬), LIVE·방송한 시간, 비밀번호 배지, 시청자 수, 이름과 화질.
  let { serverKey, b, now, onopen }: { serverKey: string; b: BroadcastView; now: number; onopen: () => void } = $props();

  const h = $derived(hueFor(b.broadcasterId));
  const thumb = $derived(app.thumbs[serverKey + "/" + b.broadcasterId]);

  $effect(() => {
    void ensureThumb(serverKey, b.broadcasterId, b.thumbnail);
  });
</script>

<button type="button" class="tile" onclick={onopen}>
  <span class="frame dots" style="--h: {h}">
    {#if thumb && !b.locked}
      <img src={thumb.image} alt="" />
    {:else if b.locked}
      <span class="lock" aria-hidden="true" style:background="oklch(0.32 0.04 {h})" style:color="oklch(0.8 0.06 {h})"
        ><Icon name="lock" size={26} /></span
      >
    {/if}
    <span class="tl">
      <span class="badge live">LIVE</span>
      <span class="badge dark">{formatAge(b.startedAt, now)}</span>
    </span>
    {#if b.locked}
      <span class="tr" role="img" aria-label={t("home.locked")}
        ><span class="badge dark"><Icon name="lock" size={13} /></span></span
      >
    {/if}
    <span class="br"><span class="badge dark"><Icon name="eye" size={13} /><span>{t("common.viewers", { count: b.viewers })}</span></span></span>
  </span>
  <span class="meta">
    <span class="name">{b.broadcasterName}</span>
    <span class="quality">{qualityLabel(b)}</span>
  </span>
</button>

<style>
  .tile {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    width: 100%;
    text-align: left;
  }

  .frame {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
  }

  .frame img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .lock {
    width: 60px;
    height: 60px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
  }

  .tl,
  .tr,
  .br {
    position: absolute;
    display: flex;
    gap: 6px;
  }

  .tl {
    top: 10px;
    left: 10px;
  }

  .tr {
    top: 10px;
    right: 10px;
  }

  .br {
    bottom: 10px;
    right: 10px;
  }

  .meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .name {
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .quality {
    font-size: 13px;
    color: var(--text-2);
    line-height: 1.5;
  }
</style>
