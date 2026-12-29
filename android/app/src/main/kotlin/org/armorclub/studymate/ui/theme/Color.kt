package org.armorclub.studymate.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * NiyogNest design tokens — "polished depth".
 *
 * Cool slate neutrals, an indigo→violet brand gradient used for hero surfaces and the
 * main action, soft layered cards, and a small set of tile hues for feature icons.
 * Status colors are used only for status.
 * The same values live in the web app's `src/index.css` (@theme) — keep them in sync.
 *
 * Field names predate the redesign and are kept so every screen reads from one place;
 * several legacy fields now alias the same token on purpose (e.g. primaryButton == primary).
 */
@Immutable
data class StudyMateColors(
    val isDark: Boolean,
    // Surfaces
    val background: Color,        // page canvas
    val surface: Color,           // cards, sheets, bars
    val surfaceElevated: Color,   // dialogs, menus
    val surfaceVariant: Color,    // inputs, chips, subtle fills
    val cardBackground: Color,
    val cardBorder: Color,        // hairline borders
    val divider: Color,           // list separators (lighter than borders)
    // Text
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    // Accent
    val primary: Color,
    val onPrimary: Color,
    val primaryButton: Color,
    val onPrimaryButton: Color,
    val primaryContainer: Color,  // selected rows, accent-tinted chips
    val onPrimaryContainer: Color,
    val secondary: Color,
    val accent: Color,
    // Status
    val success: Color,
    val successContainer: Color,
    val warning: Color,
    val warningContainer: Color,
    val error: Color,
    val errorContainer: Color,
    // Chrome
    val chipBackground: Color,
    val bottomNavBackground: Color,
    val topAppBarBackground: Color,
    val drawerBackground: Color,
    val cardGradientStart: Color,
    val cardGradientEnd: Color,
    val playerOverlay: Color,
    val thumbnailPlaceholder: Color,
    // Brand gradient (hero cards, primary button) and soft card shadow
    val brandStart: Color,
    val brandEnd: Color,
    val onBrand: Color,
    val cardShadow: Color
)

object Palette {
    // Neutral (cool slate)
    val N0 = Color(0xFFFFFFFF)
    val N25 = Color(0xFFF6F7FB)
    val N50 = Color(0xFFF0F2F7)
    val N100 = Color(0xFFEBEDF3)
    val N200 = Color(0xFFE3E6EE)
    val N300 = Color(0xFFCDD1DC)
    val N400 = Color(0xFF969BAE)
    val N500 = Color(0xFF6B7186)
    val N600 = Color(0xFF4B5064)
    val N700 = Color(0xFF353A4B)
    val N750 = Color(0xFF2A2E3C)
    val N800 = Color(0xFF222633)
    val N850 = Color(0xFF1A1D28)
    val N900 = Color(0xFF13151E)
    val N950 = Color(0xFF0B0C12)

    // Brand (indigo → violet)
    val Accent = Color(0xFF4F46E5)
    val AccentDark = Color(0xFF8E8CFB)
    val AccentTintLight = Color(0xFFEEEEFF)
    val AccentTextLight = Color(0xFF3730A3)
    val AccentTintDark = Color(0xFF1F1E3D)
    val AccentTextDark = Color(0xFFCBCAFE)
    val BrandStart = Color(0xFF4F46E5)
    val BrandEnd = Color(0xFF8B3DF0)

    // Status
    val Green = Color(0xFF16A34A)
    val GreenDark = Color(0xFF34D399)
    val Amber = Color(0xFFD97706)
    val AmberDark = Color(0xFFFBBF24)
    val Red = Color(0xFFDC2626)
    val RedDark = Color(0xFFF87171)
}

val LightColors = StudyMateColors(
    isDark = false,
    background = Palette.N25,
    surface = Palette.N0,
    surfaceElevated = Palette.N0,
    surfaceVariant = Palette.N50,
    cardBackground = Palette.N0,
    cardBorder = Palette.N200,
    divider = Palette.N100,
    textPrimary = Color(0xFF10131F),
    textSecondary = Palette.N500,
    textMuted = Palette.N400,
    primary = Palette.Accent,
    onPrimary = Palette.N0,
    primaryButton = Palette.Accent,
    onPrimaryButton = Palette.N0,
    primaryContainer = Palette.AccentTintLight,
    onPrimaryContainer = Palette.AccentTextLight,
    secondary = Palette.N600,
    accent = Palette.Accent,
    success = Palette.Green,
    successContainer = Color(0xFFE8F6EC),
    warning = Palette.Amber,
    warningContainer = Color(0xFFFDF3E3),
    error = Palette.Red,
    errorContainer = Color(0xFFFCECEC),
    chipBackground = Palette.N50,
    bottomNavBackground = Palette.N0,
    topAppBarBackground = Palette.N25,
    drawerBackground = Palette.N0,
    cardGradientStart = Palette.N0,
    cardGradientEnd = Palette.N0,
    playerOverlay = Color(0xCC000000),
    thumbnailPlaceholder = Palette.N100,
    brandStart = Palette.BrandStart,
    brandEnd = Palette.BrandEnd,
    onBrand = Palette.N0,
    cardShadow = Color(0xFF1B2040)
)

/** Soft dark (default dark). */
val DarkColors = StudyMateColors(
    isDark = true,
    background = Palette.N950,
    surface = Palette.N900,
    surfaceElevated = Palette.N850,
    surfaceVariant = Palette.N850,
    cardBackground = Palette.N900,
    cardBorder = Palette.N800,
    divider = Palette.N850,
    textPrimary = Palette.N50,
    textSecondary = Palette.N400,
    textMuted = Palette.N500,
    primary = Palette.AccentDark,
    onPrimary = Palette.N950,
    primaryButton = Palette.AccentDark,
    onPrimaryButton = Palette.N950,
    primaryContainer = Palette.AccentTintDark,
    onPrimaryContainer = Palette.AccentTextDark,
    secondary = Palette.N400,
    accent = Palette.AccentDark,
    success = Palette.GreenDark,
    successContainer = Color(0xFF12261A),
    warning = Palette.AmberDark,
    warningContainer = Color(0xFF2A1F0B),
    error = Palette.RedDark,
    errorContainer = Color(0xFF2C1415),
    chipBackground = Palette.N850,
    bottomNavBackground = Palette.N950,
    topAppBarBackground = Palette.N950,
    drawerBackground = Palette.N900,
    cardGradientStart = Palette.N900,
    cardGradientEnd = Palette.N900,
    playerOverlay = Color(0xCC000000),
    thumbnailPlaceholder = Palette.N850,
    brandStart = Color(0xFF5B52F0),
    brandEnd = Color(0xFF8B45F0),
    onBrand = Palette.N0,
    cardShadow = Color(0xFF000000)
)

/** Pure-black variant for OLED screens. Same tokens, canvas at #000. */
val AmoledDarkColors = DarkColors.copy(
    background = Color(0xFF000000),
    surface = Color(0xFF0B0C11),
    cardBackground = Color(0xFF0B0C11),
    surfaceElevated = Palette.N900,
    surfaceVariant = Palette.N900,
    chipBackground = Palette.N900,
    divider = Palette.N900,
    cardBorder = Palette.N850,
    bottomNavBackground = Color(0xFF000000),
    topAppBarBackground = Color(0xFF000000),
    drawerBackground = Color(0xFF0B0C11),
    cardGradientStart = Color(0xFF0B0C11),
    cardGradientEnd = Color(0xFF0B0C11),
    thumbnailPlaceholder = Palette.N900
)

// Kept for source compatibility with code that referenced the old name.
val ModernLightColors = LightColors

val LocalStudyMateColors = staticCompositionLocalOf { DarkColors }

object AppTheme {
    val colors: StudyMateColors
        @Composable
        get() = LocalStudyMateColors.current
}
