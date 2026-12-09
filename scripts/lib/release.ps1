# scripts/package-portable.ps1, scripts/package-installer.ps1, scripts/package-apk.ps1이 같이 쓰는 함수. Windows PowerShell 5.1 이상.
# 점 소싱해서 쓴다:  . (Join-Path $PSScriptRoot 'lib\release.ps1')
# 라이선스 의무와 릴리스 절차는 docs/licensing.md를 본다.

function Fail([string]$msg) { Write-Host "오류: $msg" -ForegroundColor Red; exit 1 }

# FFmpeg LGPL 빌드 폴더(scripts/ffmpeg/build.sh의 결과)를 확인한다. GPL·nonfree 빌드면 멈춘다(D-062).
# 돌려주는 값: Dir, LicDir, Bin, Dlls(FileInfo 배열, 이름순), Bundle(components.json의 sourceBundle), BuildInfo(없으면 $null)
function Get-LgplFfmpeg([string]$FfmpegDir, [string]$Repo) {
  if (-not $FfmpegDir) { Fail 'FFmpeg 폴더를 알 수 없습니다. -FfmpegDir <폴더>를 주거나 환경 변수 FFMPEG_DIR을 설정하세요.' }
  if (-not (Test-Path -LiteralPath $FfmpegDir -PathType Container)) { Fail "FFmpeg 폴더가 없습니다: $FfmpegDir" }
  $dir = (Resolve-Path -LiteralPath $FfmpegDir).Path
  $licDir = Join-Path $dir 'licenses'
  $manifestPath = Join-Path $licDir 'components.json'
  if (-not (Test-Path -LiteralPath $manifestPath)) {
    Fail "FFmpeg 폴더에 licenses\components.json이 없습니다: $manifestPath (LGPL 빌드가 아니거나 scripts/ffmpeg/build.sh의 결과가 아닙니다)"
  }
  $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $configure = [string]$manifest.ffmpeg.configure
  if (-not $configure) { Fail 'components.json에 ffmpeg.configure가 없습니다.' }
  foreach ($bad in '--enable-gpl', '--enable-nonfree', '--enable-libx264', '--enable-libx265', '--enable-libxvid') {
    if (($configure -split '\s+') -contains $bad) { Fail "FFmpeg configure에 $bad 가 있습니다. GPL·nonfree 빌드는 배포할 수 없습니다(D-062)." }
  }
  $bundle = $manifest.sourceBundle
  if (-not $bundle -or -not $bundle.file -or $bundle.sha256 -notmatch '^[0-9a-f]{64}$') { Fail 'components.json의 sourceBundle(file, sha256)이 올바르지 않습니다.' }
  $bin = Join-Path $dir 'bin'
  $dlls = @(Get-ChildItem -LiteralPath $bin -Filter '*.dll' -File | Sort-Object Name)
  if ($dlls.Count -eq 0) { Fail "FFmpeg 폴더의 bin\에 DLL이 없습니다: $bin" }
  if (-not (Test-Path -LiteralPath (Join-Path $Repo 'THIRD_PARTY_NOTICES.md'))) { Fail 'THIRD_PARTY_NOTICES.md가 없습니다. node scripts/licenses/generate.mjs로 먼저 만드세요.' }
  $buildInfo = Join-Path $dir 'BUILDINFO.md'
  if (-not (Test-Path -LiteralPath $buildInfo)) { $buildInfo = $null }
  [pscustomobject]@{ Dir = $dir; LicDir = $licDir; Bin = $bin; Dlls = $dlls; Bundle = $bundle; BuildInfo = $buildInfo }
}

# 앱 버전(tauri.conf.json의 version)
function Get-AppVersion([string]$Repo) {
  (Get-Content -LiteralPath (Join-Path $Repo 'apps\desktop\src-tauri\tauri.conf.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
}

# tauri build가 만든 exe. tauri.conf.json의 mainBinaryName(dongsi)으로 이름이 바뀐다.
# cargo build만 했으면 크레이트 이름(dongsi-desktop.exe)이다.
function Get-AppExe([string]$TargetDir, [string]$Config, [string]$Repo) {
  $conf = Get-Content -LiteralPath (Join-Path $Repo 'apps\desktop\src-tauri\tauri.conf.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  $names = @()
  if ($conf.mainBinaryName) { $names += [string]$conf.mainBinaryName }
  $names += 'dongsi-desktop'
  foreach ($n in $names) {
    $p = Join-Path $TargetDir "$Config\$n.exe"
    if (Test-Path -LiteralPath $p) { return $p }
  }
  Join-Path $TargetDir "$Config\$($names[0]).exe"
}

# cargo target 폴더(CARGO_TARGET_DIR을 따른다)
function Get-TargetDir([string]$Repo) {
  if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $Repo 'target' }
}

# exe와 FFmpeg DLL이 요구하는 DLL이 서로와 시스템 DLL뿐인지 점검한다(깨끗한 PC에서 실행되는지).
# llvm-objdump가 없으면 경고만 한다.
function Test-DllImports([string]$Exe, $Dlls) {
  $cands = @()
  if ($env:LIBCLANG_PATH) { $cands += Join-Path $env:LIBCLANG_PATH 'llvm-objdump.exe' }
  $cands += (Get-Command 'llvm-objdump.exe' -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
  $objdump = $null
  foreach ($c in $cands) { if ($c -and (Test-Path -LiteralPath $c)) { $objdump = $c; break } }
  if (-not $objdump) {
    Write-Host '경고: llvm-objdump를 찾지 못해 DLL 요구를 점검하지 못했습니다(LIBCLANG_PATH에 LLVM bin을 두세요).' -ForegroundColor Yellow
    return
  }
  $ffNames = @($Dlls | ForEach-Object { $_.Name.ToLowerInvariant() })
  $sys = Join-Path $env:windir 'System32'
  $problems = @()
  foreach ($f in @($Exe) + @($Dlls | ForEach-Object { $_.FullName })) {
    # llvm-objdump -p의 "The Import Tables:" 절만 읽는다(Export Table의 DLL Name은 자기 이름이다).
    $inImports = $false
    $imports = @(& $objdump -p $f | ForEach-Object {
      if ($_ -match 'The Import Tables') { $inImports = $true }
      elseif ($_ -match '^(Export Table|The Delay Import Tables|The Resource)') { $inImports = $false }
      elseif ($inImports -and $_ -match 'DLL Name:\s*(\S+)') { $Matches[1] }
    } | Sort-Object -Unique)
    foreach ($d in $imports) {
      $l = $d.ToLowerInvariant()
      if ($l -like 'api-ms-win-*' -or $l -like 'ext-ms-win-*') { continue }
      if ($ffNames -contains $l) { continue }
      if (Test-Path -LiteralPath (Join-Path $sys $d)) { continue }
      $problems += ((Split-Path -Leaf $f) + ' -> ' + $d)
    }
  }
  if ($problems.Count -gt 0) {
    Fail ("시스템에 없고 FFmpeg bin에도 없는 DLL을 요구합니다(깨끗한 PC에서 실행되지 않음): " + ($problems -join ', '))
  }
  Write-Host ("[점검] exe와 FFmpeg DLL " + @($Dlls).Count + "개가 요구하는 DLL은 서로와 시스템 DLL뿐입니다.") -ForegroundColor Green
}

# ---------- 자동 업데이트(apps/desktop/src-tauri/src/update.rs) ----------

# 앱이 업데이트 서명을 확인하는 공개 키(tauri.conf.json의 plugins.updater.pubkey)
function Get-UpdaterPubkey([string]$Repo) {
  $conf = Get-Content -LiteralPath (Join-Path $Repo 'apps\desktop\src-tauri\tauri.conf.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  $pubkey = [string]$conf.plugins.updater.pubkey
  if (-not $pubkey) {
    Fail 'tauri.conf.json의 plugins.updater.pubkey가 비어 있습니다. 서명 키를 만들어 공개 키를 넣으세요(docs/licensing.md 5절). 서명 없이 설치 파일만 만들려면 -Unsigned를 주세요.'
  }
  $pubkey
}

# 업데이트 서명에 쓸 개인 키(파일의 전체 경로 또는 키 내용)를 고른다. 저장소 안의 키 파일은 거절한다.
function Get-UpdaterSigningKey([string]$SigningKey, [string]$Repo) {
  if (-not $SigningKey) { $SigningKey = $env:TAURI_SIGNING_PRIVATE_KEY }
  if (-not $SigningKey) {
    $default = Join-Path $env:USERPROFILE '.tauri\dongsi.key'
    if (Test-Path -LiteralPath $default -PathType Leaf) { $SigningKey = $default }
  }
  if (-not $SigningKey) {
    Fail '업데이트 서명 개인 키가 없습니다. -SigningKey <파일> 또는 환경 변수 TAURI_SIGNING_PRIVATE_KEY를 주거나 %USERPROFILE%\.tauri\dongsi.key에 두세요(docs/licensing.md 5절). 서명 없이 설치 파일만 만들려면 -Unsigned를 주세요.'
  }
  if (Test-Path -LiteralPath $SigningKey -PathType Leaf) {
    $full = (Resolve-Path -LiteralPath $SigningKey).Path
    $root = (Resolve-Path -LiteralPath $Repo).Path.TrimEnd('\') + '\'
    if ($full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) {
      Fail "개인 키를 저장소 안에 두지 마세요: $full"
    }
    return $full
  }
  if ($SigningKey -match '^([A-Za-z]:|\.|~|\\)|\.key$') { Fail "개인 키 파일이 없습니다: $SigningKey" }
  $SigningKey
}

# minisign 상자(base64로 감싼 공개 키·서명)의 키 번호. 둘째 줄을 풀면 알고리즘 2바이트 + 키 번호 8바이트 + 값이다.
function Get-MinisignKeyId([string]$Boxed) {
  $text = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($Boxed.Trim()))
  $bytes = [System.Convert]::FromBase64String(($text -split "`n")[1].Trim())
  [System.BitConverter]::ToString($bytes, 2, 8)
}

# Tauri CLI가 설치 파일 옆에 만든 서명(.sig)을 읽는다. 앱이 거절할 서명(pubkey와 짝이 아닌 키, 다른 버전)이면 멈춘다.
# Tauri CLI는 키가 짝이 아니어도 경고만 한다.
function Get-UpdaterSignature([string]$Setup, [string]$Pubkey, [string]$Version) {
  $path = "$Setup.sig"
  if (-not (Test-Path -LiteralPath $path)) { Fail "서명 파일이 없습니다: $path" }
  if ((Get-Item -LiteralPath $path).LastWriteTimeUtc -lt (Get-Item -LiteralPath $Setup).LastWriteTimeUtc) {
    Fail "서명 파일이 설치 파일보다 오래됐습니다: $path"
  }
  $signature = (Get-Content -LiteralPath $path -Raw).Trim()
  if ((Get-MinisignKeyId $signature) -ne (Get-MinisignKeyId $Pubkey)) {
    Fail '서명한 개인 키가 tauri.conf.json의 pubkey와 짝이 아닙니다. 이대로 올리면 설치한 앱이 업데이트를 거절합니다.'
  }
  $text = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($signature))
  if ($text -notmatch "(?m)^trusted comment:.*\bversion:$([regex]::Escape($Version))(\s|$)") {
    Fail "서명에 버전 $Version 이 없습니다(requireSignedVersion): $path"
  }
  $signature
}

# 설치한 앱이 읽는 latest.json에 데스크톱 항목(windows-x86_64)을 넣는다. 주소는 GitHub 릴리스 v<버전>의 첨부 파일이다.
# 같은 버전의 latest.json에 있던 다른 플랫폼 항목(package-apk.ps1의 android-aarch64)은 그대로 둔다.
function Write-UpdaterManifest([string]$Path, [string]$Version, [string]$Signature, [string]$SetupName) {
  Merge-UpdaterManifest $Path $Version 'windows-x86_64' ([ordered]@{
    signature = $Signature
    url = "https://github.com/YubinMoon/dongsi/releases/download/v$Version/$SetupName"
  })
}

# latest.json(UTF-8, BOM 없음)의 platforms 항목 하나를 넣거나 바꾼다. 같은 버전의 파일이 이미 있으면 다른 플랫폼 항목과
# notes는 그대로 두고, 버전이 다르면(지난 릴리스의 파일) 새로 만든다. pub_date는 지금 시각으로 바꾼다.
# 데스크톱 업데이터(tauri-plugin-updater)는 platforms의 모든 항목을 { url, signature }로 읽어서 한 항목이라도 모양이
# 다르면 파일 전체를 읽지 못한다. 쓰기 전에 Test-UpdaterManifest로 확인한다.
function Merge-UpdaterManifest([string]$Path, [string]$Version, [string]$Platform, $Entry) {
  $platforms = [ordered]@{}
  $notes = $null
  if (Test-Path -LiteralPath $Path) {
    $old = Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json
    if ([string]$old.version -eq $Version) {
      if ($old.notes) { $notes = [string]$old.notes }
      if ($old.platforms) { foreach ($p in $old.platforms.PSObject.Properties) { $platforms[$p.Name] = $p.Value } }
    } else {
      Write-Host "경고: $Path 의 버전($($old.version))이 $Version 과 달라 새로 만듭니다." -ForegroundColor Yellow
    }
  }
  $platforms[$Platform] = $Entry
  $manifest = [ordered]@{ version = $Version }
  if ($notes) { $manifest['notes'] = $notes }
  $manifest['pub_date'] = [System.DateTime]::UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", [System.Globalization.CultureInfo]::InvariantCulture)
  $manifest['platforms'] = $platforms
  $json = $manifest | ConvertTo-Json -Depth 6
  Test-UpdaterManifest ($json | ConvertFrom-Json)
  [System.IO.File]::WriteAllText($Path, $json, (New-Object System.Text.UTF8Encoding($false)))
}

# latest.json의 모양 확인: version, 그리고 platforms의 모든 항목에 url(http·https 주소)과 signature(글), size가 있으면 정수.
function Test-UpdaterManifest($Manifest) {
  if (-not $Manifest.version) { Fail 'latest.json에 version이 없습니다.' }
  if (-not $Manifest.platforms) { Fail 'latest.json에 platforms가 없습니다.' }
  foreach ($p in $Manifest.platforms.PSObject.Properties) {
    $e = $p.Value
    $u = $null
    if (-not ($e.url -is [string]) -or -not [System.Uri]::TryCreate($e.url, [System.UriKind]::Absolute, [ref]$u) -or ($u.Scheme -ne 'https' -and $u.Scheme -ne 'http')) {
      Fail "latest.json의 $($p.Name) 항목 url이 올바른 주소가 아닙니다. 데스크톱 업데이터가 파일 전체를 읽지 못합니다."
    }
    if (-not ($e.signature -is [string]) -or -not $e.signature.Trim()) { Fail "latest.json의 $($p.Name) 항목에 signature가 없습니다." }
    if ($null -ne $e.size -and -not ($e.size -is [int] -or $e.size -is [long])) { Fail "latest.json의 $($p.Name) 항목 size가 정수가 아닙니다." }
  }
}

# latest.json의 platforms 키 목록
function Get-UpdaterPlatforms([string]$Path) {
  $m = Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json
  @($m.platforms.PSObject.Properties | ForEach-Object { $_.Name })
}

# 파일 SHA-256(소문자 16진수). Get-FileHash는 PSModulePath가 다른 셸에서 띄우면 없을 수 있어 .NET으로 계산한다.
function Get-Sha256([string]$Path) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $fs = [System.IO.File]::OpenRead($Path)
  try { -join ($sha.ComputeHash($fs) | ForEach-Object { $_.ToString('x2') }) } finally { $fs.Dispose(); $sha.Dispose() }
}

# 업데이트 서명(minisign, 파일 옆에 .sig): tauri signer sign --app-version <버전>. 서명에 버전이 들어가 앱이 확인한다.
# $SigningKey는 Get-UpdaterSigningKey의 결과(파일 경로 또는 키 내용). 키 내용과 암호는 출력하지 않는다.
function Invoke-UpdaterSign([string]$CliDir, [string]$File, [string]$SigningKey, [string]$Version) {
  $signArgs = @('tauri', 'signer', 'sign', '--app-version', $Version)
  $keyEnv = $env:TAURI_SIGNING_PRIVATE_KEY
  $ciEnv = $env:CI
  if (Test-Path -LiteralPath $SigningKey -PathType Leaf) {
    $signArgs += @('--private-key-path', $SigningKey)
    Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY -ErrorAction SilentlyContinue
  } else {
    $env:TAURI_SIGNING_PRIVATE_KEY = $SigningKey
  }
  $signArgs += $File
  # CI: 암호(TAURI_SIGNING_PRIVATE_KEY_PASSWORD)가 없으면 묻지 않고 빈 암호로 서명한다(dongsi의 키에는 암호가 없다).
  $env:CI = 'true'
  Write-Host "[서명] npx tauri signer sign --app-version $Version $(Split-Path -Leaf $File)" -ForegroundColor Cyan
  Push-Location $CliDir
  try {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    # 서명 결과(공개 서명)는 .sig 파일로 읽으므로 화면에는 내보내지 않는다.
    & npx.cmd @signArgs 2>&1 | Out-Null
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
  } finally {
    Pop-Location
    if ($null -eq $keyEnv) { Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY -ErrorAction SilentlyContinue } else { $env:TAURI_SIGNING_PRIVATE_KEY = $keyEnv }
    if ($null -eq $ciEnv) { Remove-Item Env:CI -ErrorAction SilentlyContinue } else { $env:CI = $ciEnv }
  }
  if ($code -ne 0) { Fail "업데이트 서명에 실패했습니다(종료 코드 $code). 키에 암호가 있으면 TAURI_SIGNING_PRIVATE_KEY_PASSWORD로 주세요." }
}

# ---------- 안드로이드(scripts/package-apk.ps1) ----------

# Android SDK 폴더(ANDROID_HOME, 없으면 ANDROID_SDK_ROOT)
function Get-AndroidSdk {
  $sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }
  if (-not $sdk -or -not (Test-Path -LiteralPath $sdk -PathType Container)) {
    Fail 'Android SDK를 찾지 못했습니다. 환경 변수 ANDROID_HOME에 SDK 폴더를 주세요(AGENTS.md "모바일 앱").'
  }
  (Resolve-Path -LiteralPath $sdk).Path
}

# SDK build-tools 중 apksigner·aapt2가 있는 가장 높은 버전 폴더
function Get-AndroidBuildTools([string]$Sdk) {
  $dirs = @(Get-ChildItem -LiteralPath (Join-Path $Sdk 'build-tools') -Directory -ErrorAction SilentlyContinue |
    Where-Object { (Test-Path -LiteralPath (Join-Path $_.FullName 'apksigner.bat')) -and (Test-Path -LiteralPath (Join-Path $_.FullName 'aapt2.exe')) } |
    Sort-Object { try { [version]($_.Name -replace '-.*$', '') } catch { [version]'0.0' } } -Descending)
  if ($dirs.Count -eq 0) { Fail "SDK build-tools에 apksigner·aapt2가 없습니다: $Sdk\build-tools (sdkmanager로 build-tools를 설치하세요)" }
  $dirs[0].FullName
}

# JDK 도구(keytool 등): JAVA_HOME\bin, 없으면 PATH
function Get-JavaTool([string]$Name) {
  if ($env:JAVA_HOME) {
    $p = Join-Path $env:JAVA_HOME "bin\$Name.exe"
    if (Test-Path -LiteralPath $p) { return $p }
  }
  $cmd = Get-Command "$Name.exe" -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  Fail "$Name 을(를) 찾지 못했습니다. 환경 변수 JAVA_HOME에 JDK 21 폴더를 주세요."
}

# 안드로이드 릴리스 서명 키 properties 파일(storeFile, storePassword, keyAlias, keyPassword)을 읽는다.
# 순서: 인자 > DONGSI_ANDROID_KEYSTORE > %USERPROFILE%\.tauri\dongsi-android.properties. storeFile이 상대 경로면 그 파일 기준.
# 저장소 안의 키는 거절한다. 비밀번호는 출력하지 않는다.
function Get-AndroidReleaseKey([string]$Path, [string]$Repo) {
  if (-not $Path) { $Path = $env:DONGSI_ANDROID_KEYSTORE }
  if (-not $Path) { $Path = Join-Path $env:USERPROFILE '.tauri\dongsi-android.properties' }
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    Fail "안드로이드 서명 키 설정 파일이 없습니다: $Path (-AndroidKeystore 또는 DONGSI_ANDROID_KEYSTORE로 주거나 그 위치에 두세요. AGENTS.md `"안드로이드 서명 키`")"
  }
  $Path = (Resolve-Path -LiteralPath $Path).Path
  $props = @{}
  foreach ($line in [System.IO.File]::ReadAllLines($Path)) {
    if ($line -match '^\s*([^#!=:\s][^=:\s]*)\s*[=:]\s*(.*)$') {
      $props[$Matches[1]] = ($Matches[2].TrimEnd() -replace '\\(.)', '$1')
    }
  }
  foreach ($k in 'storeFile', 'storePassword', 'keyAlias', 'keyPassword') {
    if (-not $props[$k]) { Fail "안드로이드 서명 키 설정 파일에 $k 이(가) 없습니다: $Path" }
  }
  $store = $props['storeFile']
  if (-not [System.IO.Path]::IsPathRooted($store)) { $store = Join-Path (Split-Path -Parent $Path) $store }
  if (-not (Test-Path -LiteralPath $store -PathType Leaf)) { Fail "안드로이드 서명 키 파일이 없습니다: $store ($Path 의 storeFile)" }
  $store = (Resolve-Path -LiteralPath $store).Path
  $root = (Resolve-Path -LiteralPath $Repo).Path.TrimEnd('\') + '\'
  foreach ($f in $Path, $store) {
    if ($f.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) { Fail "서명 키를 저장소 안에 두지 마세요: $f" }
  }
  [pscustomobject]@{ PropertiesPath = $Path; StoreFile = $store; StorePassword = $props['storePassword']; KeyAlias = $props['keyAlias']; KeyPassword = $props['keyPassword'] }
}

# 키 저장소에 든 서명 인증서의 SHA-256(소문자 16진수, 콜론 없음). 비밀번호는 환경 변수로 넘긴다(명령줄에 남지 않게).
function Get-AndroidKeyCertSha256([string]$Keytool, $Key) {
  $env:DONGSI_KS_PASS = $Key.StorePassword
  try {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = @(& $Keytool -list -v -keystore $Key.StoreFile -alias $Key.KeyAlias -storepass:env DONGSI_KS_PASS 2>&1 | ForEach-Object { [string]$_ })
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
  } finally { Remove-Item Env:DONGSI_KS_PASS -ErrorAction SilentlyContinue }
  if ($code -ne 0) { Fail "안드로이드 서명 키를 열지 못했습니다(별칭 $($Key.KeyAlias), 비밀번호 또는 파일을 확인하세요): $($Key.StoreFile)" }
  $line = $out | Where-Object { $_ -match '^\s*SHA256:\s*([0-9A-Fa-f:]+)\s*$' } | Select-Object -First 1
  if (-not $line) { Fail '안드로이드 서명 키의 인증서 지문(SHA256)을 읽지 못했습니다.' }
  ($line -replace '^\s*SHA256:\s*', '' -replace ':', '').Trim().ToLowerInvariant()
}

# APK 확인: apksigner verify(v2 이상 서명, 서명자 하나, 인증서가 안드로이드 서명 키와 같음), aapt2로 패키지 이름·versionName.
function Test-AndroidApk([string]$BuildTools, [string]$Apk, [string]$ExpectedCert, [string]$Package, [string]$Version) {
  $apksigner = Join-Path $BuildTools 'apksigner.bat'
  $aapt2 = Join-Path $BuildTools 'aapt2.exe'
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $verify = @(& $apksigner verify --verbose --print-certs $Apk 2>&1 | ForEach-Object { [string]$_ })
  $vcode = $LASTEXITCODE
  $badging = @(& $aapt2 dump badging $Apk 2>&1 | ForEach-Object { [string]$_ })
  $bcode = $LASTEXITCODE
  $ErrorActionPreference = $prev
  if ($vcode -ne 0) { Fail ("apksigner verify가 실패했습니다: " + (($verify | Select-Object -First 5) -join ' / ')) }
  if (-not ($verify | Where-Object { $_ -match 'Verified using v(2|3|3\.1) scheme.*: true' })) { Fail 'APK가 v2 이상 서명(APK Signature Scheme v2/v3)으로 확인되지 않았습니다.' }
  # --verbose 출력은 서명 방식별로 "V2 Signer: certificate SHA-256 digest: <16진수>"처럼 적는다(v2·v3이 같이 있으면 같은 인증서가 두 번 나온다).
  $signers = $verify | Where-Object { $_ -match '^Number of signers:\s*(\d+)' } | ForEach-Object { [int]($_ -replace '^.*:\s*', '') } | Select-Object -First 1
  $certs = @($verify | Where-Object { $_ -match 'Signer( #\d+)?:? certificate SHA-256 digest:\s*[0-9a-f]+' } | ForEach-Object { ($_ -replace '^.*digest:\s*', '').Trim() } | Sort-Object -Unique)
  if ($signers -ne 1 -or $certs.Count -ne 1) { Fail "APK 서명자가 하나가 아닙니다(서명자 $signers, 인증서 $($certs.Count))." }
  if ($certs[0] -ne $ExpectedCert) { Fail "APK 서명 인증서가 안드로이드 서명 키와 다릅니다(APK $($certs[0]), 키 $ExpectedCert). 이 APK로는 설치한 앱을 업데이트할 수 없습니다." }
  if ($bcode -ne 0) { Fail 'aapt2 dump badging이 실패했습니다.' }
  $pkgLine = $badging | Where-Object { $_ -like 'package:*' } | Select-Object -First 1
  if ($pkgLine -notmatch "\sname='([^']+)'.*?\sversionCode='(\d+)'.*?\sversionName='([^']+)'") { Fail "APK 패키지 정보를 읽지 못했습니다: $pkgLine" }
  if ($Matches[1] -ne $Package) { Fail "APK 패키지 이름이 $Package 이 아닙니다: $($Matches[1])" }
  if ($Matches[3] -ne $Version) { Fail "APK versionName($($Matches[3]))이 앱 버전($Version)과 다릅니다." }
  Write-Host "[점검] $Package $Version (versionCode $($Matches[2])), v2 이상 서명, 서명 인증서 SHA-256 $($certs[0])" -ForegroundColor Green
}

# 지울 폴더가 Parent 바로 아래이고 링크(정션 등)가 없을 때만 지운다(정션을 따라가 다른 곳을 지우지 않게).
function Remove-OutputDir([string]$Path, [string]$Parent) {
  if (-not (Test-Path -LiteralPath $Path)) { return }
  if ((Split-Path -Parent $Path) -ne $Parent) { Fail "지우려는 폴더가 예상 위치가 아닙니다: $Path" }
  $links = @(Get-ChildItem -LiteralPath $Path -Recurse -Force -Attributes ReparsePoint -ErrorAction SilentlyContinue)
  if ($links.Count -gt 0) { Fail "폴더에 링크가 있어 지우지 않습니다: $($links[0].FullName)" }
  Remove-Item -LiteralPath $Path -Recurse -Force
}

# 배포물에 함께 넣는 라이선스 파일: LICENSE, THIRD_PARTY_NOTICES.md, licenses\(FFmpeg 구성 요소, FFmpeg-BUILDINFO.md, Pretendard)
function Copy-LicenseFiles([string]$Repo, $Ff, [string]$Dest) {
  Copy-Item -LiteralPath (Join-Path $Repo 'LICENSE') -Destination $Dest
  Copy-Item -LiteralPath (Join-Path $Repo 'THIRD_PARTY_NOTICES.md') -Destination $Dest
  $destLic = Join-Path $Dest 'licenses'
  Copy-Item -LiteralPath $Ff.LicDir -Destination $destLic -Recurse
  if ($Ff.BuildInfo) { Copy-Item -LiteralPath $Ff.BuildInfo -Destination (Join-Path $destLic 'FFmpeg-BUILDINFO.md') }
  Copy-Item -LiteralPath (Join-Path $Repo 'apps\desktop\static\licenses\Pretendard-OFL-1.1.txt') -Destination $destLic
}

# README.txt(UTF-8 BOM). Kind: portable(zip을 풀어 쓰는 폴더) / installer(설치 폴더)
function Write-ReleaseReadme([string]$Path, [string]$Version, $Ff, [string]$Kind, [bool]$DebugBuild = $false) {
  $nl = [Environment]::NewLine
  $dllList = ($Ff.Dlls | ForEach-Object { '  ' + $_.Name }) -join $nl
  $bundle = $Ff.Bundle
  $debugNote = ''
  if ($DebugBuild) { $debugNote = $nl + '※ 디버그 빌드입니다. 테스트 패턴 방송 같은 개발용 기능이 들어 있고, 배포용이 아닙니다.' + $nl }
  if ($Kind -eq 'installer') {
    $title = "dongsi $Version (Windows x64)"
    $intro = '설치 파일(dongsi-' + $Version + '-windows-x64-setup.exe)로 설치한 폴더입니다. 기본 위치는 %LOCALAPPDATA%\dongsi 입니다.'
    $run = '- 시작 메뉴의 "동시"를 실행합니다(윈도우 검색에 "동시"나 "dongsi"를 입력해도 됩니다). Windows 11에는 WebView2 런타임이 들어 있습니다(없으면 설치 중에 받습니다).' + $nl +
           '- 새 버전이 나오면 앱 위쪽의 업데이트 단추를 눌러 올립니다(내려받아 설치하고 다시 시작합니다).' + $nl +
           '- 이 폴더의 DLL 파일(아래 목록)은 FFmpeg입니다. dongsi.exe와 같은 폴더에 있어야 실행됩니다.'
    $place = '설치 폴더의 같은 이름 파일에 덮어쓰면 됩니다. 앱을 다시 만들 필요가 없습니다. 앱을 다시 설치하거나 새 버전으로 올리면 원래 DLL로 돌아갑니다.'
  } else {
    $title = "dongsi $Version 포터블 (Windows x64)"
    $intro = '설치 파일이 아닙니다. 폴더 전체를 원하는 곳에 풀고 dongsi.exe를 실행하세요.'
    $run = '- dongsi.exe를 실행합니다. Windows 11에는 WebView2 런타임이 들어 있습니다(없으면 Microsoft에서 설치).' + $nl +
           '- 새 버전이 나오면 앱 위쪽의 업데이트 단추가 릴리스 페이지를 엽니다. 이 폴더는 스스로 바뀌지 않습니다.' + $nl +
           '- dongsi.exe 옆의 DLL 파일(아래 목록)은 FFmpeg입니다. exe와 같은 폴더에 있어야 실행됩니다.'
    $place = 'dongsi.exe 옆의 같은 이름 파일에 덮어쓰면 됩니다. 앱을 다시 만들 필요가 없습니다.'
  }
  $readme = @"
$title
$('=' * 32)
$debugNote
$intro

[실행]
$run
$dllList
- 앱 데이터(설정, 서버 목록)는 %APPDATA%\com.dongsi.desktop\ 에 저장됩니다. 지우면 처음 실행한 상태가 됩니다.
- 기본 포트는 7884입니다(TCP: 시그널링, UDP: 미디어와 로컬 감지). 방화벽에서 허용해야 할 수 있습니다.

[라이선스]
- dongsi는 MIT 라이선스입니다(LICENSE 파일).
- 이 프로그램은 LGPL 2.1 이상으로 배포되는 FFmpeg를 사용합니다. FFmpeg는 GPL·nonfree 부품 없이 만든 LGPL 빌드이고, 공유 라이브러리(DLL)로 연결됩니다.
  FFmpeg는 FFmpeg 개발자들의 소프트웨어이며 dongsi가 소유한 코드가 아닙니다. 프로젝트: https://ffmpeg.org/
- 그 밖의 제3자 소프트웨어(FFmpeg 안의 라이브러리, 글꼴, Rust·npm 라이브러리)의 라이선스는 THIRD_PARTY_NOTICES.md와 licenses 폴더에 있습니다.
  앱의 "설정 > 이 앱 > 제3자 고지 > 보기"에서도 볼 수 있습니다.

[FFmpeg 소스]
- FFmpeg 소스 묶음(이 DLL을 만든 소스, 빌드 방법 포함)은 https://github.com/YubinMoon/dongsi/releases 의 릴리스 첨부 파일로 있습니다.
  파일 이름: $($bundle.file)
  SHA-256: $($bundle.sha256)
- 같은 DLL을 다시 만드는 방법은 저장소(https://github.com/YubinMoon/dongsi)의 scripts/ffmpeg 폴더와 docs/licensing.md에 있습니다.

[FFmpeg DLL 바꾸기]
- LGPL에 따라 FFmpeg DLL을 수정한 버전이나 호환되는 다른 빌드로 바꿀 수 있습니다.
- 소스 묶음으로 직접 만든 DLL(이름과 FFmpeg 주 버전이 같아야 함)을 $place
- DLL의 이름이나 ABI가 다르면 앱이 시작하지 못할 수 있습니다. 문제가 생기면 원래 DLL로 되돌리세요.
"@
  [System.IO.File]::WriteAllText($Path, $readme, (New-Object System.Text.UTF8Encoding($true)))
}
