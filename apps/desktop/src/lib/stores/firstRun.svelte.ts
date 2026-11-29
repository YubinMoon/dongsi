import { api } from "$lib/api";
import { errorMessage } from "$lib/errors";
import { toast } from "$lib/toast.svelte";

/**
 * 홈의 처음 실행 안내(서버 없음 카드, FirstRunBox). 끝났는지는 백엔드가 state.json에 기억하고,
 * 화면은 시작할 때 한 번 읽은 뒤 여기서 따라간다. 한 번 끝나면 되돌아가지 않는다.
 */
export const firstRunStore = $state({
  /** `null`이면 아직 읽지 못했다(안내를 보이지 않는다). */
  done: null as boolean | null,
});

/** 백엔드에서 읽은 값을 반영한다. 화면에서 이미 끝난 것은 늦게 온 `false`로 되살리지 않는다. */
export function applyFirstRun(done: boolean) {
  firstRunStore.done = firstRunStore.done === true || done;
}

/** 서버가 저장됐다. 백엔드는 저장할 때 스스로 끝내므로 화면만 맞춘다. */
export function endFirstRun() {
  firstRunStore.done = true;
}

/** 사용자가 안내를 닫았다. 저장하지 못하면 안내를 그대로 두고 알린다. */
export async function dismissFirstRun(): Promise<void> {
  try {
    await api.dismissFirstRun();
    endFirstRun();
  } catch (e) {
    toast(errorMessage(e), "error");
  }
}
