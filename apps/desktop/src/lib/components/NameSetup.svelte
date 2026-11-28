<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { api } from "$lib/api";
  import { displayNameError, initialDisplayName } from "$lib/displayName";
  import { errorMessage } from "$lib/errors";
  import type { Settings } from "$lib/types";
  import AppLogo from "./AppLogo.svelte";
  import DisplayNameField from "./DisplayNameField.svelte";

  // 처음 실행할 때의 이름 입력 화면. 레이아웃이 다른 화면 대신 그리며, 올바른 이름을 저장해야 넘어간다(닫기 없음).
  let { settings, ondone }: { settings: Settings; ondone: () => void } = $props();

  // 처음 채우는 값만 읽는다(그 뒤는 사용자가 친 값).
  let name = $state(untrack(() => initialDisplayName(settings)));
  let submitted = $state(false);
  let failure = $state<string | null>(null);
  let saving = $state(false);
  let form: HTMLFormElement | undefined = $state();

  onMount(() => form?.querySelector("input")?.focus());

  async function save(event: SubmitEvent) {
    event.preventDefault();
    submitted = true;
    failure = null;
    if (saving || displayNameError(name) !== null) return;
    saving = true;
    try {
      await api.setDisplayName(name);
      ondone();
    } catch (e) {
      failure = errorMessage(e);
    } finally {
      saving = false;
    }
  }
</script>

<main class="setup" data-name-setup>
  <form bind:this={form} onsubmit={save}>
    <div class="brand"><AppLogo size={34} />dongsi</div>
    <h1 class="page-title">사용자 이름 정하기</h1>
    <p class="lead">방송 목록과 시청자 목록에서 다른 사람에게 보이는 이름입니다. 나중에 설정에서 바꿀 수 있습니다.</p>
    <DisplayNameField
      bind:value={name}
      {submitted}
      {failure}
      label="사용자 이름"
      hint="2~9자, 한글·영어·숫자·공백·하이픈(-)·언더바(_)"
      large
    />
    <button type="submit" class="btn primary lg" disabled={saving}>확인</button>
  </form>
</main>

<style>
  .setup {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }

  form {
    width: min(380px, 100%);
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin: 0;
    padding: 28px;
    border-radius: var(--r-panel);
    background: var(--s1);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 19px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .lead {
    margin: 0;
    font-size: 14px;
    color: var(--text-2);
    text-wrap: pretty;
  }
</style>
