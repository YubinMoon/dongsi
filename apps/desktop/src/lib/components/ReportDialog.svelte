<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import { untrack } from "svelte";
  import { api, errorMessage } from "$lib/api";
  import { charCount, clipDescription, failureCopy, MAX_DESCRIPTION_CHARS, sizeLabel } from "$lib/report";
  import { reportDialog } from "$lib/stores/report.svelte";
  import { toast } from "$lib/toast.svelte";
  import type { ReportContext, ReportDraft, ReportFailure } from "$lib/types";
  import Dialog from "./Dialog.svelte";
  import Icon from "./Icon.svelte";
  import Spinner from "./Spinner.svelte";
  import Tip from "./Tip.svelte";

  // 문제 제보 대화 상자. 레이아웃에 하나만 둔다(분리 시청 창 포함). 보낼 진단 내용을 그대로 보이고,
  // 사용자가 설명을 붙여 보내거나 파일로 저장한다(report.rs).
  type Phase =
    | { kind: "loading" }
    | { kind: "loadFailed"; message: string }
    | { kind: "ready" }
    | { kind: "sent"; id: string }
    /** reason이 null이면 사용자가 파일로 저장했다. */
    | { kind: "saved"; path: string; reason: ReportFailure | null };

  let phase = $state<Phase>({ kind: "loading" });
  let draft = $state<ReportDraft | null>(null);
  let description = $state("");
  let busy = $state<"send" | "save" | null>(null);
  let actionError = $state<string | null>(null);
  const uid = $props.id();

  const failure = $derived(phase.kind === "saved" && phase.reason ? failureCopy(phase.reason) : null);

  // 열 때마다(openReport가 seq를 올린다) 진단 내용을 새로 만든다.
  $effect(() => {
    const seq = reportDialog.seq;
    const context = reportDialog.context;
    if (!reportDialog.open || !context) return;
    untrack(() => void prepare(seq, context));
  });

  async function prepare(seq: number, context: ReportContext) {
    phase = { kind: "loading" };
    draft = null;
    description = "";
    actionError = null;
    try {
      const made = await api.prepareReport(context);
      if (seq !== reportDialog.seq) return;
      draft = made;
      phase = { kind: "ready" };
    } catch (e) {
      if (seq !== reportDialog.seq) return;
      phase = { kind: "loadFailed", message: errorMessage(e) };
    }
  }

  function retryPrepare() {
    if (reportDialog.context) void prepare(reportDialog.seq, reportDialog.context);
  }

  async function send() {
    if (!draft || busy) return;
    const seq = reportDialog.seq;
    busy = "send";
    actionError = null;
    try {
      const outcome = await api.sendReport(draft.token, clipDescription(description));
      if (seq !== reportDialog.seq) return;
      phase =
        outcome.outcome === "sent"
          ? { kind: "sent", id: outcome.id }
          : { kind: "saved", path: outcome.path, reason: outcome.reason };
    } catch (e) {
      if (seq === reportDialog.seq) actionError = errorMessage(e);
    } finally {
      busy = null;
    }
  }

  async function save() {
    if (!draft || busy) return;
    const seq = reportDialog.seq;
    busy = "save";
    actionError = null;
    try {
      const path = await api.saveReport(draft.token, clipDescription(description));
      if (seq === reportDialog.seq) phase = { kind: "saved", path, reason: null };
    } catch (e) {
      if (seq === reportDialog.seq) actionError = errorMessage(e);
    } finally {
      busy = null;
    }
  }

  /** 보내지 못한 뒤 같은 내용·설명으로 다시 보낸다. */
  function sendAgain() {
    phase = { kind: "ready" };
    void send();
  }

  async function copyId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      toast(t("report.idCopied"));
    } catch {
      toast(t("report.idCopyFailed"), "error");
    }
  }

  function openFolder(path: string) {
    api.openReportFolder(path).catch((e: unknown) => toast(errorMessage(e), "error"));
  }

  function close() {
    reportDialog.open = false;
  }
</script>

<Dialog bind:open={reportDialog.open} title={t("report.title")} width={600}>
  {#if phase.kind === "loading"}
    <div class="loading" role="status">
      <Spinner size={28} />
      <p>{t("report.collecting")}</p>
    </div>
  {:else if phase.kind === "loadFailed"}
    <p class="error" role="alert">{t("report.prepareFailed")}</p>
    <p class="desc">{phase.message}</p>
  {:else if phase.kind === "ready" && draft}
    <label class="label" for="{uid}-desc">{t("report.descLabel")} <span class="opt">{t("common.optional")}</span></label>
    <textarea
      id="{uid}-desc"
      rows="4"
      maxlength={MAX_DESCRIPTION_CHARS}
      placeholder={t("report.descPlaceholder")}
      bind:value={description}
      disabled={busy !== null}
    ></textarea>
    <p class="count num" aria-live="polite">{charCount(description)}/{MAX_DESCRIPTION_CHARS}</p>

    <div class="preview-head">
      <span class="label">{draft.canSend ? t("report.previewSend") : t("report.previewSave")}</span>
      <span class="size num">{sizeLabel(draft.bytes)}</span>
    </div>
    <!-- 길어서 스크롤하는 글: 키보드로도 스크롤하게 초점을 받는다. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre class="preview" tabindex="0" aria-label={t("report.previewLabel")}>{draft.text}</pre>
    <p class="hint">{t("report.masked")}</p>
    {#if !draft.canSend}
      <Tip>{t("report.cannotSendTip")}</Tip>
    {/if}
    {#if actionError}<p class="error" role="alert">{actionError}</p>{/if}
  {:else if phase.kind === "sent"}
    <div class="result" role="status">
      <span class="icon ok" aria-hidden="true"><Icon name="check" size={22} /></span>
      <p class="title">{t("report.sent")}</p>
      <div class="id-row">
        <span class="desc">{t("report.id")}</span>
        <strong class="mono report-id">{phase.id}</strong>
        <button type="button" class="btn sm" onclick={() => phase.kind === "sent" && copyId(phase.id)}>
          <Icon name="copy" size={14} />{t("common.copy")}
        </button>
      </div>
    </div>
    <Tip>{t("report.idTip")}</Tip>
  {:else if phase.kind === "saved"}
    <div class="result" role={failure ? "alert" : "status"}>
      <span class="icon" class:warn={failure !== null} aria-hidden="true">
        <Icon name={failure ? "alert" : "download"} size={22} />
      </span>
      {#if failure}
        <p class="title">{t("report.sendFailed")}</p>
        <p class="desc">{t("report.savedInstead", { message: failure.message })}</p>
      {:else}
        <p class="title">{t("report.saved")}</p>
      {/if}
      <div class="path-row">
        <span class="mono path" title={phase.path}>{phase.path}</span>
        <button type="button" class="btn sm" onclick={() => phase.kind === "saved" && openFolder(phase.path)}>
          <Icon name="external" size={14} />{t("report.openFolder")}
        </button>
      </div>
    </div>
    <Tip>{failure ? failure.tip : t("report.handOverTip")}</Tip>
  {/if}

  {#snippet actions()}
    {#if phase.kind === "ready" && draft}
      <button type="button" class="btn" onclick={close}>{t("common.cancel")}</button>
      <button type="button" class="btn" class:primary={!draft.canSend} onclick={save} disabled={busy !== null}>
        <Icon name="download" size={15} />{busy === "save" ? t("report.saving") : t("report.save")}
      </button>
      {#if draft.canSend}
        <button type="button" class="btn primary" onclick={send} disabled={busy !== null}>
          <Icon name="upload" size={15} />{busy === "send" ? t("report.sending") : t("report.send")}
        </button>
      {/if}
    {:else if phase.kind === "loadFailed"}
      <button type="button" class="btn" onclick={close}>{t("common.close")}</button>
      <button type="button" class="btn primary" onclick={retryPrepare}>
        <Icon name="refresh" size={15} />{t("report.retry")}
      </button>
    {:else if phase.kind === "saved" && failure?.retry}
      <button type="button" class="btn" onclick={close}>{t("common.close")}</button>
      <button type="button" class="btn primary" onclick={sendAgain}>
        <Icon name="refresh" size={15} />{t("report.sendAgain")}
      </button>
    {:else if phase.kind === "loading"}
      <button type="button" class="btn" onclick={close}>{t("common.cancel")}</button>
    {:else}
      <button type="button" class="btn primary" onclick={close}>{t("common.close")}</button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 28px 0;
    color: var(--text-2);
    font-size: 14px;
  }

  .label {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-2);
  }

  .opt {
    font-weight: 400;
    color: var(--text-3);
  }

  textarea {
    resize: vertical;
    min-height: 84px;
  }

  .count {
    margin-top: -4px;
    align-self: flex-end;
    font-size: 12px;
    color: var(--text-3);
  }

  .preview-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-top: 4px;
  }

  .size {
    flex: none;
    font-size: 12px;
    color: var(--text-3);
  }

  .preview {
    margin: 0;
    max-height: 260px;
    overflow: auto;
    padding: 10px 12px;
    border-radius: var(--r-btn);
    background: var(--bg);
    box-shadow: inset 0 0 0 1px var(--line);
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--text-2);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .hint {
    font-size: 12px;
    color: var(--text-3);
  }

  .error {
    font-size: 13px;
    color: var(--red-text);
  }

  .desc {
    font-size: 13px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .result {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 8px 0 4px;
    text-align: center;
  }

  .icon {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--s2);
    color: var(--text);
  }

  .icon.ok {
    background: rgba(76, 195, 138, 0.16);
    color: var(--green-text);
  }

  .icon.warn {
    background: rgba(240, 180, 41, 0.16);
    color: var(--amber-text);
  }

  .title {
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .result .desc {
    margin-top: -6px;
  }

  .id-row,
  .path-row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    max-width: 100%;
  }

  .report-id {
    font-size: 18px;
    letter-spacing: 0.08em;
  }

  .path {
    min-width: 0;
    padding: 6px 10px;
    border-radius: var(--r-btn);
    background: var(--bg);
    box-shadow: inset 0 0 0 1px var(--line);
    font-size: 12px;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
