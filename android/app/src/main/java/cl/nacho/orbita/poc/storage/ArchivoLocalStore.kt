package cl.nacho.orbita.poc.storage

import android.content.Context
import cl.nacho.orbita.poc.util.JsonUtil
import cl.nacho.orbita.poc.util.TiempoChile
import java.io.File
import java.io.FileOutputStream

/**
 * Almacenamiento 100% local en archivos JSONL dentro del almacenamiento de la app.
 * No envía nada por red. Los avisos del banco van en la carpeta privada, que no se ve por cable ni desde otras apps.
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
    val archivoNotificaciones: File get() = File(context.noBackupFilesDir, AVISOS).also(::traerAvisos)

    /** Hasta la 4.1 los avisos del banco estaban en la carpeta visible. Se pasan una vez; si no resulta, se prueba de nuevo la próxima. */
    private fun traerAvisos(nuevo: File) = synchronized(CANDADO) {
        if (avisosTraidos) return@synchronized
        avisosTraidos = listOf(carpetaBase, File(context.filesDir, "orbita_fase0"))
            .map { runCatching { mudar(File(it, AVISOS), nuevo) }.getOrDefault(false) }.all { it }
    }

    fun guardarSiNoExistePorHuella(archivo: File, huella: String, lineaJson: String): Boolean = synchronized(CANDADO) {
        if (huellaExiste(archivo, huella)) return@synchronized false
        archivo.appendText(lineaJson + "\n", Charsets.UTF_8)
        true
    }

    fun agregarLinea(archivo: File, lineaJson: String) = synchronized(CANDADO) {
        archivo.appendText(lineaJson + "\n", Charsets.UTF_8)
    }

    /**
     * Anota cada revisión de Health Connect y la cuenta aparte. El detalle sirve para ver qué pasó estos días:
     * al pasar de 200 KB (más de una semana) quedan las últimas quinientas líneas.
     */
    fun anotarRevision(lineaJson: String) = synchronized(CANDADO) {
        val antes = revisiones()
        agregarLinea(archivoWorkerLog, lineaJson)
        prefs.edit().putInt("revisiones", antes + 1).apply()
        if (archivoWorkerLog.length() > 200_000) archivoWorkerLog.writeText(ultimas(leerLineas(archivoWorkerLog), 500), Charsets.UTF_8)
    }

    /** Las de antes de llevar la cuenta aparte están en el archivo. */
    fun revisiones(): Int = prefs.getInt("revisiones", -1).takeIf { it >= 0 } ?: leerLineas(archivoWorkerLog).size

    private fun huellaExiste(archivo: File, huella: String): Boolean {
        if (!archivo.exists()) return false
        val buscado = "\"huella\":\"${JsonUtil.escapar(huella)}\""
        return archivo.useLines(Charsets.UTF_8) { lines ->
            lines.any { it.contains(buscado) }
        }
    }

    fun leerLineas(archivo: File): List<String> = synchronized(CANDADO) { lineasDe(archivo) }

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
        val revisiones: Int,
        val totalMp: Int,
        val mpConMonto: Int,
        val totalBice: Int,
        val biceConMonto: Int,
        val otpsDescartados: Int
    )

    fun estadisticas(): Estadisticas {
        val entrenos = leerLineas(archivoEntrenos)
        val descartados = leerLineas(archivoDescartados)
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
            revisiones = revisiones(),
            totalMp = mp,
            mpConMonto = mpMonto,
            totalBice = bice,
            biceConMonto = biceMonto,
            otpsDescartados = otpsDescartados()
        )
    }

    companion object {
        private const val AVISOS = "notificaciones_banco.jsonl"
        /** Uno para toda la app: el que escucha al banco y el que envía usan cada uno su propio ArchivoLocalStore. */
        private val CANDADO = Any()
        private var avisosTraidos = false

        private fun lineasDe(archivo: File) = if (archivo.exists()) archivo.readLines(Charsets.UTF_8).filter { it.isNotBlank() } else emptyList()

        /**
         * Pasa las líneas de un archivo a otro sin repetir (por huella) y sin perder: el viejo se borra recién cuando
         * el nuevo está completo en el disco. Si se corta a la mitad, se puede volver a correr. Devuelve si ya no queda nada que pasar.
         */
        fun mudar(viejo: File, nuevo: File): Boolean {
            if (!viejo.exists()) return true
            val antes = lineasDe(viejo)
            val juntas = (antes + lineasDe(nuevo)).distinctBy { JsonUtil.leerCampoString(it, "huella") ?: it }
            nuevo.parentFile?.mkdirs()
            val borrador = File(nuevo.parentFile, nuevo.name + ".tmp")
            FileOutputStream(borrador).use { it.write(juntas.joinToString("") { l -> l + "\n" }.toByteArray(Charsets.UTF_8)); it.fd.sync() }
            if (lineasDe(borrador) != juntas || !borrador.renameTo(nuevo)) return false
            return viejo.delete()
        }

        fun ultimas(lineas: List<String>, n: Int): String = lineas.takeLast(n).joinToString("\n", postfix = "\n")
    }
}
