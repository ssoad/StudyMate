package org.armorclub.studymate.ui.screens

import org.armorclub.studymate.ui.components.PremiumBanner
import org.armorclub.studymate.ui.components.rememberAccessLevel
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Lightbulb
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import org.armorclub.studymate.data.model.PrepVivaCard
import org.armorclub.studymate.data.model.PrepVivaCategory
import org.armorclub.studymate.data.model.PrepVivaProgress
import org.armorclub.studymate.data.repository.PrepRepository
import org.armorclub.studymate.ui.components.Badge
import org.armorclub.studymate.ui.components.BadgeTone
import org.armorclub.studymate.ui.components.FilterPill
import org.armorclub.studymate.ui.components.Hairline
import org.armorclub.studymate.ui.components.PrepMarkdownView
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.ProgressTrack
import org.armorclub.studymate.ui.components.ScreenHeader
import org.armorclub.studymate.ui.components.SearchField
import org.armorclub.studymate.ui.components.SecondaryButton
import org.armorclub.studymate.ui.components.SmCard
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Spacing

@Composable
fun VivaFlashcardsScreen(
    prepRepository: PrepRepository,
    onBackClick: () -> Unit
) {
    val c = AppTheme.colors
    val scope = rememberCoroutineScope()

    var categories by remember { mutableStateOf<List<PrepVivaCategory>>(emptyList()) }
    var cards by remember { mutableStateOf<List<PrepVivaCard>>(emptyList()) }
    var progress by remember { mutableStateOf<Map<String, PrepVivaProgress>>(emptyMap()) }
    var loading by remember { mutableStateOf(true) }

    var selectedCat by remember { mutableStateOf("all") }
    var difficulty by remember { mutableStateOf("all") }
    var lang by remember { mutableStateOf("en") }
    var search by remember { mutableStateOf("") }
    var deckMode by remember { mutableStateOf(true) }
    var mockTenIds by remember { mutableStateOf<List<String>>(emptyList()) }
    var mockTenActive by remember { mutableStateOf(false) }
    var deckIdx by remember { mutableIntStateOf(0) }
    val revealed = remember { mutableStateMapOf<String, Boolean>() }

    val accessLevel = rememberAccessLevel()
    LaunchedEffect(accessLevel) {
        loading = true
        val catsD = async { prepRepository.getVivaCategories() }
        val cardsD = async { prepRepository.getVivaCards() }
        val progD = async { prepRepository.getVivaProgress() }
        categories = catsD.await()
        cards = cardsD.await()
        progress = progD.await()
        loading = false
    }

    val filtered = remember(cards, selectedCat, difficulty, search, mockTenActive, mockTenIds) {
        if (mockTenActive && mockTenIds.isNotEmpty()) {
            val idSet = mockTenIds.toSet()
            return@remember cards.filter { idSet.contains(it.id) }
        }
        val t = search.trim().lowercase()
        cards.filter { card ->
            (selectedCat == "all" || card.categoryKey == selectedCat) &&
                (difficulty == "all" || card.difficulty == difficulty) &&
                (t.isEmpty() || card.qEn.lowercase().contains(t) || card.qBn.lowercase().contains(t) || card.aEn.lowercase().contains(t))
        }
    }
    val masteredCount = remember(cards, progress) { cards.count { progress[it.id]?.status == "mastered" } }

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        ScreenHeader(
            title = "Viva Prep",
            subtitle = "$masteredCount / ${cards.size} mastered",
            leading = {
                IconButton(onClick = onBackClick) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = c.textPrimary)
                }
            },
            actions = {
                FilterPill(
                    text = if (mockTenActive) "Exit Mock" else "Mock 10",
                    selected = mockTenActive,
                    onClick = {
                        if (mockTenActive) {
                            mockTenActive = false
                        } else {
                            mockTenIds = filtered.shuffled().take(10).map { it.id }
                            mockTenActive = true
                            deckMode = true
                            deckIdx = 0
                        }
                    }
                )
                FilterPill(if (lang == "bn") "EN" else "বাংলা", lang == "bn", { lang = if (lang == "bn") "en" else "bn" }, Modifier.padding(start = 4.dp))
                FilterPill(if (deckMode) "List" else "Cards", deckMode && !mockTenActive, { mockTenActive = false; deckMode = !deckMode }, Modifier.padding(horizontal = 4.dp))
            }
        )

        ProgressTrack(
            progress = if (cards.isNotEmpty()) masteredCount.toFloat() / cards.size else 0f,
            color = c.success,
            modifier = Modifier.padding(horizontal = Spacing.gutter)
        )

        SearchField(
            value = search,
            onValueChange = { search = it; deckIdx = 0 },
            placeholder = "Search viva questions...",
            modifier = Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xs)
        )

        LazyRow(
            contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            item { FilterPill("All (${cards.size})", selectedCat == "all", { selectedCat = "all"; deckIdx = 0 }) }
            items(categories, key = { it.key }) { cat ->
                FilterPill(
                    if (lang == "bn" && cat.nameBn.isNotBlank()) cat.nameBn else cat.nameEn,
                    selectedCat == cat.key,
                    { selectedCat = cat.key; deckIdx = 0 }
                )
            }
        }

        LazyRow(
            contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            items(listOf("all", "easy", "medium", "hard")) { d ->
                FilterPill(d.replaceFirstChar { it.uppercase() }, difficulty == d, { difficulty = d; deckIdx = 0 })
            }
        }

        PremiumBanner("viva_cards", Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xxs))

        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.primary) }
        } else if (filtered.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("No viva cards match your filter.", color = c.textMuted)
            }
        } else if (deckMode) {
            val safeIdx = deckIdx.coerceIn(0, filtered.lastIndex)
            val card = filtered[safeIdx]
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.md)
            ) {
                item {
                    VivaCardItem(
                        card = card,
                        prog = progress[card.id],
                        lang = lang,
                        revealed = revealed[card.id] == true,
                        onToggleReveal = { revealed[card.id] = !(revealed[card.id] ?: false) },
                        onToggleMaster = {
                            scope.launch {
                                val prev = progress[card.id]
                                val next = if (prev?.status == "mastered") "learning" else "mastered"
                                prepRepository.setVivaCardStatus(card.id, next, prev?.isBookmarked == true)
                                progress = progress + (card.id to PrepVivaProgress(cardId = card.id, status = next, isBookmarked = prev?.isBookmarked == true))
                            }
                        },
                        onToggleBookmark = {
                            scope.launch {
                                val prev = progress[card.id]
                                val nextBm = !(prev?.isBookmarked ?: false)
                                val st = prev?.status ?: "learning"
                                prepRepository.setVivaCardStatus(card.id, st, nextBm)
                                progress = progress + (card.id to PrepVivaProgress(cardId = card.id, status = st, isBookmarked = nextBm))
                            }
                        }
                    )
                }
                item {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.sm), verticalAlignment = Alignment.CenterVertically) {
                        SecondaryButton("Prev", onClick = { if (safeIdx > 0) deckIdx = safeIdx - 1 }, enabled = safeIdx > 0, modifier = Modifier.weight(1f))
                        Text("${safeIdx + 1} / ${filtered.size}", style = MaterialTheme.typography.bodySmall, color = c.textMuted)
                        PrimaryButton("Next", onClick = { if (safeIdx < filtered.lastIndex) deckIdx = safeIdx + 1 }, enabled = safeIdx < filtered.lastIndex, modifier = Modifier.weight(1f))
                    }
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                items(filtered, key = { it.id }) { card ->
                    VivaCardItem(
                        card = card,
                        prog = progress[card.id],
                        lang = lang,
                        revealed = revealed[card.id] == true,
                        onToggleReveal = { revealed[card.id] = !(revealed[card.id] ?: false) },
                        onToggleMaster = {
                            scope.launch {
                                val prev = progress[card.id]
                                val next = if (prev?.status == "mastered") "learning" else "mastered"
                                prepRepository.setVivaCardStatus(card.id, next, prev?.isBookmarked == true)
                                progress = progress + (card.id to PrepVivaProgress(cardId = card.id, status = next, isBookmarked = prev?.isBookmarked == true))
                            }
                        },
                        onToggleBookmark = {
                            scope.launch {
                                val prev = progress[card.id]
                                val nextBm = !(prev?.isBookmarked ?: false)
                                val st = prev?.status ?: "learning"
                                prepRepository.setVivaCardStatus(card.id, st, nextBm)
                                progress = progress + (card.id to PrepVivaProgress(cardId = card.id, status = st, isBookmarked = nextBm))
                            }
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun VivaCardItem(
    card: PrepVivaCard,
    prog: PrepVivaProgress?,
    lang: String,
    revealed: Boolean,
    onToggleReveal: () -> Unit,
    onToggleMaster: () -> Unit,
    onToggleBookmark: () -> Unit
) {
    val c = AppTheme.colors
    val mastered = prog?.status == "mastered"
    val bm = prog?.isBookmarked == true
    val qText = if (lang == "bn" && card.qBn.isNotBlank()) card.qBn else card.qEn
    val aText = if (lang == "bn" && card.aBn.isNotBlank()) card.aBn else card.aEn
    val tipText = if (lang == "bn" && card.tipBn.isNotBlank()) card.tipBn else card.tipEn

    SmCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Badge(card.categoryKey, BadgeTone.Accent)
                Badge(card.difficulty, if (card.difficulty == "hard") BadgeTone.Danger else if (card.difficulty == "medium") BadgeTone.Warning else BadgeTone.Success)
            }
            Row {
                IconButton(onClick = onToggleMaster) {
                    Icon(Icons.Outlined.CheckCircle, "Mastered", tint = if (mastered) c.success else c.textMuted)
                }
                IconButton(onClick = onToggleBookmark) {
                    Icon(if (bm) Icons.Outlined.Bookmark else Icons.Outlined.BookmarkBorder, "Bookmark", tint = if (bm) c.warning else c.textMuted)
                }
            }
        }
        Text(qText, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = c.textPrimary)
        Spacer(Modifier.height(10.dp))
        SecondaryButton(if (revealed) "Hide Answer" else "Reveal Model Answer", onClick = onToggleReveal)

        if (revealed) {
            Spacer(Modifier.height(10.dp))
            Hairline()
            Spacer(Modifier.height(10.dp))
            Text("Model Answer", style = MaterialTheme.typography.labelSmall, color = c.success)
            Spacer(Modifier.height(4.dp))
            PrepMarkdownView(aText)
            if (tipText.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Lightbulb, null, tint = c.warning)
                    Text("Examiner Tip", style = MaterialTheme.typography.labelSmall, color = c.warning)
                }
                Text(tipText, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
            if (card.followups.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                Text("Follow-ups", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                card.followups.forEach { f ->
                    Text("• $f", style = MaterialTheme.typography.bodySmall, color = c.textPrimary)
                }
            }
        }
    }
}
