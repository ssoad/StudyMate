package org.armorclub.studymate.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Spacing

/*
 * Government-information disclosure (Google Play "Misleading Claims" policy).
 * NiyogNest is not a government app; job circulars and exam information come from the
 * recruiting organisations' official notices, and the app links to those sources.
 * The same text and list appear in the Play store description — keep them in sync.
 */

const val NotGovernmentNotice =
    "NiyogNest is an independent study app. It is not a government app and is not " +
        "affiliated with, endorsed by or acting for any government body, ministry, commission or " +
        "recruiting organisation."

const val SourcesNotice =
    "Job circulars and exam information are taken from each organisation's official notice. " +
        "Every circular links to its original notice and official application portal. Always check " +
        "the official source before you apply."

/** Official sources for the government recruitment information shown in the app. */
val OfficialSources: List<Pair<String, String>> = listOf(
    "Government job applications (Teletalk)" to "https://alljobs.teletalk.com.bd",
    "Bangladesh Public Service Commission (BPSC)" to "https://bpsc.gov.bd",
    "Bangladesh Bank e-recruitment" to "https://erecruitment.bb.org.bd",
    "Bangladesh Bank" to "https://www.bb.org.bd",
    "Petrobangla" to "https://petrobangla.org.bd",
    "Bangladesh National Portal" to "https://bangladesh.gov.bd"
)

fun openUrl(context: Context, url: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
}

/** Host of a URL for display, e.g. "bitac.teletalk.com.bd". */
fun hostOf(url: String): String = runCatching { Uri.parse(url).host.orEmpty() }.getOrDefault("").removePrefix("www.")

/** Compact notice shown above the job circular list. */
@Composable
fun GovDisclaimerCard(onShowSources: () -> Unit, modifier: Modifier = Modifier) {
    val c = AppTheme.colors
    SmCard(modifier = modifier, padding = Spacing.sm, onClick = onShowSources) {
        Row(verticalAlignment = Alignment.Top) {
            Icon(Icons.Outlined.Info, null, tint = c.textSecondary, modifier = Modifier.size(18.dp).padding(top = 1.dp))
            Spacer(Modifier.width(Spacing.xs))
            Column(Modifier.weight(1f)) {
                Text(
                    "Not a government app. Each circular links to its official notice.",
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textSecondary
                )
                Text("Official sources", style = MaterialTheme.typography.labelMedium, color = c.primary)
            }
        }
    }
}

/** Full disclaimer with tappable links to every official source. */
@Composable
fun OfficialSourcesDialog(onDismiss: () -> Unit) {
    val c = AppTheme.colors
    val context = LocalContext.current
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.surfaceElevated,
        title = { Text("Disclaimer and official sources", style = MaterialTheme.typography.titleMedium, color = c.textPrimary) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                Text(NotGovernmentNotice, style = MaterialTheme.typography.bodySmall, color = c.textPrimary)
                Text(SourcesNotice, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Spacer(Modifier.padding(top = 2.dp))
                OfficialSources.forEach { (name, url) -> SourceLink(name, url) { openUrl(context, url) } }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}

@Composable
fun SourceLink(name: String, url: String, onClick: () -> Unit) {
    val c = AppTheme.colors
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
            Text(hostOf(url), style = MaterialTheme.typography.labelSmall, color = c.primary)
        }
        Icon(Icons.AutoMirrored.Outlined.OpenInNew, "Open", tint = c.primary, modifier = Modifier.size(16.dp))
    }
}
