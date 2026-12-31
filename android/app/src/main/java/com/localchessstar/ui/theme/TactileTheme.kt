package com.localchessstar.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val ElectricEmerald = Color(0xFF10B981)
val EmeraldBezel = Color(0xFF047857)
val CrownAmber = Color(0xFFF59E0B)
val AmberBezel = Color(0xFFB45309)

private val LightTokens = lightColorScheme(
    primary = ElectricEmerald,
    onPrimary = Color(0xFF042F2E),
    secondary = CrownAmber,
    onSecondary = Color(0xFF451A03),
    background = Color(0xFFF4F7F6),
    surface = Color(0xFFFFFFFF),
    onBackground = Color(0xFF0F172A),
    onSurface = Color(0xFF0F172A),
    outline = Color(0xFFD5DEDA),
)

private val DarkTokens = darkColorScheme(
    primary = ElectricEmerald,
    onPrimary = Color(0xFF042F2E),
    secondary = CrownAmber,
    onSecondary = Color(0xFF451A03),
    background = Color(0xFF0B1220),
    surface = Color(0xFF131D31),
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9),
    outline = Color(0xFF24324D),
)

@Composable
fun LocalChessStarTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkTokens else LightTokens,
        content = content
    )
}
