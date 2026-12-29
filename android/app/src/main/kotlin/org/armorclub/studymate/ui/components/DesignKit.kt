package org.armorclub.studymate.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.Icons
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBarItemColors
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationDrawerItemColors
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing

/*
 * StudyMate design kit. Screens should build from these instead of styling
 * Material components inline, so spacing, radii and colors stay consistent.
 */

// ---------------------------------------------------------------- Buttons

private val ButtonHeight = 48.dp
private val ButtonPadding = PaddingValues(horizontal = 16.dp, vertical = 0.dp)

/** Brand gradient, left to right. Used by the main action and hero cards. */
@Composable
fun brandBrush(): Brush = Brush.linearGradient(listOf(AppTheme.colors.brandStart, AppTheme.colors.brandEnd))

/** Slight press-down scale for tappable surfaces. */
@Composable
private fun pressScale(interaction: MutableInteractionSource): Float {
    val pressed by interaction.collectIsPressedAsState()
    val v by animateFloatAsState(if (pressed) 0.97f else 1f, spring(stiffness = 600f), label = "press")
    return v
}

/** The one accent action on a screen: brand gradient fill, white label. */
@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    enabled: Boolean = true,
    loading: Boolean = false
) {
    val c = AppTheme.colors
    val shape = RoundedCornerShape(Radius.control)
    val interaction = remember { MutableInteractionSource() }
    val active = enabled && !loading
    Button(
        onClick = { if (!loading) onClick() },
        enabled = enabled,
        interactionSource = interaction,
        modifier = modifier
            .heightIn(min = ButtonHeight)
            .scale(pressScale(interaction))
            .then(
                if (active) Modifier
                    .shadow(10.dp, shape, ambientColor = c.brandStart.copy(alpha = 0.35f), spotColor = c.brandStart.copy(alpha = 0.45f))
                    .background(brandBrush(), shape)
                else Modifier
            ),
        shape = shape,
        contentPadding = ButtonPadding,
        colors = ButtonDefaults.buttonColors(
            containerColor = Color.Transparent,
            contentColor = c.onBrand,
            disabledContainerColor = c.surfaceVariant,
            disabledContentColor = c.textMuted
        ),
        elevation = ButtonDefaults.buttonElevation(0.dp, 0.dp, 0.dp, 0.dp, 0.dp)
    ) {
        if (loading) {
            CircularProgressIndicator(
                color = c.onBrand,
                strokeWidth = 2.dp,
                modifier = Modifier.size(18.dp)
            )
        } else {
            ButtonContent(text, icon)
        }
    }
}

/**
 * "Continue with Google": neutral bordered button with the multi-colour G mark,
 * laid out per Google's sign-in branding (mark left of centred label).
 */
@Composable
fun GoogleSignInButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    text: String = "Continue with Google",
    enabled: Boolean = true,
    loading: Boolean = false
) {
    OutlinedButton(
        onClick = { if (!loading) onClick() },
        enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        shape = RoundedCornerShape(Radius.control),
        contentPadding = ButtonPadding,
        border = BorderStroke(1.dp, AppTheme.colors.cardBorder),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = AppTheme.colors.cardBackground,
            contentColor = AppTheme.colors.textPrimary,
            disabledContainerColor = AppTheme.colors.cardBackground,
            disabledContentColor = AppTheme.colors.textMuted
        )
    ) {
        if (loading) {
            CircularProgressIndicator(color = AppTheme.colors.textSecondary, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
        } else {
            Image(
                painter = painterResource(org.armorclub.studymate.R.drawable.ic_google_logo),
                contentDescription = null,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.width(Spacing.sm))
            Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** Centered "or" separator between alternative actions, with hairlines either side. */
@Composable
fun OrDivider(text: String = "or", modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.weight(1f).height(1.dp).background(AppTheme.colors.divider))
        Text(
            text,
            style = MaterialTheme.typography.labelMedium,
            color = AppTheme.colors.textMuted,
            modifier = Modifier.padding(horizontal = Spacing.sm)
        )
        Box(Modifier.weight(1f).height(1.dp).background(AppTheme.colors.divider))
    }
}

/** Default button: bordered, neutral. */
@Composable
fun SecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    enabled: Boolean = true,
    contentColor: Color = AppTheme.colors.textPrimary
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = ButtonHeight),
        shape = RoundedCornerShape(Radius.control),
        contentPadding = ButtonPadding,
        border = BorderStroke(1.dp, AppTheme.colors.cardBorder),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = AppTheme.colors.surface,
            contentColor = contentColor,
            disabledContentColor = AppTheme.colors.textMuted
        )
    ) { ButtonContent(text, icon) }
}

/** Low-emphasis text action. */
@Composable
fun GhostButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    contentColor: Color = AppTheme.colors.primary
) {
    TextButton(
        onClick = onClick,
        modifier = modifier,
        shape = RoundedCornerShape(Radius.control),
        colors = ButtonDefaults.textButtonColors(contentColor = contentColor)
    ) { ButtonContent(text, icon) }
}

@Composable
private fun ButtonContent(text: String, icon: ImageVector?) {
    if (icon != null) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
    }
    Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

// ---------------------------------------------------------------- Surfaces

/**
 * Layered card. Light theme: white on a cool canvas with a soft, wide shadow and a faint
 * border. Dark theme: a lifted surface with a hairline border (shadows don't read on dark).
 * Tappable cards press down slightly.
 */
@Composable
fun SmCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    padding: Dp = Spacing.md,
    content: @Composable ColumnScope.() -> Unit
) {
    val c = AppTheme.colors
    val shape = RoundedCornerShape(Radius.card)
    val interaction = remember { MutableInteractionSource() }
    Column(
        modifier = modifier
            .fillMaxWidth()
            .then(if (onClick != null) Modifier.scale(pressScale(interaction)) else Modifier)
            .then(
                if (!c.isDark) Modifier.shadow(6.dp, shape, ambientColor = c.cardShadow.copy(alpha = 0.06f), spotColor = c.cardShadow.copy(alpha = 0.10f))
                else Modifier
            )
            .clip(shape)
            .background(c.cardBackground)
            .border(1.dp, if (c.isDark) c.cardBorder else c.cardBorder.copy(alpha = 0.7f), shape)
            .then(if (onClick != null) Modifier.clickable(interactionSource = interaction, indication = androidx.compose.material3.ripple(), onClick = onClick) else Modifier)
            .padding(padding),
        content = content
    )
}

/**
 * Hero surface on the brand gradient with two soft decorative circles.
 * Content should use AppTheme.colors.onBrand.
 */
@Composable
fun BrandHeroCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    padding: Dp = Spacing.lg,
    content: @Composable ColumnScope.() -> Unit
) {
    val c = AppTheme.colors
    val shape = RoundedCornerShape(Radius.sheet)
    val interaction = remember { MutableInteractionSource() }
    Box(
        modifier
            .fillMaxWidth()
            .then(if (onClick != null) Modifier.scale(pressScale(interaction)) else Modifier)
            .shadow(16.dp, shape, ambientColor = c.brandStart.copy(alpha = 0.30f), spotColor = c.brandStart.copy(alpha = 0.40f))
            .clip(shape)
            .background(brandBrush())
            .then(if (onClick != null) Modifier.clickable(interactionSource = interaction, indication = androidx.compose.material3.ripple(), onClick = onClick) else Modifier)
    ) {
        HeroDecor()
        Column(Modifier.fillMaxWidth().padding(padding), content = content)
    }
}

@Composable
private fun BoxScope.HeroDecor() {
    Box(
        Modifier.align(Alignment.TopEnd).offset(x = 48.dp, y = (-56).dp).size(170.dp)
            .clip(CircleShape).background(Color.White.copy(alpha = 0.10f))
    )
    Box(
        Modifier.align(Alignment.BottomEnd).offset(x = 20.dp, y = 50.dp).size(110.dp)
            .clip(CircleShape).background(Color.White.copy(alpha = 0.07f))
    )
}

/** Larger icon tile on the brand gradient, for empty states and sign-in prompts. */
@Composable
fun BrandIconTile(icon: ImageVector, modifier: Modifier = Modifier, size: Dp = 64.dp) {
    val c = AppTheme.colors
    val shape = RoundedCornerShape(Radius.card)
    Box(
        modifier
            .size(size)
            .shadow(14.dp, shape, ambientColor = c.brandStart.copy(alpha = 0.35f), spotColor = c.brandStart.copy(alpha = 0.45f))
            .clip(shape)
            .background(brandBrush()),
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = c.onBrand, modifier = Modifier.size(size * 0.46f))
    }
}

/** Feature hues for icon tiles. Pick by index so a grid gets a varied, stable palette. */
enum class TileHue(val light: Color, val dark: Color) {
    Indigo(Color(0xFF4F46E5), Color(0xFF8E8CFB)),
    Violet(Color(0xFF7C3AED), Color(0xFFB794F6)),
    Sky(Color(0xFF0284C7), Color(0xFF5BC0F8)),
    Emerald(Color(0xFF059669), Color(0xFF4ADE9F)),
    Amber(Color(0xFFD97706), Color(0xFFFBBF24)),
    Rose(Color(0xFFE11D48), Color(0xFFFB7190)),
    Teal(Color(0xFF0D9488), Color(0xFF5EEAD4)),
    Orange(Color(0xFFEA580C), Color(0xFFFB923C));

    companion object {
        fun at(index: Int): TileHue = entries[((index % entries.size) + entries.size) % entries.size]
    }
}

/** Rounded icon tile tinted with a feature hue. */
@Composable
fun HueIconTile(icon: ImageVector, hue: TileHue, modifier: Modifier = Modifier, size: Dp = 40.dp) {
    val fg = if (AppTheme.colors.isDark) hue.dark else hue.light
    Box(
        modifier
            .size(size)
            .clip(RoundedCornerShape(Radius.control))
            .background(fg.copy(alpha = if (AppTheme.colors.isDark) 0.16f else 0.11f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = fg, modifier = Modifier.size(size * 0.52f))
    }
}

/** Section title with optional trailing action, used above lists. */
@Composable
fun SectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    actionText: String? = null,
    onAction: (() -> Unit)? = null
) {
    Row(
        modifier = modifier.fillMaxWidth().padding(top = Spacing.lg, bottom = Spacing.xs),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            title,
            style = MaterialTheme.typography.titleLarge,
            color = AppTheme.colors.textPrimary,
            modifier = Modifier.weight(1f)
        )
        if (actionText != null && onAction != null) {
            Text(
                actionText,
                style = MaterialTheme.typography.labelLarge,
                color = AppTheme.colors.primary,
                modifier = Modifier.clip(RoundedCornerShape(Radius.xs)).clickable(onClick = onAction).padding(4.dp)
            )
        }
    }
}

/** Standard list row: leading slot, title/subtitle, trailing slot, divider below. */
@Composable
fun ListRow(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    selected: Boolean = false,
    showDivider: Boolean = true,
    titleColor: Color = AppTheme.colors.textPrimary,
    onClick: (() -> Unit)? = null,
    leading: (@Composable () -> Unit)? = null,
    trailing: (@Composable RowScope.() -> Unit)? = null
) {
    Column(modifier) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(Radius.control))
                .background(if (selected) AppTheme.colors.primaryContainer else Color.Transparent)
                .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
                .padding(horizontal = if (selected) Spacing.sm else 0.dp, vertical = Spacing.sm),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (leading != null) {
                leading()
                Spacer(Modifier.width(Spacing.sm))
            }
            Column(Modifier.weight(1f)) {
                Text(
                    title,
                    style = MaterialTheme.typography.titleSmall.copy(
                        fontWeight = if (selected) MaterialTheme.typography.titleSmall.fontWeight else androidx.compose.ui.text.font.FontWeight.Normal
                    ),
                    color = if (selected) AppTheme.colors.textPrimary else titleColor,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (subtitle != null) {
                    Text(
                        subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = AppTheme.colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            if (trailing != null) {
                Spacer(Modifier.width(Spacing.xs))
                trailing()
            }
        }
        if (showDivider && !selected) {
            Box(Modifier.fillMaxWidth().height(1.dp).background(AppTheme.colors.divider))
        }
    }
}

// ---------------------------------------------------------------- Small pieces

enum class BadgeTone { Neutral, Accent, Success, Warning, Danger }

/** Small status label. Sentence case, never all-caps. */
@Composable
fun Badge(text: String, tone: BadgeTone = BadgeTone.Neutral, modifier: Modifier = Modifier) {
    val c = AppTheme.colors
    val (bg, fg) = when (tone) {
        BadgeTone.Neutral -> c.surfaceVariant to c.textSecondary
        BadgeTone.Accent -> c.primaryContainer to c.onPrimaryContainer
        BadgeTone.Success -> c.successContainer to c.success
        BadgeTone.Warning -> c.warningContainer to c.warning
        BadgeTone.Danger -> c.errorContainer to c.error
    }
    Text(
        text,
        style = MaterialTheme.typography.labelSmall,
        color = fg,
        maxLines = 1,
        modifier = modifier
            .clip(RoundedCornerShape(Radius.xs))
            .background(bg)
            .padding(horizontal = 8.dp, vertical = 3.dp)
    )
}

/** Filter chip: filled neutral-dark when selected, outlined otherwise. */
@Composable
fun FilterPill(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = AppTheme.colors
    val shape = RoundedCornerShape(50)
    Text(
        text,
        style = MaterialTheme.typography.labelMedium,
        color = if (selected) c.onBrand else c.textSecondary,
        maxLines = 1,
        modifier = modifier
            .clip(shape)
            .then(if (selected) Modifier.background(brandBrush()) else Modifier.background(c.surface))
            .border(1.dp, if (selected) Color.Transparent else c.cardBorder, shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 7.dp)
    )
}

/** Thin progress track. */
@Composable
fun ProgressTrack(progress: Float, modifier: Modifier = Modifier, color: Color = AppTheme.colors.primary) {
    val p = progress.coerceIn(0f, 1f)
    Box(
        modifier
            .fillMaxWidth()
            .height(6.dp)
            .clip(RoundedCornerShape(3.dp))
            .background(AppTheme.colors.divider)
    ) {
        if (p > 0f) {
            Box(
                Modifier
                    .fillMaxWidth(p)
                    .height(6.dp)
                    .clip(RoundedCornerShape(3.dp))
                    .background(if (color == AppTheme.colors.primary) brandBrush() else Brush.linearGradient(listOf(color, color)))
            )
        }
    }
}

/** Initials avatar on an accent tint. */
@Composable
fun InitialsAvatar(name: String?, size: Dp = 36.dp, modifier: Modifier = Modifier) {
    val initials = name.orEmpty().trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        .take(2).joinToString("") { it.first().uppercase() }.ifBlank { "?" }
    Box(
        modifier
            .size(size)
            .clip(CircleShape)
            .background(brandBrush()),
        contentAlignment = Alignment.Center
    ) {
        Text(
            initials,
            color = AppTheme.colors.onBrand,
            style = if (size >= 48.dp) MaterialTheme.typography.titleLarge else MaterialTheme.typography.titleSmall
        )
    }
}

/** Rounded square icon holder for settings rows and empty states. */
@Composable
fun IconTile(icon: ImageVector, modifier: Modifier = Modifier, tint: Color = AppTheme.colors.textSecondary, size: Dp = 36.dp) {
    Box(
        modifier
            .size(size)
            .clip(RoundedCornerShape(Radius.control))
            .background(if (tint == AppTheme.colors.textSecondary) AppTheme.colors.surfaceVariant else tint.copy(alpha = if (AppTheme.colors.isDark) 0.16f else 0.11f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(size * 0.5f))
    }
}

/** Empty state: icon, headline, one line of body, optional action. */
@Composable
fun EmptyState(
    icon: ImageVector,
    title: String,
    body: String,
    modifier: Modifier = Modifier,
    actionText: String? = null,
    onAction: (() -> Unit)? = null
) {
    Column(
        modifier.fillMaxWidth().padding(horizontal = Spacing.lg, vertical = Spacing.xl),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(Spacing.xs)
    ) {
        IconTile(icon, size = 48.dp)
        Spacer(Modifier.height(Spacing.xxs))
        Text(title, style = MaterialTheme.typography.titleMedium, color = AppTheme.colors.textPrimary)
        Text(
            body,
            style = MaterialTheme.typography.bodyMedium,
            color = AppTheme.colors.textSecondary,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center
        )
        if (actionText != null && onAction != null) {
            Spacer(Modifier.height(Spacing.xs))
            SecondaryButton(actionText, onAction)
        }
    }
}

/** Hairline divider. */
@Composable
fun Hairline(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().height(1.dp).background(AppTheme.colors.divider))
}

// ---------------------------------------------------------------- Nav colors

@Composable
fun smNavBarItemColors(): NavigationBarItemColors = NavigationBarItemDefaults.colors(
    selectedIconColor = AppTheme.colors.primary,
    selectedTextColor = AppTheme.colors.primary,
    indicatorColor = AppTheme.colors.primaryContainer,
    unselectedIconColor = AppTheme.colors.textMuted,
    unselectedTextColor = AppTheme.colors.textMuted
)

@Composable
fun smDrawerItemColors(): NavigationDrawerItemColors = NavigationDrawerItemDefaults.colors(
    selectedContainerColor = AppTheme.colors.primaryContainer,
    unselectedContainerColor = Color.Transparent,
    selectedTextColor = AppTheme.colors.onPrimaryContainer,
    unselectedTextColor = AppTheme.colors.textPrimary,
    selectedIconColor = AppTheme.colors.onPrimaryContainer,
    unselectedIconColor = AppTheme.colors.textSecondary
)

/** Top-level screen header: large title, optional subtitle and trailing actions. */
@Composable
fun ScreenHeader(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    leading: (@Composable () -> Unit)? = null,
    actions: (@Composable RowScope.() -> Unit)? = null
) {
    Row(
        modifier.fillMaxWidth().padding(start = if (leading != null) Spacing.xxs else Spacing.gutter, end = Spacing.xs, top = Spacing.sm, bottom = Spacing.xs),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (leading != null) {
            leading()
            Spacer(Modifier.width(Spacing.xxs))
        }
        Column(Modifier.weight(1f)) {
            if (subtitle != null) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = AppTheme.colors.textSecondary)
            }
            Text(title, style = MaterialTheme.typography.headlineMedium, color = AppTheme.colors.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (actions != null) Row(verticalAlignment = Alignment.CenterVertically, content = actions)
    }
}

/** Dialog body used by the simple informational dialogs. */
@Composable
fun SmDialogCard(content: @Composable ColumnScope.() -> Unit) {
    Surface(
        shape = RoundedCornerShape(Radius.sheet),
        color = AppTheme.colors.surfaceElevated,
        border = BorderStroke(1.dp, AppTheme.colors.cardBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(Modifier.padding(Spacing.lg), content = content)
    }
}

// ---------------------------------------------------------------- Inputs

@Composable
fun SearchField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "Search"
) {
    val shape = RoundedCornerShape(Radius.control)
    Row(
        modifier
            .fillMaxWidth()
            .height(48.dp)
            .clip(shape)
            .background(AppTheme.colors.surface)
            .border(1.dp, AppTheme.colors.cardBorder, shape)
            .padding(horizontal = Spacing.sm),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(Icons.Outlined.Search, contentDescription = null, tint = AppTheme.colors.textMuted, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(Spacing.xs))
        Box(Modifier.weight(1f)) {
            if (value.isEmpty()) {
                Text(placeholder, style = MaterialTheme.typography.bodyLarge, color = AppTheme.colors.textMuted)
            }
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                singleLine = true,
                textStyle = MaterialTheme.typography.bodyLarge.copy(color = AppTheme.colors.textPrimary),
                cursorBrush = SolidColor(AppTheme.colors.primary),
                modifier = Modifier.fillMaxWidth()
            )
        }
        if (value.isNotEmpty()) {
            Icon(
                Icons.Outlined.Close,
                contentDescription = "Clear search",
                tint = AppTheme.colors.textMuted,
                modifier = Modifier.size(20.dp).clip(RoundedCornerShape(50)).clickable { onValueChange("") }
            )
        }
    }
}

// ---------------------------------------------------------------- Grouped settings lists

/**
 * A titled group of rows on one rounded surface, as used by the Account and Settings screens.
 * Put [SettingsRow]s inside; dividers are drawn between them automatically via [SettingsRow.divider].
 */
@Composable
fun SettingsGroup(
    title: String? = null,
    modifier: Modifier = Modifier,
    footer: String? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(modifier.fillMaxWidth().padding(top = Spacing.lg)) {
        if (title != null) {
            Text(
                title,
                style = MaterialTheme.typography.labelMedium,
                color = AppTheme.colors.textMuted,
                modifier = Modifier.padding(start = Spacing.xs, bottom = Spacing.xs)
            )
        }
        SmCard(padding = 0.dp, content = content)
        if (footer != null) {
            Text(
                footer,
                style = MaterialTheme.typography.bodySmall,
                color = AppTheme.colors.textMuted,
                modifier = Modifier.padding(start = Spacing.xs, end = Spacing.xs, top = Spacing.xs)
            )
        }
    }
}

/** Tint for the small rounded icon tile at the start of a [SettingsRow]. */
enum class RowTint { Accent, Neutral, Success, Warning, Danger }

/**
 * One row in a [SettingsGroup]: icon tile, title (+ optional subtitle), an optional value on the
 * right and a chevron when it navigates. [divider] draws the separator above the row.
 */
@Composable
fun SettingsRow(
    title: String,
    icon: ImageVector,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    value: String? = null,
    tint: RowTint = RowTint.Accent,
    destructive: Boolean = false,
    showChevron: Boolean = false,
    divider: Boolean = false,
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
    trailing: (@Composable RowScope.() -> Unit)? = null
) {
    val c = AppTheme.colors
    val (tileBg, tileFg) = when {
        destructive -> c.errorContainer to c.error
        else -> when (tint) {
            RowTint.Accent -> c.primaryContainer to c.onPrimaryContainer
            RowTint.Neutral -> c.surfaceVariant to c.textSecondary
            RowTint.Success -> c.successContainer to c.success
            RowTint.Warning -> c.warningContainer to c.warning
            RowTint.Danger -> c.errorContainer to c.error
        }
    }
    Column(modifier) {
        if (divider) {
            Box(Modifier.padding(start = 60.dp).fillMaxWidth().height(1.dp).background(c.divider))
        }
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 56.dp)
                .then(if (onClick != null && enabled) Modifier.clickable(onClick = onClick) else Modifier)
                .padding(horizontal = Spacing.md, vertical = Spacing.sm),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                Modifier
                    .size(32.dp)
                    .clip(RoundedCornerShape(Radius.control - 2.dp))
                    .background(tileBg),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = tileFg, modifier = Modifier.size(18.dp))
            }
            Spacer(Modifier.width(Spacing.sm))
            Column(Modifier.weight(1f)) {
                Text(
                    title,
                    style = MaterialTheme.typography.bodyLarge,
                    color = when {
                        destructive -> c.error
                        !enabled -> c.textMuted
                        else -> c.textPrimary
                    },
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (subtitle != null) {
                    Text(subtitle, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
            if (value != null) {
                Spacer(Modifier.width(Spacing.xs))
                Text(value, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, maxLines = 1)
            }
            if (trailing != null) {
                Spacer(Modifier.width(Spacing.xs))
                trailing()
            }
            if (showChevron) {
                Spacer(Modifier.width(Spacing.xxs))
                Icon(
                    Icons.AutoMirrored.Outlined.KeyboardArrowRight,
                    contentDescription = null,
                    tint = c.textMuted,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    }
}

/** Equal-width segmented choice, e.g. the theme picker. */
@Composable
fun <T> SegmentedChoice(
    options: List<T>,
    selected: T,
    label: (T) -> String,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier
) {
    val c = AppTheme.colors
    Row(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(Radius.control))
            .background(c.surfaceVariant)
            .padding(3.dp)
    ) {
        options.forEach { option ->
            val isSel = option == selected
            Box(
                Modifier
                    .weight(1f)
                    .height(36.dp)
                    .clip(RoundedCornerShape(Radius.control - 3.dp))
                    .background(if (isSel) c.cardBackground else Color.Transparent)
                    .then(if (isSel) Modifier.border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control - 3.dp)) else Modifier)
                    .clickable { onSelect(option) },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    label(option),
                    style = MaterialTheme.typography.labelLarge,
                    color = if (isSel) c.textPrimary else c.textSecondary,
                    maxLines = 1
                )
            }
        }
    }
}
