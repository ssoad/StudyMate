package org.armorclub.studymate.ui.screens

import org.armorclub.studymate.ui.components.PremiumBanner
import org.armorclub.studymate.ui.components.rememberAccessLevel
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Newspaper
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import org.armorclub.studymate.data.model.PrepDigest
import org.armorclub.studymate.data.model.PrepJobCircular
import org.armorclub.studymate.data.repository.PrepRepository
import org.armorclub.studymate.ui.components.Badge
import org.armorclub.studymate.ui.components.BadgeTone
import org.armorclub.studymate.ui.components.EmptyState
import org.armorclub.studymate.ui.components.FilterPill
import org.armorclub.studymate.ui.components.Hairline
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.SearchField
import org.armorclub.studymate.ui.components.SecondaryButton
import org.armorclub.studymate.ui.components.SmCard
import org.armorclub.studymate.ui.components.GovDisclaimerCard
import org.armorclub.studymate.ui.components.OfficialSourcesDialog
import org.armorclub.studymate.ui.components.SourceLink
import org.armorclub.studymate.ui.components.openUrl
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing

@Composable
fun PrepDigestsSection(
    prepRepository: PrepRepository,
    onOpenPdf: (title: String, url: String) -> Unit
) {
    val c = AppTheme.colors
    var digests by remember { mutableStateOf<List<PrepDigest>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }

    val accessLevel = rememberAccessLevel()
    LaunchedEffect(accessLevel) {
        loading = true
        digests = prepRepository.getDigests()
        loading = false
    }

    if (loading) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.primary) }
    } else if (digests.isEmpty()) {
        EmptyState(Icons.Outlined.Newspaper, "No digests yet", "Daily briefing PDFs will appear here.", Modifier.fillMaxSize())
    } else {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(Spacing.gutter),
            verticalArrangement = Arrangement.spacedBy(Spacing.sm)
        ) {
            item(key = "premium") { PremiumBanner("digests") }
            items(digests, key = { it.digestDate }) { d ->
                val coverUrl = prepRepository.resolveMediaUrl(d.coverUrl)
                val pdfUrl = prepRepository.resolveMediaUrl(d.pdfUrl)

                SmCard(onClick = { onOpenPdf("${d.title} · ${d.digestDate}", pdfUrl) }) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier
                                .width(72.dp)
                                .aspectRatio(0.75f)
                                .clip(RoundedCornerShape(Radius.control))
                                .background(c.surfaceVariant),
                            contentAlignment = Alignment.Center
                        ) {
                            if (coverUrl.isNotBlank()) {
                                AsyncImage(
                                    model = coverUrl,
                                    contentDescription = d.title,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize()
                                )
                            } else {
                                Icon(Icons.Outlined.Description, null, tint = c.textMuted)
                            }
                        }
                        Spacer(Modifier.width(Spacing.sm))
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Badge(d.digestDate, BadgeTone.Accent)
                            Text(d.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text("${d.pages} pages · ${d.fileSizeLabel}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun PrepCircularsSection(
    prepRepository: PrepRepository,
    onOpenPdf: (title: String, url: String) -> Unit,
    onOpenPracticeTab: (String) -> Unit = {}
) {
    val c = AppTheme.colors
    val context = LocalContext.current
    var circulars by remember { mutableStateOf<List<PrepJobCircular>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var stageFilter by remember { mutableStateOf("all") }
    var sector by remember { mutableStateOf("All") }
    var search by remember { mutableStateOf("") }
    var selected by remember { mutableStateOf<PrepJobCircular?>(null) }
    var showSources by remember { mutableStateOf(false) }

    val accessLevel = rememberAccessLevel()
    LaunchedEffect(accessLevel) {
        loading = true
        circulars = prepRepository.getCirculars(onlyOpen = false)
        loading = false
    }

    val openCount = remember(circulars) { circulars.count { it.isOpen } }
    val sectors = remember(circulars) { listOf("All") + circulars.map { it.orgSector }.filter { it.isNotBlank() }.distinct() }
    val filtered = remember(circulars, stageFilter, sector, search) {
        val t = search.trim().lowercase()
        circulars.filter { item ->
            val stageOk = when (stageFilter) {
                "open" -> item.isOpen
                "closed" -> !item.isOpen
                else -> true
            }
            stageOk &&
                (sector == "All" || item.orgSector == sector) &&
                (t.isEmpty() || item.title.lowercase().contains(t) || item.orgName.lowercase().contains(t) || item.orgFullName.lowercase().contains(t))
        }
    }

    Column(Modifier.fillMaxSize()) {
        PremiumBanner("job_circulars", Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xxs))
        SearchField(
            value = search,
            onValueChange = { search = it },
            placeholder = "Search job circulars",
            modifier = Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xs)
        )
        LazyRow(
            contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            item { FilterPill("All (${circulars.size})", stageFilter == "all", { stageFilter = "all" }) }
            item { FilterPill("Apply now ($openCount)", stageFilter == "open", { stageFilter = "open" }) }
            item { FilterPill("Archived (${circulars.size - openCount})", stageFilter == "closed", { stageFilter = "closed" }) }
            items(sectors) { s ->
                val label = if (s == "All") "All sectors" else s.replaceFirstChar { it.uppercase() }
                FilterPill(label, sector == s, { sector = s })
            }
        }

        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.primary) }
        } else if (filtered.isEmpty()) {
            EmptyState(Icons.Outlined.WorkOutline, "No matching circulars", "Try clearing filters or search.", Modifier.fillMaxSize())
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                item(key = "gov-disclaimer") { GovDisclaimerCard(onShowSources = { showSources = true }) }
                items(filtered, key = { it.slug }) { item ->
                    SmCard(onClick = { selected = item }) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(item.orgFullName.ifBlank { item.orgName }, style = MaterialTheme.typography.labelSmall, color = c.primary, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Badge(item.statusTitle.ifBlank { if (item.isOpen) "Open" else "Closed" }, if (item.isOpen) BadgeTone.Success else BadgeTone.Neutral)
                        }
                        Spacer(Modifier.height(4.dp))
                        Text(item.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (item.summary.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(item.summary, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        Spacer(Modifier.height(6.dp))
                        val meta = listOfNotNull(
                            item.vacancies.takeIf { it.isNotBlank() }?.let { if (it.trim() == "1") "1 post" else "$it posts" },
                            item.deadlineAt?.take(10)?.let { "Deadline: $it" }
                        ).joinToString(" · ")
                        if (meta.isNotBlank()) Text(meta, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                    }
                }
            }
        }
    }

    if (showSources) OfficialSourcesDialog(onDismiss = { showSources = false })

    selected?.let { circ ->
        AlertDialog(
            onDismissRequest = { selected = null },
            containerColor = c.surfaceElevated,
            title = { Text(circ.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary) },
            text = {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    item {
                        Text(circ.orgFullName.ifBlank { circ.orgName }, style = MaterialTheme.typography.labelMedium, color = c.primary)
                        if (circ.summary.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(circ.summary, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                    }
                    if (circ.facts.isNotEmpty()) {
                        item { Hairline() }
                        items(circ.facts) { f ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(f.label, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                Text(f.value, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold), color = c.textPrimary)
                            }
                        }
                    }
                    if (circ.pdfFiles.isNotEmpty()) {
                        item { Hairline() }
                        items(circ.pdfFiles) { pf ->
                            SecondaryButton(pf.label.ifBlank { "Open Official Notice PDF" }, onClick = {
                                val resolved = prepRepository.resolveMediaUrl(pf.url)
                                selected = null
                                if (pf.isLocal) onOpenPdf("${circ.orgName} · ${pf.label}", resolved)
                                else context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(resolved)))
                            })
                        }
                    }
                    circ.applyInfo.url?.takeIf { it.isNotBlank() }?.let { applyUrl ->
                        item {
                            PrimaryButton("Apply Portal", onClick = {
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(applyUrl)))
                            })
                        }
                    }
                    val sourceLinks = buildList {
                        circ.pdfFiles.forEach { pf ->
                            val src = pf.source.ifBlank { if (pf.isLocal) "" else pf.url }
                            if (src.startsWith("http")) add(pf.label.ifBlank { "Official notice" } to src)
                        }
                        circ.applyInfo.url?.takeIf { it.startsWith("http") }?.let { add("Official application portal" to it) }
                    }.distinctBy { it.second }
                    item {
                        Hairline()
                        Spacer(Modifier.height(6.dp))
                        Text("Official source", style = MaterialTheme.typography.labelMedium, color = c.primary)
                        Spacer(Modifier.height(2.dp))
                        if (sourceLinks.isEmpty()) {
                            Text("Check this circular on the recruiting organisation's official website.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                    }
                    items(sourceLinks) { (label, url) -> SourceLink(label, url) { openUrl(context, url) } }
                    item {
                        Text(
                            "NiyogNest is not a government app and isn't affiliated with ${circ.orgName.ifBlank { "the recruiting organisation" }}. Confirm every detail in the official notice before applying.",
                            style = MaterialTheme.typography.labelSmall,
                            color = c.textMuted
                        )
                    }
                    item {
                        Hairline()
                        Spacer(Modifier.height(6.dp))
                        Text("Prepare for this exam", style = MaterialTheme.typography.labelMedium, color = c.primary)
                        Spacer(Modifier.height(6.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            SecondaryButton("Past Papers", onClick = { selected = null; onOpenPracticeTab("past") }, modifier = Modifier.weight(1f))
                            SecondaryButton("Mock Test", onClick = { selected = null; onOpenPracticeTab("models") }, modifier = Modifier.weight(1f))
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { selected = null }) { Text("Close") }
            }
        )
    }
}
