<script lang="ts">
  import { onMount } from "svelte";
  import { appUpdate, pressUpdate, recheckUpdate } from "$lib/stores/update.svelte";
  import { updateAction } from "$lib/update";
  import Icon from "./Icon.svelte";
  import Spinner from "./Spinner.svelte";

  // 버전 불일치 화면에서 앱을 업데이트해야 할 때 `Tip` 곁에 두는 단추. 위쪽 바 단추와 같은 흐름을 탄다.
  let { small = false }: { small?: boolean } = $props();

  const view = $derived(updateAction(appUpdate.status));

  onMount(() => void recheckUpdate());
</script>

<button
  type="button"
  class="btn"
  class:sm={small}
  class:primary={view.kind !== "failed"}
  class:danger-soft={view.kind === "failed"}
  title={view.title}
  disabled={view.kind === "busy"}
  onclick={pressUpdate}
  data-update-action
>
  {#if view.kind === "busy"}
    <Spinner size={14} />
  {:else if view.icon}
    <Icon name={view.icon} size={15} />
  {/if}
  <span class="num">{view.label}</span>
</button>
