<script lang="ts">
  import { onAirRoute } from "$lib/broadcast";
  import { t } from "$lib/i18n/index.svelte";
  import { onAir } from "$lib/stores/broadcast.svelte";
  import { serverById } from "$lib/stores/servers.svelte";
  import Icon from "../Icon.svelte";

  // 위쪽 바의 송출 방식 표시. 방송 중에만 보인다. 서버 이름을 바꾸면 바로 반영된다.
  const status = $derived(onAir.status);
  const route = $derived(status ? onAirRoute(status, serverById(status.key)) : null);
</script>

{#if route}
  <span class="route" title={route.title}>
    <Icon name={route.icon} size={14} />
    <span class="sr-only">{t("shell.routeLabel")}</span>
    <span class="text">{route.text}</span>
  </span>
{/if}

<style>
  .route {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--text-2);
  }

  .text {
    /* 가장 좁은 창(800px)에서도 긴 서버 이름 때문에 위쪽 바가 두 줄이 되지 않게 창 너비에 따라 줄인다. */
    max-width: clamp(96px, 14vw, 180px);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
