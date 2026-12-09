// 데스크톱에서 화면을 빠르게 볼 때만 쓰는 실행 파일(`npm run tauri dev`). 배포물은 안드로이드 APK다.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    dongsi_mobile_lib::run()
}
