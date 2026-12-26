package cl.nacho.orbita.poc.red

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import cl.nacho.orbita.poc.health.EntrenoFiltro
import cl.nacho.orbita.poc.health.HealthSyncManager
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import org.json.JSONArray
import org.json.JSONObject

/**
 * Pestaña Salud: sueño por partes, pulso en reposo y pasos, leídos de Samsung Health por Health Connect.
 * Se lee cuando se abre la pestaña y se entrega solo a la pantalla: no se guarda ni se manda a ningún lado.
 *
 * Pulso en reposo: a diciembre de 2026 Samsung Health no comparte su número por Health Connect, solo las mediciones de pulso.
 * Si algún día llega, se usa ese (fuente "reposo"). Mientras tanto se calcula: el promedio del pulso mientras dormías (fuente "noche").
 */
object Salud {
    private const val DIAS_PULSO = 29L      // Health Connect deja leer 30 días sin el permiso de historial
    private const val DIAS_PASOS = 7L
    private const val MIN_MEDICIONES = 5L   // con menos, el promedio de una noche no dice nada
    private val SAMSUNG = setOf(DataOrigin(EntrenoFiltro.ORIGEN_SAMSUNG_HEALTH))

    /** Promedio y cuántas mediciones de un tramo de sueño. Solo en memoria, para no preguntar 30 noches cada vez. */
    data class Tramo(val lpm: Double, val mediciones: Long)
    private val yaLeidos = ConcurrentHashMap<Pair<Instant, Instant>, Tramo>()

    suspend fun leer(context: Context): String {
        val r = JSONObject()
        try {
            if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE)
                return r.put("error", "Health Connect no está disponible o pide actualizarse.").toString()
            val hc = HealthConnectClient.getOrCreate(context)
            val dados = hc.permissionController.getGrantedPermissions()
            val ahora = Instant.now()
            r.put("hoy", TiempoChile.fecha(ahora))
            val falta = JSONArray()
            r.put("falta", falta)

            var noches: Map<String, List<Sueno.Parte>> = emptyMap()
            if (HealthSyncManager.PERMISO_SUENO in dados) parte(r, "sueno") {
                noches = Sueno.partes(Sueno.leer(hc, ahora.minus(Duration.ofDays(DIAS_PULSO)), ahora))
                noches.entries.lastOrNull()?.let { (fecha, xs) -> nocheJson(fecha, xs).put("dias", nochesJson(LocalDate.now(TiempoChile.ZONA_CHILE), noches)) }
            } else falta.put("sueno")

            val tieneReposo = HealthSyncManager.PERMISO_REPOSO in dados
            if (tieneReposo || HealthSyncManager.PERMISO_PULSO in dados) parte(r, "pulso") {
                val reposo = if (tieneReposo) enReposo(hc, ahora) else emptyMap()
                when {
                    reposo.isNotEmpty() -> pulsoJson("reposo", reposo)
                    HealthSyncManager.PERMISO_PULSO !in dados -> { falta.put("pulso"); null }
                    else -> pulsoJson("noche", dormido(hc, noches, ahora))
                }
            } else falta.put("pulso")

            if (HealthSyncManager.PERMISO_PASOS in dados) parte(r, "pasos") { pasosJson(LocalDate.now(TiempoChile.ZONA_CHILE), pasos(hc)) } else falta.put("pasos")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            r.put("error", "No pude leer Health Connect (${e.javaClass.simpleName}).")
        }
        return r.toString()
    }

    /** Si una parte falla, las otras se muestran igual y la que falló lo dice. */
    private suspend fun parte(r: JSONObject, nombre: String, leer: suspend () -> Any?) {
        try { leer()?.let { r.put(nombre, it) } } catch (e: CancellationException) { throw e } catch (e: Exception) {
            r.put(nombre + "_error", "No pude leerlo de Health Connect (${e.javaClass.simpleName}).")
        }
    }

    private suspend fun enReposo(hc: HealthConnectClient, ahora: Instant): Map<String, Double> =
        hc.readRecords(ReadRecordsRequest(RestingHeartRateRecord::class, TimeRangeFilter.between(ahora.minus(Duration.ofDays(DIAS_PULSO)), ahora), SAMSUNG))
            .records.sortedBy { it.time }.associate { TiempoChile.fecha(it.time) to it.beatsPerMinute.toDouble() }   // el último del día

    private suspend fun dormido(hc: HealthConnectClient, noches: Map<String, List<Sueno.Parte>>, ahora: Instant): Map<String, Double> {
        val r = sortedMapOf<String, Double>()
        for ((fecha, xs) in noches) {
            val tramos = xs.map { p ->
                yaLeidos[p.inicio to p.fin] ?: run {
                    val a = hc.aggregate(AggregateRequest(setOf(HeartRateRecord.BPM_AVG, HeartRateRecord.MEASUREMENTS_COUNT), TimeRangeFilter.between(p.inicio, p.fin), SAMSUNG))
                    Tramo((a[HeartRateRecord.BPM_AVG] ?: 0L).toDouble(), a[HeartRateRecord.MEASUREMENTS_COUNT] ?: 0L)
                        // el reloj puede pasar el pulso horas después: solo se recuerda una noche ya cerrada
                        .also { if (it.mediciones > 0 && Duration.between(p.fin, ahora) > Duration.ofHours(24)) yaLeidos[p.inicio to p.fin] = it }
                }
            }
            promedio(tramos)?.let { r[fecha] = it }
        }
        return r
    }

    /** Promedio de la noche, pesando cada tramo por sus mediciones. null si hay muy pocas. */
    fun promedio(xs: List<Tramo>): Double? {
        val n = xs.sumOf { it.mediciones }
        return if (n < MIN_MEDICIONES) null else xs.sumOf { it.lpm * it.mediciones } / n
    }

    /**
     * Pasos por día. Se pide cada día completo, hasta medianoche: Samsung escribe un solo registro por día, de 0:00 a 23:59,
     * y si se corta en "ahora" Health Connect entrega solo la parte proporcional.
     */
    private suspend fun pasos(hc: HealthConnectClient): Map<LocalDate, Long> {
        val hoy = LocalDate.now(TiempoChile.ZONA_CHILE)
        return hc.aggregateGroupByPeriod(
            AggregateGroupByPeriodRequest(
                metrics = setOf(StepsRecord.COUNT_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(hoy.minusDays(DIAS_PASOS - 1).atStartOfDay(), hoy.plusDays(1).atStartOfDay()),
                timeRangeSlicer = Period.ofDays(1),
                dataOriginFilter = SAMSUNG,
            )
        ).mapNotNull { g -> g.result[StepsRecord.COUNT_TOTAL]?.let { g.startTime.toLocalDate() to it } }.toMap()
    }

    // ---------- lo que recibe la pantalla (js/vistas/salud.js) ----------
    fun nocheJson(fecha: String, xs: List<Sueno.Parte>): JSONObject = JSONObject().put("fecha", fecha).put("min", xs.sumOf { it.min })
        .put("partes", JSONArray(xs.map { JSONObject().put("inicio", it.inicio.toEpochMilli()).put("fin", it.fin.toEpochMilli()).put("min", it.min) }))

    /** Las siete noches, la última es la de hoy. Una noche sin registro va con horas null. */
    fun nochesJson(hoy: LocalDate, xs: Map<String, List<Sueno.Parte>>): JSONArray = JSONArray((6L downTo 0).map { hoy.minusDays(it).toString() }
        .map { f -> JSONObject().put("fecha", f).put("horas", xs[f]?.let { ps -> Math.round(ps.sumOf { it.min } / 6.0) / 10.0 } ?: JSONObject.NULL) })

    /** null si no hay ninguna noche con pulso: la pantalla dice "Sin datos todavía". */
    fun pulsoJson(fuente: String, dias: Map<String, Double>): JSONObject? = if (dias.isEmpty()) null else JSONObject().put("fuente", fuente)
        .put("dias", JSONArray(dias.toSortedMap().map { (f, v) -> JSONObject().put("fecha", f).put("lpm", Math.round(v)) }))

    /** Los siete días, el último es hoy. Un día sin registro va como null, no como cero. */
    fun pasosJson(hoy: LocalDate, xs: Map<LocalDate, Long>): JSONArray? = if (xs.isEmpty()) null else
        JSONArray((DIAS_PASOS - 1 downTo 0).map { hoy.minusDays(it) }.map { d -> JSONObject().put("fecha", d.toString()).put("pasos", xs[d] ?: JSONObject.NULL) })
}
