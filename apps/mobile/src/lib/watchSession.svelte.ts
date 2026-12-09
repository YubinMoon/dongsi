/*
 * 시청 한 번의 흐름(시청 화면 routes/watch/[key]/[id]가 만든다). 판단은 watch.ts의 순수 함수에 맡기고 여기서는
 * RTCPeerConnection·백엔드 명령·이벤트를 잇는다.
 *
 * - 시작: 서버의 방송 정보를 읽고 offer → `watch_broadcast` → answer. 서버는 ICE-lite라 후보 수집을 기다리지 않는다.
 * - 비밀번호(12), 방송 끝남(14, 같은 방송자가 다시 방송하면 자동으로 다시 연결), 미디어 연결 실패(17), 그 밖의 오류(17 모양).
 * - 끊김: 시그널링이 끊기거나(`server-closed`, 이 시청의 연결 번호일 때만) ICE가 실패하면(또는 `disconnected`가
 *   ICE_DISCONNECT_GRACE_MS 이어지면) 새 시그널링 연결(`reconnect_server`)과 새 PeerConnection으로 다시 붙는다.
 *   그동안 화면은 마지막 장면 위 스피너(21·22)이고, 1분 안에 붙지 못하면 연결 끊김(15)이다.
 */

import { api } from "./api";
import { applyLive, connect, entry, onBroadcastEnded, onServerChanged, onServerClosed } from "./app.svelte";
import { errorMessage } from "./errors";
import type { BroadcastView, CmdError, ServerLive } from "./types";
import {
  classifyStartError,
  FLOW_INITIAL,
  healthOf,
  ICE_DISCONNECT_GRACE_MS,
  LossWindow,
  MEDIA_CONNECT_TIMEOUT_MS,
  observeFlow,
  reconnectStep,
  showSpinner,
  type FlowState,
} from "./watch";
import { collectStats, viewerLatencyMs, type WatchStats } from "./watchStats";

export type WatchPhase = "connecting" | "password" | "playing" | "ended" | "lost" | "mediaFailed" | "error";

type Attempt = "ok" | "retry" | "media" | "stop";

/** 방송이 끝난 동안 다시 시작했는지 서버 목록을 확인하는 간격 */
const ENDED_POLL_MS = 10_000;
const STATS_MS = 1000;
/** 꺾은선에 쓰는 최근 비트레이트 개수 */
const RATE_HISTORY = 9;

export class WatchSession {
  phase = $state<WatchPhase>("connecting");
  info = $state<BroadcastView | null>(null);
  serverName = $state("");
  passwordReason = $state<"required" | "wrong" | "changed">("required");
  passwordBusy = $state(false);
  /** 오류 화면(17 모양)의 설명. 미디어 연결 실패는 null(화면이 고정 문구를 쓴다) */
  errorText = $state<string | null>(null);
  /** 오류 화면의 원래 오류(버전 불일치 Tip을 고른다) */
  error = $state.raw<unknown>(null);
  reconnecting = $state(false);
  iceDisconnected = $state(false);
  frozen = $state(false);
  audioStalled = $state(false);
  /** 지금 영상 요소에 그림이 있는가(첫 프레임 전에는 검은 화면 위 스피너) */
  hasFrame = $state(false);
  stream = $state.raw<MediaStream | null>(null);
  stats = $state.raw<WatchStats | null>(null);
  latencyMs = $state<number | null>(null);
  loss = $state<{ pct: number; lost: number } | null>(null);
  rates = $state.raw<number[]>([]);
  lastFreezeAt = $state<number | null>(null);
  statsAt = $state(0);

  readonly spinner = $derived(
    this.phase === "playing" &&
      (!this.hasFrame ||
        showSpinner({
          reconnecting: this.reconnecting,
          iceDisconnected: this.iceDisconnected,
          frozen: this.frozen,
          audioStalled: this.audioStalled,
          capturePaused: this.info?.capturePaused === true,
        })),
  );
  readonly paused = $derived(this.phase === "playing" && this.info?.capturePaused === true && !this.reconnecting);
  readonly health = $derived(
    healthOf({ now: this.statsAt, lastFreezeAt: this.lastFreezeAt, spinner: this.spinner && this.hasFrame, loss: this.loss }),
  );

  private pc: RTCPeerConnection | null = null;
  private session: number | null = null;
  /** 이 시청이 쓰는 시그널링 연결 번호(`server-closed`를 가린다) */
  private conn: number | null = null;
  /** 사용자가 이번 시청에서 입력한 비밀번호(다시 연결할 때 다시 쓴다) */
  private password: string | null = null;
  /** 흐름이 바뀔 때마다(시작·다시 시도·끝남·닫기) 늘린다. 이전 흐름의 비동기 결과를 버린다 */
  private gen = 0;
  private flow: FlowState = FLOW_INITIAL;
  private prevStats: Map<string, RTCStats> | null = null;
  private lossWindow = new LossWindow();
  private statsTimer: ReturnType<typeof setTimeout> | null = null;
  private iceTimer: ReturnType<typeof setTimeout> | null = null;
  private endedTimer: ReturnType<typeof setInterval> | null = null;
  private wake: (() => void) | null = null;
  /**
   * 다시 연결하는 동안 열어 두는 이전 PeerConnection. 닫으면 트랙이 끝나 영상 요소의 마지막 장면이
   * 검게 지워지므로, 새 연결이 붙거나 시청 흐름이 끝날 때 닫는다(서버 쪽 시청 세션은 먼저 멈춘다).
   */
  private held: RTCPeerConnection | null = null;
  private unsubs: (() => void)[] = [];
  private closed = false;

  constructor(
    readonly key: string,
    readonly broadcasterId: string,
  ) {
    // 홈이 받아 둔 목록으로 이름·화질을 먼저 보인다.
    const live = entry(key).live;
    if (live) {
      this.serverName = live.serverName;
      this.info = live.broadcasts.find((b) => b.broadcasterId === broadcasterId) ?? null;
    }
    this.unsubs.push(
      onBroadcastEnded((e) => {
        if (e.key === this.key && e.broadcasterId === this.broadcasterId) this.toEnded();
      }),
      onServerClosed((e) => {
        if (e.key !== this.key || e.conn !== this.conn) return;
        if (this.phase === "playing") void this.recover();
      }),
      onServerChanged((key) => {
        if (key === this.key) void this.onListChanged();
      }),
    );
    const online = () => this.wake?.();
    window.addEventListener("online", online);
    this.unsubs.push(() => window.removeEventListener("online", online));
  }

  /** 처음 들어올 때와 "다시 시도". */
  start(): void {
    const gen = ++this.gen;
    this.teardown();
    this.stopEndedPoll();
    this.reconnecting = false;
    this.errorText = null;
    this.error = null;
    this.hasFrame = false;
    this.phase = "connecting";
    void this.run(gen, { fresh: false, remember: false }).then((r) => {
      if (gen !== this.gen) return;
      if (r === "retry") void this.recover();
      else if (r === "media") this.phase = "mediaFailed";
    });
  }

  /** 비밀번호 화면(12)에서 보낸다. 틀리면 화면에 머문 채 오류 줄을 보인다. */
  async submitPassword(password: string, remember: boolean): Promise<void> {
    if (this.passwordBusy) return;
    const gen = ++this.gen;
    this.passwordBusy = true;
    this.password = password;
    const r = await this.run(gen, { fresh: false, remember });
    if (gen !== this.gen) return;
    this.passwordBusy = false;
    if (r === "retry") void this.recover();
    else if (r === "media") this.phase = "mediaFailed";
  }

  /** 시청 화면이 영상 요소에 그림이 나왔다고 알린다. */
  markFrame(): void {
    this.hasFrame = true;
  }

  close(): void {
    this.closed = true;
    this.gen++;
    this.teardown();
    this.stopEndedPoll();
    this.wake?.();
    for (const u of this.unsubs) u();
    this.unsubs = [];
  }

  /** 진단 통계 복사에 쓰는 지금 값 */
  snapshot() {
    return {
      info: this.info,
      serverName: this.serverName,
      stats: this.stats,
      latencyMs: this.latencyMs,
      loss: this.loss,
      health: this.health.key,
    };
  }

  // ---------- 연결 ----------

  /** 한 번 붙어 본다. 성공하면 "playing"으로 두고 통계를 돌린다. */
  private async run(gen: number, opts: { fresh: boolean; remember: boolean }): Promise<Attempt> {
    let live: ServerLive;
    try {
      live = opts.fresh ? await api.reconnectServer(this.key) : await this.currentLive();
      if (opts.fresh) applyLive(live);
    } catch (err) {
      return gen === this.gen ? this.startFailed(err) : "stop";
    }
    if (gen !== this.gen) return "stop";
    this.serverName = live.serverName;
    const found = live.broadcasts.find((b) => b.broadcasterId === this.broadcasterId);
    if (!found) {
      this.toEnded();
      return "stop";
    }
    this.info = found;

    this.closePeer();
    const pc = new RTCPeerConnection({ bundlePolicy: "max-bundle", rtcpMuxPolicy: "require" });
    this.pc = pc;
    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addTransceiver("audio", { direction: "recvonly" });
    const fallback = new MediaStream();
    const incoming: { stream: MediaStream | null } = { stream: null };
    pc.ontrack = (event) => {
      if (this.pc !== pc) return;
      const stream = event.streams[0] ?? fallback;
      if (!event.streams[0]) fallback.addTrack(event.track);
      incoming.stream = stream;
      // 다시 연결하는 중에는 새 연결이 붙을 때까지 마지막 장면을 둔다.
      if (!this.held && this.stream !== stream) this.stream = stream;
    };
    const connected = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), MEDIA_CONNECT_TIMEOUT_MS);
      pc.onconnectionstatechange = () => {
        const s = pc.connectionState;
        if (s === "connected" || s === "failed" || s === "closed") {
          clearTimeout(timer);
          resolve(s === "connected");
        }
      };
    });

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const answer = await api.watchBroadcast({
        key: this.key,
        broadcasterId: this.broadcasterId,
        password: this.password,
        remember: opts.remember,
        offer: pc.localDescription?.sdp ?? offer.sdp ?? "",
      });
      if (this.pc !== pc || gen !== this.gen) {
        api.stopWatch(this.key, answer.session).catch(() => {});
        return "stop";
      }
      this.session = answer.session;
      this.conn = answer.conn;
      await pc.setRemoteDescription({ type: "answer", sdp: answer.answer });
    } catch (err) {
      if (this.pc !== pc || gen !== this.gen) return "stop";
      this.closePeer();
      return this.startFailed(err);
    }
    if (this.phase === "password") this.phase = "connecting";

    const ok = await connected;
    if (this.pc !== pc || gen !== this.gen) return "stop";
    if (!ok) {
      this.closePeer();
      return "media";
    }
    pc.onconnectionstatechange = () => this.onPeerState(pc);
    if (incoming.stream && this.stream !== incoming.stream) this.stream = incoming.stream;
    this.releaseHeld();
    this.phase = "playing";
    this.scheduleStats(pc);
    return "ok";
  }

  /** 홈이 이미 연 연결이면 그 목록을, 아니면 접속해서 받은 목록을 쓴다. */
  private async currentLive(): Promise<ServerLive> {
    await connect(this.key, { quiet: true });
    const e = entry(this.key);
    if (e.status === "connected" && e.live) return e.live;
    const fallback: CmdError = { message: "server not found", code: "serverNotFound" };
    throw e.error ?? fallback;
  }

  /** 시작 오류를 화면 상태로 바꾼다. 다시 연결해 볼 오류면 "retry". */
  private startFailed(err: unknown): Attempt {
    const f = classifyStartError(err);
    switch (f.kind) {
      case "password":
        this.closePeer();
        this.releaseHeld();
        this.passwordReason = f.reason;
        this.passwordBusy = false;
        this.reconnecting = false;
        if (f.reason !== "required") this.password = null;
        this.phase = "password";
        return "stop";
      case "ended":
        this.toEnded();
        return "stop";
      case "retry":
        return "retry";
      case "fatal":
        this.closePeer();
        this.releaseHeld();
        this.reconnecting = false;
        this.errorText = errorMessage(err);
        this.error = err;
        this.phase = "error";
        return "stop";
    }
  }

  /** 끊긴 시청을 다시 붙인다. 1분 안에 못 붙으면 연결 끊김(15). */
  private async recover(): Promise<void> {
    if (this.reconnecting || this.closed) return;
    const gen = ++this.gen;
    this.reconnecting = true;
    this.teardown(true);
    const startedAt = Date.now();
    let failures = 0;
    while (gen === this.gen) {
      const r = await this.run(gen, { fresh: true, remember: false });
      if (gen !== this.gen) return;
      if (r === "ok" || r === "stop") break;
      failures += 1;
      const step = reconnectStep({ startedAt, now: Date.now(), failures });
      if (step.action === "lost") {
        this.teardown();
        this.phase = "lost";
        break;
      }
      await this.sleep(step.delayMs);
    }
    if (gen !== this.gen) return;
    this.reconnecting = false;
    // 다시 연결하는 동안 건너뛴 목록 변경(시청자 수 등)을 한 번 받아 온다.
    if (this.phase === "playing") void this.onListChanged();
  }

  /** 기다리다 망이 돌아오면(`online`) 바로 깬다. */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        if (this.wake === done) this.wake = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      this.wake = done;
    });
  }

  private onPeerState(pc: RTCPeerConnection): void {
    if (this.pc !== pc) return;
    switch (pc.connectionState) {
      case "connected":
        this.iceDisconnected = false;
        this.clearIceTimer();
        break;
      case "disconnected":
        this.iceDisconnected = true;
        if (this.iceTimer === null) {
          this.iceTimer = setTimeout(() => {
            this.iceTimer = null;
            if (this.pc === pc && pc.connectionState !== "connected") void this.recover();
          }, ICE_DISCONNECT_GRACE_MS);
        }
        break;
      case "failed":
        void this.recover();
        break;
    }
  }

  // ---------- 방송 끝남 ----------

  private toEnded(): void {
    if (this.closed) return;
    this.gen++;
    this.teardown();
    this.reconnecting = false;
    this.passwordBusy = false;
    this.phase = "ended";
    this.startEndedPoll();
  }

  private startEndedPoll(): void {
    this.stopEndedPoll();
    this.endedTimer = setInterval(() => void this.onListChanged(), ENDED_POLL_MS);
  }

  private stopEndedPoll(): void {
    if (this.endedTimer !== null) clearInterval(this.endedTimer);
    this.endedTimer = null;
  }

  /** 서버의 방송 목록이 바뀌었다: 정보(캡처 멈춤·시청자 수)를 고치고, 끝난 방송이 다시 시작했으면 다시 연결한다. */
  private async onListChanged(): Promise<void> {
    // 다시 연결하는 동안은 그 흐름이 목록을 새로 받는다.
    if (this.closed || this.reconnecting) return;
    await connect(this.key, { quiet: true });
    const live = entry(this.key).live;
    if (!live || this.closed || this.reconnecting) return;
    const found = live.broadcasts.find((b) => b.broadcasterId === this.broadcasterId);
    if (found) this.info = found;
    if (found && this.phase === "ended") this.start();
  }

  // ---------- 통계 ----------

  private scheduleStats(pc: RTCPeerConnection): void {
    this.statsTimer = setTimeout(async () => {
      if (this.pc !== pc) return;
      try {
        await this.readStats(pc);
      } catch {
        // 다음 번에 다시
      }
      if (this.pc === pc) this.scheduleStats(pc);
    }, STATS_MS);
  }

  private async readStats(pc: RTCPeerConnection): Promise<void> {
    const report = await pc.getStats();
    if (this.pc !== pc) return;
    const now = performance.now();
    const { stats, current } = collectStats(report, this.prevStats);
    this.prevStats = current;
    this.stats = stats;
    const flow = observeFlow(this.flow, {
      framesDecoded: stats.framesDecoded,
      videoKbps: stats.videoKbps,
      audioPackets: stats.audioPacketsReceived,
      hasAudio: this.info?.hasAudio === true,
      now,
    });
    this.flow = flow.state;
    this.frozen = flow.frozen;
    this.audioStalled = flow.audioStalled;
    this.lastFreezeAt = flow.state.lastFreezeAt;
    if (flow.requestKeyframe && this.session !== null) api.requestKeyframe(this.key, this.session).catch(() => {});
    this.lossWindow.push(now, stats.videoPacketsLost, stats.videoPacketsReceived);
    this.loss = this.lossWindow.value();
    this.latencyMs = viewerLatencyMs(stats);
    if (stats.videoKbps !== null) this.rates = [...this.rates, stats.videoKbps].slice(-RATE_HISTORY);
    this.statsAt = now;
  }

  // ---------- 정리 ----------

  private clearIceTimer(): void {
    if (this.iceTimer !== null) clearTimeout(this.iceTimer);
    this.iceTimer = null;
  }

  /** 지금 PeerConnection을 닫는다. `hold`면 닫지 않고 `held`로 넘겨 마지막 장면을 지킨다. */
  private closePeer(hold = false): void {
    if (this.statsTimer !== null) clearTimeout(this.statsTimer);
    this.statsTimer = null;
    this.clearIceTimer();
    const pc = this.pc;
    this.pc = null;
    if (pc) {
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      if (hold && this.stream) {
        this.releaseHeld();
        this.held = pc;
      } else {
        pc.close();
      }
    }
    if (this.session !== null) {
      api.stopWatch(this.key, this.session).catch(() => {});
      this.session = null;
    }
  }

  private releaseHeld(): void {
    this.held?.close();
    this.held = null;
  }

  /**
   * PeerConnection과 흐름 감시를 지운다. 영상 요소의 stream은 남기고, `hold`(다시 연결)면
   * 이전 연결도 열어 두어 마지막 장면이 보이게 한다.
   */
  private teardown(hold = false): void {
    this.closePeer(hold);
    if (!hold) this.releaseHeld();
    this.flow = FLOW_INITIAL;
    this.prevStats = null;
    this.lossWindow.reset();
    this.loss = null;
    this.frozen = false;
    this.audioStalled = false;
    this.iceDisconnected = false;
  }
}
