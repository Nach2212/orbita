package cl.nacho.orbita.poc.notificaciones

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

class NotificacionParserTest {

    private val ahora: Instant = Instant.parse("2026-12-21T15:30:00Z")

    @Test
    fun pagoMercadoPagoConPuntoMiles() {
        val res = NotificacionParser.procesar(
            "com.mercadopago.wallet",
            "Pagaste $12.345",
            "Tu pago en Líder Express fue aprobado",
            ahora
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        assertEquals("mercado_pago", res.cuenta)
        assertEquals("gasto", res.tipo)
        assertEquals(12345L, res.montoClp)
        assertEquals("Líder Express", res.comercio)
    }

    @Test
    fun transferenciaRecibidaMercadoPagoMillon() {
        val res = NotificacionParser.procesar(
            "com.mercadopago.wallet",
            "Recibiste una transferencia",
            "Te transfirieron $ 1.250.000 de Juan Pérez",
            ahora
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        assertEquals("mercado_pago", res.cuenta)
        assertEquals("transferencia_recibida", res.tipo)
        assertEquals(1250000L, res.montoClp)
    }

    @Test
    fun compraBancoBiceClp() {
        val res = NotificacionParser.procesar(
            "cl.bice.apppersonas",
            "Compra aprobada",
            "Compra en Café Copec por CLP 4.990 con tarjeta terminada en 1234",
            ahora
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        assertEquals("bice", res.cuenta)
        assertEquals("gasto", res.tipo)
        assertEquals(4990L, res.montoClp)
        assertEquals("Café Copec", res.comercio)
        assertTrue(!res.textoSanitizado.contains("1234"))
        assertTrue(res.textoSanitizado.contains("[TARJETA]"))
    }

    @Test
    fun montoPequenoSinPuntos() {
        val res = NotificacionParser.procesar(
            "com.mercadopago.wallet",
            "Pago aprobado",
            "Pagaste $890 en Metro",
            ahora
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        assertEquals(890L, res.montoClp)
        assertEquals("gasto", res.tipo)
    }

    @Test
    fun transferenciaEnviadaBice() {
        val res = NotificacionParser.procesar(
            "cl.bice.bicemovil",
            "Hicimos la transferencia",
            "Transferencia realizada a María Gómez por $45.000",
            ahora
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        assertEquals("bice", res.cuenta)
        assertEquals("transferencia_enviada", res.tipo)
        assertEquals(45000L, res.montoClp)
    }

    @Test
    fun notificacionSinMontoCaeEnSinClasificar() {
        val res = NotificacionParser.procesar(
            "cl.bice.apppersonas",
            "Aviso Banco BICE",
            "Tu cartola mensual ya está disponible para revisar",
            ahora
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        assertEquals("bice", res.cuenta)
        assertEquals("sin_clasificar", res.tipo)
        assertNull(res.montoClp)
    }

    @Test
    fun descartaCodigoVerificacionOtp() {
        val res = NotificacionParser.procesar(
            "com.mercadopago.wallet",
            "Código de verificación",
            "Tu código de seguridad es 482910. No lo compartas.",
            ahora
        )
        assertEquals(NotificacionParser.ResultadoNotificacion.DescartadaSensible, res)
    }

    @Test
    fun descartaClaveDinamicaBicePass() {
        val res = NotificacionParser.procesar(
            "cl.bice.apppersonas",
            "BICEPass",
            "Autoriza tu operación con clave dinámica 774123",
            ahora
        )
        assertEquals(NotificacionParser.ResultadoNotificacion.DescartadaSensible, res)
    }

    @Test
    fun redactaNumeroTarjetaYCuentaLarga() {
        val limpio = NotificacionParser.sanitizarTexto(
            "Cargo tarjeta 4532 1234 5678 9012 en cuenta corriente 00123456789"
        )
        assertTrue(!limpio.contains("4532"))
        assertTrue(!limpio.contains("00123456789"))
        assertTrue(limpio.contains("[REDACTADO]"))
    }

    @Test
    fun ignoraAppsAjenas() {
        val res = NotificacionParser.procesar(
            "com.whatsapp",
            "Juan",
            "Te pagué $10.000",
            ahora
        )
        assertEquals(NotificacionParser.ResultadoNotificacion.Ignorada, res)
    }

    @Test
    fun mismaHuellaEnMismoMinuto() {
        val r1 = NotificacionParser.procesar(
            "com.mercadopago.wallet",
            "Pagaste $3.500",
            "Pago en Starbucks",
            Instant.parse("2026-12-21T15:30:10Z")
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        val r2 = NotificacionParser.procesar(
            "com.mercadopago.wallet",
            "Pagaste $3.500",
            "Pago en Starbucks",
            Instant.parse("2026-12-21T15:30:45Z")
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        assertEquals(r1.huella, r2.huella)
    }

    @Test
    fun ingresoDevolucionMercadoPago() {
        val res = NotificacionParser.procesar(
            "com.mercadopago.wallet",
            "Devolución acreditada",
            "Acreditamos $9.990 en tu cuenta",
            ahora
        ) as NotificacionParser.ResultadoNotificacion.Capturada

        assertEquals("ingreso", res.tipo)
        assertEquals(9990L, res.montoClp)
    }

    @Test
    fun compraAutorizadaSinPuntoDeMilesNoEsClave() {
        for (monto in listOf("\$4990", "\$ 4990", "CLP 4990", "CLP4990", "4990 pesos")) {
            val res = NotificacionParser.procesar(
                "cl.bice.apppersonas", "Compra autorizada", "Compra autorizada por $monto en Copec", ahora
            )
            assertTrue(monto, res is NotificacionParser.ResultadoNotificacion.Capturada)
            assertEquals(monto, 4990L, (res as NotificacionParser.ResultadoNotificacion.Capturada).montoClp)
        }
    }

    @Test
    fun claveSigueDescartadaAunqueElAvisoTraigaMonto() {
        val textos = listOf(
            "Clave 774123 para tu compra por \$4990",
            "Compra por \$4990. Código: 482910",
            "Usa el código 482 910 para entrar",
            "Autoriza con 774123 la compra por \$4990"
        )
        for (texto in textos) {
            val res = NotificacionParser.procesar("cl.bice.apppersonas", "Banco BICE", texto, ahora)
            assertEquals(texto, NotificacionParser.ResultadoNotificacion.DescartadaSensible, res)
        }
    }
}
