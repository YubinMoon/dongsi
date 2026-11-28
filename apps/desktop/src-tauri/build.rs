fn main() {
    // exe에 넣는 아이콘(resource)은 빌드 스크립트가 만든다. tauri-build는 icons/ 변경을 감시하지 않아서
    // 아이콘을 바꿔도 옛 아이콘이 남았다. 아이콘이 바뀌면 다시 돌게 한다.
    println!("cargo:rerun-if-changed=icons");
    // 업데이트 시험(src/update/tests.rs)의 가짜 앱은 comctl32 v6 함수(TaskDialogIndirect)를 끌어오는데, tauri-build는
    // 앱 실행 파일에만 manifest를 넣는다. manifest가 없는 라이브러리 시험 실행 파일은 시작하지 못하므로
    // (STATUS_ENTRYPOINT_NOT_FOUND) 링커가 실행 파일 옆에 만드는 manifest에 의존성을 적는다. 앱 실행 파일은
    // 안에 든 manifest가 우선한다.
    if std::env::var("CARGO_CFG_TARGET_ENV").is_ok_and(|env| env == "msvc") {
        println!(
            "cargo:rustc-link-arg=/MANIFESTDEPENDENCY:type='win32' name='Microsoft.Windows.Common-Controls' \
             version='6.0.0.0' processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'"
        );
    }
    tauri_build::build()
}
