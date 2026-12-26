package cl.nacho.orbita.poc.red

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.addCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import cl.nacho.orbita.poc.MainActivity
import cl.nacho.orbita.poc.health.HealthSyncManager
import cl.nacho.orbita.poc.health.HealthSyncScheduler
import cl.nacho.orbita.poc.util.EstadoSalud
import java.io.ByteArrayInputStream
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/** Órbita completa. Las pantallas van dentro del APK; los datos los pide el teléfono con su llave. */
class OrbitaActivity : AppCompatActivity() {

    private lateinit var web: WebView
    private var pidioConectar = false
    private val portapapeles by lazy { getSystemService(CLIPBOARD_SERVICE) as ClipboardManager }

    private val pedirPermisosSalud: ActivityResultLauncher<Set<String>> =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) {
            Nube.enviarPendientes(applicationContext)   // el sueño también pudo quedar permitido
            web.evaluateJavascript("dispatchEvent(new Event('orbita-salud'))", null)
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        HealthSyncScheduler.programar(this)
        portapapeles
        web = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS   // lo que se escribe aquí no se ofrece guardar en Google ni Samsung
            webViewClient = Pantallas()
            addJavascriptInterface(Puente(), "OrbitaNativo")
        }
        val marco = FrameLayout(this).apply { addView(web) }
        ViewCompat.setOnApplyWindowInsetsListener(marco) { v, i ->
            val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(marco)
        onBackPressedDispatcher.addCallback(this) { if (web.canGoBack()) web.goBack() else finish() }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val vista = vistaPedida()
        if (vista == null || web.url == null) return
        // si ya estaba en esa sección, igual vuelve arriba: tocar un aviso siempre hace algo
        web.evaluateJavascript("if(location.hash==='#$vista')dispatchEvent(new Event('hashchange'));else location.hash='$vista'", null)
    }

    override fun onResume() {
        super.onResume()
        if (Conexion(this).cliente() != null) {
            if (web.url == null) web.loadUrl("$ORIGEN/index.html#" + (vistaPedida() ?: "hoy"))
        } else if (!pidioConectar) {
            pidioConectar = true
            startActivity(Intent(this, MainActivity::class.java))
        } else {
            finish()
        }
    }

    /** Al salir, los widgets se ponen al día con lo que se haya cambiado. */
    override fun onStop() {
        super.onStop()
        if (web.url != null) Nube.enviarPendientes(applicationContext)
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    private fun vistaPedida() = intent.getStringExtra(VISTA)?.takeIf { it in VISTAS }

    private inner class Puente {
        @JavascriptInterface
        fun pedir(id: Int, cuerpo: String) {
            lifecycleScope.launch {
                val r = withContext(Dispatchers.IO) { Conexion(applicationContext).cliente()?.pasar(cuerpo) } ?: """{"ok":false,"error":"sin_acceso"}"""
                Cliente.huellaAnotada(cuerpo, r)?.let { Avisos.quitarEntreno(applicationContext, it) }
                web.evaluateJavascript("__orbitaRespuesta($id, ${JSONObject.quote(r)})", null)
            }
        }

        /** Cómo van los entrenos y el sueño en este celular, para la vista Ejercicio. */
        @JavascriptInterface
        fun salud(): String = EstadoSalud.json(applicationContext)

        /** Avisos del banco resueltos desde la notificación: la pantalla los saca de "Por revisar" sin esperar al cerebro. */
        @JavascriptInterface
        fun revisados(): String = Revisados.json(applicationContext)

        /** Pestaña Salud: sueño por partes, pulso y pasos. Se lee aquí y se entrega a la pantalla; no pasa por el cerebro. */
        @JavascriptInterface
        fun leerSalud() {
            lifecycleScope.launch {
                val r = withContext(Dispatchers.IO) { Salud.leer(applicationContext) }
                web.evaluateJavascript("window.__orbitaSalud&&__orbitaSalud(${JSONObject.quote(r)})", null)
            }
        }

        @JavascriptInterface
        fun permisosSalud() = runOnUiThread {
            if (HealthConnectClient.getSdkStatus(this@OrbitaActivity) != HealthConnectClient.SDK_AVAILABLE) ajustes()
            else pedirPermisosSalud.launch(HealthSyncManager.permisosARequerir(HealthConnectClient.getOrCreate(this@OrbitaActivity)))
        }

        /** Ficha médica: se lee y se guarda solo en este celular (FichaMedica). */
        @JavascriptInterface
        fun ficha(): String = FichaMedica.leer(applicationContext)

        /** Lo copiado, solo cuando él toca "Pegar mi ficha". No se guarda: queda en el formulario hasta que toque Guardar. */
        @JavascriptInterface
        fun copiado(): String = try {
            portapapeles.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.text?.toString().orEmpty().take(5000)
        } catch (e: RuntimeException) { "" }

        @JavascriptInterface
        fun guardarFicha(texto: String): Boolean = FichaMedica.guardar(applicationContext, texto)

        @JavascriptInterface
        fun ajustes() = runOnUiThread { startActivity(Intent(this@OrbitaActivity, MainActivity::class.java)) }
    }

    /** Solo se cargan archivos del APK (y la tipografía de Google). Los enlaces se abren en el navegador. */
    private inner class Pantallas : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val u = request.url
            if (u.scheme == "https" && u.host in TIPOGRAFIA) return null
            val ruta = u.path.orEmpty().trimStart('/')
            if (u.host != HOST || ".." in ruta) return nada()
            return try {
                val tipo = when (ruta.substringAfterLast('.')) {
                    "html" -> "text/html"
                    "js" -> "text/javascript"
                    "css" -> "text/css"
                    "svg" -> "image/svg+xml"
                    "png" -> "image/png"
                    else -> "application/json"
                }
                WebResourceResponse(tipo, if (tipo == "image/png") null else "utf-8", assets.open("orbita/$ruta"))
            } catch (e: IOException) {
                nada()
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val u = request.url
            if (u.host == HOST) return false
            if (request.hasGesture() && (u.scheme == "https" || u.scheme == "http")) {
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (e: ActivityNotFoundException) { /* no hay navegador */ }
            }
            return true
        }

        private fun nada() = WebResourceResponse("text/plain", "utf-8", 404, "No existe", emptyMap(), ByteArrayInputStream(ByteArray(0)))
    }

    companion object {
        /** Dirección que Google reserva para páginas que van dentro de una app: nunca sale a internet. */
        private const val HOST = "appassets.androidplatform.net"
        private const val ORIGEN = "https://$HOST"
        private const val VISTA = "vista"
        private val VISTAS = setOf("hoy", "casa", "finanzas", "ejercicio", "ejercicio/salud", "proyectos", "proyectos/fondos", "estado", "revisar")
        private val TIPOGRAFIA = setOf("fonts.googleapis.com", "fonts.gstatic.com")

        fun abrir(context: Context, vista: String): Intent = Intent(context, OrbitaActivity::class.java).putExtra(VISTA, vista)
    }
}
