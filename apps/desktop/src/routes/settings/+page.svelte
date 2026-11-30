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
      toast("주소를 복사했습니다", "success");
    } catch {
      toast("복사하지 못했습니다", "error");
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
      toast("닉네임을 저장했습니다", "success");
    } catch (e) {
      error = errorMessage(e);
    } finally {
      saving = false;
    }
  }
</script>

<div class="page narrow stack" style="--gap: 16px">
  <h1 class="page-title title">설정</h1>

  {#if settings}
    <Panel title="프로필" size="lg">
      <div class="profile">
        <form onsubmit={save}>
          <DisplayNameField
            bind:value={displayName}
            {submitted}
            failure={error}
            label="닉네임"
            hint="방송 목록에서 다른 사람에게 보이는 이름입니다. 2~9자, 한글·영어·숫자·공백·하이픈(-)·언더바(_)"
          >
            {#snippet action()}
              <button type="submit" class="btn save" disabled={!changed || saving}>저장</button>
            {/snippet}
          </DisplayNameField>
        </form>

        <figure>
          <figcaption>다른 사람에게는 이렇게 보입니다</figcaption>
          <BroadcastTile
            seed={settings.installId}
            name={previewName}
            elapsed="12분"
            viewers={2}
            meta="1080p · 60fps · H.264"
            mine
          />
        </figure>
      </div>
    </Panel>

    <Panel title="이 앱" size="lg">
      <dl class="about">
        <dt class="center">{t("settings.language")}</dt>
        <dd class="center"><div class="lang"><LanguageSwitch /></div></dd>
        <dt>설치 ID</dt>
        <dd class="stacked">
          <span class="mono install-id">{settings.installId}</span>
          <span class="desc">
            이 PC의 앱을 구분하는 ID입니다. 방송 초대 코드에 들어가서, 어느 방송자의 비밀번호인지 구분하는 데 쓰입니다.
          </span>
        </dd>
        <dt>버전</dt>
        <dd class="num">{version}</dd>
        <dt>문제 알리기</dt>
        <dd class="stacked">
          <span class="desc">
            앱이 이상하게 동작하면 진단 내용과 함께 개발자에게 알릴 수 있습니다. 보내기 전에 보낼 내용을 모두 보여 줍니다.
          </span>
          <div><ReportButton context={() => ({ situation: "settings" })} small /></div>
        </dd>
        <dt>라이선스</dt>
        <dd class="stacked">
          <span>MIT</span>
          <span class="desc">dongsi는 MIT 라이선스로 공개된 프로그램입니다. 저장소의 LICENSE 파일에 전문이 있습니다.</span>
        </dd>
        <dt>FFmpeg</dt>
        <dd class="stacked">
          <span class="desc lead">이 프로그램은 LGPL 2.1 이상으로 배포되는 FFmpeg를 사용합니다.</span>
          <span class="desc">
            FFmpeg 소스 묶음은 아래 주소의 릴리스 첨부 파일에서 받을 수 있습니다. 앱 폴더의 FFmpeg DLL은 호환되는 다른 빌드로 바꿀 수 있습니다.
          </span>
          <div class="copy-row">
            <span class="mono source-url" title={sourceUrl}>{sourceUrl}</span>
            <button type="button" class="btn sm" onclick={copySource}>
              <Icon name="copy" size={14} />복사
            </button>
          </div>
        </dd>
        <dt>제3자 고지</dt>
        <dd class="stacked">
          <span class="desc">FFmpeg와 그 안의 라이브러리, 글꼴, 화면·Rust 라이브러리의 라이선스 고지입니다.</span>
          <div>
            <a class="btn sm" href="#/settings/licenses">보기</a>
          </div>
        </dd>
      </dl>
    </Panel>
  {:else if error}
    <p class="error" role="alert">{error}</p>
  {:else}
    <p class="loading">불러오는 중…</p>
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
