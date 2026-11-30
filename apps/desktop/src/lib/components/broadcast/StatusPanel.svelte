<script lang="ts">
  import { errorMessage } from "$lib/errors";
  import { t } from "$lib/i18n/index.svelte";
  import ReportButton from "../ReportButton.svelte";
  import Panel from "./Panel.svelte";
  import {
    audioModeRow,
    discordRow,
    levelRatio,
    levelText,
    sendRows,
    videoRows,
    type StatRow,
  } from "$lib/broadcast";
  import type { BroadcastStatus, ReportContext } from "$lib/types";

  let { status, style }: { status: BroadcastStatus; style?: string } = $props();

  const video = $derived(videoRows(status));
  const send = $derived(sendRows(status.publish));
  const audio = $derived(status.audioStats);
  const audioRows = $derived.by((): StatRow[] => {
    if (!audio) return [{ label: t("stats.mode"), value: t("stats.none") }];
    const rows: StatRow[] = [audioModeRow(status.audio)];
    const d = discordRow(status.audio, audio);
    if (d) rows.push(d);
    if (audio.lastError) rows.push({ label: t("stats.error"), value: errorMessage(audio.lastError), tone: "warn" });
    return rows;
  });

  /** 방송 중 "문제 알리기": 방송 상태는 백엔드가 직접 읽으므로 화면에 보이는 오류만 넘긴다. */
  function report(): ReportContext {
    // 제보 진단 글("소리: …")은 개발자가 읽는 것이라 한국어 그대로 둔다(report.rs와 같다).
    const errors = [
      status.videoError ? errorMessage(status.videoError) : null,
      audio?.lastError ? `소리: ${errorMessage(audio.lastError)}` : null,
    ].filter(Boolean);
    return { situation: "broadcasting", errorMessage: errors.join(" / ") || null };
  }
</script>

{#snippet column(title: string, rows: StatRow[], level?: boolean)}
  <div class="col">
    <h3>{title}</h3>
    <dl>
      {#each rows as r (r.label)}
        <div class="row">
          <dt>{r.label}</dt>
          <dd class:ok={r.tone === "ok"} class:warn={r.tone === "warn"} class:muted={r.tone === "muted"}>{r.value}</dd>
        </div>
      {/each}
      {#if level && audio}
        <div class="row">
          <dt>{t("stats.level")}</dt>
          <dd>
            <span class="meter-row">
              <span class="meter" aria-hidden="true"><span style:width="{levelRatio(audio.levelDbfs) * 100}%"></span></span>
              {levelText(audio.levelDbfs)}
            </span>
          </dd>
        </div>
      {/if}
    </dl>
  </div>
{/snippet}

<Panel title={t("stats.title")} {style}>
  {#snippet aside()}
    <ReportButton context={report} small ghost />
    {#if status.publish.connected}
      <span class="badge ok"><span class="dot ok-dot" aria-hidden="true"></span>{t("stats.connected")}</span>
    {:else}
      <span class="badge warn"><span class="dot warn-dot" aria-hidden="true"></span>{t("stats.connecting")}</span>
    {/if}
  {/snippet}

  <div class="cols">
    {@render column(t("stats.colVideo"), video)}
    {@render column(t("stats.colSend"), send)}
    {@render column(t("stats.colAudio"), audioRows, true)}
  </div>

  {#if status.videoError}
    <p class="video-error" role="alert"><span class="sr-only">{t("stats.videoError")}</span>{errorMessage(status.videoError)}</p>
  {/if}
</Panel>

<style>
  .cols {
    display: flex;
    flex-wrap: wrap;
    gap: 16px 20px;
  }

  .col {
    flex: 1 1 140px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  h3 {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-3);
  }

  dl {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 12px;
  }

  .row {
    display: flex;
    flex-direction: column;
  }

  dt {
    color: var(--text-3);
  }

  dd {
    margin: 0;
    color: var(--text);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  dd.ok {
    color: var(--green-text);
  }

  dd.warn {
    color: var(--amber-text);
  }

  dd.muted {
    color: var(--text-2);
  }

  .dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .badge {
    gap: 6px;
    height: 22px;
    font-size: 12px;
  }

  .ok-dot {
    background: var(--green);
  }

  .warn-dot {
    background: var(--amber);
  }

  .meter-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .meter {
    flex: 1;
    max-width: 90px;
    height: 6px;
    border-radius: 3px;
    background: var(--fill-active);
    overflow: hidden;
  }

  .meter span {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--green);
  }

  .video-error {
    font-size: 13px;
    color: var(--red-text);
  }
</style>
