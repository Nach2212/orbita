package cl.nacho.orbita.poc.red

import android.Manifest
import android.content.Context
import android.os.Build
import android.text.InputType
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import cl.nacho.orbita.poc.ui.Colores
import cl.nacho.orbita.poc.ui.Fila
import cl.nacho.orbita.poc.ui.Pantalla
import cl.nacho.orbita.poc.util.EstadoSalud
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Instant
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Variante completa: lo que se guarda en el teléfono también va al cerebro, si está conectado. */
object Nube {
    const val NOTA = "Los avisos del banco y tus entrenos van a tu Órbita. Las claves y los números de tarjeta se descartan aquí, antes de salir."

    /** Pide una ronda. Si ya hay una corriendo no la corta (antes REPLACE la cancelaba a medio leer el sueño): la marca para otra vuelta. */
    fun enviarPendientes(context: Context) {
        if (Conexion(context).cliente() == null) return
        otraRonda(context, true)
        WorkManager.getInstance(context).enqueueUniqueWork("orbita_envio", ExistingWorkPolicy.KEEP,
            OneTimeWorkRequestBuilder<EnvioWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
                .build())
    }

    /** Marca o lee (y borra) el pedido de otra ronda mientras una está corriendo. */
    fun otraRonda(context: Context, marcar: Boolean) =
        context.getSharedPreferences("orbita_red_ronda", Context.MODE_PRIVATE).edit().putBoolean("otra", marcar).commit()

    fun otraRonda(context: Context): Boolean {
        val p = context.getSharedPreferences("orbita_red_ronda", Context.MODE_PRIVATE)
        val hay = p.getBoolean("otra", false)
        if (hay) p.edit().putBoolean("otra", false).commit()
        return hay
    }

    fun seccion(act: AppCompatActivity, p: Pantalla): () -> Unit {
        val con = Conexion(act)
        val pedirAvisos = act.registerForActivityResult(ActivityResultContracts.RequestPermission()) {}
        lateinit var fila: Fila
        lateinit var ultimo: Fila
        lateinit var error: TextView
        lateinit var probar: TextView
        lateinit var abrir: TextView
        lateinit var sueno: Fila
        lateinit var suenoNota: TextView

        fun pintar() {
            val conectado = con.cliente() != null
            fila.poner(if (!conectado) "Falta conectar" else if (con.error.isNotBlank()) "Con error" else "Listo", aviso = !conectado || con.error.isNotBlank())
            ultimo.poner(if (con.ultimoEnvio == 0L) "Nunca" else TiempoChile.corto(Instant.ofEpochMilli(con.ultimoEnvio)))
            error.text = con.error
            error.visibility = if (con.error.isBlank()) View.GONE else View.VISIBLE
            probar.visibility = if (conectado) View.VISIBLE else View.GONE
            abrir.visibility = probar.visibility
            val (texto, aviso, nota) = estadoSueno(act)
            sueno.poner(texto, aviso)
            suenoNota.text = nota
            suenoNota.visibility = if (nota.isBlank()) View.GONE else View.VISIBLE
        }
        fun enviarAhora() {
            probar.isEnabled = false
            probar.text = "Probando…"
            act.lifecycleScope.launch {
                EnvioWorker.correr(act.applicationContext)
                probar.isEnabled = true
                probar.text = PROBAR
                pintar()
            }
        }

        p.seccion("Conexión con Órbita")
        fila = p.fila("Cerebro") {
            if (con.cliente() != null) desconectar(act, con) { pintar() } else conectar(act, con) {
                if (Build.VERSION.SDK_INT >= 33) pedirAvisos.launch(Manifest.permission.POST_NOTIFICATIONS)
                pintar()
                enviarAhora()
            }
        }
        ultimo = p.fila("Último envío")
        error = p.texto(color = Colores.aviso)
        probar = p.accion(PROBAR) { enviarAhora() }
        abrir = p.accion("Abrir Órbita") { act.startActivity(OrbitaActivity.abrir(act, "hoy")); act.finish() }
        p.seccion("Widgets")
        val pct = p.texto("Fondo: ${Widgets.opacidad(act)} %")
        p.barra("Opacidad del fondo (el planeta y el texto no cambian)", Widgets.opacidad(act),
            alMover = { pct.text = if (it >= 100) "Fondo: sólido" else if (it == 0) "Fondo: transparente" else "Fondo: $it %" },
            alSoltar = { Widgets.ponerOpacidad(act, it); Widgets.pintar(act) })
        p.seccion("Sueño del reloj")
        sueno = p.fila("Última noche")
        suenoNota = p.texto()
        return { pintar() }
    }

    /** "6,4 h (24-12)", si hay aviso, y qué hacer. */
    private fun estadoSueno(c: Context): Triple<String, Boolean, String> {
        val error = EstadoSalud.suenoError(c)
        val noche = EstadoSalud.suenoNoche(c)
        val texto = if (noche.isBlank()) "Sin datos" else String.format("%.1f h", EstadoSalud.suenoHoras(c)).replace('.', ',') + " (" + noche.substring(8, 10) + "-" + noche.substring(5, 7) + ")"
        val leido = EstadoSalud.suenoUltimaOk(c).takeIf { it > 0 }?.let { "Leído del reloj: " + TiempoChile.corto(Instant.ofEpochMilli(it)) + "." } ?: ""
        val enviado = EstadoSalud.suenoUltimoEnvio(c).takeIf { it > 0 }?.let { " Enviado a Órbita: " + TiempoChile.corto(Instant.ofEpochMilli(it)) + "." } ?: ""
        val nota = when {
            error.isNotBlank() -> error
            noche.isBlank() && leido.isNotBlank() -> "$leido Samsung Health no ha pasado ninguna noche. En Samsung Health, Ajustes, Health Connect: deja Sueño activado."
            noche.isBlank() -> "Se lee cuando el celular manda a Órbita (cada 15 minutos o con Enviar ahora)."
            else -> leido + enviado
        }
        return Triple(texto, error.isNotBlank(), nota)
    }

    private fun conectar(act: AppCompatActivity, con: Conexion, listo: () -> Unit) {
        // js/config.js trae la dirección de la Órbita web, que es otra implementación del cerebro y no conoce las llaves del celular
        val deLaWeb = runCatching { act.assets.open("orbita/js/config.js").bufferedReader().use { urlDeConfig(it.readText()) } }.getOrDefault("")
        val url = EditText(act).apply { hint = "Dirección del cerebro (/exec)"; inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI }
        val llave = EditText(act).apply { hint = "Llave del celular"; inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD }
        val margen = (20 * act.resources.displayMetrics.density).toInt()
        val caja = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(margen, 0, margen, 0); addView(url); addView(llave) }
        val d = AlertDialog.Builder(act).setTitle("Conectar con Órbita").setView(caja).setPositiveButton("Conectar", null).setNegativeButton("Cancelar", null).show()
        val boton = d.getButton(AlertDialog.BUTTON_POSITIVE)
        boton.setOnClickListener {
            val u = url.text.toString().trim()
            val k = llave.text.toString().trim()
            if (!Cliente.urlValida(u)) {
                url.error = "Tiene que ser de script.google.com y terminar en /exec"
                return@setOnClickListener
            }
            if (deLaWeb.isNotEmpty() && u == deLaWeb) {
                url.error = "Esa es la dirección de la Órbita web. El celular usa otra: la de la implementación nueva del cerebro."
                return@setOnClickListener
            }
            boton.isEnabled = false
            act.lifecycleScope.launch {
                // primero se prueba, después se guarda
                when (val r = withContext(Dispatchers.IO) { Cliente(u, k).llamar("resumen") }) {
                    is Cliente.Respuesta.Bien -> { con.guardar(u, k); d.dismiss(); listo() }
                    is Cliente.Respuesta.Mal -> { boton.isEnabled = true; llave.error = r.mensaje }
                }
            }
        }
    }

    private fun desconectar(act: AppCompatActivity, con: Conexion, listo: () -> Unit) {
        AlertDialog.Builder(act)
            .setMessage("¿Desconectar este celular? Los avisos seguirán guardándose aquí, pero no llegarán a Órbita.")
            .setPositiveButton("Desconectar") { _, _ -> con.desconectar(); Widgets.pintar(act); listo() }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    /** CEREBRO_URL de js/config.js (la de la Órbita web), si es válida; si no, vacío. Sirve para rechazarla al conectar el celular. */
    fun urlDeConfig(js: String): String =
        Regex("""CEREBRO_URL:\s*'([^']+)'""").find(js)?.groupValues?.get(1)?.takeIf { Cliente.urlValida(it) }.orEmpty()

    private const val PROBAR = "Enviar ahora"
}
