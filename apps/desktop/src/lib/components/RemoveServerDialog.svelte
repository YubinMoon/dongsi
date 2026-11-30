<script lang="ts">
  import { api } from "$lib/api";
  import { errorMessage } from "$lib/errors";
  import { t } from "$lib/i18n/index.svelte";
  import { disconnect } from "$lib/stores/connections.svelte";
  import { refreshServers } from "$lib/stores/servers.svelte";
  import { toast } from "$lib/toast.svelte";
  import type { ServerView } from "$lib/types";
  import Dialog from "./Dialog.svelte";
  import Icon from "./Icon.svelte";

  let {
    open = $bindable(false),
    server,
    ondone,
  }: {
    open?: boolean;
    server: ServerView | null;
    ondone?: () => void;
  } = $props();

  let error = $state<string | null>(null);
  let busy = $state(false);

  $effect(() => {
    if (open) {
      error = null;
      busy = false;
    }
  });

  async function remove() {
    if (!server || busy) return;
    const { id, name } = server;
    busy = true;
    error = null;
    try {
      await api.removeServer(id);
      // 이쪽 연결 상태를 지우고 자동 연결도 멈춘다(연결은 remove_server가 이미 닫았다). 탭은 목록을 다시 읽으면 사라진다.
      await disconnect(id, { localOnly: true });
      await refreshServers();
      toast(t("removeServer.removed", { name }), "success");
      open = false;
      ondone?.();
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog bind:open title={t("removeServer.title")} width={420}>
  {#if server}
    <div class="text">
      <p class="main">{t("removeServer.confirm", { name: server.name })}</p>
      <p class="sub">{t("removeServer.passwordsToo")}</p>
    </div>
  {/if}
  {#if error}<p class="err" role="alert">{error}</p>{/if}

  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (open = false)}>{t("common.cancel")}</button>
    <button type="button" class="btn danger" disabled={busy || !server} onclick={remove}>
      <Icon name="trash" size={15} />{t("removeServer.remove")}
    </button>
  {/snippet}
</Dialog>

<style>
  .text {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .main {
    font-size: 14px;
    text-wrap: pretty;
  }

  .sub {
    font-size: 13px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .err {
    font-size: 13px;
    color: var(--red-text);
  }
</style>
