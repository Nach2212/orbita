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
        // App oficial: va AL LADO de la versión 2.0 del PC (cl.nacho.orbita), con otro nombre de paquete y su propia firma.
        create("completa") {
            dimension = "red"
            applicationId = "cl.nacho.orbita.app"
            versionCode = 13
            versionName = "3.9.1"
        }
    }

    // la variante completa lleva adentro las pantallas de Órbita (las mismas de la raíz del repo)
    sourceSets.getByName("completa").assets.srcDir("build/pantallas")

    // Firma: con FIRMA_ARCHIVO y FIRMA_CLAVE (secretos de GitHub) usa la llave oficial, que nunca entra al repo.
    // Sin ellos usa firma/prueba.keystore, pública y solo para probar: cambiar de una a otra pide desinstalar una vez.
    signingConfigs {
        create("orbita") {
            val oficial = System.getenv("FIRMA_ARCHIVO")
            if (oficial != null) {
                storeFile = file(oficial)
                storePassword = System.getenv("FIRMA_CLAVE")
                keyAlias = "orbita"
                keyPassword = System.getenv("FIRMA_CLAVE")
            } else {
                storeFile = rootProject.file("firma/prueba.keystore")
                storePassword = "android"
                keyAlias = "prueba"
                keyPassword = "android"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("orbita")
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
    testImplementation("org.json:json:20240303")   // org.json de verdad para los tests en el PC (el de Android es solo de mentira ahí)
}
