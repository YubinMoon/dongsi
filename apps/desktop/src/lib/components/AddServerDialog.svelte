<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import Icon from "./Icon.svelte";
  import { api, errorMessage } from "$lib/api";
  import { t } from "$lib/i18n/index.svelte";
  import { refreshServers } from "$lib/stores/servers.svelte";
  import { toast } from "$lib/toast.svelte";
  import type { AddResult, ParsedInput } from "$lib/types";

  /**
   * 서버 추가 대화 상자. 레이아웃이 `ui.addServerOpen`에 묶어 전역으로 하나 둔다.
   * `onadded`를 주면 추가 뒤 처리(알림·목록 갱신)를 그쪽에 맡기고, 없으면 여기서 알림과 `refreshServers()`를 한다.
   */
  let {
    open = $bindable(false),
    onadded,
  }: {
    open?: boolean;
    onadded?: (result: AddResult) => void;
  } = $props();

  async function defaultAdded(result: AddResult) {
    const name = result.server.name;
    if (result.outcome === "added") toast(t("addServer.added", { name }), "success");
    else if (result.outcome === "updated") toast(t("addServer.updated", { name }), "success");
    else toast(t("addServer.alreadySaved", { name }), "info");
    await refreshServers();
  }

  let text = $state("");
  let name = $state("");
  let parsed = $state<ParsedInput | null>(null);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let requestSeq = 0;

  // 입력이 멈추면 Rust 쪽에서 해석해 미리보기를 보여 준다.
  $effect(() => {
    const value = text.trim();
    parsed = null;
    error = null;
    if (!value) return;
    const seq = ++requestSeq;
    const timer = setTimeout(async () => {
      try {
        const result = await api.parseServerInput(value);
        if (seq === requestSeq) parsed = result;
      } catch (e) {
        if (seq === requestSeq) error = errorMessage(e);
      }
    }, 200);
    return () => clearTimeout(timer);
  });

  // 닫힐 때 입력을 비운다.
  $effect(() => {
    if (!open) {
      text = "";
      name = "";
    }
  });

  const canSubmit = $derived(
    parsed !== null && !busy && !(parsed.kind === "address" && parsed.existing !== null),
  );
  const submitLabel = $derived(parsed?.kind === "invite" && parsed.existing ? t("addServer.update") : t("addServer.add"));

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!canSubmit || !parsed) return;
    busy = true;
    try {
      const customName = parsed.kind === "address" && name.trim() ? name.trim() : null;
      const result = await api.addServer(text.trim(), customName);
      open = false;
      if (onadded) onadded(result);
      else await defaultAdded(result);
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  async function fillSample() {
    try {
      text = await api.devSampleInvite();
    } catch (e) {
      error = errorMessage(e);
    }
  }
</script>

<Dialog bind:open title={t("addServer.title")} width={480}>
  <div class="content">
    <form id="add-server" class="field" onsubmit={submit}>
      <label class="label" for="server-input">{t("addServer.inputLabel")}</label>
      <textarea
        id="server-input"
        class="mono"
        bind:value={text}
        rows="3"
        spellcheck="false"
        placeholder={t("addServer.inputPlaceholder")}
      ></textarea>
      {#if import.meta.env.DEV}
        <button type="button" class="btn ghost sm dev" onclick={fillSample}>{t("addServer.devSample")}</button>
      {/if}
    </form>

    {#if error}
      <p class="err" role="alert">{error}</p>
    {:else if parsed?.kind === "address"}
      <div class="preview">
        <div class="kind">
          <span class="kind-badge">{t("addServer.byAddress")}</span>
          {#if !parsed.existing}
            <span class="hint">{t("addServer.byAddressHint")}</span>
          {/if}
        </div>
        <dl>
          <dt>{t("addServer.address")}</dt>
          <dd class="mono">{parsed.addr}</dd>
        </dl>
        {#if parsed.existing}
          <p class="existing warn">{t("addServer.existingAddress", { name: parsed.existing.name })}</p>
        {:else}
          <div class="field">
            <label class="label" for="server-name">{t("addServer.nameOptional")}</label>
            <input
              id="server-name"
              form="add-server"
              bind:value={name}
              placeholder={parsed.addr}
              maxlength="64"
              autocomplete="off"
            />
          </div>
        {/if}
      </div>
    {:else if parsed?.kind === "invite"}
      <div class="preview">
        <div class="kind">
          {#if parsed.broadcast}
            <span class="kind-badge ok"><Icon name="broadcast" size={14} />{t("addServer.broadcastInvite")}</span>
            <span class="hint">{t("addServer.broadcastInviteHint")}</span>
          {:else}
            <span class="kind-badge">{t("addServer.serverInvite")}</span>
            <span class="hint">{t("addServer.serverInviteHint")}</span>
          {/if}
        </div>
        <dl>
          <dt>{t("addServer.name")}</dt>
          <dd>{parsed.name ?? t("addServer.noName")}</dd>
          <dt>{t("addServer.addressCandidates")}</dt>
          <dd class="mono">{parsed.addrs.join(", ")}</dd>
          <dt>{t("addServer.fingerprint")}</dt>
          <dd class="mono" title={parsed.fingerprint.full}>{parsed.fingerprint.short}…</dd>
          {#if parsed.hasPassword}
            <dt>{t("addServer.password")}</dt>
            <dd><span class="badge">{t("addServer.passwordIncluded")}</span></dd>
          {/if}
        </dl>
        {#if parsed.existing}
          <p class="existing">{t("addServer.existingInvite", { name: parsed.existing.name })}</p>
        {/if}
      </div>
    {/if}
  </div>

  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (open = false)}>{t("common.cancel")}</button>
    <button type="submit" form="add-server" class="btn primary" disabled={!canSubmit}>
      {submitLabel}
    </button>
  {/snippet}
</Dialog>

<style>
  .content {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
  }

  textarea {
    resize: none;
    font-size: 12px;
    line-height: 1.55;
    word-break: break-all;
  }

  .dev {
    align-self: flex-start;
  }

  .err {
    font-size: 13px;
    color: var(--red-text);
  }

  .preview {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    border-radius: var(--r-box);
    background: var(--s2);
  }

  .kind {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .kind-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 9px;
    border-radius: var(--r-badge);
    background: var(--fill);
    color: var(--text-2);
    font-size: 12px;
    font-weight: 600;
  }

  .kind-badge.ok {
    background: rgba(76, 195, 138, 0.14);
    color: var(--green-text);
  }

  dl {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr);
    gap: 6px 12px;
    margin: 0;
    font-size: 13px;
  }

  dt {
    color: var(--text-3);
  }

  dd {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  dd.mono {
    font-size: 12px;
  }

  .existing {
    font-size: 12px;
    color: var(--text-3);
  }

  .existing.warn {
    color: var(--amber-text);
  }
</style>
