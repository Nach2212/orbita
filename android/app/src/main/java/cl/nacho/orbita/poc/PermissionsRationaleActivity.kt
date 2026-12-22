package cl.nacho.orbita.poc

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import cl.nacho.orbita.poc.ui.Colores
import cl.nacho.orbita.poc.ui.Pantalla

/**
 * Pantalla requerida por Health Connect para explicar por qué la app lee ejercicios.
 */
class PermissionsRationaleActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Pantalla(this).apply {
            titulo("Por qué Órbita lee tus entrenos")
            texto(
                "Esta app de prueba lee solo sesiones de ejercicio y distancia de Health Connect, " +
                    "también en segundo plano y del historial. Guarda el detalle de las de Samsung Health; del resto, solo la app de origen, el tipo y la hora.",
                16f, Colores.texto, arriba = 16
            )
            texto(
                "No tiene acceso a internet. Los datos quedan en este teléfono, salvo que actives la copia de entrenos a un archivo que tú eliges.",
                16f, Colores.texto, arriba = 12
            )
            accion("Cerrar") { finish() }
            mostrar()
        }
    }
}
