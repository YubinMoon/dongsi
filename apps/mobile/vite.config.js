import { defineConfig } from "vitest/config";
import { sveltekit } from "@sveltejs/kit/vite";
// @ts-expect-error type error without @types/node package
import process from "node:process";
import { bundleReport } from "./vite-bundle-report.js";

// `tauri android dev`가 실기기·에뮬레이터에서 개발 서버에 붙을 때 주는 주소.
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  // bundleReport: DONGSI_BUNDLE_REPORT가 있을 때만 번들에 든 npm 패키지 목록을 남긴다(제3자 고지 생성용).
  plugins: [sveltekit(), bundleReport(process.env.DONGSI_BUNDLE_REPORT)],

  // 순수 로직 단위 시험(vitest). 화면 부품은 시험하지 않는다.
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },

  clearScreen: false,
  server: {
    // 데스크톱 앱(1420)과 겹치지 않게 1430을 쓴다(src-tauri/tauri.conf.json의 devUrl과 같게).
    port: 1430,
    strictPort: true,
    // 설정 > 오픈소스 고지 화면이 저장소 루트의 THIRD_PARTY_NOTICES.md를 ?raw로 읽는다(앱 폴더 밖).
    fs: { allow: ["../.."] },
    host: host || "127.0.0.1",
    hmr: host ? { protocol: "ws", host, port: 1431 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
}));
