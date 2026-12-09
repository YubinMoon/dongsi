<script lang="ts">
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { withPort } from "$lib/addr";
  import { api } from "$lib/api";
  import { app, connect, entry, refreshServers, type ServerStatus } from "$lib/app.svelte";
  import BroadcastTile from "$lib/components/BroadcastTile.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import Logo from "$lib/components/Logo.svelte";
  import Sheet from "$lib/components/Sheet.svelte";
  import Spinner from "$lib/components/Spinner.svelte";
  import Tip from "$lib/components/Tip.svelte";
  import { connectFailureLine, errorMessage, protocolMismatch, versionMismatchCopy } from "$lib/errors";
  import { t } from "$lib/i18n/index.svelte";
  import type { ServerView } from "$lib/types";
  import { checkIfDue } from "$lib/update.svelte";

  // 홈(02·03·04·20): 저장한 서버마다 연결 상태와 방송 타일, 서버 메뉴(25)·이름 변경(26)·삭제(27).
  // 새 버전 팝업(30)은 레이아웃의 UpdateSheet가 홈 위에 띄운다.

  let now = $state(Date.now());
  onMount(() => {
    checkIfDue();
    const timer = setInterval(() => (now = Date.now()), 30_000);
    return () => clearInterval(timer);
  });

  const dotColor: Record<ServerStatus, string> = {
    idle: "var(--text-3)",
    connecting: "var(--text-3)",
    connected: "var(--green)",
    failed: "var(--red-dot)",
    lost: "var(--amber)",
    mismatch: "var(--amber)",
  };

  let menuFor = $state<ServerView | null>(null);
  let renameFor = $state<ServerView | null>(null);
  let removeFor = $state<ServerView | null>(null);
  let renameValue = $state("");
  let busy = $state(false);
  let sheetError = $state<string | null>(null);

  function openWatch(key: string, broadcasterId: string) {
    void goto(`#/watch/${key}/${broadcasterId}`);
  }

  function openRename(s: ServerView) {
    menuFor = null;
    renameValue = s.name;
    sheetError = null;
    renameFor = s;
  }

  function openRemove(s: ServerView) {
    menuFor = null;
    sheetError = null;
    removeFor = s;
  }

  async function saveRename(e: Event) {
    e.preventDefault();
    if (!renameFor || renameValue.trim() === "" || busy) return;
    busy = true;
    try {
      await api.renameServer(renameFor.id, renameValue);
      await refreshServers();
      renameFor = null;
    } catch (err) {
      sheetError = errorMessage(err);
    } finally {
      busy = false;
    }
  }

  async function confirmRemove() {
    if (!removeFor || busy) return;
    busy = true;
    try {
      await api.removeServer(removeFor.id);
      await refreshServers();
      removeFor = null;
    } catch (err) {
      sheetError = errorMessage(err);
    } finally {
      busy = false;
    }
  }

  const menuEntry = $derived(menuFor ? entry(menuFor.id) : null);
  const statusKey = {
    idle: "serverMenu.connecting",
    connecting: "serverMenu.connecting",
    connected: "serverMenu.connected",
    failed: "serverMenu.failed",
    lost: "serverMenu.lost",
    mismatch: "serverMenu.mismatch",
  } as const;
</script>

<div class="screen">
  <header class="head">
    <Logo /><span class="brand">dongsi</span><span class="grow"></span>
    <a href="#/settings" class="icon-btn" aria-label={t("home.settings")}><Icon name="gear" size={22} /></a>
  </header>

  {#if app.servers.length === 0}
    <main class="screen-main empty">
      <section class="card intro">
        <div class="art" aria-hidden="true">
          <div class="art-back dots" style="--h: 240"></div>
          <div class="art-front dots" style="--h: 25">
            <span class="art-live">LIVE</span>
            <span class="art-face"></span>
          </div>
        </div>
        <div class="intro-text">
          <h1>{t("home.emptyTitle")}</h1>
          <p>{t("home.emptyBody")}</p>
        </div>
        <Tip>{t("home.emptyTip")}</Tip>
      </section>
      <div class="lan">
        <span class="lan-icon"><Icon name="lan" size={22} /></span>
        <span class="lan-text"><span class="lan-title">{t("home.lanTitle")}</span><span class="lan-body">{t("home.lanBody")}</span></span>
        <span class="badge">{t("home.lanSoon")}</span>
      </div>
    </main>
    <div class="actions">
      <a href="#/add" class="btn primary"><Icon name="plus" size={18} /><span>{t("home.addServer")}</span></a>
    </div>
  {:else}
    <main class="screen-main list">
      {#each app.servers as s, i (s.id)}
        {@const e = entry(s.id)}
        {@const live = e.live}
        <div class="server-row" class:gap={i > 0}>
          <span class="dot" aria-hidden="true" style:background={dotColor[e.status]}></span>
          <h2>{s.name}</h2>
          {#if e.status === "connecting" || e.status === "idle"}
            <span class="inline-status"><Spinner size={14} border={2} /><span>{t("home.connecting")}</span></span>
          {:else if e.status === "failed"}
            <span class="badge err">{t("home.failedBadge")}</span>
          {:else if e.status === "lost"}
            <span class="badge warn">{t("home.lostBadge")}</span>
          {:else if e.status === "mismatch"}
            <span class="badge warn"><Icon name="shield" size={13} /><span>{t("home.mismatchBadge")}</span></span>
          {:else if live}
            <span class="count">{live.broadcasts.length > 0 ? t("home.count", { count: live.broadcasts.length }) : t("home.none")}</span>
          {/if}
          <span class="grow"></span>
          <button type="button" class="icon-btn" aria-label={t("home.serverMenu", { name: s.name })} onclick={() => (menuFor = s)}
            ><Icon name="dots" size={22} /></button
          >
        </div>

        {#if (e.status === "connecting" || e.status === "idle") && !live}
          <div class="connecting-box" role="status"><Spinner size={28} /><span>{t("home.connectingBox")}</span></div>
        {:else if e.status === "connected" && live && live.broadcasts.length > 0}
          <div class="tiles">
            {#each live.broadcasts as b (b.broadcasterId)}
              <BroadcastTile serverKey={s.id} {b} {now} onopen={() => openWatch(s.id, b.broadcasterId)} />
            {/each}
          </div>
        {:else if e.status === "failed"}
          {@const version = protocolMismatch(e.error)}
          <div class="card state-card">
            <div class="state-head">
              <span class="state-icon err" aria-hidden="true"><Icon name="alert" size={20} /></span>
              <div class="state-text">
                {#if version}
                  <p class="state-title">{versionMismatchCopy(version).message}</p>
                {:else}
                  <p class="state-title">{t("home.failedTitle")}</p>
                  <p class="state-sub">{connectFailureLine(e.error)}</p>
                {/if}
              </div>
            </div>
            <Tip>{version ? versionMismatchCopy(version).tip : t("home.networkTip")}</Tip>
            <button type="button" class="btn small" onclick={() => connect(s.id)}
              ><Icon name="refresh" size={18} /><span>{t("home.reconnect")}</span></button
            >
          </div>
        {:else if e.status === "lost"}
          <div class="card lost-card">
            <p>{t("home.lostTitle")}</p>
            <button type="button" class="btn small lost-btn" onclick={() => connect(s.id)}><span>{t("home.reconnect")}</span></button>
          </div>
        {:else if e.status === "mismatch" && e.mismatch}
          <div class="mismatch" role="alert">
            <div class="state-head">
              <span class="state-icon warn" aria-hidden="true"><Icon name="shield" size={20} /></span>
              <div class="state-text">
                <p class="state-title amber">{t("home.mismatchTitle")}</p>
                <p class="mono addr">{withPort(s.addrs[0] ?? "")}</p>
              </div>
            </div>
            <p class="mismatch-body">{t("home.mismatchBody")}</p>
            <div class="fp-rows">
              <div class="fp-row"><span>{t("home.mismatchStored")}</span><span class="mono">{e.mismatch.stored.short}…</span></div>
              <div class="fp-row"><span>{t("home.mismatchActual")}</span><span class="mono amber">{e.mismatch.actual.short}…</span></div>
            </div>
            <Tip>{t("home.mismatchTip")}</Tip>
            <button type="button" class="btn small" onclick={() => connect(s.id)}
              ><Icon name="refresh" size={18} /><span>{t("home.reconnect")}</span></button
            >
          </div>
        {/if}
      {/each}
      <div class="list-end"></div>
    </main>
    <div class="actions lined">
      <a href="#/add" class="btn"><Icon name="plus" size={18} /><span>{t("home.addServer")}</span></a>
    </div>
  {/if}
</div>

{#if menuFor && menuEntry}
  <Sheet label={t("home.serverMenu", { name: menuFor.name })} onclose={() => (menuFor = null)}>
    {@const target = menuFor}
    <div class="menu-head">
      <span class="menu-icon" aria-hidden="true"><Icon name="server" size={22} /></span>
      <div class="menu-title">
        <h1>{menuFor.name}</h1>
        <p class="mono">{withPort(menuFor.addrs[0] ?? "")}</p>
      </div>
    </div>
    <div class="menu-status">
      <span class="menu-conn" class:ok={menuEntry.status === "connected"}
        ><span class="menu-dot" style:background={dotColor[menuEntry.status]}></span><span>{t(statusKey[menuEntry.status])}</span></span
      >
      {#if menuFor.fingerprint && menuEntry.status !== "mismatch"}
        <span class="menu-fp"><Icon name="shield" size={14} /><span>{t("serverMenu.fingerprintOk")}</span></span>
      {/if}
    </div>
    <div class="menu-items">
      <button type="button" class="menu-item" onclick={() => openRename(target)}
        ><Icon name="pencil" size={20} /><span>{t("serverMenu.rename")}</span></button
      >
      <button type="button" class="menu-item danger" onclick={() => openRemove(target)}
        ><Icon name="trash" size={20} /><span>{t("serverMenu.remove")}</span></button
      >
    </div>
  </Sheet>
{/if}

{#if renameFor}
  <Sheet label={t("serverMenu.renameTitle")} center onclose={() => (renameFor = null)}>
    <form class="rename" onsubmit={saveRename}>
      <div class="dialog-head">
        <h1>{t("serverMenu.renameTitle")}</h1>
        <button type="button" class="icon-btn" aria-label={t("common.close")} onclick={() => (renameFor = null)}
          ><Icon name="x" size={20} /></button
        >
      </div>
      <div class="rename-field">
        <label for="rename" class="label">{t("serverMenu.renameLabel")}</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input id="rename" class="input dark" type="text" maxlength="64" autocomplete="off" autofocus bind:value={renameValue} />
        {#if sheetError}
          <p class="field-error" role="alert">{sheetError}</p>
        {:else}
          <p class="rename-note">{t("serverMenu.renameNote")} <span class="mono">{withPort(renameFor.addrs[0] ?? "")}</span></p>
        {/if}
      </div>
      <div class="two">
        <button type="button" class="btn small" onclick={() => (renameFor = null)}>{t("common.cancel")}</button>
        <button type="submit" class="btn small primary" disabled={renameValue.trim() === "" || busy}>{t("common.save")}</button>
      </div>
    </form>
  </Sheet>
{/if}

{#if removeFor}
  <Sheet label={t("serverMenu.removeTitle")} role="alertdialog" onclose={() => (removeFor = null)}>
    <h1 class="remove-title">{t("serverMenu.removeTitle")}</h1>
    <p class="remove-q">{t("serverMenu.removeBody", { name: removeFor.name })}</p>
    <p class="remove-note">{t("serverMenu.removeNote")}</p>
    {#if sheetError}<p class="field-error" role="alert">{sheetError}</p>{/if}
    <div class="remove-actions">
      <button type="button" class="btn danger" disabled={busy} onclick={confirmRemove}><Icon name="trash" size={18} /><span>{t("serverMenu.remove")}</span></button>
      <button type="button" class="btn" onclick={() => (removeFor = null)}>{t("common.cancel")}</button>
    </div>
  </Sheet>
{/if}

<style>
  .head {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 56px;
    padding: 0 4px 0 16px;
  }

  .brand {
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }

  .grow {
    flex: 1;
  }

  /* ----- 서버 없음(03) ----- */
  .empty {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 8px 16px 0;
  }

  .intro {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 24px 20px;
    border-radius: 16px;
  }

  .art {
    position: relative;
    width: 132px;
    height: 84px;
  }

  .art-back,
  .art-front {
    position: absolute;
    border-radius: 10px;
  }

  .art-back {
    left: 0;
    top: 16px;
    width: 96px;
    height: 62px;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
  }

  .art-front {
    left: 30px;
    top: 0;
    width: 102px;
    height: 72px;
    display: grid;
    place-items: center;
    box-shadow:
      inset 0 0 0 1px rgba(255, 255, 255, 0.1),
      0 8px 20px rgba(0, 0, 0, 0.4);
  }

  .art-live {
    position: absolute;
    left: 8px;
    top: 8px;
    height: 15px;
    padding: 0 5px;
    border-radius: 4px;
    background: var(--red);
    color: #fff;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.05em;
    line-height: 15px;
  }

  .art-face {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: oklch(0.72 0.11 25);
  }

  .intro-text {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .intro-text h1 {
    font-size: 20px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }

  .intro-text p {
    color: var(--text-2);
    text-wrap: pretty;
  }

  .lan {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 68px;
    padding: 10px 14px;
    border-radius: 12px;
    border: 1px dashed var(--line-input);
  }

  .lan-icon {
    flex: none;
    display: inline-flex;
    color: var(--text-3);
  }

  .lan-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .lan-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--text-2);
  }

  .lan-body {
    font-size: 13px;
    color: var(--text-3);
  }

  /* ----- 서버 목록(02·04·20) ----- */
  .list {
    display: flex;
    flex-direction: column;
    padding: 0 16px;
  }

  .server-row {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 48px;
    margin-right: -12px;
  }

  .server-row.gap {
    margin-top: 8px;
  }

  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .server-row h2 {
    min-width: 0;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    flex: none;
    font-size: 13px;
    color: var(--text-3);
  }

  .inline-status {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--text-2);
  }

  .connecting-box {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    height: 132px;
    border-radius: 12px;
    border: 1px dashed var(--line-input);
    font-size: 14px;
    color: var(--text-2);
  }

  .tiles {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .state-card,
  .mismatch {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    border-radius: 14px;
  }

  .mismatch {
    background: rgba(240, 180, 41, 0.06);
    box-shadow: inset 0 0 0 1px rgba(240, 180, 41, 0.4);
  }

  .state-head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .state-icon {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: grid;
    place-items: center;
  }

  .state-icon.err {
    background: var(--red-soft);
    color: var(--red-text);
  }

  .state-icon.warn {
    background: var(--amber-soft);
    color: var(--amber-text);
  }

  .state-text {
    min-width: 0;
  }

  .state-title {
    font-size: 15px;
    font-weight: 600;
  }

  .state-title.amber {
    font-weight: 650;
    color: var(--amber-text);
  }

  .state-sub {
    font-size: 13px;
    color: var(--text-2);
  }

  .addr {
    font-size: 12px;
    color: var(--text-2);
  }

  .mismatch-body {
    font-size: 14px;
    color: var(--text-soft);
    text-wrap: pretty;
  }

  .fp-rows {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border-radius: 8px;
    background: rgba(0, 0, 0, 0.28);
  }

  .fp-row {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 13px;
    line-height: 1.6;
  }

  .fp-row > span:first-child {
    flex: none;
    width: 36px;
    color: var(--text-2);
  }

  .fp-row .mono {
    min-width: 0;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .amber {
    color: var(--amber-text);
  }

  .lost-card {
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 8px 8px 16px;
  }

  .lost-card p {
    flex: 1;
    min-width: 0;
  }

  .lost-btn {
    font-size: 14px;
  }

  .list-end {
    flex: none;
    height: 16px;
  }

  /* ----- 서버 메뉴(25) ----- */
  .menu-head {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 0 10px;
  }

  .menu-icon {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    background: var(--s3);
    color: var(--text-2);
  }

  .menu-title {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .menu-title h1 {
    font-size: 17px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .menu-title p {
    font-size: 12px;
    color: var(--text-2);
  }

  .menu-status {
    display: flex;
    align-items: center;
    gap: 14px;
    padding-bottom: 12px;
    font-size: 13px;
    color: var(--text-2);
  }

  .menu-conn,
  .menu-fp {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .menu-conn {
    font-weight: 600;
  }

  .menu-conn.ok {
    color: var(--green-text);
  }

  .menu-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .menu-items {
    display: flex;
    flex-direction: column;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }

  .menu-item {
    display: flex;
    align-items: center;
    gap: 14px;
    height: 56px;
    padding: 0 4px;
    border-radius: 12px;
    font-size: 16px;
    font-weight: 550;
    color: var(--text);
  }

  .menu-item.danger {
    color: var(--red-text);
  }

  .menu-item:active {
    background: var(--fill);
  }

  /* ----- 이름 변경(26) ----- */
  .rename {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .dialog-head {
    display: flex;
    align-items: center;
    height: 56px;
    margin-right: -12px;
  }

  .dialog-head h1 {
    flex: 1;
    font-size: 18px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .rename-field {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .input.dark {
    background: var(--bg);
    border-color: rgba(255, 255, 255, 0.3);
    font-size: 16px;
  }

  .rename-note {
    font-size: 13px;
    color: var(--text-2);
  }

  .rename-note .mono {
    font-size: 12px;
    font-weight: 600;
  }

  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-top: 2px;
  }

  /* ----- 삭제(27) ----- */
  .remove-title {
    padding: 4px 0 12px;
    font-size: 18px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .remove-q {
    font-size: 16px;
    font-weight: 600;
    text-wrap: pretty;
  }

  .remove-note {
    margin-top: 6px;
    font-size: 14px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .remove-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 18px;
  }
</style>
