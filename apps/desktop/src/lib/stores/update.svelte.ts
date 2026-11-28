import { listen } from "@tauri-apps/api/event";
import { api } from "$lib/api";
import type { UpdateStatus } from "$lib/types";

/** 새 버전 상태. 위쪽 바의 업데이트 단추가 읽는다. 확인은 백엔드(update.rs)가 한다. */
export const appUpdate = $state({ status: { phase: "idle" } as UpdateStatus });

let inited = false;

/** 처음 한 번: `update-status` 이벤트를 듣고 지금 상태를 읽는다. */
export async function initUpdateState(): Promise<void> {
  if (inited) return;
  inited = true;
  try {
    await listen<UpdateStatus>("update-status", (e) => (appUpdate.status = e.payload));
    appUpdate.status = await api.updateStatus();
  } catch (e) {
    // Tauri 밖(브라우저에서 화면만 볼 때)에서는 이벤트를 들을 수 없다.
    console.warn("업데이트 상태를 읽지 못했습니다", e);
  }
}
