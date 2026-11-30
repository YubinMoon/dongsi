<script lang="ts">
  import { onMount } from "svelte";
  import { getVersion } from "@tauri-apps/api/app";
  import BroadcastTile from "$lib/components/BroadcastTile.svelte";
  import Panel from "$lib/components/broadcast/Panel.svelte";
  import DisplayNameField from "$lib/components/DisplayNameField.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import LanguageSwitch from "$lib/components/LanguageSwitch.svelte";
  import ReportButton from "$lib/components/ReportButton.svelte";
  import { api, errorMessage } from "$lib/api";
  import { displayNameError, normalizeDisplayName } from "$lib/displayName";
  import { t } from "$lib/i18n/index.svelte";
  import { toast } from "$lib/toast.svelte";
  import type { Settings } from "$lib/types";

  let settings = $state<Settings | null>(null);
  let displayName = $state("");
  let error = $state<string | null>(null);
  let saving = $state(false);
  /** 저장을 누른 적이 있다(짧은 이름 오류도 보인다). */
  let submitted = $state(false);
  let version = $state("");

  /** FFmpeg 소스 묶음을 올리는 곳(GitHub 릴리스 첨부 파일). 외부 브라우저를 여는 기능이 없어 복사만 한다. */
  const sourceUrl = "https://github.com/YubinMoon/dongsi/releases";

  async function copySource() {
    try {
      await navigator.clipboard.writeText(sourceUrl);
      toast(t("settings.addressCopied"), "success");
    } catch {
      toast(t("settings.copyFailed"), "error");
    }
  }

  onMount(async () => {
    try {
      settings = await api.getSettings();
      displayName = settings.displayName;
    } catch (e) {
      error = errorMessage(e);
    }
    try {
      version = await getVersion();
    } catch {
      // Tauri 밖에서는 버전을 읽지 못한다.
    }
  });

  const changed = $derived(settings !== null && normalizeDisplayName(displayName) !== settings.displayName);
  /** 미리 보기에 쓰는 이름: 입력 중인 이름, 비어 있으면 저장된 이름 */
  const previewName = $derived(normalizeDisplayName(displayName) || settings?.displayName || "");

  async function save(event: SubmitEvent) {
    event.preventDefault();
    submitted = true;
    error = null;
    if (displayNameError(displayName) !== null) return;
    saving = true;
    try {
      settings = await api.setDisplayName(displayName);
      displayName = settings.displayName;
      submitted = false;
      toast(t("settings.nameSaved"), "success");
    } catch (e) {
      error = errorMessage(e);
    } finally {
      saving = false;
    }
  }
</script>

<div class="page narrow stack" style="--gap: 16px">
  <h1 class="page-title title">{t("settings.title")}</h1>

  {#if settings}
    <Panel title={t("settings.profile")} size="lg">
      <div class="profile">
        <form onsubmit={save}>
          <DisplayNameField
            bind:value={displayName}
            {submitted}
            failure={error}
            label={t("settings.nameLabel")}
            hint={t("settings.nameHint")}
          >
            {#snippet action()}
              <button type="submit" class="btn save" disabled={!changed || saving}>{t("common.save")}</button>
            {/snippet}
          </DisplayNameField>
        </form>

        <figure>
          <figcaption>{t("settings.previewCaption")}</figcaption>
          <BroadcastTile
            seed={settings.installId}
            name={previewName}
            elapsed={t("format.minutes", { m: 12 })}
            viewers={2}
            meta="1080p · 60fps · H.264"
            mine
          />
        </figure>
      </div>
    </Panel>

    <Panel title={t("settings.thisApp")} size="lg">
      <dl class="about">
        <dt class="center">{t("settings.language")}</dt>
        <dd class="center"><div class="lang"><LanguageSwitch /></div></dd>
        <dt>{t("settings.installId")}</dt>
        <dd class="stacked">
          <span class="mono install-id">{settings.installId}</span>
          <span class="desc">
            {t("settings.installIdDesc")}
          </span>
        </dd>
        <dt>{t("settings.version")}</dt>
        <dd class="num">{version}</dd>
        <dt>{t("settings.report")}</dt>
        <dd class="stacked">
          <span class="desc">
            {t("settings.reportDesc")}
          </span>
          <div><ReportButton context={() => ({ situation: "settings" })} small /></div>
        </dd>
        <dt>{t("settings.license")}</dt>
        <dd class="stacked">
          <span>MIT</span>
          <span class="desc">{t("settings.licenseDesc")}</span>
        </dd>
        <dt>FFmpeg</dt>
        <dd class="stacked">
          <span class="desc lead">{t("settings.ffmpegLead")}</span>
          <span class="desc">
            {t("settings.ffmpegSource")}
          </span>
          <div class="copy-row">
            <span class="mono source-url" title={sourceUrl}>{sourceUrl}</span>
            <button type="button" class="btn sm" onclick={copySource}>
              <Icon name="copy" size={14} />{t("common.copy")}
            </button>
          </div>
        </dd>
        <dt>{t("settings.notices")}</dt>
        <dd class="stacked">
          <span class="desc">{t("settings.noticesDesc")}</span>
          <div>
            <a class="btn sm" href="#/settings/licenses">{t("settings.view")}</a>
          </div>
        </dd>
      </dl>
    </Panel>
  {:else if error}
    <p class="error" role="alert">{error}</p>
  {:else}
    <p class="loading">{t("common.loading")}</p>
  {/if}
</div>

<style>
  .narrow {
    max-width: 820px;
    padding-top: 28px;
  }

  .title {
    margin-bottom: 4px;
  }

  .profile {
    display: flex;
    gap: 24px;
    flex-wrap: wrap;
    align-items: flex-start;
  }

  form {
    flex: 1 1 300px;
    min-width: 0;
    margin: 0;
  }

  .save {
    height: 36px;
    font-weight: 650;
  }

  .error {
    font-size: 13px;
    color: var(--red-text);
  }

  figure {
    flex: 0 1 240px;
    min-width: 200px;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  figcaption {
    font-size: 12px;
    color: var(--text-3);
  }

  .about {
    display: grid;
    grid-template-columns: 120px minmax(0, 1fr);
    gap: 14px 16px;
    margin: 0;
    font-size: 14px;
  }

  dt {
    color: var(--text-2);
    font-weight: 600;
    font-size: 13px;
  }

  dd {
    margin: 0;
  }

  /* 언어 줄: 글자 줄과 스위치(28px)의 가운데를 맞추고, 스위치 글자(KO)를 다른 줄의 글자 시작에 맞춘다. */
  .center {
    align-self: center;
  }

  .lang {
    margin-left: -8px;
  }

  .stacked {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .install-id {
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .desc {
    font-size: 13px;
    color: var(--text-3);
    text-wrap: pretty;
  }

  .lead {
    color: var(--text-2);
  }

  .copy-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    margin-top: 2px;
  }

  .source-url {
    flex: 0 1 auto;
    min-width: 0;
    padding: 6px 10px;
    border-radius: var(--r-btn);
    background: var(--bg);
    box-shadow: inset 0 0 0 1px var(--line);
    font-size: 12px;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .loading {
    color: var(--text-2);
  }
</style>
