<script lang="ts">
  let { size = 28, border = 3, label }: { size?: number; border?: number; label?: string } = $props();
</script>

<!-- 원형 회전(시안의 연결 중·버퍼링). label이 있으면 화면 읽기용 상태가 된다. -->
<span
  class="spinner"
  style:width="{size}px"
  style:height="{size}px"
  style:border-width="{border}px"
  role={label ? "status" : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : "true"}
></span>

<style>
  .spinner {
    display: block;
    flex: none;
    border-radius: 50%;
    border-style: solid;
    border-color: var(--line-input);
    border-top-color: #ffffff;
    animation: spin 0.9s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation-duration: 2.4s;
    }
  }
</style>
