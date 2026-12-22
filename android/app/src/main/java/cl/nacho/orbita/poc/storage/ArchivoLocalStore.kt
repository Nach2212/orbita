package cl.nacho.orbita.poc.storage

import android.content.Context
import cl.nacho.orbita.poc.util.JsonUtil
import cl.nacho.orbita.poc.util.TiempoChile
import java.io.File

/**
 * Almacenamiento 100% local en archivos JSONL dentro del almacenamiento de la app.
 * No envía nada por red.
 */
class ArchivoLocalStore(private val context: Context) {

    private val prefs = context.getSharedPreferences("orbita_poc_prefs", Context.MODE_PRIVATE)

    val carpetaBase: File by lazy {
        val dir = context.getExternalFilesDir("orbita_fase0")
            ?: File(context.filesDir, "orbita_fase0")
        if (!dir.exists()) dir.mkdirs()
        dir
    }

    val archivoEntrenos: File get() = File(carpetaBase, "entrenos_hc.jsonl")
    val archivoDescartados: File get() = File(carpetaBase, "entrenos_descartados.jsonl")
    val archivoWorkerLog: File get() = File(carpetaBase, "worker_log.jsonl")
    val archivoNotificaciones: File get() = File(carpetaBase, "notificaciones_banco.jsonl")
    val archivoResumen: File get() = File(carpetaBase, "resumen_prueba.txt")

    @Synchronized
    fun guardarSiNoExistePorHuella(archivo: File, huella: String, lineaJson: String): Boolean {
        if (huellaExiste(archivo, huella)) return false
        archivo.appendText(lineaJson + "\n", Charsets.UTF_8)
        return true
    }

    @Synchronized
    fun agregarLinea(archivo: File, lineaJson: String) {
        archivo.appendText(lineaJson + "\n", Charsets.UTF_8)
    }

    private fun huellaExiste(archivo: File, huella: String): Boolean {
        if (!archivo.exists()) return false
        val buscado = "\"huella\":\"${JsonUtil.escapar(huella)}\""
        return archivo.useLines(Charsets.UTF_8) { lines ->
            lines.any { it.contains(buscado) }
        }
    }

    @Synchronized
    fun leerLineas(archivo: File): List<String> {
        if (!archivo.exists()) return emptyList()
        return archivo.readLines(Charsets.UTF_8).filter { it.isNotBlank() }
    }

    fun incrementarOtpsDescartados() {
        val actual = prefs.getInt("otps_descartados", 0)
        prefs.edit().putInt("otps_descartados", actual + 1).apply()
    }

    fun otpsDescartados(): Int = prefs.getInt("otps_descartados", 0)

    fun registrarSyncHc(ok: Boolean, mensaje: String) {
        prefs.edit()
            .putString("ultima_sync_hc", TiempoChile.ahoraIso())
            .putBoolean("ultima_sync_hc_ok", ok)
            .putString("ultimo_error_hc", if (ok) "" else mensaje)
            .apply()
    }

    fun ultimaSyncHc(): String = prefs.getString("ultima_sync_hc", "Nunca") ?: "Nunca"
    fun ultimoErrorHc(): String = prefs.getString("ultimo_error_hc", "") ?: ""

    fun registrarNotifBanco() {
        prefs.edit().putString("ultima_notif_banco", TiempoChile.ahoraIso()).apply()
    }

    fun ultimaNotifBanco(): String = prefs.getString("ultima_notif_banco", "Ninguna aún") ?: "Ninguna aún"

    data class Estadisticas(
        val totalEntrenosSamsung: Int,
        val totalEntrenosDescartados: Int,
        val totalWorkerEjecuciones: Int,
        val totalMp: Int,
        val mpConMonto: Int,
        val totalBice: Int,
        val biceConMonto: Int,
        val otpsDescartados: Int
    )

    fun estadisticas(): Estadisticas {
        val entrenos = leerLineas(archivoEntrenos)
        val descartados = leerLineas(archivoDescartados)
        val worker = leerLineas(archivoWorkerLog)
        val notifs = leerLineas(archivoNotificaciones)

        var mp = 0
        var mpMonto = 0
        var bice = 0
        var biceMonto = 0

        for (l in notifs) {
            val cuenta = JsonUtil.leerCampoString(l, "cuenta")
            val sinMonto = l.contains("\"monto_clp\":null")
            if (cuenta == "mercado_pago") {
                mp++
                if (!sinMonto) mpMonto++
            } else if (cuenta == "bice") {
                bice++
                if (!sinMonto) biceMonto++
            }
        }

        return Estadisticas(
            totalEntrenosSamsung = entrenos.size,
            totalEntrenosDescartados = descartados.size,
            totalWorkerEjecuciones = worker.size,
            totalMp = mp,
            mpConMonto = mpMonto,
            totalBice = bice,
            biceConMonto = biceMonto,
            otpsDescartados = otpsDescartados()
        )
    }

    fun generarResumenTexto(): File {
        val s = estadisticas()
        val pctMp = if (s.totalMp > 0) (s.mpConMonto * 100 / s.totalMp) else 0
        val pctBice = if (s.totalBice > 0) (s.biceConMonto * 100 / s.totalBice) else 0

        val sb = StringBuilder()
        sb.appendLine("=== ÓRBITA PoC · FASE 0 · RESUMEN DE PRUEBAS ===")
        sb.appendLine("Generado (America/Santiago): ${TiempoChile.ahoraIso()}")
        sb.appendLine("Carpeta local: ${carpetaBase.absolutePath}")
        sb.appendLine()
        sb.appendLine("--- PRUEBA 1: HEALTH CONNECT (SAMSUNG HEALTH) ---")
        sb.appendLine("Entrenos Samsung Health guardados: ${s.totalEntrenosSamsung}")
        sb.appendLine("Entrenos descartados (Strava/otros): ${s.totalEntrenosDescartados}")
        sb.appendLine("Ejecuciones del worker: ${s.totalWorkerEjecuciones}")
        sb.appendLine("Última sync: ${ultimaSyncHc()} ${if (ultimoErrorHc().isNotBlank()) "(Error: ${ultimoErrorHc()})" else ""}")
        sb.appendLine()
        sb.appendLine("--- PRUEBA 2: NOTIFICACIONES (MERCADO PAGO Y BICE) ---")
        sb.appendLine("Mercado Pago: ${s.mpConMonto}/${s.totalMp} con monto ($pctMp%) — Criterio >= 95%")
        sb.appendLine("Banco BICE: ${s.biceConMonto}/${s.totalBice} con monto ($pctBice%)")
        sb.appendLine("OTPs / claves descartadas (no guardadas): ${s.otpsDescartados}")
        sb.appendLine("Última notificación bancaria: ${ultimaNotifBanco()}")
        sb.appendLine()
        sb.appendLine("--- ÚLTIMOS 10 ENTRENOS SAMSUNG HEALTH ---")
        leerLineas(archivoEntrenos).takeLast(10).forEach { sb.appendLine(it) }
        sb.appendLine()
        sb.appendLine("--- ÚLTIMAS 15 NOTIFICACIONES BANCARIAS ---")
        leerLineas(archivoNotificaciones).takeLast(15).forEach { sb.appendLine(it) }

        archivoResumen.writeText(sb.toString(), Charsets.UTF_8)
        return archivoResumen
    }
}
