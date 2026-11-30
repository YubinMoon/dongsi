<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import Notice from "./Notice.svelte";
  import Panel from "./Panel.svelte";
  import Tip from "../Tip.svelte";
  import { shareNotices, viewerRows } from "$lib/broadcast";
  import type { BroadcastStatus } from "$lib/types";

  let { status, style }: { status: BroadcastStatus; style?: string } = $props();

  const rows = $derived(viewerRows(status.viewers));
  const notices = $derived(shareNotices(status));
</script>

<Panel title={t("live.viewers", { count: rows.length })} {style}>
  {#if rows.length === 0}
    <div class="empty">
      <p>{t("live.noViewers")}</p>
      <Tip>{t("live.noViewersTip")}</Tip>
    </div>
  {:else}
    <!-- 닉네임 블록은 들어온 순서대로 옆으로 쌓고 넘치면 줄을 바꾼다. 칸의 높이를 늘리지 않고 남는 자리 안에서 스크롤한다. -->
    <div class="viewers">
      <ul aria-label={t("live.viewerList")}>
        {#each rows as v (v.id)}
          <li title={v.label}>{v.label}</li>
        {/each}
      </ul>
    </div>
  {/if}

  {#each notices as n (n.id)}
    <Notice tone={n.tone} icon={n.tone === "ok" ? "check" : "alert"} boxed={n.tone === "warn"}>
      {n.text}{#if n.code}<span class="mono code">{n.code}</span>{/if}
    </Notice>
  {/each}
</Panel>

<style>
  .empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    min-height: 160px;
    font-size: 13px;
    color: var(--text-2);
    text-align: center;
  }

  .viewers {
    position: relative;
    flex: 1;
    min-height: 160px;
  }

  ul {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    flex: none;
    max-width: min(180px, 100%);
    overflow: hidden;
    padding: 8px 12px;
    border-radius: var(--r-btn);
    background: var(--s2);
    font-size: 13px;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .code {
    font-size: 12px;
  }
</style>
