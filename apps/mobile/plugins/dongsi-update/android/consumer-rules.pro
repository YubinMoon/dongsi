# Tauri가 리플렉션으로 명령(@Command)과 인자(@InvokeArg)를 찾는다. 앱의 proguard-tauri.pro가 이 주석들을 지키지만
# 플러그인 클래스도 명시해 둔다.
-keep class com.dongsi.update.** { *; }
