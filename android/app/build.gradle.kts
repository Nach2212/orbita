plugins {
    id("com.android.application")
}

android {
    namespace = "cl.nacho.orbita.poc"
    compileSdk = 36

    defaultConfig {
        minSdk = 28
        targetSdk = 35
    }

    // prueba: sin permiso de internet, solo guarda en el teléfono. completa: además habla con el cerebro.
    flavorDimensions += "red"
    productFlavors {
        create("prueba") {
            dimension = "red"
            applicationId = "cl.nacho.orbita.poc"
            versionCode = 2
            versionName = "0.2-prueba"
        }
        create("completa") {
            dimension = "red"
            applicationId = "cl.nacho.orbita"
            versionCode = 2
            versionName = "2.0"
        }
    }

    // la variante completa lleva adentro las pantallas de Órbita (las mismas de la raíz del repo)
    sourceSets.getByName("completa").assets.srcDir("build/pantallas")

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

val copiarPantallas = tasks.register<Sync>("copiarPantallas") {
    from(rootDir.parentFile) {
        include("index.html", "css/**", "js/**", "icons/icon.svg", "icons/icon-192.png", "manifest.webmanifest")
    }
    into(layout.projectDirectory.dir("build/pantallas/orbita"))
}
tasks.named("preBuild") { dependsOn(copiarPantallas) }

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("androidx.health.connect:connect-client:1.1.0")
    testImplementation("junit:junit:4.13.2")
}
