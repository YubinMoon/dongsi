import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("rust")
}

val tauriProperties = Properties().apply {
    val propFile = file("tauri.properties")
    if (propFile.exists()) {
        propFile.inputStream().use { load(it) }
    }
}

// 릴리스 서명 키(AGENTS.md "안드로이드 서명 키", docs/licensing.md 5절). 키와 비밀번호는 저장소 밖의 properties 파일에 둔다:
// 환경 변수 DONGSI_ANDROID_KEYSTORE(properties 파일 경로), 없으면 %USERPROFILE%\.tauri\dongsi-android.properties.
// 파일에는 storeFile(상대 경로면 그 파일이 있는 폴더 기준), storePassword, keyAlias, keyPassword를 둔다.
// 모든 버전을 같은 키로 서명해야 설치한 앱이 업데이트된다. 없으면 디버그 빌드는 그대로 되고 릴리스 빌드만 멈춘다.
class ReleaseKey(val storeFile: File, val storePassword: String, val keyAlias: String, val keyPassword: String)

/** 서명 키를 읽는다. 쓸 수 없으면 (null, 이유). */
fun loadReleaseKey(file: File): Pair<ReleaseKey?, String?> {
    if (!file.isFile) {
        return null to "릴리스 서명 키 설정 파일이 없습니다: $file (DONGSI_ANDROID_KEYSTORE로 경로를 주거나 그 위치에 두세요. AGENTS.md \"안드로이드 서명 키\")"
    }
    val props = Properties().apply { file.inputStream().use { load(it) } }
    val missing = listOf("storeFile", "storePassword", "keyAlias", "keyPassword").filter { props.getProperty(it).isNullOrBlank() }
    if (missing.isNotEmpty()) {
        return null to "릴리스 서명 키 설정 파일에 값이 없습니다(${missing.joinToString()}): $file"
    }
    val store = File(props.getProperty("storeFile").trim()).let { if (it.isAbsolute) it else File(file.parentFile, it.path) }
    if (!store.isFile) {
        return null to "릴리스 서명 키 파일이 없습니다: $store ($file 의 storeFile)"
    }
    return ReleaseKey(store, props.getProperty("storePassword"), props.getProperty("keyAlias").trim(), props.getProperty("keyPassword")) to null
}

val releaseKeyFile: File = System.getenv("DONGSI_ANDROID_KEYSTORE")?.takeIf { it.isNotBlank() }?.let { File(it) }
    ?: File(System.getProperty("user.home"), ".tauri/dongsi-android.properties")
val releaseKeyLoaded = loadReleaseKey(releaseKeyFile)
val releaseKey: ReleaseKey? = releaseKeyLoaded.first
val releaseKeyProblem: String? = releaseKeyLoaded.second

android {
    compileSdk = 37
    namespace = "com.dongsi.mobile"
    defaultConfig {
        manifestPlaceholders["usesCleartextTraffic"] = "false"
        applicationId = "com.dongsi.mobile"
        minSdk = 26
        targetSdk = 37
        versionCode = tauriProperties.getProperty("tauri.android.versionCode", "1").toInt()
        versionName = tauriProperties.getProperty("tauri.android.versionName", "1.0")
    }
    signingConfigs {
        releaseKey?.let { key ->
            create("release") {
                storeFile = key.storeFile
                storePassword = key.storePassword
                keyAlias = key.keyAlias
                keyPassword = key.keyPassword
            }
        }
    }
    buildTypes {
        getByName("debug") {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            isDebuggable = true
            isJniDebuggable = true
            isMinifyEnabled = false
            packaging {
                jniLibs.keepDebugSymbols.add("*/arm64-v8a/*.so")
                jniLibs.keepDebugSymbols.add("*/armeabi-v7a/*.so")
                jniLibs.keepDebugSymbols.add("*/x86/*.so")
                jniLibs.keepDebugSymbols.add("*/x86_64/*.so")
            }
        }
        getByName("release") {
            if (releaseKey != null) signingConfig = signingConfigs.getByName("release")
            optimization {
               enable = true
            }
            proguardFiles(
                *fileTree(".") {
                  include("**/*.pro")
                  exclude("build/**")
                }.files.toTypedArray()
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    buildFeatures {
        buildConfig = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_1_8
    }
}

rust {
    rootDirRel = "../../../"
}

// 서명 키 없이 릴리스를 만들려 하면 Gradle 작업을 시작하기 전에 멈춘다(서명 안 된 릴리스 APK를 만들지 않는다).
gradle.taskGraph.whenReady {
    val problem = releaseKeyProblem ?: return@whenReady
    if (allTasks.any { it.project == project && it.name.endsWith("Release") }) {
        throw GradleException(problem)
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.lifecycle:lifecycle-process:2.10.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.1.4")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.0")
}

apply(from = file("tauri.build.gradle.kts"))
