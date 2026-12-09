# 안드로이드 시청 앱 APK(arm64) 릴리스 만들기. Windows PowerShell 5.1 이상.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\package-apk.ps1
#
# 결과: dist\dongsi-<버전>-android-arm64.apk (와 .sha256), dist\latest.json
#   latest.json에 platforms["android-aarch64"] = { url, signature, size }를 넣는다. 같은 버전의 latest.json이 이미 있으면
#   (scripts\package-installer.ps1이 만든 것) 데스크톱 항목(windows-x86_64)과 notes는 그대로 두고 합친다. 버전이 다른
#   latest.json(지난 릴리스)은 새로 만든다. 릴리스에는 두 스크립트를 같은 -OutDir로 돌린 latest.json 하나를 올린다
#   (docs/licensing.md 5절). 설치한 모바일 앱은 이 항목으로 새 버전을 알고(apps/mobile/plugins/dongsi-update), 데스크톱
#   업데이터(tauri-plugin-updater)는 모르는 플랫폼 키와 size를 무시하지만 항목은 { url, signature } 모양이어야 한다.
#
# 순서
#   1. 준비 확인: Android SDK·NDK·JDK, 안드로이드 서명 키, 업데이트 서명 키(빌드 전에 멈추게)
#   2. 빌드: apps\mobile에서 npm run apk:release (= tauri android build --apk --target aarch64 --ci, 릴리스·R8)
#      gen\android\app\build.gradle.kts가 안드로이드 서명 키로 서명한다.
#   3. 확인: apksigner verify(v2 서명, 서명 인증서가 안드로이드 서명 키와 같은지), aapt2로 패키지 이름·versionName
#   4. dist로 복사 → tauri signer sign --app-version <버전>(minisign) → 서명 키가 앱의 공개 키와 짝인지·버전이 들었는지
#   5. latest.json 합치기
#
# 인자
#   -OutDir           결과를 둘 폴더. 기본은 저장소 루트의 dist\
#   -SigningKey       업데이트 서명에 쓰는 minisign 개인 키(파일 경로 또는 키 내용). 기본은 환경 변수
#                     TAURI_SIGNING_PRIVATE_KEY, 없으면 데스크톱과 같은 %USERPROFILE%\.tauri\dongsi.key. 저장소 안의 키는 쓰지 않는다.
#                     암호가 있는 키는 환경 변수 TAURI_SIGNING_PRIVATE_KEY_PASSWORD로 준다.
#   -Pubkey           서명을 확인할 공개 키(.pub 파일 내용). 기본은 앱 설정(apps\mobile\src-tauri\tauri.conf.json, -Config가
#                     있으면 그쪽)의 plugins.dongsi-update.pubkey. 버리는 키로 시험할 때만 준다.
#   -AndroidKeystore  안드로이드 서명 키 properties 파일(storeFile, storePassword, keyAlias, keyPassword). 기본은 환경 변수
#                     DONGSI_ANDROID_KEYSTORE, 없으면 %USERPROFILE%\.tauri\dongsi-android.properties (AGENTS.md "안드로이드 서명 키").
#   -Config           tauri --config로 덧붙일 JSON 파일(시험용: plugins.dongsi-update의 endpoint·pubkey 등). 릴리스에는 주지 않는다.
#   -BaseUrl          latest.json에 적을 APK 주소의 앞부분. 기본은 https://github.com/YubinMoon/dongsi/releases/download/v<버전>
#                     (GitHub 릴리스 v<버전>의 첨부 파일). 시험 서버에 올릴 때만 바꾼다.
#   -SkipBuild        빌드하지 않고 이미 만든 APK(gen\android\app\build\outputs\apk\universal\release)를 쓴다.
#
# 빌드 환경은 AGENTS.md "모바일 앱 (안드로이드)": ANDROID_HOME, NDK_HOME, JAVA_HOME, rustup 대상 aarch64-linux-android,
# apps\mobile의 npm ci. FFmpeg·libclang은 필요 없다. 비밀번호와 키 내용은 출력하지 않는다.
param(
  [string]$OutDir,
  [string]$SigningKey,
  [string]$Pubkey,
  [string]$AndroidKeystore,
  [string]$Config,
  [string]$BaseUrl,
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
$repo = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'lib\release.ps1')
if (-not $OutDir) { $OutDir = Join-Path $repo 'dist' }
$mobile = Join-Path $repo 'apps\mobile'
$platform = 'android-aarch64'

# ---------- 1. 준비 확인 ----------
$sdk = Get-AndroidSdk
$buildTools = Get-AndroidBuildTools $sdk
if (-not $env:NDK_HOME -or -not (Test-Path -LiteralPath $env:NDK_HOME -PathType Container)) {
  Fail 'NDK_HOME이 없습니다. Android NDK 폴더(예: <SDK>\ndk\28.x)를 환경 변수 NDK_HOME으로 주세요(AGENTS.md "모바일 앱").'
}
$keytool = Get-JavaTool 'keytool'
if (-not (Test-Path -LiteralPath (Join-Path $mobile 'node_modules'))) { Fail "apps\mobile\node_modules가 없습니다. apps\mobile에서 npm ci를 먼저 하세요." }

$key = Get-AndroidReleaseKey $AndroidKeystore $repo
$env:DONGSI_ANDROID_KEYSTORE = $key.PropertiesPath   # build.gradle.kts가 같은 파일을 읽게 한다
$expectedCert = Get-AndroidKeyCertSha256 $keytool $key

$confPath = Join-Path $mobile 'src-tauri\tauri.conf.json'
$conf = Get-Content -LiteralPath $confPath -Raw -Encoding UTF8 | ConvertFrom-Json
$ver = [string]$conf.version
if ($Config) {
  if (-not (Test-Path -LiteralPath $Config -PathType Leaf)) { Fail "-Config 파일이 없습니다: $Config" }
  $Config = (Resolve-Path -LiteralPath $Config).Path
  $overlay = Get-Content -LiteralPath $Config -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($overlay.version) { $ver = [string]$overlay.version }
}
if (-not $ver) { Fail "앱 버전을 알 수 없습니다: $confPath" }
$desktopVer = Get-AppVersion $repo
if ($desktopVer -ne $ver) {
  Write-Host "경고: 모바일 앱 버전($ver)이 데스크톱 앱 버전($desktopVer)과 다릅니다. latest.json은 버전 하나만 담습니다." -ForegroundColor Yellow
}
if (-not $Pubkey) {
  if ($overlay -and $overlay.plugins -and $overlay.plugins.'dongsi-update' -and $overlay.plugins.'dongsi-update'.pubkey) {
    $Pubkey = [string]$overlay.plugins.'dongsi-update'.pubkey
  } else {
    $Pubkey = [string]$conf.plugins.'dongsi-update'.pubkey
  }
}
if (-not $Pubkey) { Fail "업데이트 공개 키가 없습니다: $confPath 의 plugins.dongsi-update.pubkey" }
$SigningKey = Get-UpdaterSigningKey $SigningKey $repo
if (-not $BaseUrl) { $BaseUrl = "https://github.com/YubinMoon/dongsi/releases/download/v$ver" }
$BaseUrl = $BaseUrl.TrimEnd('/')
$apkName = "dongsi-$ver-android-arm64.apk"
$apkUrl = "$BaseUrl/$apkName"
$u = $null
if (-not [System.Uri]::TryCreate($apkUrl, [System.UriKind]::Absolute, [ref]$u) -or ($u.Scheme -ne 'https' -and $u.Scheme -ne 'http')) {
  Fail "-BaseUrl이 http(s) 주소가 아닙니다: $BaseUrl"
}
if ($u.Scheme -ne 'https') {
  Write-Host "경고: APK 주소가 https가 아닙니다($apkUrl). 배포 빌드의 앱은 https 주소만 받습니다(시험용)." -ForegroundColor Yellow
}

# ---------- 2. 빌드 ----------
$apkDir = Join-Path $mobile 'src-tauri\gen\android\app\build\outputs\apk\universal\release'
$built = Join-Path $apkDir 'app-universal-release.apk'
if (-not $SkipBuild) {
  $started = Get-Date
  $npmArgs = @('run', 'apk:release')
  if ($Config) { $npmArgs += @('--', '--config', $Config) }
  Write-Host ("[빌드] npm " + ($npmArgs -join ' ')) -ForegroundColor Cyan
  Push-Location $mobile
  try {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'   # gradle·cargo가 stderr로 진행 상황을 쓴다
    & npm.cmd @npmArgs
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
    if ($code -ne 0) { Fail "빌드에 실패했습니다(종료 코드 $code)." }
  } finally { Pop-Location }
  if (-not (Test-Path -LiteralPath $built)) {
    $unsigned = @(Get-ChildItem -LiteralPath $apkDir -Filter '*unsigned*.apk' -File -ErrorAction SilentlyContinue)
    if ($unsigned.Count -gt 0) { Fail "서명하지 않은 APK만 만들어졌습니다: $($unsigned[0].FullName) (build.gradle.kts의 release signingConfig를 확인하세요)" }
    Fail "APK가 없습니다: $built"
  }
  if ((Get-Item -LiteralPath $built).LastWriteTime -lt $started) { Fail "APK가 이번 빌드에서 만들어지지 않았습니다: $built" }
} elseif (-not (Test-Path -LiteralPath $built)) {
  Fail "APK가 없습니다: $built (-SkipBuild 없이 다시 실행하세요)"
}

# ---------- 3. 안드로이드 서명·패키지 확인 ----------
Test-AndroidApk $buildTools $built $expectedCert 'com.dongsi.mobile' $ver

# ---------- 4. 복사·업데이트 서명 ----------
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutDir = (Resolve-Path -LiteralPath $OutDir).Path
$apk = Join-Path $OutDir $apkName
Copy-Item -LiteralPath $built -Destination $apk -Force
if (Test-Path -LiteralPath "$apk.sig") { Remove-Item -LiteralPath "$apk.sig" -Force }
$hash = Get-Sha256 $apk
[System.IO.File]::WriteAllText("$apk.sha256", "$hash  $apkName`n", (New-Object System.Text.UTF8Encoding($false)))

Invoke-UpdaterSign $mobile $apk $SigningKey $ver
$signature = Get-UpdaterSignature $apk $Pubkey $ver

# ---------- 5. latest.json ----------
$size = (Get-Item -LiteralPath $apk).Length
$manifest = Join-Path $OutDir 'latest.json'
Merge-UpdaterManifest $manifest $ver $platform ([ordered]@{ signature = $signature; url = $apkUrl; size = $size })

Write-Host ''
Write-Host "만들었습니다: $apk" -ForegroundColor Green
Write-Host ('크기: {0:N0} 바이트, SHA-256: {1}' -f $size, $hash)
Write-Host "만들었습니다: $manifest (platforms: $((Get-UpdaterPlatforms $manifest) -join ', '))" -ForegroundColor Green
if (-not ((Get-UpdaterPlatforms $manifest) -contains 'windows-x86_64')) {
  Write-Host '주의: latest.json에 데스크톱 항목(windows-x86_64)이 없습니다. 릴리스에 올리기 전에 같은 -OutDir로 package-installer.ps1을 돌리세요(순서는 상관없다).' -ForegroundColor Yellow
}
Write-Host "APK와 latest.json을 같은 GitHub 릴리스 v$ver 에 올리세요(docs/licensing.md 5절)." -ForegroundColor Green
