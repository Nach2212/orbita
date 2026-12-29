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
                val problemas = mutableListOf<Int>()
                var falla = enviarPendientes(context, con, cliente, problemas)
                // el sueño no frena lo demás, pero si falla queda escrito por qué (Ajustes y la vista Ejercicio lo muestran)
                if (falla == null) try { Sueno.enviar(context, con, cliente) } catch (e: SecurityException) {
                    EstadoSalud.suenoMal(context, "Health Connect no dejó leer el sueño en segundo plano. En Health Connect, Permisos de apps, esta app: activa Leer datos en segundo plano.")
                } catch (e: CancellationException) {
                    throw e                                           // Android paró el trabajo: no es un error del sueño
                } catch (e: Exception) {
                    EstadoSalud.suenoMal(context, "No pude leer el sueño: ${e.javaClass.simpleName}: ${e.message}")
                }
                if (falla == null) falla = traerResumenYAvisos(context, con, cliente)
                con.error = falla?.mensaje ?: Cola.aviso(problemas.size)
                if (falla == null) con.ultimoEnvio = System.currentTimeMillis()
                // lo que falla por primera vez se reintenta luego; lo que ya falló varias veces espera la ronda normal
                if (falla == null) problemas.none { it < Cola.VARIAS } else !falla.seguir || falla.codigo == "sin_acceso"
            }

        /** Devuelve lo que corta la ronda entera (sin red, sin acceso). Lo que falla solo queda en problemas y no frena al resto. */
        private fun enviarPendientes(context: Context, con: Conexion, cliente: Cliente, problemas: MutableList<Int>): Cliente.Respuesta.Mal? {
            val store = ArchivoLocalStore(context)
            fun mandar(lineas: List<String>, enviar: (String) -> Cliente.Respuesta.Mal?): Cliente.Respuesta.Mal? {
                val r = Cola.mandar(Cola.pendientes(lineas, con.yaEnviados()), con.fallas(), enviar, con::marcarEnviado, con::anotarFallas)
                problemas += r.problemas
                return r.corte
            }

            mandar(store.leerLineas(store.archivoEntrenos)) { linea ->
                when (val r = cliente.llamar("entreno_nuevo", Cliente.entrenoAEnviar(linea))) {
                    is Cliente.Respuesta.Mal -> r
                    // se pregunta al tiro, antes de marcarlo como enviado: si después algo falla, la pregunta ya salió
                    is Cliente.Respuesta.Bien -> {
                        if (Cliente.hayQuePreguntar(r.json) && esReciente(linea)) Avisos.entreno(context, linea, JsonUtil.leerCampoString(r.json, "grupo").orEmpty())
                        null
                    }
                }
            }?.let { return it }

            mandar(store.leerLineas(store.archivoNotificaciones)) { linea ->
                when (val r = cliente.llamar("mov_nuevo", Cliente.avisoAEnviar(linea))) {
                    is Cliente.Respuesta.Mal -> r
                    // con botones: gasto y de qué, o traspaso entre tus cuentas. Un traspaso que el cerebro ya emparejó no pregunta nada.
                    is Cliente.Respuesta.Bien -> { AccionBanco.leer(linea, r.json)?.let { AccionBanco.mostrar(context, it) }; null }
                }
            }?.let { return it }

            if (System.currentTimeMillis() - con.ultimoLatido > HORA) {
                val datos = JsonUtil.objeto("lee_avisos" to leeAvisos(context), "entrenos_ok" to store.ultimoErrorHc().isBlank())
                val r = cliente.llamar("latido", datos)
                if (r is Cliente.Respuesta.Mal && Cola.esDeTodos(r)) return r
                if (r is Cliente.Respuesta.Bien) con.ultimoLatido = System.currentTimeMillis()
            }
            return null
        }

        /** Un solo viaje: el resumen de los widgets y los avisos pendientes. Va al final, así ya cuenta lo recién enviado. */
        private fun traerResumenYAvisos(context: Context, con: Conexion, cliente: Cliente): Cliente.Respuesta.Mal? {
            // si un aviso falla no frena el resumen: se reintenta en la próxima ronda
            fun sinFrenar(fn: () -> Unit) = try { fn() } catch (e: CancellationException) { throw e } catch (e: Exception) { }
            sinFrenar { AvisosOrbita.ponerseAlDia(context, cliente) }
            val r = cliente.llamar("resumen", conAvisos = AvisosOrbita.sePuedenMostrar(context))
            if (r !is Cliente.Respuesta.Bien) return r as Cliente.Respuesta.Mal
            con.resumen = AvisosOrbita.sinAvisos(r.json)
            if (JsonUtil.leerCampoNumero(con.resumen, "porRevisar") == 0.0) { Avisos.quitarBanco(context); AccionBanco.quitarTodas(context) }
            Widgets.pintar(context)
            sinFrenar { if (AvisosOrbita.vienenEn(r.json)) AvisosOrbita.entregar(context, cliente, r.json) else AvisosOrbita.ronda(context, cliente) }
            return null
        }

        private fun esReciente(linea: String): Boolean = runCatching {
            Duration.between(OffsetDateTime.parse(JsonUtil.leerCampoString(linea, "fin_cl")), OffsetDateTime.now(TiempoChile.ZONA_CHILE)).toHours() < 24
        }.getOrDefault(false)

        private fun leeAvisos(context: Context): Boolean =
            (Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: "")
                .split(':').any { it.startsWith(context.packageName + "/") }
    }
}
