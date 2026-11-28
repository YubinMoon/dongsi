import { listen } from "@tauri-apps/api/event";
import { api } from "$lib/api";
import { errorMessage } from "$lib/errors";
import { toast } from "$lib/toast.svelte";
import type { UpdateActivity, UpdateStatus } from "$lib/types";

/**
 * 새 버전 상태와 업데이트 흐름. 위쪽 바의 업데이트 단추(shell/UpdateButton.svelte)와 버전 불일치 화면의 단추
 * (components/UpdateAction.svelte)가 같이 쓰고, 대화 상자는 레이아웃의 shell/UpdateDialogs.svelte 하나가 그린다.
 * 확인·설치는 백엔드(update.rs)가 한다.
 */
export const appUpdate = $state({
  status: { phase: "idle" } as UpdateStatus,
  /** "다시 시작하면 끊깁니다" 확인 대화 상자 */
  confirmOpen: false,
  /** 확인 대화 상자가 묻는 것: 다시 시작하면 끊기는 일 */
  activity: "watch" as UpdateActivity,
  /** 실패 대화 상자 */
  failureOpen: false,
});

let init: Promise<void> | null = null;

/** 처음 한 번: `update-status` 이벤트를 듣고 지금 상태를 읽는다. 다 읽으면 끝나는 약속을 돌려준다. */
export function initUpdateState(): Promise<void> {
  return (init ??= readUpdateState());
}

async function readUpdateState(): Promise<void> {
  try {
    await listen<UpdateStatus>("update-status", (e) => (appUpdate.status = e.payload));
    appUpdate.status = await api.updateStatus();
  } catch (e) {
    // Tauri 밖(브라우저에서 화면만 볼 때)에서는 이벤트를 들을 수 없다.
    console.warn("업데이트 상태를 읽지 못했습니다", e);
  }
}

/** 업데이트 단추를 눌렀다: 실패면 이유를 보이고, 새 버전을 모르면 릴리스 페이지를 열고, 그 밖에는 설치를 진행한다. */
export function pressUpdate(): void {
  const { phase } = appUpdate.status;
  if (phase === "failed") appUpdate.failureOpen = true;
  else if (phase === "idle") void openUpdatePage();
  else void installUpdate(null);
}

/** 설치한다. 백엔드가 확인받아야 할 일(방송·시청)을 돌려주면 확인 대화 상자를 연다. */
export async function installUpdate(acknowledged: UpdateActivity | null): Promise<void> {
  appUpdate.confirmOpen = false;
  appUpdate.failureOpen = false;
  try {
    const needs = await api.installUpdate(acknowledged);
    if (needs) {
      appUpdate.activity = needs;
      appUpdate.confirmOpen = true;
    }
  } catch (e) {
    toast(errorMessage(e), "error");
  }
}

export async function openUpdatePage(): Promise<void> {
  appUpdate.failureOpen = false;
  try {
    await api.openReleasePage();
  } catch (e) {
    toast(errorMessage(e), "error");
  }
}

/**
 * 새 버전을 아직 모를 때 한 번 더 확인해 달라고 한다(서버가 앱보다 새 버전이면 새 릴리스가 있을 것이다).
 * 실패해도 알리지 않는다(릴리스 페이지를 여는 단추가 남는다).
 */
export async function recheckUpdate(): Promise<void> {
  // 상태를 읽기 전에 부르면 확인 결과 이벤트가 뒤늦은 읽기 응답에 덮일 수 있다.
  await initUpdateState();
  if (appUpdate.status.phase !== "idle") return;
  try {
    await api.checkUpdate();
  } catch (e) {
    console.warn("새 버전을 확인하지 못했습니다", e);
  }
}
