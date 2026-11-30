<script lang="ts">
  import { language, setLanguage, t, type Language } from "$lib/i18n/index.svelte";

  // 화면 언어 KO/EN 스위치(이름 입력 화면·설정). 켜면(aria-checked) 영어이고, 누르는 즉시 화면이 바뀌고 저장된다.
  // 글자(KO·EN)를 누르면 그 언어, 막대를 누르거나 Space·Enter면 반대 언어, ←·→는 그쪽 언어.
  const english = $derived(language() === "en");

  function pick(lang: Language) {
    void setLanguage(lang);
  }

  function onclick(event: MouseEvent) {
    const side = (event.target as Element | null)?.closest<HTMLElement>("[data-lang]")?.dataset.lang;
    pick(side === "ko" || side === "en" ? side : english ? "ko" : "en");
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      pick(event.key === "ArrowLeft" ? "ko" : "en");
    }
  }
</script>

<button
  type="button"
  class="lang-switch"
  role="switch"
  aria-checked={english}
  aria-label={t("language.switchLabel")}
  {onclick}
  {onkeydown}
>
  <span class="code" class:on={!english} data-lang="ko" aria-hidden="true">KO</span>
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
  <span class="code" class:on={english} data-lang="en" aria-hidden="true">EN</span>
</button>

<style>
  .lang-switch {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 28px;
    padding: 0 8px;
    border-radius: var(--r-btn);
    color: var(--text-3);
    font-size: 11.5px;
    font-weight: 650;
    letter-spacing: 0.04em;
    line-height: 1;
    user-select: none;
    transition: background-color 0.12s;
  }

  .lang-switch:hover {
    background: var(--fill);
  }

  .lang-switch:focus-visible {
    outline-offset: 1px;
  }

  .code {
    transition: color 0.12s;
  }

  .code.on {
    color: var(--text);
  }

  .lang-switch:hover .code:not(.on) {
    color: var(--text-2);
  }

  .track {
    position: relative;
    width: 30px;
    height: 16px;
    border-radius: 999px;
    background: var(--fill-hover);
    box-shadow: inset 0 0 0 1px var(--line-strong);
  }

  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--text);
    transition: transform 0.15s ease;
  }

  [aria-checked="true"] .thumb {
    transform: translateX(14px);
  }

  @media (prefers-reduced-motion: reduce) {
    .thumb {
      transition: none;
    }
  }
</style>
