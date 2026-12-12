package `in`.subhone.medistore.admin.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Slate950 = Color(0xFF020617)
val Slate900 = Color(0xFF0F172A)
val Slate700 = Color(0xFF334155)
val Slate500 = Color(0xFF64748B)
val Slate200 = Color(0xFFE2E8F0)
val Slate100 = Color(0xFFF1F5F9)
val Indigo600 = Color(0xFF4F46E5)
val Indigo50 = Color(0xFFEEF2FF)
val Emerald700 = Color(0xFF047857)
val Emerald600 = Color(0xFF059669)
val Emerald50 = Color(0xFFECFDF5)
val Amber700 = Color(0xFFB45309)
val Amber50 = Color(0xFFFFFBEB)
val Red600 = Color(0xFFDC2626)
val Red50 = Color(0xFFFEF2F2)
val BgStart = Color(0xFFF5F7FB)
val BgEnd = Color(0xFFEDF2FA)
val GlassCard = Color(0xF2FFFFFF)

private val AdminColorScheme = lightColorScheme(
    primary = Slate900,
    onPrimary = Color.White,
    secondary = Indigo600,
    onSecondary = Color.White,
    background = BgStart,
    onBackground = Slate900,
    surface = GlassCard,
    onSurface = Slate900,
    surfaceVariant = Slate100,
    onSurfaceVariant = Slate500,
    outline = Slate200,
)

@Composable
fun SubhOneOpsTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AdminColorScheme,
        content = content,
    )
}
