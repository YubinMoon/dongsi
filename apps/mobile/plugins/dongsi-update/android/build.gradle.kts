import org.jetbrains.kotlin.gradle.dsl.JvmTarget

// 앱(gen/android)이 tauri-build가 만든 설정으로 이 프로젝트를 포함한다. 플러그인 버전은 앱의 buildscript를 따른다.
plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.dongsi.update"
    compileSdk = 36

    defaultConfig {
        // Tauri 앱의 minSdk와 같다.
        minSdk = 24
        consumerProguardFiles("consumer-rules.pro")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_1_8
    }
}

dependencies {
    // ContextCompat.registerReceiver(RECEIVER_NOT_EXPORTED)는 core 1.9.0부터 있다.
    implementation("androidx.core:core-ktx:1.9.0")
    // ActivityResult(설정 화면에서 돌아온 것 받기), AppCompatActivity 수명 주기 콜백.
    implementation("androidx.appcompat:appcompat:1.6.0")
    implementation(project(":tauri-android"))
}
