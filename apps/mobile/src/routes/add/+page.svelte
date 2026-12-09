<script lang="ts">
  import { goto } from "$app/navigation";
  import { addrList, looksLikeAddress } from "$lib/addr";
  import { api, readClipboard } from "$lib/api";
  import { connect, goBack, pendingAdd, refreshServers, watchIntent } from "$lib/app.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import Spinner from "$lib/components/Spinner.svelte";
  import Tip from "$lib/components/Tip.svelte";
  import { errorCode, errorMessage } from "$lib/errors";
  import { t } from "$lib/i18n/index.svelte";
  import type { InvitePreview } from "$lib/types";

  // 서버 추가(05·06·18): 초대 코드 또는 주소. 주소는 "다음"에서 한 번 접속해 지문을 받아 19 화면으로 간다.

  let tab = $state<"code" | "addr">("code");
  let code = $state("");
  let addr = $state("");
  let sname = $state("");

  let preview = $state<InvitePreview | null>(null);
  let codeError = $state<{ title: string; tip: string } | null>(null);
  let full = $state<string | null>(null);
  let addrError = $state<{ title: string; tip: string } | null>(null);
  let busy = $state(false);
  let submitError = $state<string | null>(null);

  // 초대 코드를 고칠 때마다 읽어 본다(백엔드가 dongsi-core로 해석).
  $effect(() => {
    const text = code.trim();
    submitError = null;
    if (text === "") {
      preview = null;
      codeError = null;
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      api
        .parseInvite(text)
        .then((p) => {
          if (stale) return;
          preview = p;
          codeError = null;
        })
        .catch((err) => {
          if (stale) return;
          preview = null;
          const c = errorCode(err);
          if (c === "inviteNotInvite") {
            codeError = {
              title: t("addServer.notInvite"),
              tip: looksLikeAddress(text) ? t("addServer.looksAddrTip") : t("addServer.notInviteTip"),
            };
          } else if (c === "inviteVersion") {
            codeError = { title: t("addServer.invalidVersion"), tip: t("addServer.invalidVersionTip") };
          } else {
            codeError = { title: t("addServer.damaged"), tip: t("addServer.damagedTip") };
          }
        });
    }, 120);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  });

  // 주소를 고칠 때마다 확인한다.
  $effect(() => {
    const text = addr.trim();
    submitError = null;
    if (text === "") {
      full = null;
      addrError = null;
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      api
        .checkAddr(text)
        .then((f) => {
          if (stale) return;
          full = f;
          addrError = null;
        })
        .catch((err) => {
          if (stale) return;
          full = null;
          const detail = (err?.detail ?? {}) as { port?: string };
          switch (errorCode(err)) {
            case "addrHasScheme":
              addrError = { title: t("addServer.addrScheme"), tip: t("addServer.addrSchemeTip") };
              break;
            case "addrInvalidPort":
              addrError = { title: t("addServer.addrPort", { port: String(detail.port ?? "") }), tip: t("addServer.addrPortTip") };
              break;
            default:
              addrError = { title: t("addServer.addrHost"), tip: t("addServer.addrHostTip") };
          }
        });
    }, 120);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  });

  async function paste() {
    const text = await readClipboard();
    if (text !== null) code = text.trim();
  }

  async function addInvite() {
    if (!preview || busy) return;
    busy = true;
    submitError = null;
    try {
      const added = await api.addInvite(code.trim());
      await refreshServers();
      if (added.broadcasterId) {
        watchIntent.muted = true;
        await goto(`#/watch/${added.serverId}/${added.broadcasterId}`, { replaceState: true });
      } else {
        void connect(added.serverId);
        goBack();
      }
    } catch (err) {
      submitError = errorMessage(err);
    } finally {
      busy = false;
    }
  }

  async function next() {
    if (!full || busy) return;
    busy = true;
    submitError = null;
    try {
      pendingAdd.probe = await api.probeServer(addr.trim());
      pendingAdd.name = sname.trim();
      await goto("#/fingerprint");
    } catch (err) {
      submitError = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<div class="screen">
  <header class="topbar">
    <button type="button" class="icon-btn back" aria-label={t("common.back")} onclick={goBack}><Icon name="arrow-left" size={22} /></button>
    <h1>{t("addServer.title")}</h1>
  </header>
  <div class="tabs" role="tablist" aria-label={t("addServer.methods")}>
    <button type="button" role="tab" aria-selected={tab === "code"} class:on={tab === "code"} onclick={() => (tab = "code")}
      >{t("addServer.tabCode")}</button
    >
    <button type="button" role="tab" aria-selected={tab === "addr"} class:on={tab === "addr"} onclick={() => (tab = "addr")}
      >{t("addServer.tabAddr")}</button
    >
  </div>

  <main class="screen-main body">
    {#if tab === "code"}
      <div class="col">
        <label for="code" class="label">{t("addServer.tabCode")}</label>
        <div class="code-wrap">
          <textarea
            id="code"
            class="code mono"
            class:bad={codeError !== null}
            spellcheck="false"
            autocomplete="off"
            autocapitalize="none"
            placeholder={t("addServer.codePlaceholder")}
            bind:value={code}
          ></textarea>
          {#if code !== ""}
            <button type="button" class="clear" aria-label={t("addServer.clear")} onclick={() => (code = "")}><Icon name="x" size={18} /></button>
          {/if}
        </div>
        <button type="button" class="btn small" onclick={paste}><Icon name="clipboard" size={18} /><span>{t("addServer.paste")}</span></button>
        {#if code.trim() === ""}
          <Tip>{t("addServer.codeTip")}</Tip>
        {:else if codeError}
          <div class="err-block" role="alert">
            <p class="err-title"><Icon name="alert" size={18} /><span>{codeError.title}</span></p>
            <Tip>{codeError.tip}</Tip>
          </div>
        {:else if preview}
          <section class="card info">
            <div>
              {#if preview.kind === "broadcast"}
                <span class="badge ok"><Icon name="broadcast" size={13} /><span>{t("addServer.broadcastInvite")}</span></span>
              {:else}
                <span class="badge"><Icon name="server" size={13} /><span>{t("addServer.serverInvite")}</span></span>
              {/if}
            </div>
            <p class="note">{preview.kind === "broadcast" ? t("addServer.broadcastInviteNote") : t("addServer.serverInviteNote")}</p>
            <div class="rows">
              <div class="row"><span>{t("addServer.rowName")}</span><span class="v">{preview.name}</span></div>
              <div class="row"><span>{t("addServer.rowAddrs")}</span><span class="v mono">{addrList(preview.addrs)}</span></div>
              <div class="row"><span>{t("addServer.rowFingerprint")}</span><span class="v mono">{preview.fingerprint.short}…</span></div>
            </div>
          </section>
        {/if}
      </div>
    {:else}
      <div class="col">
        <div class="field">
          <label for="addr" class="label">{t("addServer.tabAddr")}</label>
          <input
            id="addr"
            class="input mono addr"
            class:bad={addrError !== null}
            type="text"
            inputmode="url"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            placeholder={t("addServer.addrPlaceholder")}
            bind:value={addr}
          />
          <p class="hint">{t("addServer.addrNote")}</p>
        </div>
        <div class="field">
          <label for="sname" class="label">{t("addServer.nameLabel")}</label>
          <input
            id="sname"
            class="input sname"
            type="text"
            autocomplete="off"
            maxlength="64"
            placeholder={full ?? t("addServer.namePlaceholder")}
            bind:value={sname}
          />
        </div>
        {#if addr.trim() === ""}
          <Tip>{t("addServer.addrTip")}</Tip>
        {:else if addrError}
          <div class="err-block" role="alert">
            <p class="err-title"><Icon name="alert" size={18} /><span>{addrError.title}</span></p>
            <Tip>{addrError.tip}</Tip>
          </div>
        {:else if full}
          <section class="card info">
            <div><span class="badge"><Icon name="globe" size={13} /><span>{t("addServer.byAddr")}</span></span></div>
            <div class="rows">
              <div class="row"><span>{t("addServer.rowAddr")}</span><span class="v mono">{full}</span></div>
              <div class="row"><span>{t("addServer.rowFingerprint")}</span><span class="v amber">{t("addServer.beforeFirst")}</span></div>
            </div>
            <p class="note">{t("addServer.fingerprintLater")}</p>
          </section>
        {/if}
      </div>
    {/if}
    {#if submitError}
      <div class="err-block submit" role="alert">
        <p class="err-title"><Icon name="alert" size={18} /><span>{tab === "addr" ? t("addServer.probeFailed") : submitError}</span></p>
        {#if tab === "addr"}<p class="err-detail">{submitError}</p>{/if}
        {#if tab === "addr"}<Tip>{t("home.networkTip")}</Tip>{/if}
      </div>
    {/if}
  </main>

  <div class="actions">
    {#if tab === "code"}
      <button type="button" class="btn primary" disabled={!preview || busy} onclick={addInvite}>
        {#if busy}<Spinner size={16} border={2} />{/if}
        <span>{preview?.kind === "broadcast" ? t("addServer.addWatch") : t("addServer.add")}</span>
      </button>
    {:else}
      <button type="button" class="btn primary" disabled={!full || busy} onclick={next}>
        {#if busy}<Spinner size={16} border={2} /><span>{t("addServer.probing")}</span>{:else}<span>{t("addServer.next")}</span>{/if}
      </button>
    {/if}
  </div>
</div>

<style>
  .back {
    color: var(--text);
  }

  .tabs {
    flex: none;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
    margin: 4px 16px 0;
    padding: 4px;
    border-radius: 14px;
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .tabs button {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 48px;
    border-radius: 10px;
    font-size: 15px;
    font-weight: 600;
    line-height: 1;
    color: var(--text-2);
  }

  .tabs button.on {
    background: var(--fill-strong);
    color: var(--text);
  }

  .body {
    padding: 16px 16px 16px;
  }

  .col {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .code-wrap {
    position: relative;
  }

  .code {
    display: block;
    width: 100%;
    height: 132px;
    padding: 12px 48px 12px 14px;
    border: 1px solid var(--line-input);
    border-radius: 12px;
    background: var(--s1);
    color: var(--text);
    font-size: 13px;
    line-height: 1.55;
    word-break: break-all;
    resize: none;
    outline: none;
  }

  .code.bad {
    border-color: var(--red-line);
  }

  .clear {
    position: absolute;
    top: 0;
    right: 0;
    width: 48px;
    height: 48px;
    display: grid;
    place-items: center;
    color: var(--text-2);
  }

  .input.addr {
    font-size: 15px;
  }

  .input.sname {
    font-size: 16px;
  }

  .err-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .err-block.submit {
    margin-top: 12px;
  }

  .err-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 600;
    color: var(--red-text);
  }

  .err-detail {
    font-size: 13px;
    color: var(--text-2);
  }

  .info {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
  }

  .note {
    font-size: 13px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .row {
    display: flex;
    gap: 12px;
    font-size: 13px;
    line-height: 1.6;
  }

  .row > span:first-child {
    flex: none;
    width: 76px;
    color: var(--text-2);
  }

  .v {
    min-width: 0;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .amber {
    color: var(--amber-text);
  }
</style>
