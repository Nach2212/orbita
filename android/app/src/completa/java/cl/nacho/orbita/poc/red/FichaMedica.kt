package cl.nacho.orbita.poc.red

import android.content.Context
import android.util.AtomicFile
import java.io.File
import java.io.IOException
import org.json.JSONException
import org.json.JSONObject

/**
 * La ficha médica, solo en este celular.
 * Vive en la carpeta privada que Android nunca copia a la nube ni a otro teléfono (noBackupFilesDir). Nadie más la usa:
 * no va al cerebro, ni a las planillas, ni a los archivos que se exportan, y ningún error escribe lo que dice.
 * Si se desinstala la app, se borra.
 */
object FichaMedica {
    val CAMPOS = listOf("sangre", "alergias", "remedios", "lesiones", "contacto", "prevision")
    const val LARGO = 600

    private fun archivo(c: Context) = AtomicFile(File(c.noBackupFilesDir, "ficha_medica.json"))

    /** "{}" si todavía no la llena; "" si el archivo está pero no se pudo leer (así la pantalla no la muestra vacía). */
    fun leer(c: Context): String = synchronized(this) {
        val a = archivo(c)
        if (!a.baseFile.exists()) return "{}"
        try { limpiar(String(a.readFully(), Charsets.UTF_8)) ?: "" } catch (e: IOException) { "" }
    }

    fun guardar(c: Context, texto: String): Boolean = synchronized(this) {
        val limpio = limpiar(texto) ?: return false
        val a = archivo(c)
        var f: java.io.FileOutputStream? = null
        try {
            f = a.startWrite()
            f.write(limpio.toByteArray(Charsets.UTF_8))
            a.finishWrite(f)
            true
        } catch (e: IOException) {
            if (f != null) a.failWrite(f)
            false
        }
    }

    /** Solo los seis campos, como texto y sin pasarse de largo. null si no es una ficha. */
    fun limpiar(texto: String): String? = try {
        val j = JSONObject(texto)
        val r = JSONObject()
        for (k in CAMPOS) j.optString(k, "").trim().take(LARGO).let { if (it.isNotEmpty()) r.put(k, it) }
        r.toString()
    } catch (e: JSONException) {
        null
    }
}
