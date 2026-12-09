fn main() {
    // 아이콘(icons/)이 바뀌면 다시 돈다(apps/desktop/src-tauri/build.rs와 같은 까닭).
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
