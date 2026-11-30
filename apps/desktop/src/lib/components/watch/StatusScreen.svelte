<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import { splitMessage } from "$lib/errors";
  import type { ReportContext } from "$lib/types";
  import { endedDescription } from "$lib/watch";
  import Icon from "../Icon.svelte";
  import ReportButton from "../ReportButton.svelte";
  import Spinner from "../Spinner.svelte";
  import Tip from "../Tip.svelte";
  import UpdateAction from "../UpdateAction.svelte";

  let {
    kind,
    name,
    message = "",
    tip = null,
    appUpdate = false,
    popout = false,
    backHref,
    report,
    onretry,
    onclose,
  }: {
    kind: "connecting" | "ended" | "error" | "own";
    /** 방송자 이름(끝남 화면의 설명에 쓴다) */
    name: string;
    /** 오류 문장. 첫 문장은 제목, 나머지는 설명으로 나눈다. */
    message?: string;
    /** 오류 아래에 붙이는 조언(`Tip`). */
    tip?: string | null;
    /** 앱을 업데이트해야 풀리는 오류: 업데이트 단추를 둔다. */
    appUpdate?: boolean;
    popout?: boolean;
    backHref: string;
    /** 오류 화면의 "문제 알리기"가 넘길 상황. 없으면 단추를 두지 않는다. */
    report?: () => ReportContext;
    onretry: () => void;
    onclose: () => void;
  } = $props();

  const parts = $derived(splitMessage(message));
</script>

{#if kind === "connecting"}
  <div class="inner" role="status">
    <Spinner size={36} />
    <p class="title">{t("watch.connecting")}</p>
  </div>
{:else if kind === "ended"}
  <div class="inner">
    <span class="icon" aria-hidden="true"><Icon name="square" size={22} /></span>
    <p class="title">{t("watch.ended")}</p>
    <p class="desc">{endedDescription(name)}</p>
    <div class="actions">
      {#if popout}
        <button type="button" class="btn primary" onclick={onclose}>{t("watch.closeWindow")}</button>
      {:else}
        <a class="btn primary" href={backHref}>{t("watch.backToList")}</a>
      {/if}
    </div>
  </div>
{:else if kind === "own"}
  <!-- 내 방송(D-065): 이 PC에서 재생하면 에코가 쌓이므로 시청하지 않는다. 다시 시도는 두지 않는다. -->
  <div class="inner" role="status">
    <span class="icon" aria-hidden="true"><Icon name="broadcast" size={22} /></span>
    <p class="title">{t("watch.ownTitle")}</p>
    <p class="desc">{t("watch.ownDetail")}</p>
    <div class="actions">
      {#if popout}
        <button type="button" class="btn primary" onclick={onclose}>{t("watch.closeWindow")}</button>
      {:else}
        <a class="btn primary" href="#/broadcast">{t("watch.toBroadcast")}</a>
      {/if}
    </div>
  </div>
{:else}
  <div class="inner" role="alert">
    <span class="icon danger" aria-hidden="true"><Icon name="alert" size={22} /></span>
    <p class="title">{parts.title}</p>
    {#if parts.detail}<p class="desc">{parts.detail}</p>{/if}
    {#if tip}<Tip>{tip}</Tip>{/if}
    <div class="actions">
      {#if appUpdate}<UpdateAction />{/if}
      <button type="button" class="btn" class:primary={!appUpdate} onclick={onretry}>
        <Icon name="refresh" size={15} />{t("watch.retry")}
      </button>
    </div>
    {#if report}<ReportButton context={report} small ghost />{/if}
  </div>
{/if}

<style>
  .inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    max-width: 440px;
    text-align: center;
  }

  .icon {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
  }

  .icon.danger {
    background: rgba(229, 56, 59, 0.16);
    color: var(--red-text);
  }

  .title {
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.01em;
    text-wrap: pretty;
  }

  .desc {
    margin-top: -6px;
    font-size: 13px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .actions {
    display: flex;
    gap: 8px;
    margin-top: 4px;
  }
</style>
