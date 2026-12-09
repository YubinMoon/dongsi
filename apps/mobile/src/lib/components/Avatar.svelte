<script lang="ts">
  import { hueFor } from "$lib/hue";
  import { initial } from "$lib/nickname";

  // 이름 첫 글자 동그라미. 색조는 seed(방송자 ID 등)로 정한다.
  let { name, seed, size = 44 }: { name: string; seed: string; size?: number } = $props();
  const h = $derived(hueFor(seed));
</script>

<span
  class="avatar"
  aria-hidden="true"
  style:width="{size}px"
  style:height="{size}px"
  style:font-size="{Math.round(size * 0.4)}px"
  style:background="oklch(0.72 0.11 {h})"
  style:color="oklch(0.22 0.04 {h})">{initial(name)}</span
>

<style>
  .avatar {
    flex: none;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-weight: 700;
    line-height: 1;
  }
</style>
