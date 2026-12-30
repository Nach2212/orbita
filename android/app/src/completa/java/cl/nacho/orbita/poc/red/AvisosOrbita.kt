package cl.nacho.orbita.poc.red

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import cl.nacho.orbita.poc.R
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/**
 * Los avisos que antes mandaba ntfy (plan de entreno, K-PLER, prioridades…) llegan a la app nueva.
 * En cada ronda llegan junto con el resumen (o por avisos_pendientes, si el cerebro es de los de antes) → se muestra cada uno
 * UNA vez, aunque la ronda se repita → avisos_vistos.
 * Botones: solo plan_responder (el plan de entreno y la mantención de equipo). Cualquier otra acción que venga se ignora.
 * Con el teléfono bloqueado se ve solo "Aviso de Órbita", sin montos ni detalle.
 */
object AvisosOrbita {
    private const val CANAL = "orbita_avisos"
    private const val CANAL_URGENTE = "orbita_avisos_urgentes"
    val ACCIONES_PERMITIDAS = setOf("plan_responder")

    data class Boton(val texto: String, val accion: String, val datos: String)
    data class Aviso(val id: String, val titulo: String, val texto: String, val prioridad: String, val botones: List<Boton>,
                     val vence: Long = 0, val enlace: String = "", val tema: String = "")

    /** Lee la respuesta de avisos_pendientes. Lo que venga mal armado se salta; botones de otras acciones se descartan. */
    fun leer(json: String): List<Aviso> {
        val arr = runCatching { JSONObject(json).optJSONArray("avisos") }.getOrNull() ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val id = o.opt("id")?.toString()?.trim().orEmpty()
            if (id.isEmpty() || id == "null") return@mapNotNull null
            val bs = o.optJSONArray("botones") ?: JSONArray()
            val botones = (0 until bs.length()).mapNotNull { j ->
                val b = bs.optJSONObject(j) ?: return@mapNotNull null
                val accion = b.optString("accion")
                val texto = b.optString("texto").trim()
                if (accion !in ACCIONES_PERMITIDAS || texto.isEmpty()) null
                else Boton(texto.take(30), accion, (b.optJSONObject("datos") ?: JSONObject()).toString())
            }.take(3)                                              // Android muestra hasta 3 botones
            Aviso(id.take(80), o.optString("titulo").trim().ifEmpty { "Órbita" }.take(80), o.optString("texto").trim().take(500),
                o.optString("prioridad"), botones, o.optLong("vence", 0L), enlaceSeguro(o.optString("enlace")), o.optString("tema")).let(::explicar)
        }
    }

    /** A qué parte de la app lleva cada aviso al tocarlo. */
    fun destino(a: Aviso): String = when {
        a.tema == "revision" || a.titulo.startsWith("Revisa tus datos") -> "revisar"
        a.tema == "plan" && a.titulo.startsWith("Dormiste") -> "ejercicio/salud"   // el sueño vive en Salud
        a.tema == "plan" || a.tema == "respuesta" || a.tema == "equipo" -> "ejercicio"
        a.tema == "plazo" -> "proyectos/fondos"
        a.tema == "ocio" || a.tema == "cierre" || a.tema == "mes" -> "finanzas"
        a.tema == "aire" || a.tema == "aparato" -> "casa"
        a.tema == "fuentes" -> "estado"
        else -> "hoy"
    }

    /** El cerebro publicado mandaba a mirar una planilla o "Órbita", sin decir más. Ahora el toque abre la explicación. */
    fun explicar(a: Aviso): Aviso = a.copy(texto = a.texto
        .replace("Están en la pestaña Revisión.", "Toca para ver cuáles son y qué hacer.")
        .replace("sin datos. Revisa Órbita.", "sin datos. Toca para ver cuál."))

    /** ids nuevos según lo ya mostrado en este celular. */
    fun nuevos(avisos: List<Aviso>, yaMostrados: Set<String>) = avisos.filter { it.id !in yaMostrados }

    fun vencido(a: Aviso, ahoraMs: Long) = a.vence in 1 until ahoraMs

    /** Solo se abre un enlace a tus planillas o a tu Drive en Google; cualquier otro, se abre la app. */
    fun enlaceSeguro(u: String): String =
        u.trim().takeIf { Regex("""^https://(docs|drive)\.google\.com/[^\s]*$""").matches(it) }.orEmpty()

    /**
     * Si las notificaciones de la app (o un canal de avisos) están apagadas, no se piden: pedirlos le dice al cerebro
     * que la app los entrega, y el canal viejo (ntfy) se callaría.
     */
    fun sePuedenMostrar(context: Context): Boolean {
        if (!puede(context) || !NotificationManagerCompat.from(context).areNotificationsEnabled()) return false
        val nm = context.getSystemService(NotificationManager::class.java)
        return listOf(CANAL, CANAL_URGENTE).none { nm.getNotificationChannel(it)?.importance == NotificationManager.IMPORTANCE_NONE }
    }

    /** Ronda completa. Si el cerebro aún no conoce la acción, no hace nada ni deja error a la vista. */
    fun ronda(context: Context, cliente: Cliente) {
        ponerseAlDia(context, cliente)
        if (!sePuedenMostrar(context)) return
        val r = cliente.llamar("avisos_pendientes")            // Cliente manda un "pedido" nuevo en cada llamada
        if (r is Cliente.Respuesta.Bien) entregar(context, cliente, r.json)
    }

    /** Los que se mostraron pero no se alcanzó a decirle al cerebro. Va antes de pedir los que siguen. */
    fun ponerseAlDia(context: Context, cliente: Cliente) {
        val reg = Registro(context)
        reg.pendientesDeVisto().takeIf { it.isNotEmpty() }?.let { marcarVistos(cliente, reg, it) }
    }

    /** ¿El resumen trajo los avisos? El cerebro de antes no los manda ahí: en ese caso se piden aparte. */
    fun vienenEn(json: String): Boolean = runCatching { JSONObject(json).optJSONArray("avisos") != null }.getOrDefault(false)

    /** El resumen que se guarda en el celular, sin los avisos: esos ya tienen su lugar. */
    fun sinAvisos(json: String): String = if (!vienenEn(json)) json else JSONObject(json).apply { remove("avisos") }.toString()

    /** Muestra los que faltan y le dice al cerebro cuáles ya salieron. */
    fun entregar(context: Context, cliente: Cliente, json: String) {
        val reg = Registro(context)
        val todos = leer(json)
        val ahora = System.currentTimeMillis()
        val ids = mutableListOf<String>()
        for (a in nuevos(todos, reg.mostrados())) {
            if (vencido(a, ahora)) { reg.marcarMostrado(a.id); ids += a.id; continue }   // ya no sirve: se marca sin mostrarlo
            if (mostrar(context, a)) { reg.marcarMostrado(a.id); ids += a.id }
        }
        // los que ya se habían mostrado pero el cerebro todavía da por pendientes también se marcan
        val repetidos = todos.map { it.id }.filter { it in reg.mostrados() && it !in ids }
        if (ids.isNotEmpty() || repetidos.isNotEmpty()) marcarVistos(cliente, reg, ids + repetidos)
    }

    private fun marcarVistos(cliente: Cliente, reg: Registro, ids: List<String>) {
        val r = cliente.llamar("avisos_vistos", JSONObject().put("ids", JSONArray(ids)).toString())
        if (r is Cliente.Respuesta.Bien) reg.vistosOk(ids) else reg.vistosPendientes(ids)
    }

    private fun puede(c: Context) = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    /** La notificación se identifica por el id del aviso (como etiqueta) y este número fijo. */
    const val ID_NOTIF = 3_000_001
    private fun codigo(id: String) = Math.floorMod(id.hashCode(), 900_000)

    /** false si el celular no deja mostrar notificaciones: así se vuelve a intentar en la próxima ronda. */
    fun mostrar(context: Context, a: Aviso): Boolean {
        if (!puede(context)) return false
        val urgente = a.prioridad in setOf("alta", "urgente", "high", "max", "5", "4")
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CANAL, "Avisos de Órbita", NotificationManager.IMPORTANCE_DEFAULT))
        nm.createNotificationChannel(NotificationChannel(CANAL_URGENTE, "Avisos urgentes de Órbita", NotificationManager.IMPORTANCE_HIGH))
        val canal = if (urgente) CANAL_URGENTE else CANAL
        val n = codigo(a.id)
        val abrir = if (a.enlace.isNotEmpty()) Intent(Intent.ACTION_VIEW, android.net.Uri.parse(a.enlace)) else OrbitaActivity.abrir(context, destino(a)).setAction("aviso:" + a.id)
        val publica = NotificationCompat.Builder(context, canal).setSmallIcon(R.drawable.aviso).setContentTitle("Aviso de Órbita").build()
        val b = NotificationCompat.Builder(context, canal)
            .setSmallIcon(R.drawable.aviso)
            .setContentTitle(a.titulo)
            .setContentText(a.texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(a.texto))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publica)
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(context, n, abrir, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        a.botones.forEachIndexed { i, bt ->
            val intent = Intent(context, AvisoBotonReceiver::class.java)
                .putExtra("tag", a.id).putExtra("accion", bt.accion).putExtra("datos", bt.datos).putExtra("texto", bt.texto)
            val pi = PendingIntent.getBroadcast(context, n * 4 + i, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            b.addAction(NotificationCompat.Action.Builder(0, bt.texto, pi).setAuthenticationRequired(true).build())
        }
        NotificationManagerCompat.from(context).notify(a.id, ID_NOTIF, b.build())
        return true
    }

    /** Qué avisos ya se mostraron en este celular y cuáles falta marcar como vistos en el cerebro. */
    class Registro(context: Context) {
        private val mostrados = File(context.filesDir, "avisos_mostrados.txt")
        private val prefs = context.getSharedPreferences("orbita_avisos", Context.MODE_PRIVATE)
        fun mostrados(): Set<String> = if (mostrados.exists()) mostrados.readLines().toSet() else emptySet()
        fun marcarMostrado(id: String) {
            val todos = (mostrados().toList() + id.replace('\n', ' ')).takeLast(500)
            mostrados.writeText(todos.joinToString("\n", postfix = "\n"))
        }
        fun pendientesDeVisto(): List<String> = prefs.getStringSet("por_marcar", emptySet())!!.toList()
        fun vistosPendientes(ids: List<String>) = prefs.edit().putStringSet("por_marcar", (pendientesDeVisto() + ids).toSet()).apply()
        fun vistosOk(ids: List<String>) = prefs.edit().putStringSet("por_marcar", (pendientesDeVisto() - ids.toSet()).toSet()).apply()
    }
}

class AvisoBotonReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val accion = intent.getStringExtra("accion") ?: return
        if (accion !in AvisosOrbita.ACCIONES_PERMITIDAS) return
        val tag = intent.getStringExtra("tag").orEmpty()
        NotificationManagerCompat.from(context).cancel(tag, AvisosOrbita.ID_NOTIF)
        WorkManager.getInstance(context).enqueueUniqueWork("aviso_$tag", ExistingWorkPolicy.KEEP,
            OneTimeWorkRequestBuilder<AvisoBotonWorker>()
                .setInputData(workDataOf("accion" to accion, "datos" to intent.getStringExtra("datos"), "texto" to intent.getStringExtra("texto")))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build())
    }
}

class AvisoBotonWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val accion = inputData.getString("accion").orEmpty()
        if (accion !in AvisosOrbita.ACCIONES_PERMITIDAS) return@withContext Result.failure()
        val cliente = Conexion(applicationContext).cliente() ?: return@withContext Result.failure()
        val datos = inputData.getString("datos")?.takeIf { runCatching { JSONObject(it) }.isSuccess } ?: "{}"
        when (val r = cliente.llamar(accion, datos)) {
            is Cliente.Respuesta.Bien -> {
                // la confirmación ("Listo, moví…", con Volver atrás) llega como aviso nuevo: se pide al tiro
                runCatching { AvisosOrbita.ronda(applicationContext, cliente) }
                Result.success()
            }
            is Cliente.Respuesta.Mal -> if (r.seguir && r.codigo == "red" && runAttemptCount < 5) Result.retry() else {
                // el cerebro dijo que no (ya respondida, cambio a mano…): él mismo deja un aviso con el motivo; se pide al tiro
                runCatching { AvisosOrbita.ronda(applicationContext, cliente) }
                Result.failure()
            }
        }
    }
}
