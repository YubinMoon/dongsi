<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { page } from "$app/state";
  import { api, writeClipboard } from "$lib/api";
  import { app, goBack, serverById, watchIntent } from "$lib/app.svelte";
  import Avatar from "$lib/components/Avatar.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import Spinner from "$lib/components/Spinner.svelte";
  import Tip from "$lib/components/Tip.svelte";
  import { protocolMismatch, versionMismatchCopy } from "$lib/errors";
  import { formatLatency, formatMbps, formatPercent, qualityLabel } from "$lib/format";
  import { hueFor } from "$lib/hue";
  import { t } from "$lib/i18n/index.svelte";
  import { toast } from "$lib/toast.svelte";
  import { sparklinePoints, unmuteVolume } from "$lib/watch";
  import { WatchSession } from "$lib/watchSession.svelte";
  import { formatDiagnostics } from "$lib/watchStats";

  // 시청(07~11, 12~17, 21·22): 세로는 위 16:9 영상 + 정보·조작, 가로는 화면 가득(시스템 바 숨김, 탭하면 조작 막대 3초).

  const key = page.params.key ?? "";
  const broadcasterId = page.params.id ?? "";
  const s = new WatchSession(key, broadcasterId);
  const hue = hueFor(broadcasterId);

  let video: HTMLVideoElement | undefined = $state();
  // 방송 초대 코드로 바로 열면 소리를 끈 채로 시작한다(08).
  let muted = $state(watchIntent.muted);
  watchIntent.muted = false;
  let volume = $state(100);
  const silent = $derived(muted || volume === 0);

  let showStats = $state(false);
  let fill = $state(false);
  let landscape = $state(window.innerWidth > window.innerHeight);
  let barsShown = $state(true);
  let barsTimer: ReturnType<typeof setTimeout> | null = null;

  let password = $state("");
  let remember = $state(true);

  const name = $derived(s.info?.broadcasterName ?? "");
  const serverName = $derived(serverById(key)?.name ?? s.serverName);
  const quality = $derived(s.info ? qualityLabel(s.info) : null);
  const subLine = $derived(quality ? serverName + " · " + quality : serverName);
  const viewers = $derived(s.info ? t("common.viewers", { count: s.info.viewers }) : null);
  const playing = $derived(s.phase === "playing");
  const land = $derived(playing && landscape);
  const errorTip = $derived.by(() => {
    if (s.phase === "mediaFailed") return t("watch.mediaFailedTip");
    const pm = protocolMismatch(s.error);
    return pm ? versionMismatchCopy(pm).tip : null;
  });

  const kbps = $derived(s.stats?.videoKbps ?? null);
  const statusLine = $derived(t("watch.statusLine", { rate: formatMbps(kbps), latency: formatLatency(s.latencyMs) }));
  const resolution = $derived(s.stats && s.stats.width > 0 ? s.stats.width + "×" + s.stats.height : "—");
  const fps = $derived(s.stats?.fps != null ? Math.round(s.stats.fps) + "fps" : "—");
  const spark = $derived(sparklinePoints(s.rates));
  const healthText = $derived(
    s.health.key === "healthLoss" ? t("watchStats.healthLoss") : s.health.key === "healthFreeze" ? t("watchStats.healthFreeze") : t("watchStats.healthOk"),
  );

  // ---------- 영상·소리 ----------

  $effect(() => {
    const v = video;
    const stream = s.stream;
    if (!v || !stream || v.srcObject === stream) return;
    v.srcObject = stream;
    void play();
  });

  $effect(() => {
    if (!video) return;
    video.volume = Math.min(1, Math.max(0, volume / 100));
    video.muted = silent;
  });

  async function play() {
    const v = video;
    if (!v) return;
    v.muted = silent;
    try {
      await v.play();
    } catch {
      // 소리 있는 자동 재생이 막히면 소리를 끄고 재생한다(사용자가 켠다).
      if (silent) return;
      muted = true;
      v.muted = true;
      v.play().catch(() => {});
    }
  }

  function unmute() {
    volume = unmuteVolume(volume);
    muted = false;
    if (video) {
      video.muted = false;
      video.play().catch(() => {});
    }
    armBars();
  }

  function toggleSound() {
    if (silent) unmute();
    else muted = true;
    armBars();
  }

  function onVolume(e: Event) {
    volume = Number((e.currentTarget as HTMLInputElement).value);
    muted = volume === 0;
    if (!muted && video) video.play().catch(() => {});
    armBars();
  }

  // ---------- 화면 방향·조작 막대 ----------

  // 재생 중에만 돌릴 수 있다(상태 화면과 비밀번호 화면은 세로 시안만 있다).
  $effect(() => {
    void api.orientation(playing ? "auto" : "portrait").catch(() => {});
  });

  $effect(() => {
    void api.immersive(land).catch(() => {});
  });

  $effect(() => {
    if (land) showBars();
  });

  function armBars() {
    if (barsTimer !== null) clearTimeout(barsTimer);
    barsTimer = setTimeout(() => {
      barsTimer = null;
      barsShown = false;
    }, 3000);
  }

  function showBars() {
    barsShown = true;
    armBars();
  }

  function tapStage() {
    if (barsShown) {
      if (barsTimer !== null) clearTimeout(barsTimer);
      barsTimer = null;
      barsShown = false;
    } else {
      showBars();
    }
  }

  function toLandscape() {
    void api.orientation("landscape").catch(() => {});
  }

  function toPortrait() {
    void api.orientation("portraitOnce").catch(() => {});
  }

  // ---------- 비밀번호·통계 ----------

  function submitPassword(e: Event) {
    e.preventDefault();
    if (password === "" || s.passwordBusy) return;
    void s.submitPassword(password, remember);
  }

  async function copyDiagnostics() {
    const snap = s.snapshot();
    const text = formatDiagnostics({
      appVersion: app.info?.version ?? "",
      broadcaster: snap.info?.broadcasterName ?? null,
      server: serverName || null,
      target: snap.info ? { width: snap.info.width, height: snap.info.height, fps: snap.info.fps } : null,
      stats: snap.stats,
      latencyMs: snap.latencyMs,
      loss: snap.loss,
      health: snap.health,
      userAgent: navigator.userAgent,
    });
    toast((await writeClipboard(text)) ? t("common.copied") : t("common.copyFailed"));
  }

  onMount(() => {
    const onResize = () => (landscape = window.innerWidth > window.innerHeight);
    window.addEventListener("resize", onResize);
    void api.keepScreenOn(true).catch(() => {});
    s.start();
    return () => window.removeEventListener("resize", onResize);
  });

  onDestroy(() => {
    if (barsTimer !== null) clearTimeout(barsTimer);
    s.close();
    void api.keepScreenOn(false).catch(() => {});
  });
</script>

{#snippet who(live: boolean, withViewers: boolean, sub: string)}
  <div class="who">
    <Avatar {name} seed={broadcasterId} size={44} />
    <div class="who-text">
      <div class="who-name"><h1>{name}</h1>{#if live}<span class="badge live">LIVE</span>{/if}</div>
      <p class="who-sub">{sub}</p>
    </div>
    {#if withViewers && viewers}
      <span class="viewers"><Icon name="eye" size={16} /><span>{viewers}</span></span>
    {/if}
  </div>
{/snippet}

{#snippet healthBadge()}
  <span class="badge {s.health.tone}"><span class="dot" aria-hidden="true"></span><span>{healthText}</span></span>
{/snippet}

{#snippet statRows()}
  <div class="row"><span class="k">{t("watchStats.resolution")}</span><span class="v mono">{resolution}</span></div>
  <div class="row"><span class="k">{t("watchStats.fps")}</span><span class="v mono">{fps}</span></div>
  <div class="row">
    <span class="k">{t("watchStats.bitrate")}</span><span class="v mono"
      >{#if spark}<svg class="spark" aria-hidden="true" width="56" height="20" viewBox="0 0 56 20"><polyline points={spark} /></svg>{/if}<span
        >{formatMbps(kbps)}</span
      ></span
    >
  </div>
  <div class="row"><span class="k">{t("watchStats.latency")}</span><span class="v mono">{formatLatency(s.latencyMs)}</span></div>
  <div class="row">
    <span class="k">{t("watchStats.loss")}</span><span class="v mono loss {s.health.key === 'healthLoss' ? 'err' : s.loss ? 'ok' : ''}"
      >{formatPercent(s.loss?.pct ?? null)}</span
    >
  </div>
{/snippet}

{#snippet soundButton(size: number)}
  <button type="button" class="sound" class:off={silent} aria-label={silent ? t("watch.unmute") : t("watch.mute")} onclick={toggleSound}
    ><Icon name={silent ? "volume-x" : "volume"} {size} /></button
  >
{/snippet}

{#snippet slider()}
  <label class="slider" style:--pos={silent ? 0 : volume / 100}>
    <span class="sr-only">{t("watch.volume")}</span>
    <span class="track" aria-hidden="true"></span>
    <span class="fill" aria-hidden="true"></span>
    <span class="knob" aria-hidden="true"></span>
    <input type="range" min="0" max="100" step="1" value={silent ? 0 : volume} oninput={onVolume} />
  </label>
{/snippet}

{#if s.phase === "password"}
  <!-- 12 -->
  <div class="pw dots" style="--h: {hue}">
    <header class="pw-head">
      <button type="button" class="icon-btn" aria-label={t("common.exit")} onclick={goBack}><Icon name="arrow-left" size={22} /></button>
      <span class="pw-name">{name}</span><span class="badge live">LIVE</span><span class="pw-server">{serverName}</span>
    </header>
    <main class="pw-main">
      <form class="pw-card" onsubmit={submitPassword}>
        <div class="pw-top">
          <span class="pw-avatar"><Avatar {name} seed={broadcasterId} size={48} /><span class="lock" aria-hidden="true"><Icon name="lock" size={12} /></span></span>
          <div class="pw-title">
            <h1>{t("watch.passwordTitle")}</h1>
            <p>{quality ? name + " · " + quality : name}</p>
          </div>
        </div>
        <div class="pw-field">
          <label for="pw" class="label">{t("watch.passwordLabel", { name })}</label>
          <!-- svelte-ignore a11y_autofocus -->
          <input
            id="pw"
            class="input pw-input"
            class:bad={s.passwordReason !== "required"}
            type="password"
            autocomplete="off"
            enterkeyhint="done"
            autofocus
            bind:value={password}
          />
          {#if s.passwordReason === "wrong"}
            <p class="field-error" role="alert">{t("watch.passwordWrong")}</p>
          {:else if s.passwordReason === "changed"}
            <p class="field-error" role="alert">{t("watch.passwordChanged")}</p>
          {/if}
        </div>
        <label class="remember"><input type="checkbox" bind:checked={remember} /><span>{t("watch.passwordRemember")}</span></label>
        <button type="submit" class="btn primary" aria-disabled={password === "" || s.passwordBusy}>
          {#if s.passwordBusy}<Spinner size={18} border={2} />{:else}<span>{t("common.confirm")}</span>{/if}
        </button>
      </form>
      {#if s.passwordReason !== "required"}
        <Tip>{t("watch.passwordTip")}</Tip>
      {/if}
    </main>
    <div class="bottom-safe"></div>
  </div>
{:else if !playing}
  <!-- 13 · 14 · 15 · 17 -->
  <div class="watch">
    <div class="top-safe"></div>
    <div class="stage dots" style="--h: {hue}" role={s.phase === "connecting" || s.phase === "ended" ? "status" : "alert"}>
      {#if s.phase !== "connecting"}<span class="dim" aria-hidden="true"></span>{/if}
      <div class="state">
        {#if s.phase === "connecting"}
          <Spinner size={32} border={3} />
          <p>{t("watch.connecting")}</p>
        {:else if s.phase === "ended"}
          <span class="state-icon plain" aria-hidden="true"><Icon name="square" size={22} /></span>
          <p>{t("watch.endedTitle")}</p>
        {:else if s.phase === "lost"}
          <span class="state-icon warn" aria-hidden="true"><Icon name="alert" size={22} /></span>
          <p>{t("watch.lostTitle")}</p>
        {:else}
          <span class="state-icon err" aria-hidden="true"><Icon name="alert" size={22} /></span>
          <p>{s.phase === "mediaFailed" ? t("watch.mediaFailed") : t("watch.errorTitle")}</p>
        {/if}
      </div>
    </div>
    <main class="info">
      {@render who(
        s.phase === "connecting" || s.phase === "mediaFailed" || s.phase === "error",
        s.phase === "connecting" || s.phase === "mediaFailed" || s.phase === "error",
        s.phase === "ended" || s.phase === "lost" ? serverName : subLine,
      )}
      {#if s.phase === "ended"}
        <p class="body">{t("watch.endedBody", { name })}</p>
      {:else if s.phase === "lost"}
        <p class="body">{t("watch.lostBody")}</p>
        <Tip>{t("watch.lostTip")}</Tip>
      {:else if s.phase === "mediaFailed"}
        <p class="body">{t("watch.mediaFailedBody")}</p>
        <Tip>{t("watch.mediaFailedTip")}</Tip>
      {:else if s.phase === "error"}
        <p class="body">{s.errorText}</p>
        {#if errorTip}<Tip>{errorTip}</Tip>{/if}
      {/if}
    </main>
    <div class="actions">
      {#if s.phase === "connecting"}
        <button type="button" class="btn" onclick={goBack}><Icon name="exit" size={18} /><span>{t("common.exit")}</span></button>
      {:else if s.phase === "ended"}
        <button type="button" class="btn primary" onclick={goBack}><span>{t("common.toList")}</span></button>
      {:else}
        <button type="button" class="btn primary" onclick={() => s.start()}><Icon name="refresh" size={18} /><span>{t("common.retry")}</span></button>
        <button type="button" class="btn" onclick={goBack}><span>{t("common.toList")}</span></button>
      {/if}
    </div>
  </div>
{:else}
  <!-- 07 · 08 · 09 · 16 · 21 / 10 · 11 · 22 -->
  <div class="watch" class:land>
    {#if !land}<div class="top-safe"></div>{/if}
    <div class="stage player">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video
        bind:this={video}
        class:fill={land && fill}
        class:dimmed={s.spinner && s.hasFrame}
        playsinline
        autoplay
        onloadeddata={() => s.markFrame()}
        onplaying={() => s.markFrame()}
      ></video>
      {#if land}
        <button type="button" class="tap" aria-label={t("watch.barsToggle")} onclick={tapStage}></button>
      {/if}
      {#if s.spinner}
        <div class="buffering"><Spinner size={44} border={4} label={t("watch.waiting")} /></div>
      {:else if s.paused}
        <p class="glass pause-note" role="status">{t("watch.pausedOverlay")}</p>
      {/if}
      {#if silent}
        {#if land}
          <button type="button" class="unmute-pill land-pill" onclick={unmute}><Icon name="volume-x" size={22} /><span>{t("watch.tapUnmute")}</span></button>
        {:else}
          <button type="button" class="unmute-cover" onclick={unmute}
            ><span class="unmute-pill"><Icon name="volume-x" size={22} /><span>{t("watch.tapUnmute")}</span></span></button
          >
        {/if}
      {/if}
    </div>

    {#if land}
      <div class="land-top" class:hidden={!barsShown} inert={!barsShown}>
        <div class="glass land-who"><h1>{name}</h1><span class="badge live">LIVE</span><span class="land-server">{serverName}</span></div>
        {#if viewers && !showStats}
          <div class="glass land-viewers"><Icon name="eye" size={18} /><span>{viewers}</span></div>
        {/if}
      </div>
      {#if showStats}
        <section class="glass land-stats" aria-label={t("watchStats.title")}>
          <div class="stats-head">
            <h2>{t("watchStats.title")}</h2>
            {@render healthBadge()}
            <span class="grow"></span>
            <button type="button" class="close" aria-label={t("watchStats.close")} onclick={() => (showStats = false)}><Icon name="x" size={18} /></button>
          </div>
          {@render statRows()}
        </section>
      {/if}
      <div class="glass land-bar" class:hidden={!barsShown} inert={!barsShown} role="toolbar" aria-label={t("watch.controls")} tabindex="-1" onpointerdown={armBars}>
        <button type="button" class="land-exit" onclick={goBack}><Icon name="exit" size={20} /><span>{t("common.exit")}</span></button>
        <span class="grow"></span>
        {@render soundButton(20)}
        <div class="land-slider">{@render slider()}</div>
        <button type="button" class="land-btn" aria-label={t("watch.fitToggle")} onclick={() => (fill = !fill)}
          ><Icon name={fill ? "fill" : "fit"} size={20} /><span>{fill ? t("watch.fill") : t("watch.fit")}</span></button
        >
        <button type="button" class="land-btn" class:on={showStats} aria-pressed={showStats} onclick={() => (showStats = !showStats)}
          ><Icon name="stats" size={20} /><span>{t("watch.stats")}</span></button
        >
        <button type="button" class="land-btn" onclick={toPortrait}><Icon name="shrink" size={20} /><span>{t("watch.portrait")}</span></button>
      </div>
    {:else}
      <main class="info">
        {@render who(true, true, subLine)}
        {#if showStats}
          <section class="card stats" aria-label={t("watchStats.title")}>
            <div class="stats-head">
              <h2>{t("watchStats.title")}</h2>
              {@render healthBadge()}
              <span class="grow"></span>
              <button type="button" class="close" aria-label={t("watchStats.close")} onclick={() => (showStats = false)}><Icon name="x" size={20} /></button>
            </div>
            {@render statRows()}
            <button type="button" class="btn copy" onclick={copyDiagnostics}><Icon name="copy" size={16} /><span>{t("watchStats.copy")}</span></button>
          </section>
        {:else if s.paused}
          <div class="note">
            <p class="note-title">{t("watch.pausedTitle")}</p>
            <Tip>{t("watch.pausedTip")}</Tip>
          </div>
        {:else}
          <button type="button" class="status" onclick={() => (showStats = true)}>
            {@render healthBadge()}
            <span class="status-line">{statusLine}</span>
            <span class="chev"><Icon name="chevron-right" size={18} /></span>
          </button>
          {#if silent}
            <div class="note">
              <p class="note-title">{t("watch.mutedStart")}</p>
              <Tip>{t("watch.mutedTip")}</Tip>
            </div>
          {:else}
            <Tip>{t("watch.rotateTip")}</Tip>
          {/if}
        {/if}
      </main>
      <div class="soundbar">
        {@render soundButton(22)}
        {@render slider()}
        <span class="vol-text">{silent ? t("watch.muted") : volume + "%"}</span>
      </div>
      <nav class="controls" aria-label={t("watch.controls")}>
        <button type="button" class="ctl exit" onclick={goBack}><Icon name="exit" size={22} /><span>{t("common.exit")}</span></button>
        <button type="button" class="ctl" class:on={showStats} aria-pressed={showStats} onclick={() => (showStats = !showStats)}
          ><Icon name="stats" size={22} /><span>{t("watch.stats")}</span></button
        >
        <button type="button" class="ctl" onclick={toLandscape}><Icon name="fullscreen" size={22} /><span>{t("watch.fullscreen")}</span></button>
      </nav>
      <div class="bottom-safe"></div>
    {/if}
  </div>
{/if}

<style>
  .watch {
    position: relative;
    height: 100dvh;
    display: flex;
    flex-direction: column;
    padding: 0 var(--sa-right) 0 var(--sa-left);
    overflow: hidden;
    background: var(--bg);
  }

  .top-safe {
    flex: none;
    height: var(--sa-top);
    margin: 0 calc(-1 * var(--sa-right)) 0 calc(-1 * var(--sa-left));
    background: #000000;
  }

  /* ---------- 영상 자리(세로 16:9) ---------- */

  .stage {
    flex: none;
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    background: #000000;
  }

  .stage.dots {
    display: grid;
    place-items: center;
    background-color: oklch(0.25 0.035 var(--h));
    background-image: radial-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1.3px);
  }

  .dim {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
  }

  .state {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    text-align: center;
  }

  .state p {
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: #ffffff;
  }

  .state-icon {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    display: grid;
    place-items: center;
  }

  .state-icon.plain {
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
  }

  .state-icon.warn {
    background: var(--amber-soft);
    color: var(--amber-text);
  }

  .state-icon.err {
    background: var(--red-soft);
    color: var(--red-text);
  }

  video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: #000000;
    transition: filter 0.2s;
  }

  video.fill {
    object-fit: cover;
  }

  video.dimmed {
    filter: brightness(0.6);
  }

  .buffering {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .glass {
    background: var(--glass);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
    border-radius: 12px;
  }

  .pause-note {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    max-width: calc(100% - 32px);
    padding: 10px 14px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    text-align: center;
    color: #ffffff;
    pointer-events: none;
  }

  .unmute-cover {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgba(5, 6, 8, 0.35);
  }

  .unmute-pill {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    height: 52px;
    padding: 0 24px;
    border-radius: 26px;
    background: var(--text);
    color: var(--bg);
    font-size: 16px;
    font-weight: 700;
    line-height: 1;
    white-space: nowrap;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  }

  /* ---------- 정보 ---------- */

  .info {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
  }

  .who {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .who-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .who-name {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .who-name h1 {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 18px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .who-sub {
    font-size: 13px;
    color: var(--text-2);
  }

  .viewers {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 10px;
    border-radius: 8px;
    background: var(--fill);
    font-size: 14px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .body {
    font-size: 15px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .note {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .note-title {
    font-size: 15px;
    font-weight: 600;
  }

  .status {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 52px;
    padding: 0 10px 0 14px;
    border-radius: 12px;
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
    text-align: left;
  }

  .status-line {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }

  .chev {
    display: inline-flex;
    color: var(--text-3);
  }

  /* ---------- 통계 ---------- */

  .stats {
    padding: 2px 14px 14px;
    border-radius: 14px;
  }

  .stats-head {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 52px;
  }

  .stats-head h2 {
    font-size: 16px;
    font-weight: 650;
  }

  .grow {
    flex: 1;
  }

  .close {
    flex: none;
    width: 48px;
    height: 48px;
    margin-right: -12px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    color: var(--text-2);
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    height: 40px;
    border-top: 1px solid var(--line);
    font-size: 14px;
  }

  .row .k {
    color: var(--text-2);
  }

  .row .v {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--text);
  }

  .row .v.ok {
    color: var(--green-text);
  }

  .row .v.err {
    color: var(--red-text);
  }

  .spark {
    flex: none;
    fill: none;
    stroke: var(--text-2);
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .btn.copy {
    width: 100%;
    margin-top: 12px;
    height: 48px;
    font-size: 14px;
  }

  /* ---------- 소리 ---------- */

  .soundbar {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 56px;
    margin: 0 16px;
    padding: 0 14px 0 4px;
    border-radius: 12px;
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .sound {
    flex: none;
    width: 48px;
    height: 48px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: var(--text);
  }

  .sound.off {
    background: var(--text);
    color: var(--bg);
  }

  .slider {
    --pos: 1;
    flex: 1;
    min-width: 0;
    position: relative;
    display: block;
    height: 48px;
  }

  .slider .track,
  .slider .fill {
    position: absolute;
    left: 0;
    top: 22px;
    height: 4px;
    border-radius: 2px;
  }

  .slider .track {
    right: 0;
    background: rgba(255, 255, 255, 0.2);
  }

  .slider .fill {
    width: calc(10px + (100% - 20px) * var(--pos));
    background: var(--text);
  }

  .slider .knob {
    position: absolute;
    left: calc(10px + (100% - 20px) * var(--pos));
    top: 14px;
    width: 20px;
    height: 20px;
    margin-left: -10px;
    border-radius: 50%;
    background: var(--text);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
  }

  .sound.off + .slider .fill,
  .sound.off + .slider .knob,
  .sound.off ~ .land-slider .fill,
  .sound.off ~ .land-slider .knob {
    background: var(--text-3);
  }

  .slider input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 48px;
    margin: 0;
    opacity: 0;
  }

  .vol-text {
    flex: none;
    width: 44px;
    text-align: right;
    font-size: 13px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--text-2);
    white-space: nowrap;
  }

  .controls {
    flex: none;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    padding: 8px 16px;
  }

  .ctl {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 64px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 600;
    line-height: 1;
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text);
  }

  .ctl.on {
    background: var(--fill-on);
    box-shadow: none;
  }

  .ctl.exit {
    background: var(--red);
    box-shadow: none;
    color: #ffffff;
  }

  .watch > .bottom-safe {
    height: max(var(--sa-bottom), 8px);
  }

  /* ---------- 가로(10 · 11 · 22) ---------- */

  .watch.land {
    padding: 0;
    background: #000000;
  }

  .watch.land .stage.player {
    position: absolute;
    inset: 0;
    width: auto;
    aspect-ratio: auto;
  }

  /* video는 대체 요소라 width: auto면 left·right 사이로 늘지 않고 고유 비율 너비로 왼쪽에 붙는다. 안전 영역 사이 너비를 준다. */
  .watch.land video {
    left: var(--sa-left);
    right: var(--sa-right);
    width: calc(100% - var(--sa-left) - var(--sa-right));
  }

  .watch.land video.fill {
    left: 0;
    right: 0;
    width: 100%;
  }

  .tap {
    position: absolute;
    inset: 0;
  }

  .land-pill {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    height: 56px;
    border-radius: 28px;
    font-size: 17px;
  }

  .land-top {
    position: absolute;
    left: max(20px, calc(var(--sa-left) + 8px));
    right: max(20px, calc(var(--sa-right) + 8px));
    top: max(12px, var(--sa-top));
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    pointer-events: none;
    transition: opacity 0.25s;
  }

  .land-who,
  .land-viewers {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 48px;
    padding: 0 16px;
    min-width: 0;
  }

  .land-who h1 {
    font-size: 16px;
    font-weight: 650;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .land-server {
    font-size: 13px;
    color: var(--text-soft);
    white-space: nowrap;
  }

  .land-viewers {
    flex: none;
    gap: 6px;
    font-size: 15px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .land-stats {
    position: absolute;
    right: max(20px, calc(var(--sa-right) + 8px));
    top: max(12px, var(--sa-top));
    width: 300px;
    padding: 0 14px 8px;
  }

  .land-stats .stats-head {
    height: 48px;
    gap: 8px;
  }

  .land-stats h2 {
    font-size: 14px;
    color: #ffffff;
  }

  .land-stats .close {
    color: var(--text-soft);
  }

  .land-stats .row {
    height: 30px;
    font-size: 13px;
  }

  .land-stats .row .k {
    color: var(--text-soft);
  }

  .land-stats .row .v {
    color: #ffffff;
  }

  .land-stats .row .v.ok {
    color: var(--green-text);
  }

  .land-stats .row .v.err {
    color: var(--red-text);
  }

  .land-bar {
    position: absolute;
    left: max(20px, calc(var(--sa-left) + 8px));
    right: max(20px, calc(var(--sa-right) + 8px));
    bottom: max(24px, var(--sa-bottom));
    display: flex;
    align-items: center;
    gap: 4px;
    height: 60px;
    padding: 0 6px;
    transition: opacity 0.25s;
  }

  .hidden {
    opacity: 0;
    pointer-events: none;
  }

  .land-exit {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 48px;
    padding: 0 16px;
    border-radius: 10px;
    background: var(--red);
    color: #ffffff;
    font-size: 15px;
    font-weight: 650;
    line-height: 1;
  }

  .land-bar .sound {
    color: #ffffff;
  }

  .land-bar .sound.off {
    background: var(--text);
    color: var(--bg);
  }

  .land-slider {
    flex: none;
    width: 132px;
    margin: 0 10px 0 6px;
    display: flex;
  }

  .land-btn {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 48px;
    padding: 0 14px;
    border-radius: 10px;
    color: #ffffff;
    font-size: 14px;
    font-weight: 550;
    line-height: 1;
    white-space: nowrap;
  }

  .land-btn.on {
    background: var(--fill-on);
  }

  /* ---------- 비밀번호(12) ---------- */

  .pw {
    height: 100dvh;
    display: flex;
    flex-direction: column;
    padding: var(--sa-top) var(--sa-right) 0 var(--sa-left);
    overflow: hidden;
    background-color: oklch(0.25 0.035 var(--h));
    background-image: radial-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1.3px);
  }

  .pw-head {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
    height: 56px;
    padding: 0 16px 0 4px;
    min-width: 0;
  }

  .pw-head .icon-btn {
    color: var(--text);
  }

  .pw-name {
    font-size: 17px;
    font-weight: 650;
    margin-right: 6px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pw-server {
    margin-left: 6px;
    font-size: 13px;
    color: var(--text-soft);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pw-main {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px 16px 16px;
  }

  .pw-card {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px;
    border-radius: 14px;
    background: var(--s1);
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.12),
      0 24px 64px rgba(0, 0, 0, 0.55);
  }

  .pw-top {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .pw-avatar {
    position: relative;
    flex: none;
    display: flex;
  }

  .lock {
    position: absolute;
    right: -4px;
    bottom: -4px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--s3);
    box-shadow: 0 0 0 2px var(--s1);
    color: var(--text);
  }

  .pw-title {
    min-width: 0;
  }

  .pw-title h1 {
    font-size: 17px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .pw-title p {
    font-size: 13px;
    color: var(--text-2);
  }

  .pw-field {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .pw-input {
    height: 52px;
    padding: 0 16px;
    background: var(--bg);
    font-size: 17px;
  }

  .remember {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    font-size: 15px;
  }

  .remember input {
    flex: none;
    width: 22px;
    height: 22px;
    accent-color: var(--text);
  }

  .pw-card .btn.primary {
    height: 52px;
    font-size: 16px;
  }
</style>
