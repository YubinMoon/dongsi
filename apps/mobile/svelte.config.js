// Tauri에는 SSR을 돌릴 Node.js 서버가 없으므로 adapter-static으로 SPA를 만든다(apps/desktop과 같다).
// 경로는 해시(#/watch?...)로 관리한다. 해시 라우터는 index.html 하나만 만들고 SSR을 하지 않으므로
// fallback 페이지나 `ssr = false` 같은 페이지 옵션이 필요 없다(설정하면 빌드 오류).
import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter(),
    router: {
      type: "hash",
    },
    // 업데이트 플러그인(plugins/dongsi-update)의 화면 쪽 바인딩을 TypeScript 원본 그대로 읽는다. npm의 file: 의존으로
    // 두면 Windows에서 node_modules 안에 플러그인 폴더로 가는 정션이 생겨, node_modules를 지울 때 원본까지 지울 수 있다.
    alias: {
      "tauri-plugin-dongsi-update-api": "plugins/dongsi-update/guest-js/index.ts",
    },
  },
};

export default config;
