package cl.nacho.orbita.poc.util

import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/**
 * Utilidades de fecha y hora siempre en America/Santiago.
 */
object TiempoChile {
    val ZONA_CHILE: ZoneId = ZoneId.of("America/Santiago")

    private val FMT_ISO: DateTimeFormatter =
        DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssXXX").withZone(ZONA_CHILE)

    private val FMT_MINUTO: DateTimeFormatter =
        DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm").withZone(ZONA_CHILE)

    private val FMT_CORTO: DateTimeFormatter =
        DateTimeFormatter.ofPattern("dd/MM HH:mm").withZone(ZONA_CHILE)

    fun ahoraIso(): String = FMT_ISO.format(Instant.now())

    fun instantAIso(instant: Instant): String = FMT_ISO.format(instant)

    fun minutoClave(instant: Instant): String = FMT_MINUTO.format(instant)

    fun corto(instant: Instant): String = FMT_CORTO.format(instant)

    private val FMT_FECHA: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd").withZone(ZONA_CHILE)

    /** Día en Chile, como "2026-12-24". */
    fun fecha(instant: Instant): String = FMT_FECHA.format(instant)

    fun minutosEntre(inicio: Instant, fin: Instant): Long =
        Duration.between(inicio, fin).toMinutes()
}
