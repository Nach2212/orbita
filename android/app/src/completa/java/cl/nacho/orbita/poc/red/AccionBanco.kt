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
import androidx.core.app.RemoteInput
import androidx.core.content.ContextCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import cl.nacho.orbita.poc.R
import cl.nacho.orbita.poc.util.JsonUtil
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * Un aviso del banco con botones: ahí mismo dices si fue un gasto (y de qué) o si solo moviste plata entre tus cuentas.
 * Cada aviso tiene su propia notificación. Con el teléfono bloqueado no se ve el monto ni el comercio, y los botones
 * piden desbloquear antes de guardar.
 */
object AccionBanco {
    const val CANAL = "banco_revisar"
    private const val GRUPO = "banco"
    const val CLAVE_CATEGORIA = "categoria"
    private const val MAX_CHIPS = 6

    /** Para el cerebro, "gasto" e "ingreso" se confirman con categoría; "movimiento_interno" con las dos cuentas. */
    data class Mov(val huella: String, val cuenta: String, val otra: String, val tipo: String, val monto: Long?, val comercio: String,
                   val sugerida: String, val categorias: List<String>) {
        val id: Int get() = 1000 + (huella.hashCode() and 0x7fffffff) % 900_000
    }

    fun nombreCuenta(c: String) = if (c == "bice") "BICE" else "Mercado Pago"
    fun pesos(m: Long?) = m?.let { "$" + String.format("%,d", it).replace(',', '.') } ?: ""

    /** Lee lo que se mandó (línea del aviso) y lo que respondió mov_nuevo. Null si no hay nada que preguntar. */
    fun leer(linea: String, respuesta: String): Mov? {
        val r = runCatching { JSONObject(respuesta) }.getOrNull() ?: return null
        val estado = r.optString("estado")
        if (estado != "por_revisar" && estado != "sin_clasificar") return null
        val cuenta = JsonUtil.leerCampoString(linea, "cuenta") ?: return null
        val cats = r.optJSONArray("categorias")?.let { a -> (0 until a.length()).map { a.optString(it) }.filter { it.isNotBlank() } }.orEmpty()
        return Mov(
            huella = r.optString("huella").ifBlank { JsonUtil.leerCampoString(linea, "huella").orEmpty() },
            cuenta = cuenta,
            otra = r.optString("otra_cuenta").ifBlank { if (cuenta == "bice") "mercado_pago" else "bice" },
            tipo = if (estado == "sin_clasificar") "" else r.optString("tipo"),
            monto = JsonUtil.leerCampoNumero(linea, "monto_clp")?.toLong(),
            comercio = r.optString("comercio").ifBlank { JsonUtil.leerCampoString(linea, "comercio").orEmpty() },
            sugerida = r.optString("categoria"),
            categorias = cats,
        )
    }

    fun mostrar(context: Context, m: Mov) {
        if (!puede(context) || m.huella.isBlank()) return
        canal(context)
        val que = m.comercio.ifBlank { nombreCuenta(m.cuenta) }
        val titulo = when (m.tipo) {
            "ingreso" -> "Te llegó ${pesos(m.monto)}".trim()
            "movimiento_interno" -> "¿Pasaste ${pesos(m.monto)} entre tus cuentas?".replace("  ", " ")
            else -> "${pesos(m.monto)} en $que".trim()
        }
        val detalle = when (m.tipo) {
            "ingreso" -> "En ${nombreCuenta(m.cuenta)}${if (m.comercio.isBlank()) "" else ", de ${m.comercio}"}. ¿Qué fue?"
            "movimiento_interno" -> "${nombreCuenta(m.cuenta)} y ${nombreCuenta(m.otra)}. Si fue un gasto, elige la categoría."
            "gasto" -> if (m.sugerida.isNotBlank()) "${nombreCuenta(m.cuenta)}. ¿Fue ${m.sugerida}?" else "${nombreCuenta(m.cuenta)}. ¿En qué fue?"
            else -> "${nombreCuenta(m.cuenta)}. No entendí el aviso: tócalo para revisarlo en Órbita."
        }
        val b = base(context, m.id, titulo, detalle)
        acciones(context, m).forEach { b.addAction(it) }
        NotificationManagerCompat.from(context).notify(m.id, b.build())
    }

    private fun acciones(context: Context, m: Mov): List<NotificationCompat.Action> {
        val chips = (listOf(m.sugerida) + m.categorias).filter { it.isNotBlank() && it != "Movimiento interno" }.distinct().take(MAX_CHIPS)
        val interno = if (m.tipo == "ingreso") "Desde mi otra cuenta" else "Entre mis cuentas"
        return when (m.tipo) {
            "gasto", "ingreso" -> listOfNotNull(
                if (m.sugerida.isNotBlank()) accion(context, m, "✓ ${m.sugerida}", "confirmar", m.tipo, m.sugerida) else null,
                elegir(context, m, if (m.sugerida.isNotBlank()) "Otra" else if (m.tipo == "ingreso") "Ingreso de…" else "Gasto en…", m.tipo, chips),
                accion(context, m, interno, "confirmar", "movimiento_interno", ""),
            )
            "movimiento_interno" -> listOf(
                accion(context, m, "Sí, entre mis cuentas", "confirmar", "movimiento_interno", ""),
                elegir(context, m, "No, fue un gasto", "gasto", chips),
                accion(context, m, "No fue nada", "descartar", "", ""),
            )
            else -> emptyList()
        }
    }

    private fun intent(context: Context, m: Mov, accion: String, tipo: String, categoria: String) =
        Intent(context, AccionBancoReceiver::class.java).setAction("orbita.banco.$accion.${m.id}.$tipo.$categoria")
            .putExtra("huella", m.huella).putExtra("id", m.id).putExtra("accion", accion).putExtra("tipo", tipo).putExtra("categoria", categoria)
            .putExtra("cuenta", m.cuenta).putExtra("otra", m.otra).putExtra("monto", m.monto ?: -1L).putExtra("comercio", m.comercio).putExtra("original", m.tipo)

    private fun accion(context: Context, m: Mov, texto: String, accion: String, tipo: String, categoria: String): NotificationCompat.Action {
        val pi = PendingIntent.getBroadcast(context, (m.id * 7 + texto.hashCode()) and 0x7fffffff, intent(context, m, accion, tipo, categoria),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        return NotificationCompat.Action.Builder(R.drawable.aviso, texto, pi).setAuthenticationRequired(true).build()
    }

    /** Botón que abre las categorías como opciones en la misma notificación. */
    private fun elegir(context: Context, m: Mov, texto: String, tipo: String, chips: List<String>): NotificationCompat.Action {
        if (chips.isEmpty()) return accion(context, m, "Revisar en Órbita", "abrir", tipo, "")
        val pi = PendingIntent.getBroadcast(context, (m.id * 7 + texto.hashCode()) and 0x7fffffff, intent(context, m, "confirmar", tipo, ""),
            PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val entrada = RemoteInput.Builder(CLAVE_CATEGORIA).setLabel("Categoría").setChoices(chips.toTypedArray<CharSequence>()).setAllowFreeFormInput(false).build()
        return NotificationCompat.Action.Builder(R.drawable.aviso, texto, pi).addRemoteInput(entrada).setAuthenticationRequired(true).build()
    }

    fun estado(context: Context, id: Int, titulo: String, texto: String, deshacer: String? = null, enCurso: Boolean = false, huella: String = "") {
        if (!puede(context)) return
        canal(context)
        val b = base(context, id, titulo, texto).setOngoing(enCurso).setOnlyAlertOnce(true)
        if (enCurso) b.setProgress(0, 0, true) else b.setTimeoutAfter(if (deshacer != null) 120_000L else 60_000L)
        if (deshacer != null) {
            val i = Intent(context, AccionBancoReceiver::class.java).setAction("orbita.banco.deshacer.$id")
                .putExtra("accion", "deshacer").putExtra("huella", huella).putExtra("cambio", deshacer).putExtra("id", id)
            b.addAction(NotificationCompat.Action.Builder(R.drawable.aviso, "Deshacer",
                PendingIntent.getBroadcast(context, id * 7 + 3, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                .setAuthenticationRequired(true).build())
        }
        NotificationManagerCompat.from(context).notify(id, b.build())
    }

    private fun base(context: Context, id: Int, titulo: String, texto: String): NotificationCompat.Builder {
        val abrir = PendingIntent.getActivity(context, id, OrbitaActivity.abrir(context, "finanzas"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        // lo que se ve con el teléfono bloqueado: sin monto ni comercio
        val publica = NotificationCompat.Builder(context, CANAL).setSmallIcon(R.drawable.aviso)
            .setContentTitle("Movimiento del banco por revisar").setContentText("Desbloquea para verlo").build()
        return NotificationCompat.Builder(context, CANAL)
            .setSmallIcon(R.drawable.aviso)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publica)
            .setGroup(GRUPO)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setContentIntent(abrir)
            .setAutoCancel(true)
    }

    /** Cuando ya no queda nada por revisar, se van las notificaciones que esperaban respuesta. */
    fun quitarTodas(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.activeNotifications.filter { it.notification.channelId == CANAL && (it.notification.flags and android.app.Notification.FLAG_ONGOING_EVENT) == 0 }
            .forEach { nm.cancel(it.id) }
    }

    private fun canal(context: Context) {
        // silencioso: el banco ya sonó. Importancia por defecto para que los botones se vean sin expandir tanto.
        context.getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CANAL, "Avisos del banco por revisar", NotificationManager.IMPORTANCE_DEFAULT).apply { setSound(null, null) })
    }

    private fun puede(context: Context) =
        Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
}

/** Recibe el toque de un botón: muestra "Guardando…" al tiro y deja el envío a un Worker (sirve aunque no haya señal). */
class AccionBancoReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra("id", 0)
        val accion = intent.getStringExtra("accion") ?: return
        if (accion == "abrir") {
            context.startActivity(OrbitaActivity.abrir(context, "finanzas").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return
        }
        val categoria = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(AccionBanco.CLAVE_CATEGORIA)?.toString()
            ?: intent.getStringExtra("categoria").orEmpty()
        val datos = workDataOf(
            "id" to id, "accion" to accion, "huella" to intent.getStringExtra("huella"), "tipo" to intent.getStringExtra("tipo"),
            "categoria" to categoria, "cuenta" to intent.getStringExtra("cuenta"), "otra" to intent.getStringExtra("otra"),
            "monto" to intent.getLongExtra("monto", -1L), "comercio" to intent.getStringExtra("comercio"), "cambio" to intent.getStringExtra("cambio"),
            "original" to intent.getStringExtra("original"),
        )
        AccionBanco.estado(context, id, "Guardando…", if (accion == "deshacer") "Deshaciendo el cambio" else "Lo anoto en Órbita", enCurso = true)
        WorkManager.getInstance(context).enqueueUniqueWork("banco_$id", ExistingWorkPolicy.REPLACE,
            OneTimeWorkRequestBuilder<AccionBancoWorker>().setInputData(datos)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build())
    }
}

class AccionBancoWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val d = inputData
        val id = d.getInt("id", 0)
        val cliente = Conexion(applicationContext).cliente()
            ?: return@withContext fin(id, "Falta conectar", "Abre Órbita nueva y conecta este celular.")
        val accion = d.getString("accion").orEmpty()
        val r = when (accion) {
            "deshacer" -> cliente.llamar("deshacer", JsonUtil.objeto("id" to d.getString("cambio")))
            "descartar" -> cliente.llamar("mov_descartar", JsonUtil.objeto("huella" to d.getString("huella")))
            else -> cliente.llamar("mov_confirmar", datosConfirmar(d))
        }
        when (r) {
            is Cliente.Respuesta.Bien -> {
                val cambio = JsonUtil.leerCampoString(r.json, "cambio")
                val huella = d.getString("huella").orEmpty()
                if (accion == "deshacer") Revisados.quitar(applicationContext, huella) else Revisados.poner(applicationContext, huella)
                when (accion) {
                    "deshacer" -> AccionBanco.estado(applicationContext, id, "Deshecho", "Volvió a Por revisar en Órbita.")
                    "descartar" -> AccionBanco.estado(applicationContext, id, "Listo", "No se anotó nada.", deshacer = cambio, huella = huella)
                    else -> AccionBanco.estado(applicationContext, id, "Anotado", resumen(d), deshacer = cambio, huella = huella)
                }
                Nube.enviarPendientes(applicationContext)
                Result.success()
            }
            is Cliente.Respuesta.Mal -> when {
                r.codigo == "ya_revisado" -> fin(id, "Ya estaba revisado", "Lo resolviste en otra parte.")
                r.seguir && runAttemptCount < 5 -> {
                    AccionBanco.estado(applicationContext, id, "Sin conexión", "Lo vuelvo a intentar solo.", enCurso = true)
                    Result.retry()
                }
                else -> fin(id, "No se pudo anotar", r.mensaje + " Tócalo para revisarlo en Órbita.")
            }
        }
    }

    private fun fin(id: Int, titulo: String, texto: String): Result {
        AccionBanco.estado(applicationContext, id, titulo, texto)
        return Result.success()
    }

    private fun resumen(d: Data): String {
        val monto = d.getLong("monto", -1L).takeIf { it >= 0 }
        val tipo = d.getString("tipo").orEmpty()
        return if (tipo == "movimiento_interno") "Traspaso de ${AccionBanco.pesos(monto)} entre tus cuentas, no cuenta como gasto.".replace("  ", " ")
        else listOf(if (tipo == "ingreso") "Ingreso" else "Gasto", d.getString("categoria").orEmpty(), AccionBanco.pesos(monto)).filter { it.isNotBlank() }.joinToString(" · ")
    }

    companion object {
        fun datosConfirmar(d: Data): String {
            val tipo = d.getString("tipo").orEmpty()
            val cuenta = d.getString("cuenta").orEmpty()
            val otra = d.getString("otra").orEmpty()
            val original = d.getString("original").orEmpty()
            return if (tipo == "movimiento_interno") {
                // un gasto que en realidad fue traspaso sale de esta cuenta y entra a la otra; un ingreso, al revés.
                // Si el cerebro ya lo vio como traspaso, ya sabe las cuentas.
                if (original == "movimiento_interno") JsonUtil.objeto("huella" to d.getString("huella"), "tipo" to tipo)
                else JsonUtil.objeto("huella" to d.getString("huella"), "tipo" to tipo,
                    "cuenta_origen" to if (original == "ingreso") otra else cuenta, "cuenta_destino" to if (original == "ingreso") cuenta else otra)
            } else {
                JsonUtil.objeto("huella" to d.getString("huella"), "tipo" to tipo, "categoria" to d.getString("categoria"))
            }
        }
    }
}
