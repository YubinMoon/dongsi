<script lang="ts">
  import { onMount } from "svelte";
  import { api, writeClipboard } from "$lib/api";
  import { connect, goBack, pendingAdd, refreshServers } from "$lib/app.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import Spinner from "$lib/components/Spinner.svelte";
  import Tip from "$lib/components/Tip.svelte";
  import { errorMessage } from "$lib/errors";
  import { fingerprintBytes } from "$lib/format";
  import { t } from "$lib/i18n/index.svelte";
  import { toast } from "$lib/toast.svelte";

  // 인증서 지문 확인(19): 주소로 추가할 때 처음 접속해 받은 지문을 보이고, 확인하면 저장한다.

  const probe = pendingAdd.probe;
  let busy = $state(false);
  let error = $state<string | null>(null);

  onMount(() => {
    if (!probe) location.hash = "#/add";
  });

  async function copy() {
    if (!probe) return;
    toast((await writeClipboard(probe.fingerprint.full)) ? t("common.copied") : t("common.copyFailed"));
  }

  async function confirm() {
    if (!probe || busy) return;
    busy = true;
    error = null;
    try {
      const id = await api.addServer(probe.addr, pendingAdd.name || null, probe.fingerprint.id);
      pendingAdd.probe = null;
      await refreshServers();
      void connect(id);
      // 추가 화면까지 건너 홈으로 돌아간다.
      if (history.length > 2) history.go(-2);
      else location.hash = "#/";
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<div class="screen">
  <header class="topbar">
    <button type="button" class="icon-btn back" aria-label={t("common.back")} onclick={goBack}><Icon name="arrow-left" size={22} /></button>
    <h1>{t("fingerprint.title")}</h1>
  </header>
  {#if probe}
    <main class="screen-main body">
      <div class="server">
        <span class="server-icon" aria-hidden="true"><Icon name="server" size={22} /></span>
        <div class="server-text">
          <p class="server-name">{pendingAdd.name || probe.addr}</p>
          <p class="mono server-addr">{probe.fullAddr}</p>
        </div>
        <span class="badge warn"><span class="dot"></span><span>{t("fingerprint.firstBadge")}</span></span>
      </div>
      <div class="lead">
        <h2>{t("fingerprint.heading")}</h2>
        <p>{t("fingerprint.body")}</p>
      </div>
      <section class="card fp" aria-label={t("fingerprint.gridLabel")}>
        <div class="fp-head">
          <span class="shield"><Icon name="shield" size={18} /></span>
          <span class="fp-title">{t("fingerprint.cardTitle")}</span>
          <span class="grow"></span>
          <button type="button" class="icon-btn" aria-label={t("fingerprint.copy")} onclick={copy}><Icon name="copy" size={18} /></button>
        </div>
        <div class="grid mono">
          {#each fingerprintBytes(probe.fingerprint.full) as byte, i (i)}<span>{byte}</span>{/each}
        </div>
      </section>
      <Tip>{t("fingerprint.tip")}</Tip>
      {#if error}<p class="field-error" role="alert">{error}</p>{/if}
    </main>
    <div class="actions">
      <button type="button" class="btn primary" disabled={busy} onclick={confirm}>
        {#if busy}<Spinner size={16} border={2} />{:else}<Icon name="check" size={18} />{/if}<span>{t("fingerprint.confirm")}</span>
      </button>
      <button type="button" class="btn" onclick={goBack}>{t("common.cancel")}</button>
    </div>
  {/if}
</div>

<style>
  .back {
    color: var(--text);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 8px 16px 16px;
  }

  .server {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .server-icon {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    background: var(--s3);
    color: var(--text-2);
  }

  .server-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .server-name {
    font-size: 16px;
    font-weight: 650;
    letter-spacing: -0.01em;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .server-addr {
    font-size: 12px;
    color: var(--text-2);
  }

  .lead {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .lead h2 {
    font-size: 20px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }

  .lead p {
    font-size: 14px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .fp {
    display: flex;
    flex-direction: column;
    padding: 0 14px 16px;
  }

  .fp-head {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 48px;
    margin-right: -10px;
  }

  .shield {
    display: inline-flex;
    color: var(--amber-text);
  }

  .fp-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-2);
  }

  .grow {
    flex: 1;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 12px 0;
    padding-top: 4px;
    font-size: 15px;
    font-weight: 600;
    line-height: 1;
    text-align: center;
    user-select: text;
    -webkit-user-select: text;
  }
</style>
