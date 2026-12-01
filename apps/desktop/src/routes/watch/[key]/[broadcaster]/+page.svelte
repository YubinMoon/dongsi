<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import { onDestroy, onMount } from "svelte";
  import { page } from "$app/state";
  import { listen, type UnlistenFn } from "@tauri-apps/api/event";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { api, errorCode, errorMessage } from "$lib/api";
  import { errorParts, joinSentence, type Sentence } from "$lib/errors";
  import { hueFor } from "$lib/hue";
  import { conn, connect, dismissCard } from "$lib/stores/connections.svelte";
  import { serverById } from "$lib/stores/servers.svelte";
  import { toast } from "$lib/toast.svelte";
  import type { BroadcastEndedEvent, BroadcastView, KeyEvent, ReportContext, ServerClosedEvent } from "$lib/types";
  import { contextLines } from "$lib/report";
  import { openReport } from "$lib/stores/report.svelte";
  import {
    backHref as backHrefFor,
    cardFailure,
    checkFrozen,
    checkStreamChange,
    classifyStartError,
    compactStatRows,
    detailedStatSections,
    devLogLine,
    effectiveMuted,
    FREEZE_INITIAL,
    freshRead,
    isPopoutWindow,
    isTypingTarget,
    passwordSubtitle,
    shouldResume,
    showCapturePaused,
    showInfoBar,
    showLive,
    statsIntervalMs,
    statusFromConnectionState,
    STREAM_SIG_INITIAL,
    toggleMute,
    type FreezeState,
    type StreamSig,
    type WatchStatus,
  } from "$lib/watch";
  import { audioRedFromCodecs, audioRedFromSdp, collectStats, type WatchStats } from "$lib/watchStats";
  import {
    formatStatsForAi,
    WatchStatsTracker,
    type WatchStatsSnapshot,
  } from "$lib/watchStatsWindow";
  import { audioStall, PlayoutBuffer, videoStallMs, type FrameMark } from "$lib/playoutBuffer";
  import { WatchLogger } from "$lib/watchLog";
  import { isOverlayKey, OverlayIdle } from "$lib/overlayIdle";
  import { ESCAPE_POPUP_SELECTOR, escapeAction } from "$lib/watchKeys";
  import PasswordForm from "$lib/components/watch/PasswordForm.svelte";
  import StageBackdrop from "$lib/components/watch/StageBackdrop.svelte";
  import StatusScreen from "$lib/components/watch/StatusScreen.svelte";
  import WatchControls from "$lib/components/watch/WatchControls.svelte";
  import WatchStatsPanel from "$lib/components/watch/WatchStatsPanel.svelte";
  import WatchTopBar from "$lib/components/watch/WatchTopBar.svelte";
  import "$lib/components/watch/watch.css";

  const key = $derived(page.params.key ?? "");
  const broadcasterId = $derived(page.params.broadcaster ?? "");
  const popout = isPopoutWindow();
  const backHref = $derived(backHrefFor(key));
  const hue = $derived(hueFor(broadcasterId));

  let status = $state<WatchStatus>("connecting");
  /** 오류 화면의 문장 */
  const NO_MESSAGE: Sentence = { title: "", detail: null };
  /** 오류 화면의 제목·설명 */
  let message = $state<Sentence>(NO_MESSAGE);
  /** 오류 화면 아래에 붙이는 조언(`Tip`) */
  let errorTip = $state<string | null>(null);
  /** 오류 화면에 업데이트 단추를 둔다(서버가 앱보다 새 버전) */
  let errorAppUpdate = $state(false);
  /** 오류 화면의 오류 코드(제보에 넣는다). 모르면 null. */
  let errorCodeText = $state<string | null>(null);
  /** 비밀번호 폼 입력란 아래 오류 줄 */
  let passwordError = $state<string | null>(null);
  /** 비밀번호를 보내는 중(폼에 머문 채 단추만 바쁨 표시) */
  let passwordBusy = $state(false);
  let info = $state<BroadcastView | null>(null);
  let serverName = $state("");
  let stats = $state<WatchStats | null>(null);
  let statsSnapshot = $state<WatchStatsSnapshot | null>(null);
  /** 통계 패널: 개발 빌드도 배포 빌드도 꺼진 채 시작한다(통계 단추로 켠다). 처음 열 때는 요약 모드다. */
  let showStats = $state(false);
  let statsDetailed = $state(false);
  const statsTracker = new WatchStatsTracker();
  let volume = $state(1);
  let muted = $state(false);
  let needsUnmute = $state(false);

  let video: HTMLVideoElement | undefined = $state();
  let root: HTMLDivElement | undefined = $state();
  let topBar: ReturnType<typeof WatchTopBar> | undefined = $state();

  let peer: RTCPeerConnection | null = null;
  let session: number | null = null;
  let statsTimer: ReturnType<typeof setTimeout> | null = null;
  let unlisten: UnlistenFn[] = [];
  let destroyed = false;
  let freeze: FreezeState = FREEZE_INITIAL;
  let prevStats: Map<string, RTCStats> | null = null;
  const isDev = import.meta.env.DEV;
  /** 개발용: 트랙별 MediaStream ID(같아야 브라우저가 A/V를 맞춘다) */
  let streamIds = $state<string[]>([]);
  /** 개발 빌드의 2초 `watch …` 로그를 마지막으로 남긴 때 */
  let lastDevLog = 0;

  // 시청 로그(모든 빌드, D-088): 일이 있을 때와 10초 요약을 앱 로그에 남긴다(src/lib/watchLog.ts).
  // 개발 빌드는 2초마다 `watch …` 한 줄(`devLogLine`)을 더 남긴다. 개발 빌드인지는 여기(`isDev`)서만 본다.
  const logger = new WatchLogger();
  /** 이 시청의 첫 통계를 예약한 시각. 통계 간격(`statsIntervalMs`)을 정한다 */
  let statsStartedAt: number | null = null;
  /** 직전 통계의 해상도·비디오 디코드 프레임 수(스트림 바뀜 감지, `checkStreamChange`) */
  let streamSig: StreamSig = STREAM_SIG_INITIAL;

  // 시청 버퍼(D-072): 두 수신기에 같이 거는 최소 재생 지연 B. 끊기면 올리고 조용하면 내린다(src/lib/playoutBuffer.ts).
  // A/V 동기화는 브라우저 자체 동기화에만 맡긴다(D-106). 페이지는 두 수신기에 같은 B만 건다.
  // 버퍼는 `newBuffer`만 만든다: 화면을 열 때와 `stop()`(새 시청을 시작할 때도 먼저 부른다).
  let buffer = newBuffer();
  /** 지금 수신기에 건 B(통계 패널 "버퍼 목표" 줄) */
  let bufferMs = $state(buffer.ms);
  /** 직전에 화면에 나온 프레임(rVFC). 해상도가 바뀌거나 창이 숨겨지면 새로 잰다 */
  let lastFrame: (FrameMark & { width: number; height: number }) | null = null;
  /** 직전 통계의 오디오 은닉 샘플·수신·손실 누적(오디오 끊김 감지) */
  let prevAudio: { concealed: number; packets: number; lost: number } | null = null;
  /** 오디오 RED를 협상했는가(D-087). 통계 패널·시청 로그에 알린다 */
  let audioRed = $state(false);
  /** 해상도가 바뀐 뒤, 창이 다시 보인 뒤 끊김을 보지 않는 시간(ms) */
  const STREAM_CHANGE_HOLD_MS = 2000;

  // 위·아래 막대 자동 숨김(D-077, src/lib/overlayIdle.ts): 재생 중 마우스를 3초 움직이지 않으면 숨기고 커서도 감춘다.
  // 통계 패널은 사용자가 켠 것이라 같이 숨기지 않는다.
  let overlayHidden = $state(false);
  const idle = new OverlayIdle({ onchange: (hidden) => (overlayHidden = hidden) });
  /** 마지막 입력이 키보드(Tab·Enter·화살표 등)였는가. 막대 안 포커스가 키보드 포커스인지 가린다. */
  let keyboardInput = false;

  const muteState = $derived({ muted, needsUnmute });
  const statOpts = $derived({
    dev: isDev,
    streamIds,
    bufferMs,
    audioRed,
    targetFps: info?.fps ?? null,
    snapshot: statsSnapshot,
  });
  const compactRows = $derived(stats ? compactStatRows(stats, statOpts) : []);
  const detailSections = $derived(stats ? detailedStatSections(stats, statOpts) : []);
  const name = $derived(info?.broadcasterName ?? t("watch.defaultName"));

  /**
   * 서버의 방송 목록 읽기. `server-changed`마다 부르므로 겹친 읽기를 하나로 모으고, 읽는 중에 알림이 또 왔으면 끝난 뒤
   * 한 번 더 읽는다(`freshRead`). `connect`는 같은 key의 동시 호출을 한 요청으로 합치므로, 그러지 않으면 읽는 중에 온
   * 알림이 그 알림보다 먼저 읽은 목록으로 끝나 옛 방송 정보(예: `capturePaused`)가 다음 알림까지 남는다.
   */
  const readLive = freshRead(() => connect(key));

  /** 서버의 방송 정보를 읽는다. 방송 중이면 true. */
  async function loadInfo(): Promise<boolean> {
    const live = await readLive();
    if (!live) {
      if (status === "connecting") {
        const failure = cardFailure(conn.card[key]);
        status = "error";
        message = failure.message;
        errorTip = failure.tip;
        errorAppUpdate = failure.appUpdate === true;
        errorCodeText = null;
      }
      // 저장한 서버가 아니면(내 방송·로컬 감지) 홈 카드가 없으니 실패 기록을 남기지 않는다.
      if (!serverById(key)) dismissCard(key);
      return false;
    }
    serverName = live.serverName;
    const found = live.broadcasts.find((b) => b.broadcasterId === broadcasterId);
    info = found ?? info;
    return found !== undefined;
  }

  /** 정보를 읽고 시청을 시작한다(처음 들어올 때, 다시 시도할 때). */
  async function begin() {
    status = "connecting";
    message = NO_MESSAGE;
    errorTip = null;
    errorAppUpdate = false;
    errorCodeText = null;
    passwordError = null;
    await loadInfo();
    // loadInfo 안에서 status가 바뀔 수 있다(TypeScript는 위의 대입만 보고 좁힌다).
    if ((status as WatchStatus) !== "error") await start();
  }

  /** 끝났거나 끊긴 상태에서 같은 방송자가 다시 방송하면 다시 접속한다. */
  async function resumeIfLive() {
    if (!shouldResume(status)) return;
    if (await loadInfo()) await start();
  }

  function stop() {
    if (statsTimer) clearTimeout(statsTimer);
    statsTimer = null;
    if (peer) {
      peer.ontrack = null;
      peer.onconnectionstatechange = null;
      peer.close();
      peer = null;
    }
    if (session !== null) {
      api.stopWatch(key, session).catch(() => {});
      session = null;
    }
    prevStats = null;
    freeze = FREEZE_INITIAL;
    stats = null;
    statsSnapshot = null;
    statsTracker.reset();
    streamIds = [];
    statsStartedAt = null;
    streamSig = STREAM_SIG_INITIAL;
    // 시청 버퍼도 새 시청마다 처음 값에서 다시 시작한다(시청 사이에 기억하지 않는다, D-072).
    buffer = newBuffer();
    bufferMs = buffer.ms;
    lastFrame = null;
    prevAudio = null;
    audioRed = false;
    logger.reset();
  }

  /**
   * 처음 값의 시청 버퍼를 새로 만든다. 개발 빌드는 만들 때마다 스위치를 다시 읽고(localStorage "dongsi.buffer"가 "off"면
   * B = 0으로 고정, D-072 전 동작. 전·후 비교용), CDP로 들여다볼 수 있게 `window.__dongsiBuffer`에 둔다(ms, quietMs, events).
   * 배포 빌드에는 둘 다 없다.
   */
  function newBuffer(): PlayoutBuffer {
    let off = false;
    if (isDev) {
      try {
        off = localStorage.getItem("dongsi.buffer") === "off";
      } catch {}
    }
    const b = new PlayoutBuffer(off ? { baseMs: 0, maxMs: 0 } : {});
    if (isDev) (window as unknown as { __dongsiBuffer?: PlayoutBuffer }).__dongsiBuffer = b;
    return b;
  }

  /**
   * 시청을 시작한다. 비밀번호가 필요하면 영상 자리에 비밀번호 폼을 보인다.
   * 폼에서 보낸 경우(password가 있을 때)에는 폼에 머문 채 단추만 바쁨 표시를 하고,
   * 실패하면 비밀번호 오류면 폼으로, 그 밖의 오류면 오류 화면으로 간다.
   */
  async function start(password: string | null = null, remember = false) {
    const submitted = password !== null;
    stop();
    // 내 방송은 이 PC에서 재생하지 않는다(D-065: 소리가 루프백으로 다시 방송에 들어가 에코가 쌓인다).
    // 백엔드도 `ownBroadcast`로 거부하지만, 방송 정보로 알 수 있으면 연결을 만들기 전에 멈춘다.
    if (info?.mine) {
      passwordBusy = false;
      status = "own";
      return;
    }
    if (submitted) {
      passwordBusy = true;
    } else {
      status = "connecting";
      message = NO_MESSAGE;
      errorTip = null;
      errorAppUpdate = false;
      errorCodeText = null;
      passwordError = null;
    }
    const pc = new RTCPeerConnection({ bundlePolicy: "max-bundle", rtcpMuxPolicy: "require" });
    peer = pc;
    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addTransceiver("audio", { direction: "recvonly" });
    const fallback = new MediaStream();
    pc.ontrack = (event) => {
      initialFloor(event.receiver);
      streamIds = [...streamIds, `${event.track.kind}:${event.streams.map((s) => s.id).join(",") || "-"}`];
      const stream = event.streams[0] ?? fallback;
      if (!event.streams[0]) fallback.addTrack(event.track);
      if (video && video.srcObject !== stream) {
        video.srcObject = stream;
        play();
      }
    };
    pc.onconnectionstatechange = () => {
      if (peer !== pc) return;
      // 끊김 진단용: 연결 상태가 바뀔 때마다 한 줄
      api.watchLog(`watch-event connection state=${pc.connectionState}`).catch(() => {});
      const next = statusFromConnectionState(pc.connectionState);
      if (!next) return;
      status = next.status;
      if (next.status === "error") {
        message = next.message;
        // 끝난 시청은 서버에도 끝났다고 알린다(백엔드가 시청 중으로 보지 않게, update.rs).
        stop();
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      // 서버는 ICE-lite라 이쪽 후보가 없어도 연결된다. 후보 수집을 기다리지 않고 바로 보낸다.
      const answer = await api.watchBroadcast(
        key,
        broadcasterId,
        password,
        remember,
        pc.localDescription?.sdp ?? offer.sdp ?? "",
      );
      if (peer !== pc) {
        api.stopWatch(key, answer.session).catch(() => {});
        return;
      }
      session = answer.session;
      if (submitted) {
        // 비밀번호가 받아들여졌다: 폼에서 "연결하는 중"으로 넘어간다.
        passwordBusy = false;
        passwordError = null;
        status = "connecting";
      }
      await pc.setRemoteDescription({ type: "answer", sdp: answer.answer });
      audioRed = detectAudioRed(pc, answer.answer);
      scheduleStats(pc);
    } catch (e) {
      if (peer !== pc) return;
      pc.close();
      peer = null;
      const failure = classifyStartError(e, submitted);
      status = failure.status;
      message = failure.message;
      errorTip = failure.tip ?? null;
      errorAppUpdate = failure.appUpdate === true;
      errorCodeText = errorCode(e);
      passwordError = failure.passwordError;
      passwordBusy = false;
    }
  }

  /** 오디오 RED(D-087)를 협상했는가: 오디오 수신기의 `getParameters().codecs`로 보고, 못 읽거나 없으면 answer SDP로 본다. */
  function detectAudioRed(pc: RTCPeerConnection, answerSdp: string): boolean {
    try {
      const receiver = pc.getTransceivers().find((t) => t.receiver.track?.kind === "audio")?.receiver;
      const codecs = receiver?.getParameters().codecs;
      if (codecs !== undefined && codecs.length > 0) return audioRedFromCodecs(codecs);
    } catch {}
    return audioRedFromSdp(answerSdp);
  }

  /** 수신기에 최소 재생 지연(jitterBufferTarget)을 건다. 속성이 없는 브라우저에서는 조용히 무시한다. */
  function setTarget(receiver: RTCRtpReceiver, ms: number) {
    try {
      (receiver as RTCRtpReceiver & { jitterBufferTarget?: number | null }).jitterBufferTarget = ms;
    } catch {}
  }

  /**
   * 트랙이 생길 때 첫 바닥(시청 버퍼 B)을 건다.
   * playoutDelayHint는 걸지 않는다. Chrome에서 jitterBufferTarget과 같은 내부 값을 쓰는 것으로 알려져 있어(미검증)
   * 0을 걸면 B를 덮을 수 있다.
   */
  function initialFloor(receiver: RTCRtpReceiver) {
    const kind = receiver.track?.kind;
    if (kind === "video" || kind === "audio") setTarget(receiver, buffer.ms);
  }

  /** 두 수신기에 지금 바닥(시청 버퍼 B)을 다시 건다. */
  function applyFloors(pc: RTCPeerConnection) {
    for (const receiver of pc.getReceivers()) {
      const kind = receiver.track?.kind;
      if (kind === "video" || kind === "audio") setTarget(receiver, buffer.ms);
    }
  }

  /** B가 바뀌었으면(`next`가 null이 아니면) 두 수신기에 다시 건다. */
  function bufferChanged(pc: RTCPeerConnection, next: number | null) {
    if (next === null) return;
    bufferMs = next;
    applyFloors(pc);
  }

  /** 통계 한 번: 오디오 끊김을 보고(손실로 생긴 은닉은 빼고 늦어서 생긴 몫만), 조용했으면 버퍼를 내린다. */
  function runBuffer(pc: RTCPeerConnection, s: WatchStats, now: number) {
    const prev = prevAudio;
    const cur = {
      concealed: s.audioConcealedSamples,
      packets: s.audioPackets,
      lost: s.audioPacketsLost ?? 0,
    };
    prevAudio = cur;
    if (prev) {
      const gap = audioStall({
        concealedSamples: cur.concealed - prev.concealed,
        packetsReceived: cur.packets - prev.packets,
        packetsLost: cur.lost - prev.lost,
      });
      if (gap?.lateMs != null) bufferChanged(pc, buffer.stall(now, gap.lateMs, "audio"));
    }
    bufferChanged(pc, buffer.tick(now));
  }

  /**
   * 화면에 나온 프레임마다(rVFC): 비디오가 늦게 받아서 늦게 나왔는지 본다(playoutBuffer.ts `videoStallMs`).
   * WebView2가 rtpTimestamp를 주지 않으면 비디오로는 재지 않는다(오디오 끊김만 본다).
   */
  function onVideoFrame(now: number, meta: VideoFrameCallbackMetadata) {
    const pc = peer;
    if (!pc || meta.rtpTimestamp === undefined || document.hidden) {
      lastFrame = null;
      return;
    }
    const mark = {
      displayMs: meta.expectedDisplayTime,
      rtp: meta.rtpTimestamp,
      receiveMs: meta.receiveTime ?? null,
      width: meta.width,
      height: meta.height,
    };
    const prev = lastFrame;
    lastFrame = mark;
    if (!prev || prev.width !== mark.width || prev.height !== mark.height) return;
    const late = videoStallMs(prev, mark);
    if (late !== null) bufferChanged(pc, buffer.stall(now, late, "video"));
  }

  /** 창이 숨겨졌다 돌아오면 프레임 간격을 새로 잰다. */
  function onVisibility() {
    lastFrame = null;
    if (!document.hidden) buffer.hold(performance.now(), STREAM_CHANGE_HOLD_MS);
  }

  /**
   * 받는 스트림이 바뀌었으면(방송 중 화질 변경으로 해상도가 바뀜, 디코더를 새로 만들어 framesDecoded가 줄어듦)
   * 시청 버퍼가 그동안의 공백을 끊김으로 보지 않게 하고 rVFC 기준을 지운다(`checkStreamChange`).
   */
  function runStreamChange(s: WatchStats, now: number) {
    const r = checkStreamChange(streamSig, s);
    streamSig = r.state;
    if (r.changed) {
      buffer.hold(now, STREAM_CHANGE_HOLD_MS);
      lastFrame = null;
    }
  }

  /** 통계를 읽는 고리: 처음 15초는 500ms, 그 뒤 1초 간격(`statsIntervalMs`). */
  function scheduleStats(pc: RTCPeerConnection) {
    if (peer !== pc) return;
    const now = performance.now();
    statsStartedAt ??= now;
    statsTimer = setTimeout(async () => {
      try {
        await updateStats();
      } catch {}
      scheduleStats(pc);
    }, statsIntervalMs(now - statsStartedAt));
  }

  /** 영상 요소의 음소거를 지금 상태(`effectiveMuted`)에 맞춘다. `video.muted`를 거는 곳은 여기뿐이다. */
  function applyMuted() {
    if (video) video.muted = effectiveMuted({ muted, needsUnmute });
  }

  async function play() {
    if (!video) return;
    try {
      applyMuted();
      await video.play();
      needsUnmute = false;
    } catch {
      // 자동 재생 정책: 소리를 끄고 재생한 뒤 사용자가 켜게 한다.
      needsUnmute = true;
      applyMuted();
      try {
        await video.play();
      } catch {}
    }
  }

  /** 음량 단추·M 키·"소리 켜기": 소리가 막혀 있어도 한 번에 켠다. */
  function onToggleMute() {
    const next = toggleMute({ muted, needsUnmute });
    muted = next.muted;
    needsUnmute = next.needsUnmute;
    if (next.unmute && video) {
      // 사용자 입력 안에서 바로 풀고(`$effect`를 기다리지 않는다) 재생을 다시 시도한다.
      applyMuted();
      video.play().catch(() => {});
    }
  }

  async function updateStats() {
    const pc = peer;
    if (!pc) return;
    const report = await pc.getStats();
    if (peer !== pc) return;
    const now = performance.now();
    const { stats: next, current } = collectStats(report, prevStats);
    prevStats = current;
    stats = next;
    runStreamChange(next, now);
    runBuffer(pc, next, now);
    if (isDev && now - lastDevLog >= 1900) {
      lastDevLog = now;
      api.watchLog(devLogLine(next, document.hidden, buffer.ms, audioRed)).catch(() => {});
    }

    const frozen = checkFrozen(freeze, {
      framesDecoded: next.framesDecoded,
      videoKbps: next.videoKbps,
      connected: status === "connected",
      now,
    });
    freeze = frozen.state;
    const keyframeRequested = frozen.requestKeyframe && session !== null;
    if (keyframeRequested) {
      api.requestKeyframe(key, session!).catch(() => {});
    }

    statsSnapshot = statsTracker.push({
      now,
      stats: next,
      bufferMs: buffer.ms,
      targetFps: info?.fps ?? null,
      audioRed,
      keyframeRequested,
    });

    for (const line of logger.update({
      now,
      stats: next,
      bufferMs: buffer.ms,
      hidden: document.hidden,
      keyframeRequested,
      audioRed,
    })) {
      api.watchLog(line).catch(() => {});
    }
  }

  /** AI 진단용 통계 텍스트. 제보에는 이름(방송자·서버)을 넣지 않는다(`withNames`). */
  function statsText(withNames: boolean): string | null {
    if (!stats || !statsSnapshot) return null;
    return formatStatsForAi({
      stats,
      snapshot: statsSnapshot,
      bufferMs: buffer.ms,
      audioRed,
      streamIds,
      broadcasterName: withNames ? (info?.broadcasterName ?? null) : null,
      serverName: withNames ? serverName || null : null,
      targetWidth: info?.width ?? null,
      targetHeight: info?.height ?? null,
      targetFps: info?.fps ?? null,
    });
  }

  /** 오류 화면의 "문제 알리기" 상황 */
  function errorReport(): ReportContext {
    return { situation: "watchError", errorCode: errorCodeText, errorMessage: joinSentence(message), tip: errorTip };
  }

  /** 통계 패널의 "문제 알리기": 지금 시청 통계를 상황 줄로 넘긴다. */
  function reportWatching() {
    const text = statsText(false);
    openReport({ situation: "watching", lines: text ? contextLines(text) : [] });
  }

  async function copyStats() {
    const text = statsText(true);
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
      toast(t("watch.statsCopied"));
    } catch {
      toast(t("watch.statsCopyFailed"), "error");
    }
  }

  function submitPassword(password: string, remember: boolean) {
    void start(password, remember);
  }

  /** 새 창으로 옮긴다. 이 화면은 이전 화면으로 돌아간다. */
  async function popOut() {
    try {
      await api.openWatchWindow(key, broadcasterId, info?.broadcasterName ?? "");
      stop();
      location.hash = backHref.slice(1);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  function closeWindow() {
    void getCurrentWindow().close();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else root?.requestFullscreen().catch(() => {});
  }

  /** ESC: 전체 화면·팝업·입력란·통계 패널이 먼저 쓰고, 그 밖에는 위쪽 막대의 "나가기"·"창 닫기"를 누른다. */
  function onEscape(event: KeyboardEvent) {
    const target = event.target;
    const action = escapeAction(event, {
      fullscreen: document.fullscreenElement !== null,
      popupOpen: document.querySelector(ESCAPE_POPUP_SELECTOR) !== null,
      focus:
        target instanceof HTMLElement
          ? {
              tagName: target.tagName,
              inputType: target instanceof HTMLInputElement ? target.type : null,
              contentEditable: target.isContentEditable,
            }
          : null,
      statsOpen: showStats && status === "connected",
    });
    if (action === "none") return;
    event.preventDefault();
    // 브라우저가 먼저 풀고 있으면 이 호출은 실패할 수 있다.
    if (action === "exitFullscreen") document.exitFullscreen().catch(() => {});
    else if (action === "closeStats") showStats = false;
    else topBar?.leave();
  }

  function onKey(event: KeyboardEvent) {
    // 키보드로 막대를 다루면 막대 안 포커스를 키보드 포커스로 보고 숨기지 않는다. 단축키(M·F)는 세지 않는다.
    if (isOverlayKey(event)) {
      keyboardInput = true;
      if (inOverlay(event.target)) idle.hold("focus", true);
    }
    if (event.key === "Escape") {
      onEscape(event);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      isTypingTarget(target.tagName, target instanceof HTMLInputElement ? target.type : null)
    ) {
      return;
    }
    if (event.key === "f" || event.key === "F") toggleFullscreen();
    if ((event.key === "m" || event.key === "M") && !event.repeat) onToggleMute();
  }

  /** 위쪽 막대·조작 막대(.w-overlay) 안의 요소인가 */
  function inOverlay(target: EventTarget | null): boolean {
    return target instanceof Element && target.closest(".w-overlay") !== null;
  }

  function onPointerMove(event: PointerEvent) {
    idle.pointerMoved(event.clientX, event.clientY);
  }

  /** 마우스가 막대 위에 있는가(pointerover는 요소 경계를 넘을 때마다 온다. 숨긴 막대는 pointer-events가 없어 오지 않는다). */
  function onPointerOver(event: PointerEvent) {
    idle.hold("pointer", inOverlay(event.target));
  }

  function onPointerLeave() {
    idle.hold("pointer", false);
  }

  /** 누르면 마우스 입력으로 돌아간다: 키보드 포커스 이유를 풀고 다시 잰다(마우스로 누른 단추에 포커스가 남아도 숨긴다). */
  function onPointerDown() {
    keyboardInput = false;
    idle.hold("focus", false);
    idle.activity();
  }

  function onFocusIn(event: FocusEvent) {
    idle.hold("focus", keyboardInput && inOverlay(event.target));
  }

  function onFocusOut(event: FocusEvent) {
    if (!inOverlay(event.relatedTarget)) idle.hold("focus", false);
  }

  /** 영상을 더블 클릭하면 전체 화면(막대·단추 위는 제외) */
  function onDblClick(event: MouseEvent) {
    if (status !== "connected") return;
    if (event.target instanceof Element && event.target.closest("button, a, input, label, .w-panel")) return;
    toggleFullscreen();
  }

  // 화면 프레임 콜백(rVFC) 고리: 시청 버퍼의 비디오 끊김 감지. video 요소는 시청을 다시 시작해도 그대로라 요소마다 한 번 건다.
  $effect(() => {
    const v = video;
    if (!v || typeof v.requestVideoFrameCallback !== "function") return;
    let id = 0;
    const onFrame = (now: number, meta: VideoFrameCallbackMetadata) => {
      id = v.requestVideoFrameCallback(onFrame);
      onVideoFrame(now, meta);
    };
    id = v.requestVideoFrameCallback(onFrame);
    return () => v.cancelVideoFrameCallback(id);
  });

  $effect(() => {
    idle.setEnabled(status === "connected");
  });

  $effect(() => {
    if (video) {
      video.volume = volume;
      applyMuted();
    }
  });

  onMount(async () => {
    const handlers = await Promise.all([
      listen<BroadcastEndedEvent>("broadcast-ended", (e) => {
        if (e.payload.key === key && e.payload.broadcasterId === broadcasterId) {
          stop();
          passwordBusy = false;
          status = "ended";
        }
      }),
      listen<ServerClosedEvent>("server-closed", (e) => {
        if (e.payload.key === key && status !== "ended") {
          stop();
          passwordBusy = false;
          status = "error";
          message = errorParts(e.payload.reason);
          errorTip = null;
          errorAppUpdate = false;
          errorCodeText = "serverClosed";
        }
      }),
      listen<KeyEvent>("server-changed", (e) => {
        if (e.payload.key !== key) return;
        if (shouldResume(status)) void resumeIfLive();
        else void loadInfo();
      }),
      // 이미 열린 시청 창을 다시 열려고 하면 백엔드가 보낸다.
      listen("watch-reopen", () => void resumeIfLive()),
    ]);
    if (destroyed) {
      for (const u of handlers) u();
      return;
    }
    unlisten.push(...handlers);
    await begin();
  });

  onDestroy(() => {
    destroyed = true;
    idle.dispose();
    stop();
    for (const u of unlisten) u();
  });
</script>

<svelte:window onkeydown={onKey} />
<svelte:document onvisibilitychange={onVisibility} />

<div
  class="root"
  class:idle={overlayHidden}
  bind:this={root}
  ondblclick={onDblClick}
  onpointermove={onPointerMove}
  onpointerover={onPointerOver}
  onpointerleave={onPointerLeave}
  onpointerdown={onPointerDown}
  onfocusin={onFocusIn}
  onfocusout={onFocusOut}
  role="presentation"
>
  <video bind:this={video} class:shown={status === "connected"} autoplay playsinline aria-label={t("watch.video")}></video>

  <!-- 방송 중인 창이 최소화돼 영상이 마지막 장면에서 멈춘 동안 겹친다(방송자가 알린 값, 꺼지면 바로 지운다). -->
  {#if showCapturePaused(status, info)}
    <div class="capture-paused">
      <p role="status">{t("watch.capturePaused")}</p>
    </div>
  {/if}

  {#if status !== "connected"}
    <StageBackdrop {hue} dim={status === "ended" || status === "error" || status === "own"}>
      {#if status === "password"}
        <PasswordForm
          {name}
          {broadcasterId}
          subtitle={passwordSubtitle(name, info)}
          error={passwordError}
          busy={passwordBusy}
          onsubmit={submitPassword}
        />
      {:else}
        <StatusScreen
          kind={status}
          {name}
          {message}
          tip={errorTip}
          appUpdate={errorAppUpdate}
          {popout}
          {backHref}
          report={errorReport}
          onretry={begin}
          onclose={closeWindow}
        />
      {/if}
    </StageBackdrop>
  {/if}

  <WatchTopBar
    bind:this={topBar}
    {popout}
    {backHref}
    {name}
    live={showLive(status, info !== null)}
    {serverName}
    viewers={info && showInfoBar(status, true) ? info.viewers : null}
    hidden={overlayHidden}
    onclose={closeWindow}
  />

  {#if showStats && status === "connected"}
    <WatchStatsPanel
      health={statsSnapshot?.health ?? null}
      {compactRows}
      sections={detailSections}
      detailed={statsDetailed}
      loading={!stats}
      ontogglemode={() => (statsDetailed = !statsDetailed)}
      oncopy={copyStats}
      onreport={reportWatching}
      onclose={() => (showStats = false)}
    />
  {/if}

  {#if status === "connected"}
    <WatchControls
      bind:volume
      mute={muteState}
      {showStats}
      {popout}
      hidden={overlayHidden}
      ontogglemute={onToggleMute}
      ontogglestats={() => (showStats = !showStats)}
      onpopout={popOut}
      onfullscreen={toggleFullscreen}
      onvolumedrag={(dragging) => idle.hold("drag", dragging)}
    />
  {/if}
</div>

<style>
  /*
   * 영상 둘레 바탕은 순수한 검정이 아니라 앱 바탕색(--bg)으로 둔다. WebView2에서 영상과 순수한 검은 바탕만으로 창이 채워지면
   * 검은 띠 위의 오버레이가 화면에 나오지 않는다(페이지 안에서는 보이고 눌린다, MicrosoftEdge/WebView2Feedback#5574).
   */
  .root {
    position: relative;
    flex: 1;
    min-height: 100vh;
    background: var(--bg);
    overflow: hidden;
  }

  /* 막대를 숨기면 영상 위 커서도 감춘다(D-077) */
  .root.idle {
    cursor: none;
  }

  video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: var(--bg);
    visibility: hidden;
  }

  video.shown {
    visibility: visible;
  }

  /* 멈춘 영상을 살짝 어둡게 하고 가운데에 문구를 둔다. 누르기·더블클릭은 그대로 아래(영상)로 간다. */
  .capture-paused {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    background: rgba(0, 0, 0, 0.45);
    pointer-events: none;
  }

  .capture-paused p {
    max-width: 100%;
    padding: 10px 16px;
    border-radius: var(--r-btn);
    background: rgba(16, 17, 20, 0.82);
    box-shadow: inset 0 0 0 1px var(--line);
    font-size: 14px;
    color: var(--text);
    text-align: center;
    text-wrap: pretty;
  }
</style>
