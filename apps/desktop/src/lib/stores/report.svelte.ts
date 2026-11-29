import type { ReportContext } from "$lib/types";

/** 문제 제보 대화 상자(ReportDialog.svelte, 레이아웃에 하나). 여러 화면의 "문제 알리기"가 연다. */
export const reportDialog = $state<{ open: boolean; context: ReportContext | null; seq: number }>({
  open: false,
  context: null,
  seq: 0,
});

/** 대화 상자를 연다. 열 때마다 진단 내용을 새로 만든다. */
export function openReport(context: ReportContext) {
  reportDialog.context = context;
  reportDialog.seq += 1;
  reportDialog.open = true;
}
