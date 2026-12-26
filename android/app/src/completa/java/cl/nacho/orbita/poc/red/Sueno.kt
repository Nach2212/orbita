package cl.nacho.orbita.poc.red

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import cl.nacho.orbita.poc.health.EntrenoFiltro
import cl.nacho.orbita.poc.health.HealthSyncManager
import cl.nacho.orbita.poc.util.EstadoSalud
import cl.nacho.orbita.poc.util.JsonUtil
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Duration
import java.time.Instant

/**
 * Sueño del Galaxy Fit 3 (Samsung Health -> Health Connect) hacia el cerebro, para el plan de entreno que se adapta
 * y la vista Ejercicio. Manda una noche por día: el día en que despertaste y las horas dormidas (sin los ratos despierto
 * y sin siestas). Usa sueno_nuevo de Z_Plan.gs: { fecha: "yyyy-MM-dd", horas: 6.4 }. Si la noche cambia (Samsung la
 * cierra más tarde), se manda de nuevo y el cerebro corrige la fila.
 */
object Sueno {

    /** Lee desde la última lectura buena (mínimo 3 días) y manda lo que cambió. Deja el estado en EstadoSalud. */
    suspend fun enviar(context: Context, con: Conexion, cliente: Cliente) {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            EstadoSalud.suenoMal(context, "Health Connect no está disponible o pide actualizarse.")
            return
        }
        val hc = HealthConnectClient.getOrCreate(context)
        if (HealthSyncManager.PERMISO_SUENO !in hc.permissionController.getGrantedPermissions()) {
            EstadoSalud.suenoSinPermiso(context)
            return
        }

        val ahora = Instant.now()
        val horas = EstadoSalud.ventanaHoras(EstadoSalud.suenoUltimaOk(context), ahora.toEpochMilli(), minHoras = 72L)
        val noches = porDia(leer(hc, ahora.minus(Duration.ofHours(horas)), ahora))
        val ultima = noches.keys.maxOrNull()
        EstadoSalud.suenoLeido(context, ahora, ultima, ultima?.let { noches[it] })

        val ya = con.yaEnviados()
        for ((fecha, h) in noches) {
            val marca = "sueno|$fecha|$h"
            if (marca in ya) continue
            when (val r = cliente.llamar("sueno_nuevo", JsonUtil.objeto("fecha" to fecha, "horas" to h))) {
                is Cliente.Respuesta.Bien -> { con.marcarEnviado(marca); EstadoSalud.suenoEnviado(context, ahora) }
                is Cliente.Respuesta.Mal -> {
                    EstadoSalud.suenoMal(context, if (r.codigo == "no_permitido" || r.codigo == "accion_desconocida")
                        "El cerebro todavía no recibe el sueño: falta publicar Z_Plan.gs." else "No pude mandar el sueño: ${r.mensaje}")
                    return
                }
            }
        }
    }

    /** Las sesiones de sueño de Samsung Health entre dos momentos. */
    suspend fun leer(hc: HealthConnectClient, desde: Instant, hasta: Instant): List<Noche> {
        val sesiones = mutableListOf<SleepSessionRecord>()
        var pagina: String? = null
        do {
            val r = hc.readRecords(
                ReadRecordsRequest(
                    recordType = SleepSessionRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(desde, hasta),
                    dataOriginFilter = setOf(DataOrigin(EntrenoFiltro.ORIGEN_SAMSUNG_HEALTH)),
                    pageToken = pagina,
                )
            )
            sesiones += r.records
            pagina = r.pageToken
        } while (pagina != null)
        return sesiones.map { Noche(it.startTime, it.endTime, it.stages.map { s -> Etapa(s.startTime, s.endTime, s.stage) }) }
    }

    data class Etapa(val inicio: Instant, val fin: Instant, val tipo: Int)
    data class Noche(val inicio: Instant, val fin: Instant, val etapas: List<Etapa>)

    /**
     * Horas dormidas por día de despertar, con un decimal.
     * - Dos sesiones que se pisan (Samsung a veces deja dos) se juntan: el rato común cuenta una vez.
     * - Una siesta (menos de 3 horas que parte entre las 10:00 y las 20:00) no suma a la noche, para que una noche
     *   corta no quede tapada por la siesta de la tarde. Una noche corta de madrugada sí cuenta: es la que el plan quiere ver.
     * - Los ratos despierto o fuera de la cama se restan.
     */
    fun porDia(noches: List<Noche>): Map<String, Double> {
        val bloques = juntar(noches.map { it.inicio to it.fin })
        val despierto = juntar(noches.flatMap { n -> n.etapas.filter { it.tipo in DESPIERTO }.map { it.inicio to it.fin } })
        return bloques.filterNot { esSiesta(it.first, it.second) }
            .groupBy { TiempoChile.fecha(it.second) }
            .mapValues { (_, bs) ->
                val seg = bs.sumOf { (a, b) -> Duration.between(a, b).seconds - traslape(a, b, despierto) }
                Math.round(seg / 360.0) / 10.0
            }
            .filterValues { it > 0.0 && it <= 24.0 }
            .toSortedMap()
    }

    /** Un tramo dormido de la noche: de cuándo a cuándo, y los minutos dormidos (sin los ratos despierto). */
    data class Parte(val inicio: Instant, val fin: Instant, val min: Long)

    /** Lo mismo que porDia, pero con cada parte por separado: así se ve cuando dormiste en dos tandas. */
    fun partes(noches: List<Noche>): Map<String, List<Parte>> {
        val despierto = juntar(noches.flatMap { n -> n.etapas.filter { it.tipo in DESPIERTO }.map { it.inicio to it.fin } })
        return juntar(noches.map { it.inicio to it.fin }).filterNot { esSiesta(it.first, it.second) }
            .map { (a, b) -> Parte(a, b, Math.round((Duration.between(a, b).seconds - traslape(a, b, despierto)) / 60.0)) }
            .filter { it.min > 0 }
            .groupBy { TiempoChile.fecha(it.fin) }
            .toSortedMap()
    }

    fun esSiesta(inicio: Instant, fin: Instant): Boolean {
        val h = inicio.atZone(TiempoChile.ZONA_CHILE).hour
        return Duration.between(inicio, fin) < Duration.ofHours(3) && h in 10 until 20
    }

    /** Une intervalos que se pisan o se tocan. */
    fun juntar(xs: List<Pair<Instant, Instant>>): List<Pair<Instant, Instant>> {
        val r = mutableListOf<Pair<Instant, Instant>>()
        for ((a, b) in xs.filter { it.second.isAfter(it.first) }.sortedBy { it.first }) {
            val u = r.lastOrNull()
            if (u != null && !a.isAfter(u.second)) r[r.size - 1] = u.first to maxOf(u.second, b) else r += a to b
        }
        return r
    }

    /** Segundos de [a, b] que caen dentro de los intervalos (ya juntados). */
    private fun traslape(a: Instant, b: Instant, xs: List<Pair<Instant, Instant>>): Long =
        xs.sumOf { (x, y) -> val i = maxOf(a, x); val f = minOf(b, y); if (f.isAfter(i)) Duration.between(i, f).seconds else 0L }

    private val DESPIERTO = setOf(SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED)
}
