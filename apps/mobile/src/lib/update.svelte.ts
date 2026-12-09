/*
 * 자체 업데이트 상태와 흐름(디자인 30~35, canvas 메모 "업데이트 흐름"). 판단은 update.ts, 화면은
 * components/UpdateSheet.svelte(30~35 시트)와 routes/settings(28의 버전 줄).
 *
 * - 앱을 켤 때 확인하고, 홈에 돌아왔을 때 마지막 확인 뒤 RECHECK_MS가 지났으면 다시 확인한다.
 * - 새 버전이 있고 "나중에"로 건너뛴 버전(state.json의 skippedUpdate)보다 새 버전이면 홈에서 30 팝업을 띄운다.
 *   팝업 바깥을 누르거나 흐름 중간에 닫으면 이번 실행에서만 다시 띄우지 않는다.
 * - [업데이트](30, 28): 설치 허용이 안 돼 있으면 32 → 설정 화면 → 돌아오면 바로 31. 허용돼 있으면 바로 31.
 *   31 내려받기·서명 확인이 끝나면 바로 시스템 설치 창(33)을 띄운다. 설치되면 앱 프로세스가 끝난다.
 * - 실패: 서명이 맞지 않으면 35, 시스템이 설치를 거절하면 같은 모양의 설치 실패, 그 밖은 34.
 * - 설정(28)의 [업데이트 확인]은 건너뛴 버전도 보이고, 그 [업데이트]는 팝업 없이 바로 위 흐름으로 간다.
 */

import * as plugin from "tauri-plugin-dongsi-update-api";
import type { UpdateInfo } from "tauri-plugin-dongsi-update-api";
import { api } from "./api";
import { app } from "./app.svelte";
import { checkDue, shouldPrompt, stepAfterError, type UpdateStep } from "./update";

export const update = $state({
  /** 마지막 확인에서 찾은 새 버전. 없으면 null. */
  info: null as UpdateInfo | null,
  /** 오류 없이 확인을 마친 적이 있다. */
  checked: false,
  checking: false,
  /** 마지막 확인이 실패했다(설정 28의 문구). */
  failed: false,
  /** 설정(28)에서 직접 확인했다: 건너뛴 버전도 보인다. */
  revealSkipped: false,
  /** 보이는 시트(30 팝업은 따로, promptInfo). */
  step: null as UpdateStep | null,
  /** 31 진행률(바이트). total은 서버가 알려 준 크기. */
  downloaded: 0,
  total: null as number | null,
  /** 이번 실행에서 닫은 버전(팝업을 다시 띄우지 않는다). */
  dismissed: null as string | null,
  /** 마지막으로 확인한 시각(ms, 실패 포함). */
  lastChecked: 0,
});

let checking: Promise<void> | null = null;
let starting = false;
/** 32에서 허용하고 돌아온 뒤 할 일: 보통은 내려받기, 내려받은 뒤 설치에서 거절됐으면 설치. */
let afterAllow: "download" | "install" = "download";

/** 새 버전을 확인한다. manual(설정의 [업데이트 확인])이면 건너뛴 버전도 보인다. 이미 확인 중이면 그것을 기다린다. */
export function checkForUpdate(opts: { manual?: boolean } = {}): Promise<void> {
  const reveal = () => {
    if (opts.manual && !update.failed) update.revealSkipped = true;
  };
  if (checking) return checking.then(reveal);
  update.checking = true;
  update.failed = false;
  checking = (async () => {
    try {
      update.info = await plugin.check();
      update.checked = true;
    } catch (err) {
      update.failed = true;
      console.warn("새 버전을 확인하지 못했습니다", err);
    } finally {
      update.lastChecked = Date.now();
      update.checking = false;
      checking = null;
    }
  })();
  return checking.then(reveal);
}

/** 앱을 켤 때·홈에 돌아왔을 때: 확인한 적이 없거나 오래됐으면 확인한다. */
export function checkIfDue(now = Date.now()): void {
  if (update.checking || update.step !== null) return;
  if (checkDue(update.lastChecked, now)) void checkForUpdate();
}

/** 홈에서 30 팝업으로 알릴 새 버전. 없으면 null. */
export function promptInfo(): UpdateInfo | null {
  const info = update.info;
  if (!info || update.step !== null || update.dismissed === info.version) return null;
  return shouldPrompt(info.version, app.info?.skippedUpdate) ? info : null;
}

/** 설정(28)에 보일 새 버전: 건너뛰지 않은 버전, 또는 설정에서 직접 확인한 뒤의 건너뛴 버전. */
export function settingsInfo(): UpdateInfo | null {
  const info = update.info;
  if (!info) return null;
  return update.revealSkipped || shouldPrompt(info.version, app.info?.skippedUpdate) ? info : null;
}

function dismiss(): void {
  if (update.info) update.dismissed = update.info.version;
}

function fail(err: unknown): void {
  const code = plugin.isUpdateError(err) ? err.code : null;
  if (code !== "cancelled" && code !== "aborted") console.warn("업데이트하지 못했습니다", err);
  const next = stepAfterError(code);
  if (next === "allow") afterAllow = "install";
  if (next === null) dismiss();
  update.step = next;
}

async function runInstall(): Promise<void> {
  update.step = "installing";
  try {
    // 설치되면 앱 프로세스가 끝나므로 보통 돌아오지 않는다.
    await plugin.install();
    update.step = null;
  } catch (err) {
    fail(err);
  }
}

async function runDownload(): Promise<void> {
  update.step = "downloading";
  update.downloaded = 0;
  update.total = null;
  try {
    await plugin.download((p) => {
      update.downloaded = p.downloaded;
      update.total = p.total;
    });
  } catch (err) {
    fail(err);
    return;
  }
  await runInstall();
}

/** [업데이트](30 팝업, 28 설정): 설치 허용을 확인하고 32 안내 또는 31 내려받기로 간다. */
export async function beginUpdate(): Promise<void> {
  if (starting || update.step === "downloading" || update.step === "installing") return;
  starting = true;
  try {
    let allowed = true;
    try {
      allowed = await plugin.canInstall();
    } catch (err) {
      // 알 수 없으면 내려받고, 설치할 때 거절되면(notAllowed) 그때 32로 간다.
      console.warn("설치 허용 여부를 알 수 없습니다", err);
    }
    if (!allowed) {
      afterAllow = "download";
      update.step = "allow";
      return;
    }
  } finally {
    starting = false;
  }
  await runDownload();
}

/** 32 [설정 열기]: 설정에서 허용하고 돌아오면 바로 이어 간다. 허용하지 않고 돌아오면 32에 머문다. */
export async function openInstallSettings(): Promise<void> {
  let allowed = false;
  try {
    allowed = await plugin.openInstallSettings();
  } catch (err) {
    console.warn("설치 허용 설정을 열지 못했습니다", err);
  }
  if (!allowed || update.step !== "allow") return;
  if (afterAllow === "install") await runInstall();
  else await runDownload();
}

/** 34·35 [다시 시도]·[다시 내려받기]. */
export function retryUpdate(): Promise<void> {
  return runDownload();
}

/** 31 [취소]: 내려받기를 멈춘다(download가 cancelled로 끝나 시트가 닫힌다). */
export async function cancelDownload(): Promise<void> {
  try {
    await plugin.cancelDownload();
  } catch (err) {
    console.warn("내려받기를 멈추지 못했습니다", err);
  }
}

/** 32 [취소], 34·35 [닫기]: 시트를 닫고 이번 실행에서는 팝업을 다시 띄우지 않는다. */
export function closeUpdate(): void {
  dismiss();
  update.step = null;
}

/** 30 팝업 바깥(배경)을 눌렀다: 이번 실행에서만 다시 띄우지 않는다. */
export function dismissPrompt(): void {
  dismiss();
}

/** 30 [나중에]: 이 버전을 건너뛴다. 저장하지 못해도 이번 실행에서는 다시 묻지 않는다. */
export async function skipVersion(): Promise<void> {
  const version = update.info?.version;
  if (!version) return;
  dismiss();
  update.revealSkipped = false;
  if (app.info) app.info = { ...app.info, skippedUpdate: version };
  try {
    await api.skipUpdate(version);
  } catch (err) {
    console.warn("건너뛴 버전을 저장하지 못했습니다", err);
  }
}

/** 34·35 [릴리스 페이지 열기]. */
export async function openReleasePage(): Promise<void> {
  try {
    await plugin.openReleasePage();
  } catch (err) {
    console.warn("릴리스 페이지를 열지 못했습니다", err);
  }
}
