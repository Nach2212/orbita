package cl.nacho.orbita.poc.red

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import cl.nacho.orbita.poc.health.EntrenoFiltro
import cl.nacho.orbita.poc.health.HealthSyncManager
import cl.nacho.orbita.poc.util.JsonUtil
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Duration
import java.time.Instant

/**
 * Sueño del Galaxy Fit 3 (Samsung Health -> Health Connect) hacia el cerebro, para el plan de entreno que se adapta.
 * Manda una noche por día: el día en que despertaste y las horas dormidas (sin los ratos despierto). Usa sueno_nuevo
 * de Z_Plan.gs: { fecha: "yyyy-MM-dd", horas: 6.4 }. Si la noche cambia (Samsung la cierra más tarde), se manda de nuevo.
 */
object Sueno {

    suspend fun enviar(context: Context, con: Conexion, cliente: Cliente) {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) return
        val hc = HealthConnectClient.getOrCreate(context)
        if (HealthSyncManager.PERMISO_SUENO !in hc.permissionController.getGrantedPermissions()) return

        val ahora = Instant.now()
        val noches = hc.readRecords(
            ReadRecordsRequest(
                recordType = SleepSessionRecord::class,
                timeRangeFilter = TimeRangeFilter.between(ahora.minus(Duration.ofDays(3)), ahora),
                dataOriginFilter = setOf(DataOrigin(EntrenoFiltro.ORIGEN_SAMSUNG_HEALTH)),
            )
        ).records

        val ya = con.yaEnviados()
        porDia(noches.map { Noche(it.startTime, it.endTime, it.stages.map { s -> Etapa(s.startTime, s.endTime, s.stage) }) })
            .forEach { (fecha, horas) ->
                val marca = "sueno|$fecha|$horas"
                if (marca in ya) return@forEach
                val r = cliente.llamar("sueno_nuevo", JsonUtil.objeto("fecha" to fecha, "horas" to horas))
                if (r is Cliente.Respuesta.Bien) con.marcarEnviado(marca)
            }
    }

    data class Etapa(val inicio: Instant, val fin: Instant, val tipo: Int)
    data class Noche(val inicio: Instant, val fin: Instant, val etapas: List<Etapa>)

    /** Horas dormidas por día de despertar, con un decimal. Una siesta suma al día en que terminó. */
    fun porDia(noches: List<Noche>): Map<String, Double> = noches
        .groupBy { TiempoChile.fecha(it.fin) }
        .mapValues { (_, ns) -> Math.round(ns.sumOf { minutosDormido(it) } / 6.0) / 10.0 }
        .filterValues { it > 0.0 && it <= 24.0 }

    fun minutosDormido(n: Noche): Long {
        val total = Duration.between(n.inicio, n.fin).toMinutes()
        if (n.etapas.isEmpty()) return total
        val despierto = n.etapas.filter { it.tipo in DESPIERTO }.sumOf { Duration.between(it.inicio, it.fin).toMinutes() }
        return (total - despierto).coerceAtLeast(0)
    }

    private val DESPIERTO = setOf(SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED)
}
