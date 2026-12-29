package org.armorclub.studymate.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Login
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import org.armorclub.studymate.ui.components.BrandIconTile
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.ScreenHeader
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Spacing

/**
 * Shown in place of a tab whose content needs an account (Library, Practice)
 * when nobody is signed in. The server only serves prep content to signed-in
 * users, so without this the tab would just look empty.
 */
@Composable
fun SignInRequiredScreen(
    title: String,
    subtitle: String,
    icon: ImageVector,
    heading: String,
    body: String,
    onOpenDrawer: () -> Unit,
    onSignIn: () -> Unit
) {
    val c = AppTheme.colors
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        ScreenHeader(
            title = title,
            subtitle = subtitle,
            leading = {
                IconButton(onClick = onOpenDrawer) {
                    Icon(Icons.Outlined.Menu, "Menu", tint = c.textPrimary)
                }
            }
        )
        Column(
            Modifier.fillMaxSize().padding(horizontal = Spacing.gutter),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            BrandIconTile(icon, size = 72.dp)
            Spacer(Modifier.height(Spacing.lg))
            Text(
                heading,
                style = MaterialTheme.typography.headlineSmall,
                color = c.textPrimary,
                textAlign = TextAlign.Center
            )
            Spacer(Modifier.height(Spacing.xs))
            Text(
                body,
                style = MaterialTheme.typography.bodyMedium,
                color = c.textSecondary,
                textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(max = 360.dp)
            )
            Spacer(Modifier.height(Spacing.lg))
            PrimaryButton(
                text = "Sign in or create account",
                onClick = onSignIn,
                icon = Icons.AutoMirrored.Outlined.Login,
                modifier = Modifier.fillMaxWidth().widthIn(max = 360.dp)
            )
            Spacer(Modifier.height(Spacing.sm))
            Text(
                "A free account is enough to start.",
                style = MaterialTheme.typography.bodySmall,
                color = c.textSecondary
            )
            Spacer(Modifier.height(96.dp))
        }
    }
}
