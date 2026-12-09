# AGENTS.md

dongsi는 Rust + Tauri 2로 만드는 Windows 11 화면 공유 앱이다. 한 사람이 화면이나 앱을 송출하고 여럿이 시청한다. 대화는 Discord 음성 채널에서 하므로 **스트림 오디오에 Discord 소리가 섞이지 않게 빼는 것**이 핵심이다(마이크 미포함). 소리를 뺄 때 Discord 연동이나 ToS를 어기는 방식은 쓰지 않는다. Discord에는 공식 Rich Presence(로컬 IPC)로 방송 상태와 "참가" 단추(누르면 시청자 앱이 그 방송을 연다)만 띄운다.

## 구조

| 경로 | 내용 |
|---|---|
| `crates/core` | 공통 순수 로직: 서버 주소, 인증서 지문, 설치·서버 ID, 초대 코드(`dongsi1:` + base64url JSON), 시그널링(`proto.rs`), 로컬 감지 패킷, 화질 설정(`media.rs`, fps 30·60), 스레드 우선순위·타이머(`priority.rs`) |
| `crates/media` | WGC 화면·창 캡처, 테스트 패턴, 미리 보기·썸네일 JPEG, WASAPI 루프백(Discord 제외), Opus, libavcodec(FFmpeg 8) 하드웨어 H.264 인코딩(NVENC → AMF → QSV, `encoder.rs`), GPU 변환(D3D11 Video Processor `convert.rs`), NVENC zero-copy(`ff.rs`), GPU 테스트 패턴(`gpu_pattern.rs`). 단독 시험 예제 `record` |
| `crates/net` | TLS 지문 확인, 시그널링·감지 클라이언트, UPnP, WebRTC 송출(`str0m`, BWE), 목표 비트레이트(`rate.rs`, TWCC 추정) |
| `crates/server` | 전용·내장 공통 서버 코어: 시그널링, 방송 목록, 비밀번호, SFU(`str0m`, 방송당 단일 비디오 트랙 전달), 로컬 감지 응답, 썸네일, 지표. `tests/e2e/`가 서버 E2E |
| `apps/server` | 전용 서버 실행 파일 `dongsi-server` (설정 우선순위: CLI > `DONGSI_*` > `dongsi-server.toml` > 기본값, `--metrics-addr` 기본 꺼짐) |
| `apps/desktop` | Tauri 2 앱. `src/`는 SvelteKit(Svelte 5 + TypeScript, adapter-static, 해시 라우터), `src-tauri/`는 Rust 백엔드(`hub.rs`, `live.rs`, `viewing.rs`, `broadcast.rs`, `embedded.rs`, `store.rs`, 자동 업데이트 `update.rs`(`tauri-plugin-updater`), 문제 제보 `report.rs`, Discord Rich Presence `discord.rs`). `tests/visual/` 화면 비교 하네스, `e2e/` 실제 앱 CDP 하네스 |
| `apps/mobile` | 안드로이드 시청 전용 Tauri 2 앱(`com.dongsi.mobile`, 송출 없음). `src/`는 SvelteKit(데스크톱과 같은 구성, 문구 사전 `src/lib/i18n/`, 시청 흐름 `watchSession.svelte.ts`), `src-tauri/`는 Rust 백엔드(크레이트 `dongsi-mobile`: `hub.rs`, `commands.rs`, `store.rs`, 화면 제어 `screen.rs`. `dongsi-core`·`dongsi-net`만 쓰고 FFmpeg 없음). 영상·소리는 WebView의 RTCPeerConnection이 SFU에서 받는다. `src-tauri/gen/android`는 Gradle 프로젝트(화면 제어 Kotlin 플러그인 `ScreenPlugin.kt` 포함)로 커밋한다. 자체 업데이트는 `plugins/dongsi-update`(크레이트 `tauri-plugin-dongsi-update`, 화면 쪽 바인딩 `guest-js`는 `svelte.config.js`의 alias로 읽는다)와 `src/lib/update.svelte.ts`·`components/UpdateSheet.svelte`(시안 30~35) |
| `Dockerfile`, `deploy/` | 리눅스 x64 전용 서버 이미지와 compose (`deploy/README.md`) |
| `deploy/report-relay` | 문제 제보 중계(Cloudflare Worker, TypeScript): 앱(`apps/desktop/src-tauri/src/report.rs`) → Worker → Discord 웹후크. 웹후크 주소는 Worker 비밀 값으로만 둔다(`deploy/report-relay/README.md`) |
| `scripts/` | `test-full.ps1` 전체 시험, `e2e-linux-server.ps1` 리눅스 서버 E2E, `ffmpeg/` LGPL FFmpeg 빌드, `licenses/` 제3자 고지 생성기, `package-installer.ps1`·`package-portable.ps1`·`package-apk.ps1`(안드로이드) 배포물(`lib/release.ps1`) |
| `LICENSE`, `THIRD_PARTY_NOTICES.md`, `docs/licensing.md` | 라이선스와 릴리스 절차 (`docs/licensing.md` 5절) |

- 프런트엔드 타입(`apps/desktop/src/lib/types.ts`)은 Rust DTO(`commands.rs`, `live.rs`, `viewing.rs`, `broadcast.rs`, `error.rs`)와 수동으로 맞춘다. 모바일 앱도 같다(`apps/mobile/src/lib/types.ts` ↔ `apps/mobile/src-tauri/src/commands.rs`, `error.rs`).
- 해시 라우터이므로 SvelteKit 페이지에 `ssr` 같은 옵션을 쓰면 빌드가 실패한다.

## 작업 규칙

- 설명과 문서는 한국어로 쓰고, 코드 식별자와 기술 용어는 원문을 쓴다.
- **버전 호환성(`a.b.c`)**: **`a.b`가 같은 서버(전용 서버 `dongsi-server`, 앱 내장 서버)와 데스크톱 앱(방송·시청)은 `c`가 달라도 서로 붙어 정상 동작해야 한다**(예: `0.2.0` 서버 ↔ `0.2.3` 앱, `0.2.3` 서버 ↔ `0.2.0` 앱).
  - **`c`(패치) 변경**: 버그 수정만 하며, 서버·클라이언트(및 앱 간) 계약을 깨지 않는다. 서버는 `Hello`의 `protocol != PROTOCOL_VERSION`이면 `ProtocolMismatch`로 끊으므로(`crates/server/src/signaling.rs`) **같은 `a.b` 안에서는 `PROTOCOL_VERSION`(`crates/core/src/proto.rs`)을 바꾸지 않는다.**
  - **유지해야 하는 계약**:
    - 접속·시그널링: 기본 포트 `7884`(`crates/core/src/addr.rs`), TLS 지문 검증·SNI(`dongsi.invalid`)·WebSocket `/dongsi`(`crates/net/src/tls.rs`, `crates/core/src/proto.rs`), `ClientMsg`·`ServerMsg`(썸네일 송수신 포함)·`PublishInfo`·`BroadcastInfo`·`ErrorCode` JSON 및 크기·길이 상한.
    - 로컬 감지 UDP(`crates/core/src/discovery.rs`): 질의 `dsq1` + nonce(12바이트), 응답 `dsr1` + 분할 JSON(`WireOut`/`WireIn`, `DiscoveredBroadcast`, 조각당 1200바이트·최대 16조각).
    - 초대 코드·Discord "참가" 비밀값(`crates/core/src/invite.rs`): `dongsi1:` + base64url JSON(`a`·`f`·`b`·`p`·`n`), Discord 참가 비밀값 바이너리 형식(버전 `1` + 지문 32B + 설치 ID 16B + 주소 목록), `ServerAddr`·`Fingerprint`·`InstallId` 직렬화 형식.
    - WebRTC(SFU) 협상(`crates/server/src/sfu.rs`, `crates/net/src/publish.rs`): ICE-lite, H.264 단일 비디오 트랙(`a=simulcast:` 거절), Opus(+ 선택적 RED, 미지원 시 일반 Opus로 협상), 시청자 answer `msid` 통일, RTCP SR·PLI·NACK·TWCC.
  - **패치에서의 하위 호환 추가 규칙**:
    - JSON 필드: 시그널링·감지·초대 코드 타입에는 `deny_unknown_fields`가 없어 구버전이 모르는 필드를 무시한다. 꼭 필요한 새 필드는 구버전 입력도 읽히게 `#[serde(default)]`(선택 값은 `Option` + `skip_serializing_if = "Option::is_none"`)로만 추가하고, 기존 필드의 삭제·이름 변경·타입 변경·필수 필드 추가는 금지한다.
    - 메시지·오류 변형: `ClientMsg`·`ServerMsg`는 내부 태그(`#[serde(tag = "type")]`), `ErrorCode`는 enum이라 모르는 태그·값에 역직렬화가 실패한다. 서버(`signaling.rs`의 `next_msg`)는 실패 시 연결을 즉시 끊으므로 **새 `ClientMsg` 변형은 추가하지 않는다.** 클라이언트(`crates/net/src/signal.rs`)는 실패한 `ServerMsg`를 경고 후 버리므로 **새 `ErrorCode` 변형은 추가하지 않고**(요청 응답이 버려져 시간 초과됨), 새 `ServerMsg` 변형도 구버전이 무시해도 정상 동작하는 순수 선택 알림일 때만 추가한다.
    - Discord 참가 비밀값은 고정 바이너리 형식이라 모르는 버전·주소 태그에 `from_join_secret`이 실패하므로 패치에서 형식을 바꾸지 않는다.
  - **`a.b` 변경**: 아직 정식 릴리스(1.0) 전이므로 `a.b`가 바뀔 때는 이전 `a.b`와의 호환이나 마이그레이션은 신경 쓰지 않는다. 호환되지 않는 변경은 `a.b`를 올릴 때만 하고 `PROTOCOL_VERSION`을 올린다(`a.b.0` 개발 중에는 직전 릴리스 대비 한 번만 올리면 된다. 예: `0.2.0` 개발 중에는 `0.1.x` 대비 호환을 깨도 된다).
- Rust stable, cargo workspace(edition 2024).
- 라이선스: 우리 코드는 MIT, FFmpeg는 LGPL 빌드(`--enable-gpl`·`--enable-nonfree` 없음, DLL 링크). GPL·AGPL 의존성과 GPL 전용 FFmpeg 부품(`libx264` 등)은 넣지 않는다.
- `Cargo.lock`, `apps/desktop/package-lock.json`, `apps/mobile/package-lock.json`, 화면에 쓰는 npm 패키지, FFmpeg 빌드가 바뀌면 `node scripts/licenses/generate.mjs --ffmpeg <FFmpeg 폴더>`로 `THIRD_PARTY_NOTICES.md`를 갱신해 같이 커밋한다(`--check`로 검증).
- 업데이트 서명 키: 개인 키 `%USERPROFILE%\.tauri\dongsi.key`는 저장소·로그·출력에 넣지 않는다. 공개 키는 `apps/desktop/src-tauri/tauri.conf.json`의 `plugins.updater.pubkey`(모바일 `apps/mobile/src-tauri/tauri.conf.json`의 `plugins.dongsi-update.pubkey`도 같은 값)이고, 릴리스에 `latest.json`을 함께 올리는 절차는 `docs/licensing.md` 5절을 따른다.
- 안드로이드 서명 키: 키 저장소 `%USERPROFILE%\.tauri\dongsi-android.jks`(별칭 `dongsi`)와 비밀번호를 담은 `dongsi-android.properties`(`storeFile`·`storePassword`·`keyAlias`·`keyPassword`, 다른 위치면 환경 변수 `DONGSI_ANDROID_KEYSTORE`)를 저장소·로그·출력에 넣지 않는다. 모든 APK를 이 키로 서명해야 설치한 앱이 업데이트된다. **잃어버리면 기존 사용자는 업데이트할 수 없고 앱을 지운 뒤 다시 설치해야 하므로** 두 파일을 이 PC 밖(비밀번호 관리자 등)에 백업한다. 릴리스 빌드(`gen/android/app/build.gradle.kts`)는 이 파일이 없으면 멈춘다.
- 커밋은 작업 브랜치에 의미 단위로 한다. `push`는 사용자가 요청할 때만 한다.

## 화면 문구 (앱의 모토)

- 사용자에게 권하는 일은 조언하듯 "~해 보아요" 말투로 쓰고, `Tip` 컴포넌트(`apps/desktop/src/lib/components/Tip.svelte`, 전구 아이콘 말풍선)로 넣는다. 예: "시청자 화면이 자주 끊긴다면 비트레이트를 조금 내려 보아요."
- 오류·상태(무엇이 일어났는지)는 짧은 평서문으로 쓰고, 해 볼 일이 있으면 그 아래에 `Tip`으로 한 줄 덧붙인다.

## 빌드 환경

`dongsi-media`는 FFmpeg 8 **LGPL** 개발 패키지(`include`, `lib`, `bin` DLL)와 bindgen용 `libclang`이 필요하다. `third_party/`(git 제외)에 정션을 두면 `.cargo/config.toml`이 `FFMPEG_DIR`·`LIBCLANG_PATH`로 사용한다(환경 변수를 직접 주면 우선).

```powershell
New-Item -ItemType Directory -Force third_party
New-Item -ItemType Junction -Path third_party\ffmpeg -Target <ffmpeg LGPL 빌드 결과 폴더>
New-Item -ItemType Junction -Path third_party\libclang -Target <LLVM의 bin 폴더(libclang.dll)>
```

- 실행 시 FFmpeg `bin`(`avcodec-62.dll` 등)이 `PATH`에 있어야 한다.
- **정션이 든 폴더(worktree, 복사본)를 `git worktree remove`·`rm -rf`·`Remove-Item -Recurse`로 지우지 않는다.** 정션을 따라가 원본(FFmpeg, LLVM)을 지운다. 먼저 `cmd /c rmdir <정션>`으로 링크만 끊는다.
- `target/`은 저장소(worktree는 그 worktree)의 기본 위치를 쓴다. `CARGO_TARGET_DIR`로 다른 드라이브에 두지 않는다.
- 배포물은 반드시 LGPL FFmpeg로 만든다: `scripts/package-installer.ps1 -FfmpegDir <LGPL 폴더>` 또는 `scripts/package-portable.ps1 -FfmpegDir <LGPL 폴더>`. `tauri.conf.json`은 `bundle.active = false`라 `tauri build`만으로는 설치 파일이 생기지 않는다.

### 모바일 앱 (안드로이드)

- 필요한 것: Android SDK, NDK(28.x), JDK 21, `rustup target add aarch64-linux-android x86_64-linux-android`. 환경 변수 `ANDROID_HOME`(SDK), `NDK_HOME`(NDK 폴더), `JAVA_HOME`(JDK)을 준다. FFmpeg·libclang은 필요 없다.
- `apps/mobile`에서 `npm ci` 뒤 `npm run apk:arm64`(실기기) 또는 `npm run apk:x64`(에뮬레이터). 결과는 `apps/mobile/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`(디버그 서명)이고 `adb install -r <apk>`로 깐다. 디버그 서명 앱과 릴리스 서명 앱은 서로 덮어 설치되지 않는다(먼저 `adb uninstall com.dongsi.mobile`).
- 배포 APK는 `scripts/package-apk.ps1`로 만든다(릴리스 빌드·R8, 안드로이드 서명 키로 서명하고 `apksigner verify`로 확인, `dist\dongsi-<버전>-android-arm64.apk`, `tauri signer sign --app-version`으로 업데이트 서명, `dist\latest.json`에 `android-aarch64` 항목을 합친다. `docs/licensing.md` 5절). `npm run apk:release`만으로는 업데이트 서명과 `latest.json`이 없다.
- 업데이트 흐름을 시험할 때는 `latest.json` 주소·공개 키만 바꾼 빌드(`tauri android build --config`)와 버리는 키(`tauri signer generate`)를 쓴다. 배포 빌드의 앱은 `https` 주소만 받고, `http`(로컬 시험 서버)는 디버그 빌드(`--debug`)에서만 된다.
- `src-tauri/gen/android`는 커밋한 Gradle 프로젝트다(`ScreenPlugin.kt`, 아이콘 등을 고쳐 두었다). `npm run android:init`(`tauri android init`)으로 다시 만들지 않는다.
- `@tauri-apps/api`·`@tauri-apps/cli`는 `tauri` 크레이트와 같은 `2.x` 마이너 버전을 쓴다(다르면 `tauri android build`가 버전 검사에서 실패한다).

## 시험

- 수정 중에는 빠른 시험과 고친 영역의 대상 시험을 돌리고, 커밋·마무리 직전에 전체 시험(`scripts/test-full.ps1`)을 돌린다.
- **창이나 소리가 나는 시험**(`npm run e2e`, `npm run tauri dev`, `test-full.ps1 -App`, 창 띄우는 `--ignored` 시험)은 실행 전 사용자에게 먼저 알린다.
- 실제 화면 캡처, LAN 포트, 외부 서버, 창·소리 등을 쓰거나 오래 걸리는 새 시험은 `full-tests` feature 뒤에 둔다(`Cargo.toml`의 `required-features = ["full-tests"]` 또는 `#[cfg_attr(not(feature = "full-tests"), ignore = "...")]`).

### 빠른 시험

| 명령 | 위치 |
|---|---|
| `cargo test --workspace` / `cargo test -p <crate> --lib` | 루트 |
| `cargo fmt --all` / `cargo clippy --workspace --all-targets` | 루트 |
| `npm test` (vitest) / `npm run check` (svelte-check) | `apps/desktop`, `apps/mobile` |
| `node node_modules/typescript/bin/tsc -p plugins/dongsi-update/tsconfig.json` (업데이트 플러그인 guest-js) | `apps/mobile` |

### 대상 시험 (`--features full-tests`)

| 고친 곳 | 명령 | 주의 |
|---|---|---|
| 서버 E2E | `cargo test -p dongsi-server --features full-tests --test e2e -- <이름>` | |
| 내장 서버·LAN 방송·감지 | `cargo test -p dongsi-desktop --features full-tests --test lan_broadcast -- <이름>` | LAN 8200~8299 |
| 미디어 캡처·인코딩·변환·썸네일 | `cargo test -p dongsi-media --features full-tests --test source_fps` / `switch_source` / `bitrate_cap` / `zero_copy` / `--lib thumbnail` | 실제 화면 캡처(창 없음) |
| 단독 녹화 시험 | `cargo run -p dongsi-media --example record -- --source test --secs 3 --out target/out` | |
| 창 닫힘·롤 창 따라가기 | `cargo test -p dongsi-media --features full-tests --test switch_source -- --ignored`, `cargo test -p dongsi-desktop --features full-tests --test follow_lol -- --ignored --test-threads 1` | **창이 뜸 (사전 알림)** |
| 화면 비교 | `apps/desktop`에서 `npm run build` 뒤 `npm run shots -- --only <시나리오>` | 헤드리스 Edge |
| CDP 하네스 도우미 | `apps/desktop`에서 `node --test e2e/lib/<파일>.test.mjs` | |
| 리눅스 서버·Docker | `scripts/e2e-linux-server.ps1 -Modes bridge -Clients windows -SkipDestructive` | WSL Docker, 커밋된 HEAD |

### 전체 시험

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-full.ps1        # fmt·clippy·cargo test-full·화면·모바일 화면 코드
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-full.ps1 -App   # + 실제 앱 CDP 하네스 (창 뜸, 사전 알림)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-full.ps1 -All   # + CDP 하네스 + 리눅스 서버 E2E
```

- `cargo test-full`은 `cargo test --workspace --features full-tests --no-fail-fast` alias다(`.cargo/config.toml`).
- 결과 요약은 `target/test-full/<시각>/summary.md`에 남는다. `-Skip shots,build`로 단계를 뺄 수 있다.
- 모바일 단계(`mobile-check`·`mobile-vitest`·`mobile-guest`: `apps/mobile`의 `npm run check`, `npm test`, 업데이트 플러그인 guest-js `tsc`)는 `apps/mobile`에서 `npm ci`를 해 두어야 돈다. APK 빌드는 전체 시험에 넣지 않는다(Android SDK·NDK 필요).

## 실행과 환경 변수

- **앱 개발 실행**: `apps/desktop`에서 `npm run tauri dev` (창 뜸, vite 1420 고정).
- **전용 서버**: `cargo run -p dongsi-server-app -- --data <폴더> --name <이름>` (Docker는 `deploy/README.md`).
- **CDP 통합 E2E**: 루트에서 `cargo build -p dongsi-desktop` 뒤 `apps/desktop`에서 `npm run e2e -- --scenario all` (vite 1420 고정이라 동시 실행 금지, 자세한 내용은 `apps/desktop/e2e/README.md`).
- **모바일 앱 실행**: 에뮬레이터·실기기에 APK를 깔고 `adb shell am start -n com.dongsi.mobile/.MainActivity`. 디버그 APK는 WebView 디버깅이 켜져 있어 `chrome://inspect`(또는 `adb forward tcp:<포트> localabstract:webview_devtools_remote_<pid>`)로 화면을 살펴볼 수 있다. 상태 파일은 앱 전용 데이터 폴더의 `state.json`이다.
- **앱 상태 경로**: `%APPDATA%\com.dongsi.desktop\state.json` (내장 서버 인증서는 같은 폴더 `host\`).
- **주요 환경 변수**:
  - `DONGSI_PROFILE=<이름>`: 앱·WebView2 데이터를 `profiles\<이름>\`로 분리(한 PC에서 앱 여러 개 실행).
  - `DONGSI_PORT=<포트>`: 내장 서버·로컬 감지 포트 변경(기본 7884).
  - `DONGSI_MEDIA_NO_ZEROCOPY=1`: NVENC에서도 zero-copy 대신 GPU 변환 + 읽어 오기 경로 사용.
  - `DONGSI_UPDATE_ENDPOINT=<주소>`: 새 버전을 확인하는 `latest.json` 주소를 바꾼다(`update.rs`). 개발 빌드는 이 값이 있을 때만 확인하고, 배포 빌드는 `https` 주소만 쓴다.
  - `DONGSI_REPORT_ENDPOINT=<주소>`: 문제 제보를 보낼 중계 주소를 바꾼다(예: 로컬 `wrangler dev`의 `http://127.0.0.1:8787/v1/report`, 배포 빌드는 `https`만). 주소가 없으면(`report.rs`의 `REPORT_ENDPOINT`가 빈 빌드) 파일로만 저장한다.
  - `DONGSI_DISCORD_PIPE=<번호>`: 이 번호의 Discord IPC 파이프(`discord-ipc-N`)에만 붙는다. 한 PC에서 Discord를 둘(정식판·Canary, 다른 계정) 띄우고 `DONGSI_PROFILE`로 앱을 둘 실행해 "참가" 단추를 시험할 때 쓴다.
