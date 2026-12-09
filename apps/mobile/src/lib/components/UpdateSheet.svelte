<script lang="ts">
  import { page } from "$app/state";
  import { app } from "$lib/app.svelte";
  import { t } from "$lib/i18n/index.svelte";
  import { mbNumber, noteLines, progressView } from "$lib/update";
  import {
    beginUpdate,
    cancelDownload,
    closeUpdate,
    dismissPrompt,
    openInstallSettings,
    openReleasePage,
    promptInfo,
    retryUpdate,
    skipVersion,
    update,
  } from "$lib/update.svelte";
  import Icon from "./Icon.svelte";
  import Sheet from "./Sheet.svelte";
  import Tip from "./Tip.svelte";

  // 자체 업데이트 시트(30 새 버전 팝업, 31 내려받는 중, 32 설치 허용 안내, 34 내려받기 실패, 35 파일 검증 실패).
  // 33 시스템 설치 확인은 안드로이드가 띄운다. 30은 홈에서만, 나머지는 사용자가 시작한 화면(홈·설정) 위에 뜬다.

  const onHome = $derived(page.route.id === "/" && app.info?.needsDisplayName === false);
  const prompt = $derived(onHome ? promptInfo() : null);
  const version = $derived(update.info?.version ?? "");
  const lines = $derived(noteLines(prompt?.notes));
  const progress = $derived(progressView(update.downloaded, update.total, update.info?.size ?? null));
  const failed = $derived(
    update.step === "failDownload" || update.step === "failVerify" || update.step === "failInstall",
  );

  function versions(from: string, to: string, size: number | null): string {
    return size ? t("update.promptVersionsSize", { from, to, size: t("update.size", { mb: mbNumber(size) }) }) : t("update.promptVersions", { from, to });
  }

  function noop() {}
</script>

{#if update.step === null && prompt}
  <Sheet label={t("update.promptTitle")} onclose={dismissPrompt}>
    <div class="head">
      <span class="head-icon" aria-hidden="true"><Icon name="download" size={22} /></span>
      <div class="head-text">
        <h1>{t("update.promptTitle")}</h1>
        <p class="sub">{versions(prompt.currentVersion, prompt.version, prompt.size)}</p>
      </div>
    </div>
    <p class="body">{t("update.promptBody", { version: prompt.version })}</p>
    {#if lines.length > 0}
      <div class="notes">
        <h2>{t("update.changes")}</h2>
        <ul>
          {#each lines as line, i (i)}
            <li><span class="bullet" aria-hidden="true"></span><span>{line}</span></li>
          {/each}
        </ul>
      </div>
    {/if}
    <div class="buttons">
      <button type="button" class="btn primary" onclick={beginUpdate}><Icon name="download" size={18} /><span>{t("update.update")}</span></button>
      <button type="button" class="btn small ghost" onclick={skipVersion}>{t("update.later")}</button>
    </div>
    <p class="foot">{t("update.laterNote")}</p>
  </Sheet>
{:else if update.step === "downloading" || update.step === "installing"}
  <Sheet label={t("update.downloadingTitle")} onclose={noop}>
    <h1 class="title">{t("update.downloadingTitle")}</h1>
    <p class="sub">{t("update.newVersion", { version })}</p>
    <div class="meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent ?? undefined}>
      <span class="pct">{progress.percent === null ? t("update.size", { mb: progress.done }) : progress.percent + "%"}</span>
      {#if progress.total !== null}
        <span class="mono mb">{t("update.progress", { done: progress.done, total: progress.total })}</span>
      {/if}
    </div>
    <div class="bar" class:unknown={progress.percent === null} aria-hidden="true">
      <div class="fill" style:width={progress.percent === null ? undefined : progress.percent + "%"}></div>
    </div>
    <p class="note">{t("update.downloadingNote")}</p>
    <div class="tip"><Tip>{t("update.downloadingTip")}</Tip></div>
    <div class="buttons">
      <button type="button" class="btn" disabled={update.step === "installing"} onclick={cancelDownload}>{t("common.cancel")}</button>
    </div>
  </Sheet>
{:else if update.step === "allow"}
  <Sheet label={t("update.allowTitle")} onclose={closeUpdate}>
    <div class="head">
      <span class="head-icon" aria-hidden="true"><Icon name="shield" size={22} /></span>
      <div class="head-text">
        <h1>{t("update.allowTitle")}</h1>
        <p class="sub">{t("update.allowSub")}</p>
      </div>
    </div>
    <p class="body">{t("update.allowBody")}</p>
    <div class="allow-box">
      <p class="allow-label">{t("update.allowItemLabel")}</p>
      <div class="allow-row">
        <span class="allow-text"><span class="allow-item">{t("update.allowItem")}</span><span class="allow-sub">{t("update.allowItemSub")}</span></span>
        <span class="switch" aria-hidden="true"><span class="knob"></span></span>
      </div>
    </div>
    <div class="tip"><Tip>{t("update.allowTip")} {t("update.allowTipAfter")}</Tip></div>
    <div class="buttons">
      <button type="button" class="btn primary" onclick={openInstallSettings}><Icon name="gear" size={18} /><span>{t("update.openSettings")}</span></button>
      <button type="button" class="btn small ghost" onclick={closeUpdate}>{t("common.cancel")}</button>
    </div>
  </Sheet>
{:else if failed}
  <Sheet label={t("update.failedTitle")} role="alertdialog" onclose={closeUpdate}>
    <div class="head">
      <span class="head-icon err" aria-hidden="true"><Icon name="alert" size={22} /></span>
      <div class="head-text">
        <h1>{t("update.failedTitle")}</h1>
        <p class="sub">{t("update.newVersion", { version })}</p>
      </div>
    </div>
    <p class="body">
      {update.step === "failVerify" ? t("update.verifyFailed") : update.step === "failInstall" ? t("update.installFailed") : t("update.downloadFailed")}
    </p>
    <div class="tip"><Tip>{update.step === "failDownload" ? t("update.downloadFailedTip") : t("update.manualTip")}</Tip></div>
    <div class="buttons">
      <button type="button" class="btn primary" onclick={retryUpdate}
        ><Icon name="refresh" size={18} /><span>{update.step === "failDownload" ? t("update.retry") : t("update.redownload")}</span></button
      >
      <button type="button" class="btn" onclick={openReleasePage}><Icon name="external" size={18} /><span>{t("update.openReleasePage")}</span></button>
      <button type="button" class="btn small ghost" onclick={closeUpdate}>{t("common.close")}</button>
    </div>
  </Sheet>
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 0 14px;
  }

  .head-icon {
    flex: none;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    background: var(--fill);
    color: var(--text);
  }

  .head-icon.err {
    background: rgba(217, 45, 51, 0.18);
    color: var(--red-text);
  }

  .head-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  h1 {
    font-size: 18px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .title {
    padding: 4px 0 2px;
  }

  .sub {
    font-size: 13px;
    line-height: 1.4;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }

  .body {
    font-size: 15px;
    text-wrap: pretty;
  }

  .notes {
    margin-top: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .notes h2 {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-3);
  }

  .notes ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    line-height: 1.45;
  }

  .notes li {
    display: flex;
    gap: 8px;
  }

  .notes li > span:last-child {
    min-width: 0;
    text-wrap: pretty;
    user-select: text;
    -webkit-user-select: text;
  }

  .bullet {
    flex: none;
    width: 4px;
    height: 4px;
    margin-top: 8px;
    border-radius: 50%;
    background: var(--text-3);
  }

  .buttons {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 18px;
  }

  .foot {
    margin-top: 12px;
    font-size: 13px;
    color: var(--text-2);
    text-align: center;
    text-wrap: pretty;
  }

  .meter {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-top: 16px;
  }

  .pct {
    font-size: 30px;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .mb {
    font-size: 13px;
    color: var(--text-2);
  }

  .bar {
    margin-top: 10px;
    height: 8px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.1);
    overflow: hidden;
  }

  .fill {
    height: 100%;
    border-radius: 4px;
    background: var(--text);
    transition: width 0.12s linear;
  }

  /* 전체 크기를 모를 때: 짧은 막대가 오간다. */
  .bar.unknown .fill {
    width: 30%;
    animation: slide 1.2s ease-in-out infinite alternate;
  }

  @keyframes slide {
    from {
      transform: translateX(-10%);
    }
    to {
      transform: translateX(243%);
    }
  }

  .note {
    margin-top: 12px;
    font-size: 14px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .tip {
    margin-top: 12px;
  }

  .allow-box {
    margin-top: 12px;
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .allow-label {
    padding: 10px 14px 0;
    font-size: 12px;
    line-height: 1.4;
    color: var(--text-3);
  }

  .allow-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 14px 12px;
  }

  .allow-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .allow-item {
    font-size: 15px;
    font-weight: 550;
    line-height: 1.35;
  }

  .allow-sub {
    font-size: 13px;
    color: var(--text-2);
    line-height: 1.4;
  }

  .switch {
    flex: none;
    position: relative;
    width: 52px;
    height: 32px;
    border-radius: 16px;
    background: var(--text);
  }

  .knob {
    position: absolute;
    top: 3px;
    left: 23px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--bg);
  }
</style>
