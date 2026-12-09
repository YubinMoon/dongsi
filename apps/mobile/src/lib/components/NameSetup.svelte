<script lang="ts">
  import { api } from "$lib/api";
  import { errorMessage } from "$lib/errors";
  import { t } from "$lib/i18n/index.svelte";
  import { nicknameError, nicknameErrorText } from "$lib/nickname";
  import Logo from "./Logo.svelte";
  import NamePreview from "./NamePreview.svelte";

  // 첫 실행: 닉네임 정하기(디자인 01). 저장하면 done을 부른다.
  let { done }: { done: (name: string) => void } = $props();

  let name = $state("");
  let saving = $state(false);
  let saveError = $state<string | null>(null);
  const error = $derived(nicknameError(name));
  /** 처음 비어 있을 때는 오류 대신 안내를 보인다. */
  const shownError = $derived(name.trim() === "" ? null : error);

  async function submit(e: Event) {
    e.preventDefault();
    if (error || saving) return;
    saving = true;
    saveError = null;
    try {
      done(await api.setDisplayName(name));
    } catch (err) {
      saveError = errorMessage(err);
    } finally {
      saving = false;
    }
  }
</script>

<form class="screen" onsubmit={submit}>
  <div class="screen-main body">
    <div class="brand"><Logo /><span>dongsi</span></div>
    <h1>{t("nameSetup.title")}</h1>
    <p class="lead">{t("nameSetup.lead")}</p>
    <label for="nick" class="label nick-label">{t("nameSetup.label")}</label>
    <input
      id="nick"
      class="input"
      class:bad={shownError !== null}
      type="text"
      autocomplete="off"
      enterkeyhint="done"
      placeholder={t("displayName.placeholder")}
      bind:value={name}
    />
    <div class="under">
      {#if saveError}
        <p class="field-error" role="alert">{saveError}</p>
      {:else if shownError}
        <p class="field-error" role="alert">{nicknameErrorText(shownError)}</p>
      {:else}
        <p class="hint">{t("displayName.hint")}</p>
      {/if}
    </div>
    <div class="preview">
      <p class="hint">{t("displayName.previewLabel")}</p>
      <NamePreview {name} />
    </div>
  </div>
  <div class="actions">
    <button type="submit" class="btn primary" disabled={error !== null || saving}>{t("nameSetup.submit")}</button>
  </div>
</form>

<style>
  .body {
    display: flex;
    flex-direction: column;
    padding: 0 24px;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 56px;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }

  h1 {
    margin-top: 28px;
    font-size: 26px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }

  .lead {
    margin-top: 8px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .nick-label {
    margin-top: 28px;
  }

  .input {
    margin-top: 8px;
  }

  .under {
    margin-top: 8px;
    min-height: 40px;
  }

  .preview {
    margin-top: 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>
