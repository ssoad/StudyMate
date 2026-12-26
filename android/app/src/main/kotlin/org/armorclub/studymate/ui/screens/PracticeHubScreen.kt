package org.armorclub.studymate.ui.screens

import org.armorclub.studymate.ui.components.PremiumBanner
import org.armorclub.studymate.ui.components.rememberAccessLevel
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material.icons.outlined.Quiz
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.armorclub.studymate.data.model.PrepExamAttempt
import org.armorclub.studymate.data.model.PrepExamPaperSummary
import org.armorclub.studymate.data.model.PrepExamPaperWritten
import org.armorclub.studymate.data.model.PrepMcq
import org.armorclub.studymate.data.model.PrepMcqAttempt
import org.armorclub.studymate.data.model.PrepWrittenProgress
import org.armorclub.studymate.data.model.PrepWrittenQuestion
import org.armorclub.studymate.data.model.QuizQuestionItem
import org.armorclub.studymate.data.repository.PrepRepository
import org.armorclub.studymate.ui.components.Badge
import org.armorclub.studymate.ui.components.BadgeTone
import org.armorclub.studymate.ui.components.EmptyState
import org.armorclub.studymate.ui.components.FilterPill
import androidx.compose.material.icons.outlined.Bolt
import org.armorclub.studymate.ui.components.GhostButton
import org.armorclub.studymate.ui.components.PrepMarkdownView
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.ScreenHeader
import org.armorclub.studymate.ui.components.SearchField
import org.armorclub.studymate.ui.components.SecondaryButton
import org.armorclub.studymate.ui.components.SmCard
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing

private enum class PracticeTab(val key: String, val label: String) {
    McqBank("bank", "MCQ"),
    Written("written", "Written"),
    PastPapers("past", "Question Bank"),
    ModelTests("models", "Mock Test"),
    LiveExams("live", "Live Exams"),
    SpeedDrill("speed", "Speed Drill"),
    Mistakes("mistakes", "Mistakes");

    /** Premium feature (feature_access key) whose content this tab shows. */
    val feature: String
        get() = when (this) {
            Written -> "written_bank"
            PastPapers -> "past_papers"
            LiveExams -> "live_mocks"
            else -> "mcq_bank"
        }
}

private enum class PaperGroupMode(val label: String) { All("All"), Org("By Org"), Year("By Year") }

private data class OrgPaperBucket(val org: String, val papers: Int, val mcq: Int, val written: Int)

data class QuizLaunchPayload(
    val title: String,
    val sourceKind: String,
    val paperKey: String,
    val durationMinutes: Int,
    val negativeMark: Double,
    val questions: List<QuizQuestionItem>,
    val written: List<PrepExamPaperWritten> = emptyList()
)

@Composable
fun PracticeHubScreen(
    prepRepository: PrepRepository,
    initialTab: String = "bank",
    initialSubject: String = "All",
    onOpenDrawer: () -> Unit = {},
    onLaunchQuiz: (QuizLaunchPayload) -> Unit
) {
    val c = AppTheme.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var tab by remember(initialTab) {
        mutableStateOf(PracticeTab.entries.firstOrNull { it.key == initialTab } ?: PracticeTab.McqBank)
    }
    var mcqSubjects by remember { mutableStateOf<List<String>>(emptyList()) }
    var liveMocks by remember { mutableStateOf<List<PrepExamPaperSummary>>(emptyList()) }
    var attemptsHistory by remember { mutableStateOf<List<PrepExamAttempt>>(emptyList()) }

    // MCQ Bank + Browse vs Focus
    var bankSubject by remember(initialSubject) { mutableStateOf(initialSubject.ifBlank { "All" }) }
    var bankVerifiedOnly by remember { mutableStateOf(false) }
    var bankSearch by remember { mutableStateOf("") }
    var bankPage by remember { mutableIntStateOf(0) }
    var bankFocusMode by remember { mutableStateOf(false) }
    var bankFocusIdx by remember { mutableIntStateOf(0) }
    var mcqs by remember { mutableStateOf<List<PrepMcq>>(emptyList()) }
    var mcqTotal by remember { mutableIntStateOf(0) }
    var mcqAttempts by remember { mutableStateOf<Map<String, PrepMcqAttempt>>(emptyMap()) }
    var bankLoading by remember { mutableStateOf(true) }

    // Generator & Speed Drill
    var genSubject by remember { mutableStateOf("All") }
    var genCount by remember { mutableIntStateOf(20) }
    var speedCount by remember { mutableIntStateOf(20) }
    var speedSubject by remember { mutableStateOf("All") }
    var speedNegMark by remember { mutableStateOf(true) }
    var launchingQuiz by remember { mutableStateOf(false) }

    // Question Bank (All / Org / Year)
    var pastGroupMode by remember { mutableStateOf(PaperGroupMode.All) }
    var pastOrgFilter by remember { mutableStateOf("") }
    var pastYearFilter by remember { mutableStateOf<Int?>(null) }
    var pastSearch by remember { mutableStateOf("") }
    var pastPage by remember { mutableIntStateOf(0) }
    var allPastPapers by remember { mutableStateOf<List<PrepExamPaperSummary>>(emptyList()) }
    var pastLoading by remember { mutableStateOf(false) }
    var pastReloadTick by remember { mutableIntStateOf(0) }

    // Written + Browse vs Focus
    var writtenSubject by remember { mutableStateOf("All") }
    var writtenSearch by remember { mutableStateOf("") }
    var writtenHasAns by remember { mutableStateOf(false) }
    var writtenFocusMode by remember { mutableStateOf(false) }
    var writtenFocusIdx by remember { mutableIntStateOf(0) }
    var writtenPage by remember { mutableIntStateOf(0) }
    var writtenItems by remember { mutableStateOf<List<PrepWrittenQuestion>>(emptyList()) }
    var writtenTotal by remember { mutableIntStateOf(0) }
    var writtenProgress by remember { mutableStateOf<Map<String, PrepWrittenProgress>>(emptyMap()) }
    var writtenLoading by remember { mutableStateOf(false) }

    // Mistakes & Bookmarks
    var reviewFilter by remember { mutableStateOf("mistakes") }
    var reviewMcqs by remember { mutableStateOf<List<PrepMcq>>(emptyList()) }
    var reviewAttempts by remember { mutableStateOf<Map<String, PrepMcqAttempt>>(emptyMap()) }
    var reviewLoading by remember { mutableStateOf(false) }

    val accessLevel = rememberAccessLevel()
    var pastLoadedLevel by remember { mutableStateOf(-1) }

    LaunchedEffect(accessLevel) {
        mcqSubjects = prepRepository.getMcqSubjects()
        mcqSubjects.firstOrNull { it.contains("math", ignoreCase = true) }?.let { speedSubject = it }
        liveMocks = prepRepository.getExamPapers(sourceKind = "live_mock", pageSize = 50).first
        attemptsHistory = prepRepository.getMyExamAttempts()
    }

    LaunchedEffect(tab, bankSubject, bankVerifiedOnly, bankSearch, bankPage, accessLevel) {
        if (tab != PracticeTab.McqBank) return@LaunchedEffect
        bankLoading = true
        bankFocusIdx = 0
        val (list, tot) = prepRepository.getMcqsPage(bankSubject, "All", "all", bankVerifiedOnly, bankSearch, bankPage, 20)
        mcqs = list
        mcqTotal = tot
        if (list.isNotEmpty()) mcqAttempts = mcqAttempts + prepRepository.getMcqAttempts(list.map { it.id })
        bankLoading = false
    }

    LaunchedEffect(tab, pastReloadTick, accessLevel) {
        if (tab != PracticeTab.PastPapers ||
            (allPastPapers.isNotEmpty() && pastReloadTick == 0 && pastLoadedLevel == accessLevel)) return@LaunchedEffect
        pastLoading = true
        try {
            allPastPapers = prepRepository.getExamPapers("past_paper", "", 0, 500).first
            pastLoadedLevel = accessLevel
        } finally {
            pastLoading = false
        }
    }

    val pastOrgBuckets = remember(allPastPapers, pastSearch) {
        val q = pastSearch.trim().lowercase()
        allPastPapers
            .groupBy { it.organization.ifBlank { "Other Recruitment" }.trim() }
            .map { (org, rows) -> OrgPaperBucket(org, rows.size, rows.sumOf { it.mcqCount }, rows.sumOf { it.writtenCount }) }
            .filter { q.isEmpty() || it.org.lowercase().contains(q) }
            .sortedByDescending { it.papers }
    }

    val pastYears = remember(allPastPapers) {
        allPastPapers.mapNotNull { it.year }.distinct().sortedDescending()
    }

    val filteredPastPapers = remember(allPastPapers, pastSearch, pastOrgFilter, pastYearFilter) {
        val q = pastSearch.trim().lowercase()
        allPastPapers.filter { p ->
            (pastOrgFilter.isEmpty() || p.organization.ifBlank { "Other Recruitment" }.trim() == pastOrgFilter) &&
                (pastYearFilter == null || p.year == pastYearFilter) &&
                (q.isEmpty() || p.title.lowercase().contains(q) || p.organization.lowercase().contains(q))
        }
    }

    LaunchedEffect(tab, writtenSubject, writtenHasAns, writtenSearch, writtenPage, accessLevel) {
        if (tab != PracticeTab.Written) return@LaunchedEffect
        writtenLoading = true
        writtenFocusIdx = 0
        val (list, tot) = prepRepository.getWrittenPage(writtenSubject, writtenHasAns, writtenSearch, writtenPage, 15)
        writtenItems = list
        writtenTotal = tot
        if (list.isNotEmpty()) writtenProgress = prepRepository.getWrittenProgress(list.map { it.id })
        writtenLoading = false
    }

    LaunchedEffect(tab, reviewFilter, accessLevel) {
        if (tab != PracticeTab.Mistakes) return@LaunchedEffect
        reviewLoading = true
        val (list, att) = prepRepository.getReviewMcqs(reviewFilter)
        reviewMcqs = list
        reviewAttempts = att
        reviewLoading = false
    }

    fun startCustomQuiz(
        subj: String = genSubject,
        count: Int = genCount,
        negMark: Double = 0.25,
        label: String? = null
    ) {
        if (launchingQuiz) return
        launchingQuiz = true
        scope.launch {
            val qs = prepRepository.generateCustomQuiz(subject = subj, onlyVerified = true, limit = count)
            launchingQuiz = false
            if (qs.isEmpty()) {
                Toast.makeText(context, "No verified MCQs found for $subj", Toast.LENGTH_SHORT).show()
                return@launch
            }
            onLaunchQuiz(
                QuizLaunchPayload(
                    title = label ?: "${if (subj == "All") "Mixed" else subj} ${qs.size}-Q Sprint",
                    sourceKind = "custom_quiz",
                    paperKey = "custom:$subj:${qs.size}:${System.currentTimeMillis()}",
                    durationMinutes = qs.size,
                    negativeMark = negMark,
                    questions = qs.map { m -> QuizQuestionItem(m.id, m.question, m.options, m.correctOption, m.explanation, m.subject) }
                )
            )
        }
    }

    fun startPaper(summary: PrepExamPaperSummary) {
        if (launchingQuiz) return
        launchingQuiz = true
        scope.launch {
            val full = prepRepository.getExamPaper(summary.paperKey)
            launchingQuiz = false
            if (full == null) {
                Toast.makeText(context, "Could not load paper", Toast.LENGTH_SHORT).show()
                return@launch
            }
            onLaunchQuiz(
                QuizLaunchPayload(
                    title = full.title,
                    sourceKind = full.sourceKind,
                    paperKey = full.paperKey,
                    durationMinutes = full.durationMinutes,
                    negativeMark = full.negativeMark,
                    questions = full.mcqs.mapIndexed { i, m ->
                        QuizQuestionItem(m.id.ifBlank { "${full.paperKey}-$i" }, m.q, m.opts, m.ans, m.explanation.orEmpty(), m.subject.orEmpty())
                    },
                    written = full.written
                )
            )
        }
    }

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        ScreenHeader(
            title = "Practice Hub",
            subtitle = "Question bank, past papers and timed drills",
            leading = {
                IconButton(onClick = onOpenDrawer) {
                    Icon(Icons.Outlined.Menu, "Menu", tint = c.textPrimary)
                }
            },
            actions = {
                GhostButton(
                    text = "Quick 15",
                    icon = Icons.Outlined.Bolt,
                    onClick = { startCustomQuiz("All", 15) }
                )
            }
        )

        LazyRow(
            contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.xxs),
            horizontalArrangement = Arrangement.spacedBy(Spacing.xs)
        ) {
            items(PracticeTab.entries) { t ->
                FilterPill(t.label, selected = tab == t, onClick = { tab = t })
            }
        }

        PremiumBanner(tab.feature, Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xxs))

        when (tab) {
            PracticeTab.McqBank -> Column(Modifier.fillMaxSize()) {
                SearchField(
                    value = bankSearch,
                    onValueChange = { bankSearch = it; bankPage = 0 },
                    placeholder = "Search MCQs...",
                    modifier = Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xs)
                )
                LazyRow(
                    contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = 2.dp),
                    horizontalArrangement = Arrangement.spacedBy(Spacing.xs)
                ) {
                    item { FilterPill(if (bankFocusMode) "Focus Mode" else "Browse", bankFocusMode, { bankFocusMode = !bankFocusMode }) }
                    item { FilterPill("Verified Keys", bankVerifiedOnly, { bankVerifiedOnly = !bankVerifiedOnly; bankPage = 0 }) }
                    items(listOf("All") + mcqSubjects) { s -> FilterPill(s, bankSubject == s, { bankSubject = s; bankPage = 0 }) }
                }
                if (bankLoading) {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.primary) }
                } else if (mcqs.isEmpty()) {
                    EmptyState(Icons.Outlined.Quiz, "No MCQs found", "Adjust subject or search filter.", Modifier.fillMaxSize())
                } else if (bankFocusMode) {
                    val safeIdx = bankFocusIdx.coerceIn(0, mcqs.lastIndex)
                    val curMcq = mcqs[safeIdx]
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(Spacing.gutter),
                        verticalArrangement = Arrangement.spacedBy(Spacing.md)
                    ) {
                        item {
                            Text("Focus ${safeIdx + 1} / ${mcqs.size} (Page ${bankPage + 1})", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                        }
                        item {
                            McqPracticeCard(
                                mcq = curMcq,
                                attempt = mcqAttempts[curMcq.id],
                                onAnswer = { opt ->
                                    scope.launch {
                                        val truth = curMcq.correctOption.orEmpty().trim().uppercase()
                                        prepRepository.recordMcqAttempt(curMcq.id, opt, if (truth.isNotEmpty()) opt == truth else null, mcqAttempts[curMcq.id])?.let { saved ->
                                            mcqAttempts = mcqAttempts + (curMcq.id to saved)
                                        }
                                    }
                                },
                                onBookmark = {
                                    scope.launch {
                                        val prev = mcqAttempts[curMcq.id]
                                        val next = !(prev?.isBookmarked ?: false)
                                        prepRepository.toggleMcqBookmark(curMcq.id, next, prev)?.let { saved ->
                                            mcqAttempts = mcqAttempts + (curMcq.id to saved)
                                        }
                                    }
                                }
                            )
                        }
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                                SecondaryButton("Previous", onClick = { if (safeIdx > 0) bankFocusIdx = safeIdx - 1 }, enabled = safeIdx > 0, modifier = Modifier.weight(1f))
                                PrimaryButton("Next", onClick = { if (safeIdx < mcqs.lastIndex) bankFocusIdx = safeIdx + 1 }, enabled = safeIdx < mcqs.lastIndex, modifier = Modifier.weight(1f))
                            }
                        }
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(Spacing.gutter),
                        verticalArrangement = Arrangement.spacedBy(Spacing.sm)
                    ) {
                        item {
                            Text("$mcqTotal matching MCQs · Page ${bankPage + 1}", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                        }
                        items(mcqs, key = { it.id }) { m ->
                            McqPracticeCard(
                                mcq = m,
                                attempt = mcqAttempts[m.id],
                                onAnswer = { opt ->
                                    scope.launch {
                                        val truth = m.correctOption.orEmpty().trim().uppercase()
                                        prepRepository.recordMcqAttempt(m.id, opt, if (truth.isNotEmpty()) opt == truth else null, mcqAttempts[m.id])?.let { saved ->
                                            mcqAttempts = mcqAttempts + (m.id to saved)
                                        }
                                    }
                                },
                                onBookmark = {
                                    scope.launch {
                                        val prev = mcqAttempts[m.id]
                                        val next = !(prev?.isBookmarked ?: false)
                                        prepRepository.toggleMcqBookmark(m.id, next, prev)?.let { saved ->
                                            mcqAttempts = mcqAttempts + (m.id to saved)
                                        }
                                    }
                                }
                            )
                        }
                        item {
                            PaginationRow(bankPage, (mcqTotal + 19) / 20, { bankPage = (bankPage - 1).coerceAtLeast(0) }, { bankPage++ })
                        }
                    }
                }
            }

            PracticeTab.Written -> Column(Modifier.fillMaxSize()) {
                SearchField(
                    value = writtenSearch,
                    onValueChange = { writtenSearch = it; writtenPage = 0 },
                    placeholder = "Search written Qs...",
                    modifier = Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xs)
                )
                LazyRow(
                    contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = 2.dp),
                    horizontalArrangement = Arrangement.spacedBy(Spacing.xs)
                ) {
                    item { FilterPill(if (writtenFocusMode) "Focus Mode" else "Browse", writtenFocusMode, { writtenFocusMode = !writtenFocusMode }) }
                    item { FilterPill("With Guide", writtenHasAns, { writtenHasAns = !writtenHasAns; writtenPage = 0 }) }
                    items(listOf("All") + mcqSubjects) { s -> FilterPill(s, writtenSubject == s, { writtenSubject = s; writtenPage = 0 }) }
                }
                if (writtenLoading) {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.primary) }
                } else if (writtenItems.isEmpty()) {
                    EmptyState(Icons.Outlined.Quiz, "No written questions", "Try clearing filters.", Modifier.fillMaxSize())
                } else if (writtenFocusMode) {
                    val safeIdx = writtenFocusIdx.coerceIn(0, writtenItems.lastIndex)
                    val cur = writtenItems[safeIdx]
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(Spacing.gutter),
                        verticalArrangement = Arrangement.spacedBy(Spacing.md)
                    ) {
                        item {
                            Text("Focus ${safeIdx + 1} / ${writtenItems.size}", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                        }
                        item {
                            WrittenPracticeCard(
                                item = cur,
                                progress = writtenProgress[cur.id],
                                onSave = { done, bm, notes ->
                                    scope.launch {
                                        prepRepository.saveWrittenProgress(cur.id, done, bm, notes)
                                        writtenProgress = writtenProgress + (cur.id to PrepWrittenProgress(questionId = cur.id, isDone = done, isBookmarked = bm, userNotes = notes))
                                        Toast.makeText(context, "Saved", Toast.LENGTH_SHORT).show()
                                    }
                                }
                            )
                        }
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                                SecondaryButton("Previous", onClick = { if (safeIdx > 0) writtenFocusIdx = safeIdx - 1 }, enabled = safeIdx > 0, modifier = Modifier.weight(1f))
                                PrimaryButton("Next", onClick = { if (safeIdx < writtenItems.lastIndex) writtenFocusIdx = safeIdx + 1 }, enabled = safeIdx < writtenItems.lastIndex, modifier = Modifier.weight(1f))
                            }
                        }
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(Spacing.gutter),
                        verticalArrangement = Arrangement.spacedBy(Spacing.sm)
                    ) {
                        items(writtenItems, key = { it.id }) { w ->
                            WrittenPracticeCard(
                                item = w,
                                progress = writtenProgress[w.id],
                                onSave = { done, bm, notes ->
                                    scope.launch {
                                        prepRepository.saveWrittenProgress(w.id, done, bm, notes)
                                        writtenProgress = writtenProgress + (w.id to PrepWrittenProgress(questionId = w.id, isDone = done, isBookmarked = bm, userNotes = notes))
                                        Toast.makeText(context, "Saved", Toast.LENGTH_SHORT).show()
                                    }
                                }
                            )
                        }
                        item {
                            PaginationRow(writtenPage, (writtenTotal + 14) / 15, { writtenPage = (writtenPage - 1).coerceAtLeast(0) }, { writtenPage++ })
                        }
                    }
                }
            }

            PracticeTab.PastPapers -> Column(Modifier.fillMaxSize()) {
                SearchField(
                    value = pastSearch,
                    onValueChange = { pastSearch = it; pastPage = 0 },
                    placeholder = "Search paper, organization, or year...",
                    modifier = Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xs)
                )
                LazyRow(
                    contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = 2.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    items(PaperGroupMode.entries) { m ->
                        val pillLabel = when (m) {
                            PaperGroupMode.All -> if (allPastPapers.isNotEmpty()) "All (${allPastPapers.size})" else m.label
                            PaperGroupMode.Org -> if (pastOrgBuckets.isNotEmpty()) "By Org (${pastOrgBuckets.size})" else m.label
                            PaperGroupMode.Year -> if (pastYears.isNotEmpty()) "By Year (${pastYears.size})" else m.label
                        }
                        FilterPill(pillLabel, pastGroupMode == m, {
                            pastGroupMode = m
                            pastOrgFilter = ""
                            pastYearFilter = null
                            pastPage = 0
                        })
                    }
                    if (pastGroupMode == PaperGroupMode.Year) {
                        items(pastYears) { yr ->
                            FilterPill("$yr", pastYearFilter == yr, { pastYearFilter = yr; pastPage = 0 })
                        }
                    }
                }
                if (pastOrgFilter.isNotEmpty()) {
                    Row(Modifier.fillMaxWidth().padding(horizontal = Spacing.gutter, vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(
                            "← All organizations",
                            style = MaterialTheme.typography.labelMedium,
                            color = c.primary,
                            modifier = Modifier.clickable { pastOrgFilter = "" }
                        )
                        Text(pastOrgFilter, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                    }
                }
                if (pastLoading) {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.primary) }
                } else if (allPastPapers.isEmpty()) {
                    EmptyState(
                        icon = Icons.Outlined.Quiz,
                        title = "Could not load past papers",
                        body = "Check your connection and retry loading Question Bank papers.",
                        actionText = "Retry",
                        onAction = { pastReloadTick++ }
                    )
                } else if (pastGroupMode == PaperGroupMode.Org && pastOrgFilter.isEmpty()) {
                    if (pastOrgBuckets.isEmpty()) {
                        EmptyState(
                            icon = Icons.Outlined.Quiz,
                            title = "No organizations match your search",
                            body = "Clear the search filter to browse all recruitment boards.",
                            actionText = "Clear search",
                            onAction = { pastSearch = "" }
                        )
                    } else {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(Spacing.gutter),
                            verticalArrangement = Arrangement.spacedBy(Spacing.sm)
                        ) {
                            items(pastOrgBuckets, key = { it.org }) { b ->
                                SmCard(onClick = { pastOrgFilter = b.org; pastPage = 0 }) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(b.org, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Badge("${b.papers} papers", BadgeTone.Accent)
                                    }
                                    Text("${b.mcq} MCQs · ${b.written} Written", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                                }
                            }
                        }
                    }
                } else if (filteredPastPapers.isEmpty()) {
                    EmptyState(
                        icon = Icons.Outlined.Quiz,
                        title = "No papers match these filters",
                        body = "Reset your search or year/organization filter.",
                        actionText = "Reset filters",
                        onAction = {
                            pastSearch = ""
                            pastOrgFilter = ""
                            pastYearFilter = null
                            pastPage = 0
                        }
                    )
                } else {
                    val paged = filteredPastPapers.drop(pastPage * 24).take(24)
                    val totalPages = (filteredPastPapers.size + 23) / 24
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(Spacing.gutter),
                        verticalArrangement = Arrangement.spacedBy(Spacing.sm)
                    ) {
                        items(paged, key = { it.paperKey }) { p -> PaperSummaryCard(p) { startPaper(p) } }
                        item { PaginationRow(pastPage, totalPages, { pastPage = (pastPage - 1).coerceAtLeast(0) }, { pastPage++ }) }
                    }
                }
            }

            PracticeTab.ModelTests -> LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                item {
                    SmCard {
                        Text("Custom Timed Mock Test Builder", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                        Spacer(Modifier.height(8.dp))
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(listOf(10, 20, 30, 50, 100)) { n -> FilterPill("$n Qs", genCount == n, { genCount = n }) }
                        }
                        Spacer(Modifier.height(6.dp))
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(listOf("All") + mcqSubjects) { s -> FilterPill(s, genSubject == s, { genSubject = s }) }
                        }
                        Spacer(Modifier.height(10.dp))
                        PrimaryButton(if (launchingQuiz) "Preparing..." else "Start Timed Mock Exam", onClick = { startCustomQuiz() })
                    }
                }
                if (attemptsHistory.isNotEmpty()) {
                    item { Text("Recent Score History", style = MaterialTheme.typography.titleMedium, color = c.textPrimary) }
                    items(attemptsHistory.take(15), key = { it.id }) { a ->
                        SmCard {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(a.title, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Badge("${a.score}/${a.maxMarks.toInt()}", BadgeTone.Accent)
                            }
                        }
                    }
                }
            }

            PracticeTab.LiveExams -> LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                item {
                    Text("ARBS Live Model Exams (${liveMocks.size})", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                }
                items(liveMocks, key = { it.paperKey }) { paper -> PaperSummaryCard(paper) { startPaper(paper) } }
            }

            PracticeTab.SpeedDrill -> LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.md)
            ) {
                item {
                    SmCard {
                        Text("Maths & Rapid Speed Drill", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                        Spacer(Modifier.height(4.dp))
                        Text("60 seconds per question pace training with instant grading.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        Spacer(Modifier.height(12.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterPill("20 Qs · 20 min", speedCount == 20, { speedCount = 20 })
                            FilterPill("10 Qs · 10 min", speedCount == 10, { speedCount = 10 })
                        }
                        Spacer(Modifier.height(8.dp))
                        FilterPill(if (speedNegMark) "Negative mark: -0.25" else "Negative mark: Off", speedNegMark, { speedNegMark = !speedNegMark })
                        Spacer(Modifier.height(8.dp))
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(listOf("All") + mcqSubjects) { s -> FilterPill(s, speedSubject == s, { speedSubject = s }) }
                        }
                        Spacer(Modifier.height(12.dp))
                        PrimaryButton(
                            if (launchingQuiz) "Preparing..." else "Start the Drill",
                            onClick = {
                                startCustomQuiz(
                                    subj = speedSubject,
                                    count = speedCount,
                                    negMark = if (speedNegMark) 0.25 else 0.0,
                                    label = "Speed Drill · $speedSubject ($speedCount Qs)"
                                )
                            }
                        )
                    }
                }
            }

            PracticeTab.Mistakes -> Column(Modifier.fillMaxSize()) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = Spacing.gutter, vertical = Spacing.xs),
                    horizontalArrangement = Arrangement.spacedBy(Spacing.xs)
                ) {
                    FilterPill("Mistakes", reviewFilter == "mistakes", { reviewFilter = "mistakes" })
                    FilterPill("Bookmarked", reviewFilter == "bookmarked", { reviewFilter = "bookmarked" })
                    if (reviewMcqs.any { it.hasVerifiedAnswer && !it.correctOption.isNullOrBlank() }) {
                        Spacer(Modifier.weight(1f))
                        FilterPill("Drill Quiz", true, {
                            val gradable = reviewMcqs.filter { it.hasVerifiedAnswer && !it.correctOption.isNullOrBlank() }.take(40)
                            onLaunchQuiz(
                                QuizLaunchPayload(
                                    title = "Mistake Recovery Drill",
                                    sourceKind = "custom_quiz",
                                    paperKey = "review:$reviewFilter",
                                    durationMinutes = gradable.size.coerceAtLeast(10),
                                    negativeMark = 0.0,
                                    questions = gradable.map { m -> QuizQuestionItem(m.id, m.question, m.options, m.correctOption, m.explanation, m.subject) }
                                )
                            )
                        })
                    }
                }
                if (reviewLoading) {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.primary) }
                } else if (reviewMcqs.isEmpty()) {
                    EmptyState(Icons.Outlined.Quiz, "Nothing here yet", "Practice questions or bookmark MCQs to see them here.", Modifier.fillMaxSize())
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(Spacing.gutter),
                        verticalArrangement = Arrangement.spacedBy(Spacing.sm)
                    ) {
                        items(reviewMcqs, key = { it.id }) { m ->
                            McqPracticeCard(
                                mcq = m,
                                attempt = reviewAttempts[m.id],
                                onAnswer = { opt ->
                                    scope.launch {
                                        val t = m.correctOption.orEmpty().trim().uppercase()
                                        prepRepository.recordMcqAttempt(m.id, opt, if (t.isNotEmpty()) opt == t else null, reviewAttempts[m.id])?.let { saved ->
                                            reviewAttempts = reviewAttempts + (m.id to saved)
                                        }
                                    }
                                },
                                onBookmark = {
                                    scope.launch {
                                        val prev = reviewAttempts[m.id]
                                        val next = !(prev?.isBookmarked ?: false)
                                        prepRepository.toggleMcqBookmark(m.id, next, prev)?.let { saved ->
                                            reviewAttempts = reviewAttempts + (m.id to saved)
                                        }
                                    }
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun McqPracticeCard(
    mcq: PrepMcq,
    attempt: PrepMcqAttempt?,
    onAnswer: (String) -> Unit,
    onBookmark: () -> Unit
) {
    val c = AppTheme.colors
    val selected = attempt?.selectedOption.orEmpty().uppercase()
    val truth = mcq.correctOption.orEmpty().trim().uppercase()
    val bookmarked = attempt?.isBookmarked == true

    SmCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Badge(mcq.subject, BadgeTone.Accent)
                if (mcq.hasVerifiedAnswer) Badge("Verified", BadgeTone.Success)
            }
            IconButton(onClick = onBookmark) {
                Icon(if (bookmarked) Icons.Outlined.Bookmark else Icons.Outlined.BookmarkBorder, "Bookmark", tint = if (bookmarked) c.warning else c.textMuted)
            }
        }
        Text(mcq.question, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium), color = c.textPrimary)
        Spacer(Modifier.height(10.dp))
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            mcq.options.forEach { (k, label) ->
                val kUp = k.uppercase()
                val isPicked = selected == kUp
                val isRight = truth.isNotEmpty() && kUp == truth
                val bg = when {
                    selected.isEmpty() -> c.surfaceVariant.copy(alpha = 0.5f)
                    isRight -> c.successContainer
                    isPicked -> c.errorContainer
                    else -> c.surfaceVariant.copy(alpha = 0.45f)
                }
                val brd = when {
                    selected.isEmpty() -> c.cardBorder
                    isRight -> c.success
                    isPicked -> c.error
                    else -> c.cardBorder
                }
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(Radius.control))
                        .background(bg)
                        .border(1.dp, brd, RoundedCornerShape(Radius.control))
                        .clickable { onAnswer(kUp) }
                        .padding(10.dp)
                ) {
                    Text("$kUp. ", fontWeight = FontWeight.Bold, color = c.textPrimary)
                    Text(label, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f))
                }
            }
        }
        if (selected.isNotEmpty() && (truth.isNotEmpty() || mcq.explanation.isNotBlank())) {
            Spacer(Modifier.height(8.dp))
            if (truth.isNotEmpty()) Text("Correct Answer: $truth", style = MaterialTheme.typography.labelMedium, color = c.success)
            if (mcq.explanation.isNotBlank()) PrepMarkdownView(mcq.explanation)
        }
    }
}

@Composable
private fun WrittenPracticeCard(
    item: PrepWrittenQuestion,
    progress: PrepWrittenProgress?,
    onSave: (Boolean, Boolean, String) -> Unit
) {
    val c = AppTheme.colors
    var expanded by remember(item.id) { mutableStateOf(false) }
    var notes by remember(item.id, progress?.userNotes) { mutableStateOf(progress?.userNotes.orEmpty()) }
    val done = progress?.isDone == true

    SmCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Badge(item.subject, BadgeTone.Accent)
            Row {
                IconButton(onClick = { onSave(!done, progress?.isBookmarked == true, notes) }) {
                    Icon(Icons.Outlined.CheckCircle, "Done", tint = if (done) c.success else c.textMuted)
                }
                IconButton(onClick = { onSave(done, !(progress?.isBookmarked ?: false), notes) }) {
                    Icon(if (progress?.isBookmarked == true) Icons.Outlined.Bookmark else Icons.Outlined.BookmarkBorder, "Bookmark", tint = if (progress?.isBookmarked == true) c.warning else c.textMuted)
                }
            }
        }
        PrepMarkdownView(item.question)
        if (item.body.isNotBlank() || item.modelAnswer.isNotBlank()) {
            Spacer(Modifier.height(8.dp))
            SecondaryButton(if (expanded) "Hide Guide" else "Show Answer / Notes", onClick = { expanded = !expanded })
            if (expanded) {
                Spacer(Modifier.height(8.dp))
                PrepMarkdownView(item.body.ifBlank { item.modelAnswer })
            }
        }
        Spacer(Modifier.height(8.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = notes,
                onValueChange = { notes = it },
                placeholder = { Text("Your key note...") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            SecondaryButton("Save", onClick = { onSave(done, progress?.isBookmarked == true, notes) })
        }
    }
}

@Composable
private fun PaperSummaryCard(paper: PrepExamPaperSummary, onClick: () -> Unit) {
    val c = AppTheme.colors
    SmCard(onClick = onClick) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(paper.organization.ifBlank { if (paper.sourceKind == "live_mock") "ARBS Mock" else "Past Paper" }, style = MaterialTheme.typography.labelSmall, color = c.primary, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
            paper.year?.let { Badge("$it", BadgeTone.Neutral) }
        }
        Spacer(Modifier.height(4.dp))
        Text(paper.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Spacer(Modifier.height(6.dp))
        Text("${paper.mcqCount} MCQs · ${paper.writtenCount} Written · ${paper.durationMinutes} min", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
    }
}

@Composable
private fun PaginationRow(page: Int, totalPages: Int, onPrev: () -> Unit, onNext: () -> Unit) {
    if (totalPages <= 1) return
    Row(Modifier.fillMaxWidth().padding(vertical = Spacing.xs), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        SecondaryButton("Prev", onClick = onPrev, enabled = page > 0)
        Text("Page ${page + 1} / $totalPages", style = MaterialTheme.typography.bodySmall, color = AppTheme.colors.textMuted)
        SecondaryButton("Next", onClick = onNext, enabled = page < totalPages - 1)
    }
}
