<script lang="ts">
  import type { Snippet } from "svelte";
  import { DISPLAY_NAME_ERRORS, shownDisplayNameError } from "$lib/displayName";
  import Tip from "./Tip.svelte";

  // 사용자 이름 입력란(이름 입력 화면·설정). 치는 동안에는 오류를 보이기만 하고 값을 자르거나 바꾸지 않는다
  // (한글 IME 조합이 깨지지 않게 maxlength도 두지 않는다). 막는 것은 부모의 확인·저장 단추다.
  let {
    value = $bindable(),
    submitted = false,
    failure = null,
    label,
    hint,
    large = false,
    action,
  }: {
    value: string;
    /** 확인·저장을 누른 적이 있다(짧은 이름 오류도 보인다). */
    submitted?: boolean;
    /** 저장하다가 난 오류 */
    failure?: string | null;
    label: string;
    hint: string;
    large?: boolean;
    /** 입력란 오른쪽에 둘 단추 */
    action?: Snippet;
  } = $props();

  const uid = $props.id();
  const kind = $derived(shownDisplayNameError(value, submitted));
  const error = $derived(kind ? DISPLAY_NAME_ERRORS[kind] : null);
</script>

<div class="field">
  <label class="label" for="{uid}-name">{label}</label>
  <div class="row">
    <input
      id="{uid}-name"
      class:lg={large}
      bind:value
      autocomplete="off"
      spellcheck="false"
      aria-invalid={error !== null}
      aria-describedby="{uid}-hint"
    />
    {@render action?.()}
  </div>
  <p class="hint" id="{uid}-hint">{hint}</p>
  {#if error}
    <p class="error" role="alert">{error.message}</p>
    <Tip>{error.tip}</Tip>
  {:else if failure}
    <p class="error" role="alert">{failure}</p>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  .row {
    display: flex;
    gap: 8px;
  }

  .row input {
    flex: 1;
    min-width: 0;
  }

  input[aria-invalid="true"] {
    border-color: var(--red-text);
  }

  .hint {
    font-size: 13px;
  }

  .error {
    font-size: 13px;
    color: var(--red-text);
  }
</style>
