import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Ambil Supabase URL + anon key dari android/local.properties bila ada,
// kalau tidak pakai project bawaan katalog-sepatu.
val localProps = Properties().apply {
    val f = rootProject.file("local.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
val supabaseUrl = localProps.getProperty("SUPABASE_URL", "https://psqoiotvsjdcrehqnnox.supabase.co")
val supabaseAnonKey = localProps.getProperty("SUPABASE_ANON_KEY", "")
// Kunci Gemini bawaan APK: dari env CI (secret GEMINI_API_KEY) atau local.properties.
// Dikosongkan = aplikasi tetap jalan penuh tanpa kunci (generator memakai latar studio otomatis).
val geminiKey = (System.getenv("GEMINI_API_KEY") ?: localProps.getProperty("GEMINI_API_KEY", ""))
    .replace(Regex("[^A-Za-z0-9_\\-]"), "")

android {
    namespace = "com.sepatukita.katalog"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.sepatukita.katalog"
        minSdk = 24
        targetSdk = 35
        versionCode = 19
        versionName = "1.1.17"

        buildConfigField("String", "SUPABASE_URL", "\"$supabaseUrl\"")
        buildConfigField("String", "SUPABASE_ANON_KEY", "\"$supabaseAnonKey\"")
        buildConfigField("String", "GEMINI_API_KEY", "\"$geminiKey\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true; buildConfig = true }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.6")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // Coil — memuat foto produk dari internet / assets lokal
    implementation("io.coil-kt:coil-compose:2.7.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
