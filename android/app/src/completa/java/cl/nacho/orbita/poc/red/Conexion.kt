package cl.nacho.orbita.poc.red

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Dirección del cerebro, llave de este celular (cifrada por el teléfono) y qué se envió ya. */
class Conexion(context: Context) {

    private val prefs = context.getSharedPreferences("orbita_red", Context.MODE_PRIVATE)
    private val cola = context.getSharedPreferences("orbita_cola", Context.MODE_PRIVATE)
    private val enviados = File(context.filesDir, "enviados.txt")

    fun cliente(): Cliente? {
        val url = prefs.getString("url", null) ?: return null
        val llave = prefs.getString("llave", null)?.let { runCatching { descifrar(it) }.getOrNull() } ?: return null
        return Cliente(url, llave)
    }

    fun guardar(url: String, llave: String) {
        prefs.edit().putString("url", url).putString("llave", cifrar(llave)).apply()
    }

    fun desconectar() {
        prefs.edit().clear().apply()
    }

    var ultimoEnvio: Long
        get() = prefs.getLong("ultimo_envio", 0)
        set(v) = prefs.edit().putLong("ultimo_envio", v).apply()
    var ultimoLatido: Long
        get() = prefs.getLong("ultimo_latido", 0)
        set(v) = prefs.edit().putLong("ultimo_latido", v).apply()
    var error: String
        get() = prefs.getString("error", "") ?: ""
        set(v) = prefs.edit().putString("error", v).apply()
    /** Último resumen del cerebro, para el widget de inicio. */
    var resumen: String
        get() = prefs.getString("resumen", "") ?: ""
        set(v) = prefs.edit().putString("resumen", v).apply()

    fun yaEnviados(): Set<String> = if (enviados.exists()) enviados.readLines().toSet() else emptySet()
    fun marcarEnviado(huella: String) = enviados.appendText(huella.replace('\n', ' ') + "\n")

    /** Cuántas veces seguidas falló cada envío que sigue pendiente. */
    fun fallas(): Map<String, Int> = cola.all.mapNotNull { (k, v) -> (v as? Int)?.let { k to it } }.toMap()
    fun anotarFallas(huella: String, n: Int) = cola.edit().apply { if (n > 0) putInt(huella, n) else remove(huella) }.apply()

    private fun clave(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(
                KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build()
            )
            generateKey()
        }
    }

    private fun cifrar(texto: String): String {
        val c = Cipher.getInstance(MODO).apply { init(Cipher.ENCRYPT_MODE, clave()) }
        return Base64.encodeToString(c.iv + c.doFinal(texto.toByteArray()), Base64.NO_WRAP)
    }

    private fun descifrar(texto: String): String {
        val b = Base64.decode(texto, Base64.NO_WRAP)
        val c = Cipher.getInstance(MODO).apply { init(Cipher.DECRYPT_MODE, clave(), GCMParameterSpec(128, b, 0, 12)) }
        return String(c.doFinal(b, 12, b.size - 12))
    }

    private companion object {
        const val ALIAS = "orbita_llave"
        const val MODO = "AES/GCM/NoPadding"
    }
}
