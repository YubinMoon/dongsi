<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import { onMount } from "svelte";
  import Icon from "../Icon.svelte";
  import Segmented from "../Segmented.svelte";
  import ReportButton from "../ReportButton.svelte";
  import Tip from "../Tip.svelte";
  import UpdateAction from "../UpdateAction.svelte";
  import { api, errorCode, errorMessage } from "$lib/api";
  import { protocolMismatch, versionMismatchCopy, type VersionMismatchCopy } from "$lib/errors";
  import {
    audioForSource,
    followNote,
    DEFAULT_QUALITY,
    encoderBlock,
    encoderLine,
    fpsHint,
    hostingHint,
    initialHosting,
    mergeThumbnails,
    pickSourceId,
    qualityTarget,
    settingsFor,
    setupSummary,
    sourceLabel,
    startError,
    THUMBNAIL_REFRESH_MS,
    thumbnailIds,
    withCapturedSizes,
    type EncoderCheck,
    type QualityChoice,
  } from "$lib/broadcast";
  import { normalizeKbps } from "$lib/bitrate";
  import { bitrateZones } from "$lib/bitrateZones";
  import { setBroadcastStatus } from "$lib/stores/broadcast.svelte";
  import { conn } from "$lib/stores/connections.svelte";
  import { refreshServers, serverStore } from "$lib/stores/servers.svelte";
  import { toast } from "$lib/toast.svelte";
  import type { HostingKind, ReportContext, SourceThumbnail, SourceView } from "$lib/types";
  import BitrateField from "./BitrateField.svelte";
  import Notice from "./Notice.svelte";
  import QualityFields from "./QualityFields.svelte";
  import SourcePicker from "./SourcePicker.svelte";

  const isDev = import.meta.env.DEV;
  const uid = $props.id();

  let sources = $state<SourceView[]>([]);
  let loadingSources = $state(false);
  let thumbnails = $state<Record<string, SourceThumbnail>>({});
  let thumbnailsBusy = false;

  let hosting = $state<HostingKind>("lan");
  let serverId = $state("");
  let sourceId = $state("");
  /** 해상도(상자, FHD·QHD)·주사율(30·60). 기본 FHD · 60(D-074, D-097, D-101). */
  let quality = $state<QualityChoice>({ ...DEFAULT_QUALITY });
  let bitrate = $state<number | null>(null);
  /** 비트레이트를 직접 고쳤다. 그 전까지는 "적당" 기본값을 따라간다(캡처 대상이 바뀔 때도). */
  let bitrateTouched = $state(false);
  let password = $state("");
  let busy = $state(false);
  let formError = $state<string | null>(null);
  /** 버전 불일치면 오류 아래에 조언(과 업데이트 단추)을 둔다. */
  let mismatch = $state<VersionMismatchCopy | null>(null);
  /** `formError`가 백엔드 오류(캡처 대상 목록, 방송 시작)라 "문제 알리기"를 둔다. 입력 확인 문구에는 두지 않는다. */
  let reportable = $state(false);
  let formErrorCode = $state<string | null>(null);
  /** 하드웨어 H.264 인코더(D-103). undefined는 확인하는 중, null이면 없어서 방송할 수 없다. */
  let encoder = $state<EncoderCheck>(undefined);

  const servers = $derived(serverStore.list);
  const selectedSource = $derived(sources.find((s) => s.id === sourceId) ?? null);
  const target = $derived(qualityTarget(quality, selectedSource));
  const zones = $derived(bitrateZones(target));
  const note = $derived(encoderLine(encoder, target, selectedSource));
  /** 방송을 시작할 수 없는 이유(하드웨어 H.264 인코더 없음). 있으면 시작 단추를 막는다. */
  const blocked = $derived(encoderBlock(encoder));
  const rateNote = $derived(fpsHint(quality.fps, selectedSource?.refreshRate));
  const hint = $derived(hostingHint(hosting, servers.length));
  /** 소리는 고르지 않는다: 창은 그 앱의 소리만, 화면은 시스템 소리에서 Discord만 뺀다(백엔드가 정한다). */
  const fNote = $derived(followNote(selectedSource, audioForSource(selectedSource) === "app"));
  const summary = $derived(
    setupSummary(target, hosting, servers.find((s) => s.id === serverId)?.name ?? null),
  );

  const hostingOptions = $derived([
    { value: "lan", label: t("hosting.lan"), icon: "lan" as const },
    { value: "direct", label: t("hosting.direct"), icon: "globe" as const },
    { value: "server", label: t("hosting.server"), icon: "server" as const, disabled: servers.length === 0 },
  ]);

  // 직접 고치기 전까지 비트레이트는 지금 조합의 "적당" 기본값을 따라간다.
  $effect(() => {
    if (!bitrateTouched) bitrate = zones.recommended;
  });

  /** 해상도·주사율 칩: 비트레이트는 새 조합의 기본값으로 돌아간다(D-074). */
  function pick(change: Partial<QualityChoice>) {
    quality = { ...quality, ...change };
    bitrateTouched = false;
  }

  async function loadSources() {
    loadingSources = true;
    try {
      sources = await api.listCaptureSources();
      const next = pickSourceId(sources, sourceId);
      sourceId = next;
      void loadThumbnails();
    } catch (e) {
      formError = errorMessage(e);
      mismatch = null;
      reportable = true;
      formErrorCode = errorCode(e);
    } finally {
      loadingSources = false;
    }
  }

  /**
   * 캡처 대상 미리 보기를 찍는다. 실패해도 타일은 아이콘으로 남으므로 알리지 않는다.
   * 찍은 실제 캡처 크기로 대상 크기도 고친다(목록을 읽은 뒤 창이 전체 화면이 된 경우 등): 출력 크기와 비트레이트 기본값이 따라간다.
   */
  async function loadThumbnails() {
    const ids = thumbnailIds(sources);
    if (thumbnailsBusy || ids.length === 0 || document.hidden) return;
    thumbnailsBusy = true;
    try {
      const shots = await api.sourceThumbnails(ids);
      thumbnails = mergeThumbnails(thumbnails, shots, ids);
      sources = withCapturedSizes(sources, shots);
    } catch {
      // 미리 보기 없이도 고를 수 있다.
    } finally {
      thumbnailsBusy = false;
    }
  }

  // 화면이 떠 있는 동안 몇 초마다 미리 보기를 새로 찍는다. 다른 창(전체 화면으로 바꾼 브라우저 등)에서 돌아오면 바로 찍는다.
  $effect(() => {
    const timer = setInterval(() => void loadThumbnails(), THUMBNAIL_REFRESH_MS);
    const onFocus = () => void loadThumbnails();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  });

  async function start() {
    formError = startError(sourceId, hosting, serverId);
    mismatch = null;
    reportable = false;
    formErrorCode = null;
    if (formError) return;
    busy = true;
    try {
      const status = await api.startBroadcast({
        hosting,
        serverId: hosting === "server" ? serverId : null,
        source: sourceId,
        settings: settingsFor(quality, normalizeKbps(bitrate, zones.recommended)),
        password: password || null,
      });
      setBroadcastStatus(status);
      toast(t("setup.started"), "success");
    } catch (e) {
      reportable = true;
      formErrorCode = errorCode(e);
      if (errorCode(e) === "protocolMismatch") {
        const copy = versionMismatchCopy(protocolMismatch(e));
        formError = copy.message;
        mismatch = copy;
      } else {
        formError = errorMessage(e);
        mismatch = null;
      }
    } finally {
      busy = false;
    }
  }

  /** 방송 시작 화면의 "문제 알리기" 상황 */
  function startReport(): ReportContext {
    return {
      situation: "broadcastStart",
      errorCode: blocked ? "noEncoder" : formErrorCode,
      errorMessage: blocked ?? formError,
      tip: blocked ? null : (mismatch?.tip ?? null),
    };
  }

  /** 개발용: 테스트 패턴(소리는 테스트 톤)으로 바로 방송한다(A/V 동기·지연 측정). */
  function startTest() {
    const test = sources.find((s) => s.kind === "test");
    if (!test) {
      formError = t("setup.noTestPattern");
      mismatch = null;
      reportable = false;
      return;
    }
    sourceId = test.id;
    void start();
  }

  onMount(async () => {
    // 처음 부르면 인코더를 찾느라 몇 초 걸릴 수 있어 기다리지 않는다. 확인하지 못하면 없는 것으로 본다.
    void api.videoEncoder().then(
      (name) => (encoder = name),
      () => (encoder = null),
    );
    const query = new URLSearchParams(location.hash.split("?")[1] ?? "");
    await refreshServers();
    // 열 때 한 번만 고른다. 그 뒤 연결 상태가 바뀌어도 사용자의 선택을 덮지 않는다.
    ({ hosting, serverId } = initialHosting(servers, query.get("server"), conn.live));
    void loadSources();
  });
</script>

<div class="setup">
  <div class="page stack" style="--gap: 20px">
    <div class="intro">
      <h1 class="page-title">{t("setup.title")}</h1>
      <p>{t("setup.intro")}</p>
    </div>

    <div class="cols">
      <div class="left">
        <SourcePicker
          {sources}
          {thumbnails}
          value={sourceId}
          onselect={(id) => (sourceId = id)}
          onrefresh={loadSources}
          refreshing={loadingSources}
        />
        {#if fNote}
          <Notice tone="info" icon="refresh" size={12}>{fNote}</Notice>
        {/if}
      </div>

      <section class="settings" aria-label={t("setup.settingsLabel")}>
        <div class="group">
          <span class="label">{t("setup.hosting")}</span>
          <Segmented
            label={t("setup.hosting")}
            options={hostingOptions}
            value={hosting}
            onchange={(v) => (hosting = v as HostingKind)}
          />
          <p class="hint">{hint}</p>
          {#if hosting === "server" && servers.length > 0}
            <select aria-label={t("setup.server")} bind:value={serverId}>
              {#each servers as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
            </select>
          {/if}
        </div>

        <div class="sep" aria-hidden="true"></div>

        <QualityFields
          width={quality.width}
          height={quality.height}
          fps={quality.fps}
          fpsNote={rateNote}
          onresolution={(width, height) => pick({ width, height })}
          onfps={(fps) => pick({ fps })}
          {note}
        />

        <BitrateField
          id="{uid}-bitrate"
          bind:value={bitrate}
          {zones}
          {hosting}
          ontouch={() => (bitrateTouched = true)}
        />

        <div class="pair">
          <div class="group grow-md">
            <label class="label" for="{uid}-password">{t("setup.password")} <span class="opt">{t("setup.optional")}</span></label>
            <input
              id="{uid}-password"
              type="password"
              maxlength="128"
              autocomplete="off"
              placeholder={t("setup.passwordPlaceholder")}
              bind:value={password}
            />
          </div>
        </div>
      </section>
    </div>
  </div>

  <footer class="bar">
    <div class="summary">
      <p class="line">
        <strong>{selectedSource ? sourceLabel(selectedSource) : t("setup.noSource")}</strong>
        <span class="num">{summary}</span>
      </p>
      {#if blocked}
        <p class="error" role="alert">{blocked}</p>
        <div><ReportButton context={startReport} small ghost /></div>
      {:else if formError}
        <p class="error" role="alert">{formError}</p>
        {#if mismatch}
          <Tip>{mismatch.tip}</Tip>
          {#if mismatch.side === "app"}
            <div><UpdateAction small /></div>
          {/if}
        {/if}
        {#if reportable}
          <div><ReportButton context={startReport} small ghost /></div>
        {/if}
      {/if}
    </div>
    {#if isDev}
      <button type="button" class="btn ghost" onclick={startTest} disabled={busy || blocked !== null}>
        {t("setup.devTestStart")}
      </button>
    {/if}
    <button type="button" class="btn danger lg start" onclick={start} disabled={busy || blocked !== null}>
      <Icon name="broadcast" size={18} />{busy ? t("setup.starting") : t("setup.start")}
    </button>
  </footer>
</div>

<style>
  .setup {
    display: flex;
    flex-direction: column;
    /* 위쪽 바(56px + 선 1px)를 뺀 높이. 내용이 짧아도 아래 막대는 창 맨 아래에 붙는다. */
    min-height: calc(100vh - 57px);
  }

  .setup > .page {
    flex: 1;
    padding-bottom: 24px;
  }

  .intro {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .intro p {
    font-size: 14px;
    color: var(--text-2);
  }

  .cols {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 24px;
  }

  .left {
    flex: 1.4 1 480px;
    min-width: 0;
  }

  .settings {
    flex: 1 1 360px;
    min-width: 0;
    max-width: 460px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px;
    border-radius: var(--r-panel);
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  .sep {
    height: 1px;
    background: var(--line);
  }

  .pair {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }

  .grow-md {
    flex: 1 1 160px;
  }

  .opt {
    font-weight: 400;
    color: var(--text-3);
  }

  .bar {
    position: sticky;
    bottom: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    padding: 14px 28px;
    border-top: 1px solid var(--line);
    background: var(--s1);
  }

  .summary {
    flex: 1 1 280px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .line {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
  }

  .line strong {
    font-size: 14px;
    font-weight: 650;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .line span {
    font-size: 13px;
    color: var(--text-2);
  }

  .error {
    font-size: 13px;
    color: var(--red-text);
  }

  .start {
    gap: 9px;
    border-radius: var(--r-box);
    font-weight: 700;
  }
</style>
