package `in`.subhone.medistore.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Slate900 = Color(0xFF0F172A)
val Slate700 = Color(0xFF334155)
val Slate500 = Color(0xFF64748B)
val Slate200 = Color(0xFFE2E8F0)
val Emerald700 = Color(0xFF047857)
val Emerald600 = Color(0xFF059669)
val Emerald50 = Color(0xFFECFDF5)
val BgStart = Color(0xFFF4FAF8)
val BgEnd = Color(0xFFEDF4FC)
val GlassSurface = Color(0xBDF8FAFC)
val GlassCard = Color(0x52FFFFFF)

private val SubhOneColorScheme = lightColorScheme(
    primary = Slate900,
    onPrimary = Color.White,
    secondary = Emerald600,
    onSecondary = Color.White,
    background = BgStart,
    onBackground = Slate900,
    surface = GlassCard,
    onSurface = Slate900,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = Slate500,
    outline = Slate200,
)

@Composable
fun SubhOneTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = SubhOneColorScheme,
        content = content
    )
}
