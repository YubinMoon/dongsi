<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import { openReport } from "$lib/stores/report.svelte";
  import type { ReportContext } from "$lib/types";
  import Icon from "./Icon.svelte";

  // "문제 알리기" 단추. 누를 때의 상황(오류·Tip 등)을 넘겨 제보 대화 상자(ReportDialog)를 연다.
  let {
    context,
    small = false,
    ghost = false,
  }: {
    /** 누른 순간의 상황 */
    context: () => ReportContext;
    small?: boolean;
    ghost?: boolean;
  } = $props();
</script>

<button type="button" class="btn" class:sm={small} class:ghost onclick={() => openReport(context())}>
  <Icon name="flag" size={small ? 14 : 15} />{t("report.button")}
</button>
