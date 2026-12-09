<script lang="ts">
  import { api } from "$lib/api";
  import { app, goBack } from "$lib/app.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import NamePreview from "$lib/components/NamePreview.svelte";
  import Spinner from "$lib/components/Spinner.svelte";
  import { errorMessage } from "$lib/errors";
  import { language, setLanguage, t } from "$lib/i18n/index.svelte";
  import { nicknameError, nicknameErrorText, normalizeNickname } from "$lib/nickname";
  import { toast } from "$lib/toast.svelte";
  import { beginUpdate, checkForUpdate, settingsInfo, update } from "$lib/update.svelte";

  // 설정(28): 닉네임, 언어, 오픈소스 고지, 버전과 업데이트. [업데이트 확인]은 "나중에"로 건너뛴 버전도 보이고,
  // [업데이트]는 30 팝업 없이 바로 설치 허용 안내(32) 또는 내려받기(31)로 간다(update.svelte.ts).

  const saved = $derived(app.info?.displayName ?? "");
  let name = $state(app.info?.displayName ?? "");
  let busy = $state(false);
  let saveError = $state<string | null>(null);

  const found = $derived(settingsInfo());
  const versionStatus = $derived(
    update.checking
      ? t("update.checking")
      : found
        ? t("update.newVersion", { version: found.version })
        : update.failed
          ? t("update.checkFailed")
          : update.checked && !update.info
            ? t("update.latest")
            : null,
  );

  const error = $derived(nicknameError(name));
  const dirty = $derived(error === null && normalizeNickname(name) !== saved);

  async function save(e: Event) {
    e.preventDefault();
    if (!dirty || busy) return;
    busy = true;
    saveError = null;
    try {
      const stored = await api.setDisplayName(name);
      if (app.info) app.info = { ...app.info, displayName: stored };
      name = stored;
      toast(t("settings.saved"));
    } catch (err) {
      saveError = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<div class="screen">
  <header class="topbar">
    <button type="button" class="icon-btn back" aria-label={t("common.back")} onclick={goBack}><Icon name="arrow-left" size={22} /></button>
    <h1>{t("settings.title")}</h1>
  </header>
  <main class="screen-main body">
    <section>
      <h2>{t("settings.profile")}</h2>
      <form class="card profile" onsubmit={save}>
        <label for="nick" class="label">{t("settings.nickname")}</label>
        <div class="nick-row">
          <input
            id="nick"
            class="input nick"
            class:bad={error !== null}
            type="text"
            autocomplete="off"
            enterkeyhint="done"
            placeholder={t("displayName.placeholder")}
            bind:value={name}
          />
          <button type="submit" class="save" class:on={dirty} aria-disabled={!dirty || busy}>{t("common.save")}</button>
        </div>
        {#if saveError}
          <p class="field-error" role="alert">{saveError}</p>
        {:else if error}
          <p class="field-error" role="alert">{nicknameErrorText(error)}</p>
        {:else}
          <p class="hint">{t("displayName.hint")}</p>
        {/if}
        <div class="preview">
          <p class="preview-label">{t("displayName.previewLabel")}</p>
          <NamePreview {name} compact />
        </div>
      </form>
    </section>
    <section>
      <h2>{t("settings.thisApp")}</h2>
      <div class="card list">
        <div class="item lang">
          <span class="item-label">{t("settings.language")}</span>
          <div class="seg" role="group" aria-label={t("settings.language")}>
            <button type="button" class:on={language() === "ko"} aria-pressed={language() === "ko"} onclick={() => setLanguage("ko")}>한국어</button>
            <button type="button" class:on={language() === "en"} aria-pressed={language() === "en"} onclick={() => setLanguage("en")}>English</button>
          </div>
        </div>
        <a href="#/licenses" class="item link">
          <span class="item-icon"><Icon name="external" size={20} /></span>
          <span class="item-label">{t("settings.licenses")}</span>
          <span class="chev"><Icon name="chevron-right" size={18} /></span>
        </a>
        <div class="item version">
          <span class="ver">
            <span class="ver-line"><span class="ver-label">{t("settings.version")}</span><span class="mono ver-num">{app.info?.version}</span></span>
            {#if versionStatus}<span class="ver-status" class:found={found !== null && !update.checking} role="status">{versionStatus}</span>{/if}
          </span>
          {#if found && !update.checking}
            <button type="button" class="upd" onclick={beginUpdate}><Icon name="download" size={18} /><span>{t("update.update")}</span></button>
          {:else}
            <button type="button" class="check" aria-disabled={update.checking} onclick={() => !update.checking && void checkForUpdate({ manual: true })}>
              {#if update.checking}<Spinner size={14} border={2} />{/if}
              <span>{update.checking ? t("update.checkingButton") : t("settings.checkUpdate")}</span>
            </button>
          {/if}
        </div>
      </div>
    </section>
  </main>
  <div class="bottom-safe"></div>
</div>

<style>
  .back {
    color: var(--text);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 18px;
    padding: 4px 16px 16px;
  }

  h2 {
    margin: 0 2px 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-3);
  }

  .profile {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px;
  }

  .nick-row {
    display: flex;
    gap: 8px;
  }

  .input.nick {
    flex: 1;
    min-width: 0;
    height: 48px;
    padding: 0 14px;
    background: var(--bg);
    font-size: 16px;
  }

  .save {
    flex: none;
    height: 48px;
    padding: 0 18px;
    border-radius: 12px;
    font-size: 15px;
    font-weight: 650;
    line-height: 1;
    background: var(--fill);
    color: var(--text-3);
  }

  .save.on {
    background: var(--text);
    color: var(--bg);
  }

  .preview {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }

  .preview-label {
    font-size: 12px;
    color: var(--text-3);
  }

  .list {
    display: flex;
    flex-direction: column;
  }

  .item {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .item + .item {
    border-top: 1px solid var(--line);
  }

  .item.lang,
  .item.version {
    min-height: 60px;
    padding: 6px 6px 6px 14px;
  }

  .item.link {
    width: 100%;
    min-height: 56px;
    padding: 0 10px 0 14px;
  }

  .item-icon {
    display: inline-flex;
    color: var(--text-2);
  }

  .item-label {
    flex: 1;
    min-width: 0;
    font-size: 15px;
    font-weight: 550;
  }

  .chev {
    display: inline-flex;
    color: var(--text-3);
  }

  .seg {
    flex: none;
    display: flex;
    gap: 4px;
  }

  .seg button {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 48px;
    padding: 0 14px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    line-height: 1;
    color: var(--text-2);
  }

  .seg button.on {
    background: var(--fill-strong);
    color: var(--text);
  }

  .ver {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .ver-line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: 15px;
    line-height: 1.35;
  }

  .ver-status {
    font-size: 13px;
    line-height: 1.4;
    color: var(--text-2);
  }

  .ver-status.found {
    color: var(--text);
  }

  .ver-label {
    color: var(--text-2);
  }

  .ver-num {
    font-size: 14px;
    font-weight: 600;
  }

  .check,
  .upd {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 48px;
    padding: 0 14px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    line-height: 1;
    white-space: nowrap;
  }

  .check {
    background: var(--fill);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text);
  }

  .check[aria-disabled="true"] {
    color: var(--text-3);
    cursor: default;
  }

  .upd {
    background: var(--text);
    color: var(--bg);
  }
</style>
