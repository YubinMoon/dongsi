<script lang="ts">
  import { onMount } from "svelte";
  import { goBack } from "$lib/app.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import Logo from "$lib/components/Logo.svelte";
  import { t } from "$lib/i18n/index.svelte";
  import { mobileNotices, type NoticePart, type NoticeSection } from "$lib/notices";

  // 오픈소스 고지(29): 저장소의 THIRD_PARTY_NOTICES.md에서 이 앱에 들어가는 부분(글꼴·화면 라이브러리·Rust 크레이트)을 보인다.

  let parts = $state<NoticePart[]>([]);
  let box: HTMLElement | undefined = $state();

  onMount(() => {
    void import("../../../../../THIRD_PARTY_NOTICES.md?raw").then((mod) => (parts = mobileNotices(mod.default)));
  });

  function jump(section: NoticeSection) {
    const el = box?.querySelector<HTMLElement>(`[data-section="${section}"]`);
    if (box && el) box.scrollTo({ top: el.offsetTop - 14, behavior: "smooth" });
  }
</script>

<div class="screen">
  <header class="topbar">
    <button type="button" class="icon-btn back" aria-label={t("common.back")} onclick={goBack}><Icon name="arrow-left" size={22} /></button>
    <h1>{t("licenses.title")}</h1>
  </header>
  <main class="body">
    <p class="lead">{t("licenses.lead")}</p>
    <div class="card app">
      <Logo />
      <div class="app-text"><p class="app-name">dongsi</p><p class="app-license">{t("licenses.appLicense")}</p></div>
    </div>
    <div class="card list">
      <button type="button" onclick={() => jump("font")}
        ><span class="txt"><span class="name">Pretendard</span><span class="sub">{t("licenses.font")}</span></span><span class="chev"
          ><Icon name="chevron-right" size={18} /></span
        ></button
      >
      <button type="button" onclick={() => jump("crates")}
        ><span class="txt"><span class="name">{t("licenses.crates")}</span><span class="sub">{t("licenses.cratesLicense")}</span></span><span
          class="chev"><Icon name="chevron-right" size={18} /></span
        ></button
      >
      <button type="button" onclick={() => jump("npm")}
        ><span class="txt"><span class="name">{t("licenses.npm")}</span><span class="sub">{t("licenses.npmLicense")}</span></span><span class="chev"
          ><Icon name="chevron-right" size={18} /></span
        ></button
      >
    </div>
    <section class="card full" aria-label={t("licenses.fullText")} bind:this={box}>
      {#each parts as part, i (i)}
        <p class="mono" data-section={part.section}>{part.text}</p>
      {/each}
    </section>
  </main>
  <div class="bottom-safe"></div>
</div>

<style>
  .back {
    color: var(--text);
  }

  .body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 4px 16px 12px;
  }

  .lead {
    font-size: 14px;
    color: var(--text-2);
    text-wrap: pretty;
  }

  .app {
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
  }

  .app-text {
    min-width: 0;
    flex: 1;
  }

  .app-name {
    font-size: 15px;
    font-weight: 650;
    line-height: 1.35;
  }

  .app-license {
    font-size: 13px;
    color: var(--text-2);
  }

  .list {
    flex: none;
    display: flex;
    flex-direction: column;
  }

  .list button {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 60px;
    padding: 8px 10px 8px 14px;
    text-align: left;
  }

  .list button + button {
    border-top: 1px solid var(--line);
  }

  .txt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .name {
    font-size: 15px;
    font-weight: 550;
    line-height: 1.35;
  }

  .sub {
    font-size: 13px;
    color: var(--text-2);
    line-height: 1.4;
  }

  .chev {
    display: inline-flex;
    color: var(--text-3);
  }

  .full {
    position: relative;
    flex: 1;
    min-height: 120px;
    overflow-y: auto;
    padding: 14px;
  }

  .full p {
    font-size: 12px;
    line-height: 1.7;
    color: var(--text-soft);
    white-space: pre-wrap;
    word-break: break-word;
    user-select: text;
    -webkit-user-select: text;
  }

  .full p + p {
    margin-top: 1.7em;
  }
</style>
