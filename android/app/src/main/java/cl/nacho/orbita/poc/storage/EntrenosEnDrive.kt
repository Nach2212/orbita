package cl.nacho.orbita.poc.storage

import android.content.Context
import android.content.Intent
import android.net.Uri
import cl.nacho.orbita.poc.util.JsonUtil
import cl.nacho.orbita.poc.util.TiempoChile

/**
 * Copia los entrenos a UN archivo que Nacho elige con el selector del sistema (por ejemplo en su Drive).
 * La app sigue sin permiso de internet: quien sube el archivo es la app de Drive.
 * Está apagado hasta que se elige el archivo, y nunca incluye los avisos del banco.
 */
class EntrenosEnDrive(private val context: Context) {

    private val prefs = context.getSharedPreferences("orbita_poc_prefs", Context.MODE_PRIVATE)

    fun activo(): Boolean = prefs.getString(K_URI, null) != null
    fun ultimaCopia(): String = prefs.getString(K_FECHA, "") ?: ""
    fun error(): String = prefs.getString(K_ERROR, "") ?: ""

    fun elegir(uri: Uri) {
        val permiso = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        try {
            context.contentResolver.takePersistableUriPermission(uri, permiso)
        } catch (e: SecurityException) {
            prefs.edit().putString(K_ERROR, "Ese lugar no deja escribir después de cerrar la app. Elige otro.").apply()
            return
        }
        prefs.edit().putString(K_URI, uri.toString()).remove(K_HUELLA).remove(K_ERROR).remove(K_FECHA).apply()
    }

    fun apagar() {
        prefs.edit().remove(K_URI).remove(K_HUELLA).remove(K_ERROR).remove(K_FECHA).apply()
    }

    /** Escribe solo si hay entrenos nuevos o si la copia anterior falló. */
    fun copiar(store: ArchivoLocalStore) {
        val uri = prefs.getString(K_URI, null) ?: return
        val lineas = store.leerLineas(store.archivoEntrenos)
        val huella = "${lineas.size}|${lineas.lastOrNull().hashCode()}"
        if (huella == prefs.getString(K_HUELLA, null)) return
        try {
            val salida = context.contentResolver.openOutputStream(Uri.parse(uri), "wt")
                ?: throw IllegalStateException("no se pudo abrir el archivo")
            salida.use { it.write(armarJson(lineas, TiempoChile.ahoraIso()).toByteArray(Charsets.UTF_8)) }
            prefs.edit().putString(K_HUELLA, huella).putString(K_FECHA, TiempoChile.ahoraIso()).remove(K_ERROR).apply()
        } catch (e: Exception) {
            prefs.edit().putString(K_ERROR, "No se pudo copiar: ${e.message ?: e.javaClass.simpleName}").apply()
        }
    }

    companion object {
        const val NOMBRE = "orbita-entrenos.json"
        private const val MAXIMO = 200
        private const val K_URI = "drive_uri"
        private const val K_HUELLA = "drive_huella"
        private const val K_FECHA = "drive_fecha"
        private const val K_ERROR = "drive_error"

        fun armarJson(lineas: List<String>, ahoraIso: String): String =
            "{\"version\":1,\"actualizado\":\"${JsonUtil.escapar(ahoraIso)}\",\"entrenos\":[" +
                lineas.takeLast(MAXIMO).joinToString(",\n") + "]}"
    }
}
