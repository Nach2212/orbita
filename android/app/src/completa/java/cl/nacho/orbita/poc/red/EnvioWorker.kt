package cl.nacho.orbita.poc.red

import android.content.Context
import android.provider.Settings
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import cl.nacho.orbita.poc.storage.ArchivoLocalStore
import cl.nacho.orbita.poc.util.EstadoSalud
import cl.nacho.orbita.poc.util.JsonUtil
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Duration
import java.time.OffsetDateTime
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Manda lo que falte, avisa que el celular sigue vivo y trae el resumen. Lo que no salga queda para la próxima. */
class EnvioWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = if (correr(applicationContext)) Result.success() else Result.retry()

    companion object {
        private val turno = Mutex()
        private const val HORA = 3_600_000L

        /**
         * Devuelve false si conviene reintentar. El detalle queda en Conexion.error.
         * Si mientras corre llega otro pedido (Nube.enviarPendientes), da otra vuelta al final en vez de cortar la que va.
         */
        suspend fun correr(context: Context): Boolean = turno.withLock {
            var ok: Boolean
            var vueltas = 0
            do {
                Nube.otraRonda(context, false)
                ok = unaRonda(context)
            } while (ok && Nube.otraRonda(context) && ++vueltas < 3)
            ok
        }

        private suspend fun unaRonda(context: Context): Boolean =
            withContext(Dispatchers.IO) {
                val con = Conexion(context)
                val cliente = con.cliente() ?: return@withContext true
                val falla = enviarTodo(context, con, cliente)
                // el sueño no frena lo demás, pero si falla queda escrito por qué (Ajustes y la vista Ejercicio lo muestran)
                if (falla == null) try { Sueno.enviar(context, con, cliente) } catch (e: SecurityException) {
                    EstadoSalud.suenoMal(context, "Health Connect no dejó leer el sueño en segundo plano. En Health Connect, Permisos de apps, esta app: activa Leer datos en segundo plano.")
                } catch (e: CancellationException) {
                    throw e                                           // Android paró el trabajo: no es un error del sueño
                } catch (e: Exception) {
                    EstadoSalud.suenoMal(context, "No pude leer el sueño: ${e.javaClass.simpleName}: ${e.message}")
                }
                // avisos del cerebro (antes ntfy): si el cerebro aún no los conoce, no pasa nada a la vista
                if (falla == null) try { AvisosOrbita.ronda(context, cliente) } catch (e: CancellationException) { throw e } catch (e: Exception) { /* se reintenta en la próxima ronda */ }
                con.error = falla?.mensaje ?: ""
                if (falla == null) con.ultimoEnvio = System.currentTimeMillis()
                falla == null || !falla.seguir || falla.codigo == "sin_acceso"
            }

        private fun enviarTodo(context: Context, con: Conexion, cliente: Cliente): Cliente.Respuesta.Mal? {
            val store = ArchivoLocalStore(context)
            val ya = con.yaEnviados()
            fun pendientes(lineas: List<String>) = lineas.mapNotNull { l -> JsonUtil.leerCampoString(l, "huella")?.let { it to l } }.filter { it.first !in ya }

            var ultimoEntreno: Pair<String, String>? = null
            for ((huella, linea) in pendientes(store.leerLineas(store.archivoEntrenos))) {
                when (val r = cliente.llamar("entreno_nuevo", Cliente.entrenoAEnviar(linea))) {
                    is Cliente.Respuesta.Mal -> if (r.seguir) return r
                    is Cliente.Respuesta.Bien -> if (JsonUtil.leerCampoString(r.json, "estado") == "por_completar" && esReciente(linea)) {
                        ultimoEntreno = linea to (JsonUtil.leerCampoString(r.json, "grupo") ?: "")
                    }
                }
                con.marcarEnviado(huella)
            }
            ultimoEntreno?.let { Avisos.entreno(context, it.first, it.second) }

            for ((huella, linea) in pendientes(store.leerLineas(store.archivoNotificaciones))) {
                when (val r = cliente.llamar("mov_nuevo", Cliente.avisoAEnviar(linea))) {
                    is Cliente.Respuesta.Mal -> if (r.seguir) return r
                    // con botones: gasto y de qué, o traspaso entre tus cuentas. Un traspaso que el cerebro ya emparejó no pregunta nada.
                    is Cliente.Respuesta.Bien -> AccionBanco.leer(linea, r.json)?.let { AccionBanco.mostrar(context, it) }
                }
                con.marcarEnviado(huella)
            }

            if (System.currentTimeMillis() - con.ultimoLatido > HORA) {
                val datos = JsonUtil.objeto("lee_avisos" to leeAvisos(context), "entrenos_ok" to store.ultimoErrorHc().isBlank())
                val r = cliente.llamar("latido", datos)
                if (r is Cliente.Respuesta.Mal) return r
                con.ultimoLatido = System.currentTimeMillis()
            }
            return when (val r = cliente.llamar("resumen")) {
                is Cliente.Respuesta.Mal -> r
                is Cliente.Respuesta.Bien -> {
                    con.resumen = r.json
                    if (JsonUtil.leerCampoNumero(r.json, "porRevisar") == 0.0) { Avisos.quitarBanco(context); AccionBanco.quitarTodas(context) }
                    Widgets.pintar(context)
                    null
                }
            }
        }

        private fun esReciente(linea: String): Boolean = runCatching {
            Duration.between(OffsetDateTime.parse(JsonUtil.leerCampoString(linea, "fin_cl")), OffsetDateTime.now(TiempoChile.ZONA_CHILE)).toHours() < 24
        }.getOrDefault(false)

        private fun leeAvisos(context: Context): Boolean =
            (Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: "")
                .split(':').any { it.startsWith(context.packageName + "/") }
    }
}
