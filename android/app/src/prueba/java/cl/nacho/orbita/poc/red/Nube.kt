package cl.nacho.orbita.poc.red

import android.content.Context
import androidx.appcompat.app.AppCompatActivity
import cl.nacho.orbita.poc.ui.Pantalla

/** Variante de prueba: no hay red. Todo queda en el teléfono. */
object Nube {
    const val NOTA = "Esta versión no tiene internet. Los avisos del banco no salen de este teléfono salvo que exportes el resumen."

    @Suppress("UNUSED_PARAMETER")
    fun enviarPendientes(context: Context) = Unit

    @Suppress("UNUSED_PARAMETER")
    fun seccion(act: AppCompatActivity, p: Pantalla): () -> Unit = {}
}
