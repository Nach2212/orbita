package cl.nacho.orbita.poc.notificaciones

import cl.nacho.orbita.poc.util.JsonUtil
import cl.nacho.orbita.poc.util.TiempoChile
import java.text.Normalizer
import java.time.Instant

/**
 * Parser puro de notificaciones de Mercado Pago y Banco BICE.
 * Regla de seguridad (Riesgo 7): descarta códigos OTP/claves dinámicas y redacta números de tarjeta/cuenta.
 * Regla de resiliencia (Riesgo 2): lo que no se entiende se guarda igual como "sin_clasificar" con su texto sanitizado.
 */
object NotificacionParser {

    sealed class ResultadoNotificacion {
        data object Ignorada : ResultadoNotificacion()
        data object DescartadaSensible : ResultadoNotificacion()
        data class Capturada(
            val huella: String,
            val cuenta: String,
            val paquete: String,
            val fechaCl: String,
            val tipo: String,
            val montoClp: Long?,
            val comercio: String,
            val tituloSanitizado: String,
            val textoSanitizado: String
        ) : ResultadoNotificacion() {
            fun aJson(): String = JsonUtil.objeto(
                "huella" to huella,
                "cuenta" to cuenta,
                "paquete" to paquete,
                "fecha_cl" to fechaCl,
                "tipo" to tipo,
                "monto_clp" to montoClp,
                "comercio" to comercio,
                "titulo" to tituloSanitizado,
                "texto" to textoSanitizado
            )
        }
    }

    private val PALABRAS_SENSIBLES = listOf(
        "codigo de verificacion",
        "codigo de seguridad",
        "clave dinamica",
        "bicepass",
        "otp",
        "contrasena",
        "pin de seguridad",
        "token de seguridad",
        "validar tu identidad",
        "no compartas este codigo",
        "autoriza tu operacion",
        "clave temporal",
        "codigo para ingresar",
        "ingresa el codigo",
        "tu codigo es"
    )

    private val REGEX_TARJETA = Regex("""\b(?:\d[ -]*?){12,19}\b""")
    private val REGEX_TARJETA_ENMASCARADA = Regex("""(?i)(?:\*{2,}|x{3,}|terminad[ao]\s+en)\s*\d{4}""")
    private val REGEX_CUENTA_LARGA = Regex("""(?i)\bcuenta\s*(?:n[°º#]?|corriente|vista|rut)?\s*:?\s*[\d.\-]{6,20}""")
    private val REGEX_MONTO_CLP = Regex("""(?i)(?:\$\s*|CLP\$?\s*)(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?""")
    private val REGEX_MONTO_PESOS = Regex("""(?i)(\d{1,3}(?:\.\d{3})+|\d+)\s*pesos\b""")
    // Un número con $, CLP o "pesos" es un monto ("compra autorizada por $4990"), no una clave.
    private val REGEX_OTP_6 = Regex("""(?i)\b(?:codigo|clave|token|pin|autoriza\w*)\b[^0-9$]{0,20}(?<!clp\s)\b(?:\d{4,8}|\d{3}[ -]\d{3})\b(?!\s*pesos)""")

    fun cuentaDePaquete(paquete: String): String? {
        val p = paquete.lowercase()
        return when {
            p == "com.mercadopago.wallet" || p.contains("mercadopago") -> "mercado_pago"
            p.startsWith("cl.bice.") || p.contains("bice") -> "bice"
            else -> null
        }
    }

    fun normalizar(texto: String): String {
        val nfd = Normalizer.normalize(texto.lowercase(), Normalizer.Form.NFD)
        return nfd.replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "").trim()
    }

    fun esSensibleODescartable(titulo: String, texto: String): Boolean {
        val combinado = normalizar("$titulo $texto")
        if (PALABRAS_SENSIBLES.any { combinado.contains(it) }) return true
        if (REGEX_OTP_6.containsMatchIn(combinado)) return true
        return false
    }

    fun sanitizarTexto(texto: String): String {
        var limpio = texto.trim()
        limpio = REGEX_TARJETA_ENMASCARADA.replace(limpio, "[TARJETA]")
        limpio = REGEX_CUENTA_LARGA.replace(limpio, "cuenta [REDACTADA]")
        limpio = REGEX_TARJETA.replace(limpio, "[REDACTADO]")
        return limpio
    }

    fun extraerMontoCLP(texto: String): Long? {
        val m1 = REGEX_MONTO_CLP.find(texto)
        val raw = m1?.groupValues?.get(1) ?: REGEX_MONTO_PESOS.find(texto)?.groupValues?.get(1) ?: return null
        val soloDigitos = raw.replace(".", "")
        return soloDigitos.toLongOrNull()?.takeIf { it > 0 }
    }

    fun clasificarTipo(titulo: String, texto: String): String {
        val c = normalizar("$titulo $texto")
        return when {
            c.contains("recibiste una transferencia") || c.contains("te transfirio") || c.contains("abono por transferencia") ->
                "transferencia_recibida"
            c.contains("transferiste") || c.contains("enviaste") || c.contains("hicimos la transferencia") || c.contains("transferencia realizada") || c.contains("transferencia a") ->
                "transferencia_enviada"
            c.contains("pagaste") || c.contains("compra") || c.contains("cargo") || c.contains("pago aprobado") || c.contains("pago con") || c.contains("cobraron") || c.contains("consumo") || c.contains("debito") ->
                "gasto"
            c.contains("ingresaste") || c.contains("devolucion") || c.contains("reembolso") || c.contains("acreditamos") || c.contains("recibiste") || c.contains("abono") ->
                "ingreso"
            else -> "sin_clasificar"
        }
    }

    fun extraerComercio(titulo: String, texto: String): String {
        val limpio = sanitizarTexto("$titulo $texto")
        val patrones = listOf(
            Regex("""(?i)\b(?:pagaste|compra|consumo)\b.*?\ben\s+([A-Za-z0-9ÁÉÍÓÚÑáéíóúñ.&' \-]{2,40})"""),
            Regex("""(?i)\b(?:transferiste|enviaste|transferencia)\s+a\s+([A-Za-z0-9ÁÉÍÓÚÑáéíóúñ.&' \-]{2,40})"""),
            Regex("""(?i)\b(?:recibiste|te transfirio)\s+(?:de\s+)?([A-Za-z0-9ÁÉÍÓÚÑáéíóúñ.&' \-]{2,40})"""),
            Regex("""(?i)\bcomercio\s*:?\s*([A-Za-z0-9ÁÉÍÓÚÑáéíóúñ.&' \-]{2,40})""")
        )
        for (p in patrones) {
            val match = p.find(limpio) ?: continue
            val cand = match.groupValues[1]
                .split(Regex("""\s+(?:fue|aprobado|aprobada|por|con|el|la|monto|\$|CLP)\b""", RegexOption.IGNORE_CASE))[0]
                .trim(' ', '.', ',', '-', ':')
            if (cand.length >= 2) return cand.take(40)
        }
        return ""
    }

    fun huellaNotificacion(
        cuenta: String,
        minutoIso: String,
        monto: Long?,
        comercio: String,
        textoLimpio: String
    ): String {
        val baseComercio = if (comercio.isNotBlank()) normalizar(comercio) else normalizar(textoLimpio).take(32)
        return "$cuenta|$minutoIso|${monto ?: 0}|$baseComercio"
    }

    fun procesar(
        paquete: String,
        titulo: String,
        texto: String,
        instante: Instant
    ): ResultadoNotificacion {
        val cuenta = cuentaDePaquete(paquete) ?: return ResultadoNotificacion.Ignorada
        if (titulo.isBlank() && texto.isBlank()) return ResultadoNotificacion.Ignorada
        if (esSensibleODescartable(titulo, texto)) return ResultadoNotificacion.DescartadaSensible

        val tituloLimpio = sanitizarTexto(titulo)
        val textoLimpio = sanitizarTexto(texto)
        val combinado = "$tituloLimpio $textoLimpio".trim()
        val monto = extraerMontoCLP(combinado)
        val tipo = clasificarTipo(tituloLimpio, textoLimpio)
        val comercio = extraerComercio(tituloLimpio, textoLimpio)
        val minuto = TiempoChile.minutoClave(instante)
        val huella = huellaNotificacion(cuenta, minuto, monto, comercio, textoLimpio)

        return ResultadoNotificacion.Capturada(
            huella = huella,
            cuenta = cuenta,
            paquete = paquete,
            fechaCl = TiempoChile.instantAIso(instante),
            tipo = tipo,
            montoClp = monto,
            comercio = comercio,
            tituloSanitizado = tituloLimpio,
            textoSanitizado = textoLimpio
        )
    }
}
