package cl.nacho.orbita.poc.red

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AvisosOrbitaTest {
    private val respuesta = """{"ok":true,"avisos":[
        {"id":"a1","titulo":"Dormiste 5,2 h","texto":"¿Muevo el trote de hoy a mañana?","prioridad":"alta","creado":"2026-12-24T08:10:00-03:00",
         "botones":[{"texto":"Muévelo","accion":"plan_responder","datos":{"id":"p7","respuesta":"mover"}},
                    {"texto":"Déjalo así","accion":"plan_responder","datos":{"id":"p7","respuesta":"dejar"}},
                    {"texto":"Borrar todo","accion":"mov_descartar","datos":{"huella":"x"}}]},
        {"id":"a2","titulo":"K-PLER","texto":"Abre la ventana","prioridad":"","creado":"","botones":[]},
        {"titulo":"sin id"},
        "basura"
    ]}"""

    @Test
    fun leeLosAvisosYSaltaLosMalArmados() {
        val a = AvisosOrbita.leer(respuesta)
        assertEquals(listOf("a1", "a2"), a.map { it.id })
        assertEquals("Dormiste 5,2 h", a[0].titulo)
        assertEquals("alta", a[0].prioridad)
    }

    @Test
    fun soloAceptaBotonesDelPlan() {
        val b = AvisosOrbita.leer(respuesta)[0].botones
        assertEquals(listOf("Muévelo", "Déjalo así"), b.map { it.texto })
        assertTrue(b.all { it.accion == "plan_responder" })
        assertTrue(b[0].datos.contains("\"respuesta\":\"mover\"") && b[0].datos.contains("\"id\":\"p7\""))
    }

    @Test
    fun noRepiteLoYaMostrado() {
        val a = AvisosOrbita.leer(respuesta)
        assertEquals(listOf("a2"), AvisosOrbita.nuevos(a, setOf("a1")).map { it.id })
    }

    @Test
    fun respuestaRaraNoRevienta() {
        assertTrue(AvisosOrbita.leer("""{"ok":false,"error":"accion_desconocida"}""").isEmpty())
        assertTrue(AvisosOrbita.leer("no es json").isEmpty())
        assertTrue(AvisosOrbita.leer("""{"ok":true,"avisos":[{"id":5,"titulo":"","texto":"x"}]}""").let { it.size == 1 && it[0].id == "5" && it[0].titulo == "Órbita" })
    }

    @Test
    fun loVencidoNoSeMuestra() {
        val a = AvisosOrbita.leer("""{"ok":true,"avisos":[{"id":"v","titulo":"t","texto":"x","vence":1000,"creado":1}]}""")[0]
        assertEquals(1000L, a.vence)
        assertTrue(AvisosOrbita.vencido(a, 2000))
        assertTrue(!AvisosOrbita.vencido(a, 500))
        assertTrue(!AvisosOrbita.vencido(a.copy(vence = 0), 2000))
    }

    private fun uno(titulo: String, texto: String, tema: String) =
        AvisosOrbita.leer("{\"ok\":true,\"avisos\":[{\"id\":\"z\",\"titulo\":\"$titulo\",\"texto\":\"$texto\",\"tema\":\"$tema\"}]}")[0]

    @Test
    fun cadaAvisoAbreSuLugar() {
        // tal como llega hoy del cerebro publicado (versión 15)
        val a = uno("Revisa tus datos", "Hay 3 cosas que no calzan. Están en la pestaña Revisión.", "otro")
        assertEquals("revisar", AvisosOrbita.destino(a))
        assertEquals("Hay 3 cosas que no calzan. Toca para ver cuáles son y qué hacer.", a.texto)
        assertEquals("revisar", AvisosOrbita.destino(uno("3 cosas no calzan", "x", "revision")))
        val f = uno("Órbita necesita atención", "Una fuente lleva más de 24 horas sin datos. Revisa Órbita.", "fuentes")
        assertEquals("estado", AvisosOrbita.destino(f))
        assertEquals("ejercicio/salud", AvisosOrbita.destino(uno("Dormiste 4,5 h", "x", "plan")))
        assertTrue(f.texto.endsWith("Toca para ver cuál."))
        val esperado = mapOf("plan" to "ejercicio", "equipo" to "ejercicio", "respuesta" to "ejercicio", "plazo" to "proyectos/fondos", "ocio" to "finanzas", "cierre" to "finanzas",
            "mes" to "finanzas", "aire" to "casa", "aparato" to "casa", "prioridades" to "hoy", "prueba" to "hoy", "" to "hoy")
        esperado.forEach { (tema, vista) -> assertEquals(tema, vista, AvisosOrbita.destino(uno("t", "x", tema))) }
    }

    @Test
    fun soloAbreEnlacesDeGoogle() {
        assertEquals("https://docs.google.com/spreadsheets/d/abc/edit#gid=1", AvisosOrbita.enlaceSeguro("https://docs.google.com/spreadsheets/d/abc/edit#gid=1"))
        assertEquals("", AvisosOrbita.enlaceSeguro("https://docs.google.com.malo.cl/x"))
        assertEquals("", AvisosOrbita.enlaceSeguro("javascript:alert(1)"))
        assertEquals("", AvisosOrbita.enlaceSeguro(""))
    }

    @Test
    fun losAvisosVienenConElResumenSoloSiElCerebroLosManda() {
        val nuevo = """{"ok":true,"porRevisar":0,"avisos":[{"id":"a1","titulo":"Hola","texto":"x"}],"km":6.53}"""
        val antes = """{"ok":true,"porRevisar":0}"""
        assertTrue(AvisosOrbita.vienenEn(nuevo))
        assertTrue(AvisosOrbita.vienenEn("""{"ok":true,"avisos":[]}"""))
        assertFalse(AvisosOrbita.vienenEn(antes))                 // cerebro 17: se piden aparte, como hoy
        assertFalse(AvisosOrbita.vienenEn("no es json"))
        assertEquals("a1", AvisosOrbita.leer(nuevo).single().id)
        val guardado = org.json.JSONObject(AvisosOrbita.sinAvisos(nuevo))
        assertFalse(guardado.has("avisos"))
        assertEquals(6.53, guardado.getDouble("km"), 0.0)
        assertEquals(0, guardado.getInt("porRevisar"))
        assertEquals(antes, AvisosOrbita.sinAvisos(antes))
    }
}
