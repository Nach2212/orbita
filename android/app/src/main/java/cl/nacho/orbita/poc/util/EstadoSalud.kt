package cl.nacho.orbita.poc.util

import android.content.Context
import java.time.Instant

/**
 * Cómo van los entrenos y el sueño en este celular: última lectura buena, qué falta y cómo arreglarlo.
 * Lo pintan Ajustes y la vista Ejercicio (por el puente OrbitaNativo.salud()). Nunca guarda datos de salud,
 * solo la última noche leída y las horas, que ya van al cerebro.
 */
object EstadoSalud {

    private fun prefs(c: Context) = c.getSharedPreferences("orbita_salud", Context.MODE_PRIVATE)

    // ---------- entrenos ----------
    fun ejercicioOk(c: Context, ahora: Instant) = prefs(c).edit().putLong("ej_ok", ahora.toEpochMilli()).putString("ej_error", "").apply()
    fun ejercicioMal(c: Context, error: String) = prefs(c).edit().putString("ej_error", error).apply()
    fun ejercicioUltimaOk(c: Context): Long = prefs(c).getLong("ej_ok", 0)
    fun ejercicioError(c: Context): String = prefs(c).getString("ej_error", "") ?: ""

    // ---------- sueño ----------
    fun suenoLeido(c: Context, ahora: Instant, ultimaFecha: String?, ultimasHoras: Double?) {
        val e = prefs(c).edit().putLong("su_ok", ahora.toEpochMilli()).putString("su_error", "").putBoolean("su_permiso", true)
        if (ultimaFecha != null && ultimasHoras != null) e.putString("su_noche", ultimaFecha).putFloat("su_horas", ultimasHoras.toFloat())
        e.apply()
    }
    fun suenoEnviado(c: Context, ahora: Instant) = prefs(c).edit().putLong("su_enviado", ahora.toEpochMilli()).apply()
    fun suenoSinPermiso(c: Context) = prefs(c).edit().putBoolean("su_permiso", false).putString("su_error", FALTA_PERMISO_SUENO).apply()
    fun suenoMal(c: Context, error: String) = prefs(c).edit().putString("su_error", error).apply()
    fun suenoUltimaOk(c: Context): Long = prefs(c).getLong("su_ok", 0)
    fun suenoError(c: Context): String = prefs(c).getString("su_error", "") ?: ""
    fun suenoNoche(c: Context): String = prefs(c).getString("su_noche", "") ?: ""
    fun suenoHoras(c: Context): Double = prefs(c).getFloat("su_horas", 0f).toDouble()
    fun suenoUltimoEnvio(c: Context): Long = prefs(c).getLong("su_enviado", 0)

    /**
     * Cuántas horas hacia atrás leer para ponerse al día desde la última lectura buena.
     * Nunca menos que [minHoras] (Samsung Health puede pasar un entreno a Health Connect horas después),
     * con 6 horas de traslape, y nunca más de 30 días (lo que Health Connect deja leer sin permiso de historial).
     * Si nunca hubo una lectura buena, [primeraVez].
     */
    fun ventanaHoras(ultimaOkMs: Long, ahoraMs: Long, minHoras: Long, primeraVez: Long = 24L * 7): Long {
        if (ultimaOkMs <= 0 || ultimaOkMs > ahoraMs) return primeraVez.coerceIn(minHoras, MAX_HORAS)
        val desde = (ahoraMs - ultimaOkMs + 3_600_000L - 1) / 3_600_000L + TRASLAPE_HORAS
        return desde.coerceIn(minHoras, MAX_HORAS)
    }

    /** Para la vista Ejercicio: una línea por cosa, con qué hacer si falla. */
    fun json(c: Context): String {
        val ej = ejercicioUltimaOk(c)
        val su = suenoUltimaOk(c)
        return JsonUtil.objeto(
            "ejercicio_ok" to (if (ej > 0) TiempoChile.instantAIso(Instant.ofEpochMilli(ej)) else ""),
            "ejercicio_error" to ejercicioError(c),
            "sueno_ok" to (if (su > 0) TiempoChile.instantAIso(Instant.ofEpochMilli(su)) else ""),
            "sueno_error" to suenoError(c),
            "sueno_noche" to suenoNoche(c),
            "sueno_horas" to suenoHoras(c),
            "sueno_enviado" to (suenoUltimoEnvio(c).takeIf { it > 0 }?.let { TiempoChile.instantAIso(Instant.ofEpochMilli(it)) } ?: ""),
        )
    }

    const val FALTA_PERMISO_SUENO = "Falta el permiso de Sueño en Health Connect. Ajustes de Órbita, toca Health Connect y activa Sueño."
    const val TRASLAPE_HORAS = 6L
    const val MAX_HORAS = 24L * 30
}
