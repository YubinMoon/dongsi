/** 화면 아래에 잠깐 뜨는 알림 한 줄(복사했습니다 등). Toast.svelte가 그린다. */

export const toastState = $state({ text: null as string | null, seq: 0 });

let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(text: string, ms = 2200): void {
  toastState.text = text;
  toastState.seq += 1;
  clearTimeout(timer);
  timer = setTimeout(() => (toastState.text = null), ms);
}
