plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.rodolpho.ad5xstudio"
    compileSdk = 36
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    defaultConfig {
        applicationId = "com.rodolpho.ad5xstudio"
        minSdk = 26
        targetSdk = 35
        versionCode = 22
        versionName = "2.9.0"
    }
}


dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.microsoft.onnxruntime:onnxruntime-android:1.20.0")
}

// Exporta um APK com nome amigável para instalação e compartilhamento.
tasks.register<Copy>("exportFoxDebugApk") {
    dependsOn("assembleDebug")
    from(layout.buildDirectory.file("outputs/apk/debug/app-debug.apk"))
    into(rootProject.layout.projectDirectory.dir("outputs"))
    rename { "Fox_3D_Studio_2_9_0_debug.apk" }
}
