<script lang="ts">
  let { width = 30 }: { width?: number } = $props();
</script>

<!-- dongsi 로고('화면 눈', src-tauri/icons/icon.svg). 시안의 단색 모양이다. -->
<svg aria-hidden="true" {width} height={(width * 23) / 30} viewBox="40 116 944 734" style="flex: none"
  ><path
    d="M296 325 L249 212 M512 276 L512 152 M728 325 L775 212"
    style="stroke: #8357fc; stroke-width: 72; stroke-linecap: round; fill: none"
  ></path><path
    d="M60 560 C 230 160, 794 160, 964 560 C 794 920, 230 920, 60 560 Z"
    style="fill: #7b45f0; stroke: #7b45f0; stroke-width: 40; stroke-linejoin: round"
  ></path><rect x="262" y="380" width="500" height="340" rx="92" style="fill: #b8f23a"></rect><circle
    cx="512"
    cy="550"
    r="106"
    style="fill: #3f1590"
  ></circle><circle cx="468" cy="504" r="36" style="fill: #ffffff"></circle></svg
>
