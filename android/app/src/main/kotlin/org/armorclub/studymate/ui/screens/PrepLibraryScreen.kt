package org.armorclub.studymate.ui.screens

import org.armorclub.studymate.ui.components.PremiumBanner
import org.armorclub.studymate.ui.components.rememberAccessLevel
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import org.armorclub.studymate.data.model.PrepCourseSummary
import org.armorclub.studymate.data.model.PrepLesson
import org.armorclub.studymate.data.model.PrepLessonMeta
import org.armorclub.studymate.data.model.PrepLinkedQuestion
import org.armorclub.studymate.data.model.PrepSubject
import org.armorclub.studymate.data.model.PrepSyllabusChapter
import org.armorclub.studymate.data.repository.PrepRepository
import org.armorclub.studymate.ui.components.Badge
import org.armorclub.studymate.ui.components.BadgeTone
import org.armorclub.studymate.ui.components.EmptyState
import org.armorclub.studymate.ui.components.FilterPill
import org.armorclub.studymate.ui.components.Hairline
import org.armorclub.studymate.ui.components.PrepMarkdownView
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.ProgressTrack
import org.armorclub.studymate.ui.components.ScreenHeader
import org.armorclub.studymate.ui.components.SearchField
import org.armorclub.studymate.ui.components.SecondaryButton
import org.armorclub.studymate.ui.components.SegmentedChoice
import org.armorclub.studymate.ui.components.SmCard
import org.armorclub.studymate.ui.components.extractPrepHeadings
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing

private data class TrackTab(
    val key: String,
    val label: String,
    val headerTitle: String
)

private enum class LessonDepth(val label: String) {
    InDepth("In-Depth"),
    Core("Core"),
    Revision("Revision"),
    LinkedQs("Practice Qs")
}

private enum class ReaderTextScale(val label: String, val scale: Float) {
    Compact("A-", 0.92f),
    Balanced("A", 1.0f),
    Large("A+", 1.15f)
}

private enum class SubjectStatusFilter(val label: String) {
    All("All"),
    InProgress("In Progress"),
    Unread("Unread"),
    Done("Done")
}

private enum class SyllabusViewMode(val label: String) {
    Grouped("Grouped"),
    Priority("Priority")
}

private val SYLLABUS_TO_PREP_SUBJECT_ID = mapOf(
    "ai & trending tech" to "ai",
    "algorithms" to "algo",
    "bangla" to "bnl",
    "cloud & emerging tech" to "ict",
    "computer architecture" to "ca",
    "cyber security" to "sec",
    "data structures" to "ds",
    "database" to "db",
    "digital logic" to "dl",
    "electrical & general engineering" to "eee",
    "english" to "enl",
    "general ict" to "ict",
    "general knowledge" to "gk",
    "mathematics" to "math",
    "microprocessor" to "ca",
    "networking" to "net",
    "operating systems" to "os",
    "programming" to "prog",
    "software engineering" to "se",
    "web technology" to "web"
)

private val PREP_SUBJECT_TO_BANK_NAME = mapOf(
    "db" to "Database",
    "net" to "Networking",
    "prog" to "Programming",
    "web" to "Web Technology",
    "dl" to "Digital Logic",
    "bnl" to "Bangla",
    "enl" to "English",
    "ict" to "General ICT",
    "dm" to "Mathematics",
    "cf" to "General ICT",
    "ds" to "Data Structures",
    "algo" to "Algorithms",
    "ca" to "Computer Architecture",
    "os" to "Operating Systems",
    "se" to "Software Engineering",
    "sec" to "Cyber Security",
    "eee" to "Electrical & General Engineering",
    "gk" to "General Knowledge",
    "math" to "Mathematics",
    "ai" to "AI & Trending Tech",
    "crash:db" to "Database",
    "crash:net" to "Networking",
    "crash:prog" to "Programming",
    "crash:se-web" to "Web Technology",
    "crash:dl" to "Digital Logic",
    "crash:dsa" to "Data Structures",
    "crash:os" to "Operating Systems",
    "crash:sec" to "Cyber Security",
    "crash:ict" to "General ICT",
    "crash:ee" to "Electrical & General Engineering",
    "crash:math" to "Mathematics",
    "crash:gk" to "General Knowledge",
    "crash:hw" to "Computer Architecture"
)

private fun resolveBankSubjectName(subj: PrepSubject): String =
    subj.bankName.takeIf { it.isNotBlank() } ?: PREP_SUBJECT_TO_BANK_NAME[subj.id] ?: subj.titleEn

private fun resolvePrepSubjectIdForSyllabus(
    subjectName: String,
    chapterSubjectId: String,
    subjects: List<PrepSubject>
): String? {
    if (subjects.any { it.id == chapterSubjectId }) return chapterSubjectId
    val mapped = SYLLABUS_TO_PREP_SUBJECT_ID[subjectName.trim().lowercase()]
    if (mapped != null && subjects.any { it.id == mapped }) return mapped
    return subjects.firstOrNull { it.courseKey == "learn" && it.titleEn.equals(subjectName.trim(), ignoreCase = true) }?.id
}

private fun matchLessonForChapter(
    chapter: PrepSyllabusChapter,
    lessonsMeta: List<PrepLessonMeta>,
    subjects: List<PrepSubject>
): PrepLessonMeta? {
    val prepSubjId = resolvePrepSubjectIdForSyllabus(chapter.subjectName, chapter.subjectId, subjects)
        ?: return null
    val bySubject = lessonsMeta.filter { it.subjectId == prepSubjId }
    if (bySubject.isEmpty()) return null
    val words = chapter.chapterName
        .lowercase()
        .replace(Regex("[^a-z0-9\\s]"), " ")
        .split(Regex("\\s+"))
        .filter { it.length >= 3 }
    if (words.isNotEmpty()) {
        var best: PrepLessonMeta? = null
        var bestScore = 0
        for (l in bySubject) {
            val hay = l.titleEn.lowercase()
            val score = words.count { hay.contains(it) }
            if (score > bestScore) {
                bestScore = score
                best = l
            }
        }
        if (best != null && bestScore > 0) return best
    }
    return bySubject.firstOrNull()
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PrepLibraryScreen(
    prepRepository: PrepRepository,
    initialTrack: String = "learn",
    onOpenDrawer: () -> Unit = {},
    onOpenPracticeForSubject: (String) -> Unit = {}
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var activeTrackKey by remember(initialTrack) {
        mutableStateOf(initialTrack.ifBlank { "learn" })
    }
    val courseSummaries by prepRepository.courseSummaries.collectAsState()
    var subjects by remember { mutableStateOf<List<PrepSubject>>(emptyList()) }
    var lessonsMeta by remember { mutableStateOf<List<PrepLessonMeta>>(emptyList()) }
    var completedIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var chapters by remember { mutableStateOf<List<PrepSyllabusChapter>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }

    var searchQuery by remember { mutableStateOf("") }
    var subjectStatusFilter by remember { mutableStateOf(SubjectStatusFilter.All) }
    var lessonFilter by remember { mutableStateOf("All") }
    var selectedSubject by remember { mutableStateOf<PrepSubject?>(null) }
    var activeLessonId by remember { mutableStateOf<String?>(null) }
    var activeLesson by remember { mutableStateOf<PrepLesson?>(null) }
    var lessonLoading by remember { mutableStateOf(false) }

    var lang by remember { mutableStateOf("en") }
    var depth by remember { mutableStateOf(LessonDepth.InDepth) }
    var textScale by remember { mutableStateOf(ReaderTextScale.Balanced) }
    var showOutlineDialog by remember { mutableStateOf(false) }

    var syllabusSubjectFilter by remember { mutableStateOf("All") }
    var syllabusViewMode by remember { mutableStateOf(SyllabusViewMode.Grouped) }
    var expandedSyllabusGroups by remember { mutableStateOf<Map<String, Boolean>>(emptyMap()) }

    val accessLevel = rememberAccessLevel()
    LaunchedEffect(accessLevel) {
        loading = true
        val crsD = async { prepRepository.getCourseSummaries() }
        val subD = async { prepRepository.getSubjects() }
        val metaD = async { prepRepository.getLessonsMeta() }
        val doneD = async { prepRepository.getCompletedLessonIds() }
        val chapD = async { prepRepository.getSyllabusChapters() }
        crsD.await()
        subjects = subD.await()
        lessonsMeta = metaD.await()
        completedIds = doneD.await()
        chapters = chapD.await()
        loading = false
    }

    LaunchedEffect(activeLessonId) {
        val id = activeLessonId
        if (id == null) {
            activeLesson = null
            return@LaunchedEffect
        }
        lessonLoading = true
        val loaded = prepRepository.getLesson(id)
        activeLesson = loaded
        depth = LessonDepth.InDepth
        if (lang == "bn" && loaded?.hasBn == false) lang = "en"
        if (loaded != null && selectedSubject?.id != loaded.subjectId) {
            selectedSubject = subjects.firstOrNull { it.id == loaded.subjectId }
        }
        lessonLoading = false
    }

    fun toggleLessonDone(id: String, modeLabel: String = "in-depth") {
        scope.launch {
            val next = !completedIds.contains(id)
            if (prepRepository.setLessonCompleted(id, next, modeLabel)) {
                completedIds = if (next) completedIds + id else completedIds - id
                Toast.makeText(context, if (next) "Lesson completed" else "Marked unread", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(context, "Sign in to save progress", Toast.LENGTH_SHORT).show()
            }
        }
    }

    // -------------------------------------------------------
    // 1. Reader Studio View
    // -------------------------------------------------------
    if (activeLessonId != null) {
        val lesson = activeLesson
        val done = completedIds.contains(activeLessonId)
        val c = AppTheme.colors
        val readerListState = rememberLazyListState()
        var mcqAnswers by remember(activeLessonId) { mutableStateOf<Map<String, Boolean?>>(emptyMap()) }

        val useBn = lang == "bn" && lesson?.hasBn == true
        val activeMarkdown = remember(lesson, depth, useBn) {
            if (lesson == null) ""
            else when (depth) {
                LessonDepth.Core -> (if (useBn) lesson.shortBn else lesson.shortEn).ifBlank { lesson.shortEn }.ifBlank { lesson.bodyEn }
                LessonDepth.Revision -> (if (useBn) lesson.bulletsBn else lesson.bulletsEn).ifBlank { lesson.bulletsEn }.ifBlank { lesson.shortEn }
                LessonDepth.InDepth -> (if (useBn) lesson.bodyBn else lesson.bodyEn).ifBlank { lesson.bodyEn }
                LessonDepth.LinkedQs -> ""
            }
        }
        val outlineHeadings = remember(activeMarkdown) {
            if (activeMarkdown.isBlank()) emptyList() else extractPrepHeadings(activeMarkdown)
        }

        val scrollProgress by remember {
            derivedStateOf {
                val layout = readerListState.layoutInfo
                val total = layout.totalItemsCount
                if (total <= 1) 1f
                else {
                    val lastVisible = layout.visibleItemsInfo.lastOrNull()?.index ?: 0
                    ((lastVisible + 1).toFloat() / total.toFloat()).coerceIn(0.08f, 1f)
                }
            }
        }

        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            ScreenHeader(
                title = if (useBn && !lesson?.titleBn.isNullOrBlank()) lesson!!.titleBn else lesson?.titleEn ?: "Lesson Reader",
                subtitle = selectedSubject?.titleEn ?: "Study Contents",
                leading = {
                    IconButton(onClick = { activeLessonId = null; activeLesson = null }) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = c.textPrimary)
                    }
                },
                actions = {
                    FilterPill(
                        text = textScale.label,
                        selected = textScale != ReaderTextScale.Balanced,
                        onClick = {
                            val entries = ReaderTextScale.entries
                            textScale = entries[(entries.indexOf(textScale) + 1) % entries.size]
                        },
                        modifier = Modifier.padding(end = 4.dp)
                    )
                    if (lesson?.hasBn == true) {
                        FilterPill(
                            text = if (lang == "bn") "EN" else "বাংলা",
                            selected = lang == "bn",
                            onClick = { lang = if (lang == "bn") "en" else "bn" },
                            modifier = Modifier.padding(end = 4.dp)
                        )
                    }
                    IconButton(onClick = {
                        activeLessonId?.let { toggleLessonDone(it, depth.name) }
                    }) {
                        Icon(
                            if (done) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                            contentDescription = "Mark complete",
                            tint = if (done) c.success else c.textMuted
                        )
                    }
                }
            )

            // Thin reading progress bar
            if (depth != LessonDepth.LinkedQs && lesson != null) {
                ProgressTrack(progress = scrollProgress)
            }

            LazyRow(
                contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.xs),
                horizontalArrangement = Arrangement.spacedBy(Spacing.xs)
            ) {
                items(LessonDepth.entries) { m ->
                    val label = if (m == LessonDepth.LinkedQs) "Practice Qs (${lesson?.linkedQuestions?.size ?: 0})" else m.label
                    FilterPill(text = label, selected = depth == m, onClick = { depth = m })
                }
            }

            if (lessonLoading || lesson == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = c.primary)
                }
            } else {
                val subjectLessons = remember(lessonsMeta, lesson.subjectId) {
                    lessonsMeta.filter { it.subjectId == lesson.subjectId }
                }
                val curIdx = subjectLessons.indexOfFirst { it.id == lesson.id }
                val prev = if (curIdx > 0) subjectLessons[curIdx - 1] else null
                val next = if (curIdx >= 0 && curIdx < subjectLessons.lastIndex) subjectLessons[curIdx + 1] else null

                LazyColumn(
                    state = readerListState,
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.sm),
                    verticalArrangement = Arrangement.spacedBy(Spacing.sm)
                ) {
                    // Compact reader metadata & Outline trigger card
                    item {
                        SmCard(padding = 12.dp) {
                            Row(
                                Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Badge("${lesson.minutes}m read", BadgeTone.Neutral)
                                    if (lesson.questionCount > 0) {
                                        Badge("${lesson.questionCount} linked Qs", BadgeTone.Accent)
                                    }
                                    if (lesson.hasBn) {
                                        Badge("EN + বাংলা", BadgeTone.Success)
                                    }
                                }
                                if (outlineHeadings.isNotEmpty() && depth != LessonDepth.LinkedQs) {
                                    FilterPill(
                                        text = "Sections (${outlineHeadings.size})",
                                        selected = false,
                                        onClick = { showOutlineDialog = true }
                                    )
                                }
                            }
                        }
                    }

                    if (depth == LessonDepth.LinkedQs) {
                        if (lesson.linkedQuestions.isEmpty()) {
                            item {
                                SmCard {
                                    Text("No inline questions attached to this lesson.", style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                                    Spacer(Modifier.height(Spacing.sm))
                                    PrimaryButton(
                                        text = "Practice ${selectedSubject?.titleEn ?: "Subject"} MCQs",
                                        onClick = { selectedSubject?.titleEn?.let(onOpenPracticeForSubject) }
                                    )
                                }
                            }
                        } else {
                            val totalMcqs = lesson.linkedQuestions.count { !it.opts.isNullOrEmpty() }
                            if (totalMcqs > 0) {
                                item {
                                    val answered = mcqAnswers.size
                                    val correct = mcqAnswers.values.count { it == true }
                                    SmCard(padding = 12.dp) {
                                        Row(
                                            Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Linked Drill Score", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                                            Badge(
                                                text = if (answered > 0) "$answered/$totalMcqs · ${(correct * 100) / answered}% acc" else "0/$totalMcqs solved",
                                                tone = if (answered > 0 && correct * 100 / answered >= 70) BadgeTone.Success else BadgeTone.Accent
                                            )
                                        }
                                    }
                                }
                            }
                            items(lesson.linkedQuestions.indices.toList(), key = { idx -> "lq-${lesson.id}-$idx" }) { qIdx ->
                                val q = lesson.linkedQuestions[qIdx]
                                LinkedQuestionCard(
                                    item = q,
                                    index = qIdx,
                                    fontScale = textScale.scale,
                                    onMcqAnswered = { isRight ->
                                        mcqAnswers = mcqAnswers + (q.id to isRight)
                                    }
                                )
                            }
                        }
                    } else {
                        item {
                            PrepMarkdownView(markdown = activeMarkdown, fontScale = textScale.scale)
                        }
                    }

                    item {
                        Hairline()
                        Spacer(Modifier.height(Spacing.sm))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                            if (prev != null) {
                                SecondaryButton("Prev", onClick = { activeLessonId = prev.id })
                            }
                            if (next != null) {
                                PrimaryButton(
                                    text = "Next: ${next.titleEn}",
                                    onClick = { activeLessonId = next.id },
                                    modifier = Modifier.weight(1f)
                                )
                            } else if (!done) {
                                PrimaryButton(
                                    text = "Mark Lesson Completed",
                                    onClick = { toggleLessonDone(lesson.id, depth.name) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }
            }
        }

        if (showOutlineDialog) {
            Dialog(
                onDismissRequest = { showOutlineDialog = false },
                properties = DialogProperties(usePlatformDefaultWidth = false)
            ) {
                Surface(
                    shape = RoundedCornerShape(Radius.sheet),
                    color = c.surfaceElevated,
                    border = BorderStroke(1.dp, c.cardBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(Spacing.gutter)
                        .heightIn(max = 540.dp)
                ) {
                    Column(Modifier.fillMaxWidth().padding(Spacing.md)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Lesson Outline", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = c.textPrimary)
                            IconButton(onClick = { showOutlineDialog = false }) {
                                Icon(Icons.Outlined.Close, "Close", tint = c.textSecondary)
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Column(
                            modifier = Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            outlineHeadings.forEachIndexed { idx, h ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(Radius.control))
                                        .background(c.surfaceVariant.copy(alpha = 0.5f))
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = if (h.level == 3) "   · ${h.text}" else "${idx + 1}. ${h.text}",
                                        style = if (h.level == 2) MaterialTheme.typography.labelLarge else MaterialTheme.typography.bodySmall,
                                        color = if (h.level == 2) c.textPrimary else c.textSecondary
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
        return
    }

    // -------------------------------------------------------
    // 2. Subject Curriculum Workspace
    // -------------------------------------------------------
    val selSubj = selectedSubject
    if (selSubj != null) {
        val c = AppTheme.colors
        val allSubjLessons = remember(lessonsMeta, selSubj.id) {
            lessonsMeta.filter { it.subjectId == selSubj.id }
        }
        val subjectLessons = remember(allSubjLessons, searchQuery, lessonFilter, completedIds) {
            val t = searchQuery.trim().lowercase()
            allSubjLessons.filter { l ->
                val done = completedIds.contains(l.id)
                val statusOk = when (lessonFilter) {
                    "Unread" -> !done
                    "Done" -> done
                    else -> true
                }
                val termOk = t.isEmpty() || l.titleEn.lowercase().contains(t) || l.titleBn.lowercase().contains(t)
                statusOk && termOk
            }
        }
        val doneCount = allSubjLessons.count { completedIds.contains(it.id) }
        val totalMins = allSubjLessons.sumOf { it.minutes }
        val subjPct = if (allSubjLessons.isNotEmpty()) doneCount.toFloat() / allSubjLessons.size else 0f

        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            ScreenHeader(
                title = selSubj.titleEn,
                subtitle = "$doneCount/${allSubjLessons.size} completed · ${totalMins}m reading",
                leading = {
                    IconButton(onClick = { selectedSubject = null; searchQuery = ""; lessonFilter = "All" }) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = c.textPrimary)
                    }
                }
            )
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = Spacing.gutter, end = Spacing.gutter, top = Spacing.xs, bottom = Spacing.xl),
                verticalArrangement = Arrangement.spacedBy(Spacing.xs)
            ) {
                item {
                    SmCard {
                        if (selSubj.titleBn.isNotBlank() && selSubj.titleBn != selSubj.titleEn) {
                            Text(selSubj.titleBn, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        }
                        if (selSubj.description.isNotBlank()) {
                            Text(selSubj.description, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                        Spacer(Modifier.height(10.dp))
                        ProgressTrack(progress = subjPct)
                        Spacer(Modifier.height(6.dp))
                        val bankSubjectName = resolveBankSubjectName(selSubj)
                        val displayMcqs = if (selSubj.mcqCount > 0) selSubj.mcqCount
                        else chapters.filter { it.subjectName.equals(bankSubjectName, ignoreCase = true) }.sumOf { it.mcqCount }
                        val displayWritten = if (selSubj.writtenCount > 0) selSubj.writtenCount
                        else chapters.filter { it.subjectName.equals(bankSubjectName, ignoreCase = true) }.sumOf { it.writtenCount }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${(subjPct * 100).toInt()}% completed", style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                            if (displayMcqs > 0 || displayWritten > 0) {
                                Text("$displayMcqs MCQs · $displayWritten Written", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            val nextUnread = allSubjLessons.firstOrNull { !completedIds.contains(it.id) } ?: allSubjLessons.firstOrNull()
                            if (nextUnread != null) {
                                PrimaryButton(
                                    text = if (doneCount > 0) "Resume Reading" else "Start Lesson 1",
                                    icon = Icons.Outlined.PlayArrow,
                                    onClick = { activeLessonId = nextUnread.id },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            if (displayMcqs > 0) {
                                SecondaryButton("Drill MCQs", onClick = { onOpenPracticeForSubject(bankSubjectName) })
                            }
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        SearchField(
                            value = searchQuery,
                            onValueChange = { searchQuery = it },
                            placeholder = "Search lessons in ${selSubj.titleEn}"
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                            listOf("All", "Unread", "Done").forEach { f ->
                                FilterPill(text = f, selected = lessonFilter == f, onClick = { lessonFilter = f })
                            }
                        }
                    }
                }

                if (subjectLessons.isEmpty()) {
                    item {
                        EmptyState(
                            icon = Icons.Outlined.AutoAwesome,
                            title = "No matching lessons",
                            body = "Try another filter or search term."
                        )
                    }
                } else {
                    itemsIndexed(subjectLessons, key = { _, it -> it.id }) { idx, item ->
                        val done = completedIds.contains(item.id)
                        SmCard(onClick = { activeLessonId = item.id }) {
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                Box(
                                    modifier = Modifier
                                        .size(34.dp)
                                        .clip(CircleShape)
                                        .background(if (done) c.successContainer else c.surfaceVariant)
                                        .border(1.dp, if (done) c.success else c.cardBorder, CircleShape)
                                        .clickable { toggleLessonDone(item.id) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (done) {
                                        Icon(Icons.Outlined.CheckCircle, "Done", tint = c.success, modifier = Modifier.size(18.dp))
                                    } else {
                                        Text("${idx + 1}", style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold), color = c.textPrimary)
                                    }
                                }
                                Spacer(Modifier.width(Spacing.sm))
                                Column(Modifier.weight(1f)) {
                                    Text(item.titleEn, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    if (item.titleBn.isNotBlank() && item.titleBn != item.titleEn) {
                                        Text(item.titleBn, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                    val meta = listOfNotNull(
                                        "${item.minutes}m",
                                        if (item.hasBn) "বাংলা + EN" else null,
                                        if (item.questionCount > 0) "${item.questionCount} Qs" else null
                                    ).joinToString(" · ")
                                    Text(meta, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                }
                                Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = c.textMuted)
                            }
                        }
                    }
                }
            }
        }
        return
    }

    // -------------------------------------------------------
    // 3. Knowledge Library & Grouped Syllabus Blueprint
    // -------------------------------------------------------
    val trackTabs = remember(courseSummaries, subjects) {
        val list = if (courseSummaries.isNotEmpty()) {
            courseSummaries.map { c ->
                TrackTab(
                    key = c.key,
                    label = c.shortTitle.ifBlank { c.title },
                    headerTitle = c.heroTitle.ifBlank { c.title }
                )
            }
        } else {
            val keys = (listOf("learn") + subjects.map { it.courseKey }).distinct()
            keys.map { k ->
                TrackTab(
                    key = k,
                    label = if (k == "learn") "Study Contents" else k,
                    headerTitle = if (k == "learn") "Study Contents" else k
                )
            }
        }
        list + TrackTab(key = "syllabus", label = "Syllabus", headerTitle = "Syllabus Blueprint")
    }
    val selectedTrackTab = remember(trackTabs, activeTrackKey) {
        trackTabs.firstOrNull { it.key == activeTrackKey } ?: trackTabs.first()
    }
    val isSyllabusTab = selectedTrackTab.key == "syllabus"
    val courseKey = if (isSyllabusTab) "learn" else selectedTrackTab.key
    val allTrackSubjects = remember(subjects, courseKey) {
        subjects.filter { it.courseKey == courseKey }
    }
    val allTrackLessons = remember(lessonsMeta, courseKey) {
        lessonsMeta.filter { it.courseKey == courseKey }
    }
    val doneInTrack = remember(allTrackLessons, completedIds) {
        allTrackLessons.count { completedIds.contains(it.id) }
    }
    val nextUnreadInTrack = remember(allTrackLessons, completedIds) {
        allTrackLessons.firstOrNull { !completedIds.contains(it.id) } ?: allTrackLessons.firstOrNull()
    }

    val filteredSubjects = remember(allTrackSubjects, lessonsMeta, completedIds, searchQuery, subjectStatusFilter) {
        val t = searchQuery.trim().lowercase()
        allTrackSubjects.filter { s ->
            val sLessons = lessonsMeta.filter { it.subjectId == s.id }
            val done = sLessons.count { completedIds.contains(it.id) }
            val total = sLessons.size.coerceAtLeast(s.lessonCount)
            val statusOk = when (subjectStatusFilter) {
                SubjectStatusFilter.All -> true
                SubjectStatusFilter.Done -> total > 0 && done >= total
                SubjectStatusFilter.InProgress -> done > 0 && done < total
                SubjectStatusFilter.Unread -> done == 0
            }
            val termOk = t.isEmpty() ||
                s.titleEn.lowercase().contains(t) ||
                s.titleBn.lowercase().contains(t) ||
                s.description.lowercase().contains(t) ||
                sLessons.any { it.titleEn.lowercase().contains(t) || it.titleBn.lowercase().contains(t) }
            statusOk && termOk
        }
    }

    val directLessonHits = remember(allTrackLessons, searchQuery) {
        val t = searchQuery.trim().lowercase()
        if (t.length < 2) emptyList()
        else allTrackLessons.filter { it.titleEn.lowercase().contains(t) || it.titleBn.lowercase().contains(t) }.take(8)
    }

    val c = AppTheme.colors
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        ScreenHeader(
            title = selectedTrackTab.headerTitle,
            subtitle = "${lessonsMeta.size} bilingual lessons · ${chapters.size} chapters",
            leading = {
                IconButton(onClick = onOpenDrawer) {
                    Icon(Icons.Outlined.Menu, "Open menu", tint = c.textPrimary)
                }
            }
        )

        SegmentedChoice(
            options = trackTabs,
            selected = selectedTrackTab,
            label = { it.label },
            onSelect = { activeTrackKey = it.key },
            modifier = Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xxs)
        )

        PremiumBanner(
            if (isSyllabusTab) "mcq_bank" else "library",
            Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xxs)
        )

        SearchField(
            value = searchQuery,
            onValueChange = { searchQuery = it },
            placeholder = if (isSyllabusTab) "Search syllabus chapters" else "Search ${allTrackSubjects.size} modules or lessons",
            modifier = Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xs)
        )

        when {
            loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = c.primary)
            }
            isSyllabusTab -> {
                val subjNames = remember(chapters) { listOf("All") + chapters.map { it.subjectName }.distinct() }
                val filteredChaps = remember(chapters, syllabusSubjectFilter, searchQuery) {
                    val t = searchQuery.trim().lowercase()
                    chapters.filter {
                        (syllabusSubjectFilter == "All" || it.subjectName == syllabusSubjectFilter) &&
                            (t.isEmpty() || it.chapterName.lowercase().contains(t) || it.subjectName.lowercase().contains(t))
                    }
                }
                val maxWeight = remember(filteredChaps) {
                    filteredChaps.maxOfOrNull { it.mcqCount + it.writtenCount * 2 }?.coerceAtLeast(1) ?: 1
                }
                val grouped = remember(filteredChaps) {
                    filteredChaps.groupBy { it.subjectName }.entries.toList()
                }
                val prioritySorted = remember(filteredChaps) {
                    filteredChaps.sortedByDescending { it.mcqCount + it.writtenCount * 2 }
                }

                Column(Modifier.fillMaxSize()) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = Spacing.gutter, vertical = 2.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "${filteredChaps.size} ch · ${filteredChaps.sumOf { it.mcqCount }} MCQs · ${filteredChaps.sumOf { it.writtenCount }} Wrt",
                            style = MaterialTheme.typography.labelSmall,
                            color = c.textSecondary,
                            modifier = Modifier.weight(1f)
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            SyllabusViewMode.entries.forEach { vm ->
                                FilterPill(vm.label, selected = syllabusViewMode == vm, onClick = { syllabusViewMode = vm })
                            }
                        }
                    }

                    LazyRow(
                        contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.xxs),
                        horizontalArrangement = Arrangement.spacedBy(Spacing.xs)
                    ) {
                        items(subjNames) { name ->
                            FilterPill(text = name, selected = syllabusSubjectFilter == name, onClick = { syllabusSubjectFilter = name })
                        }
                    }

                    if (filteredChaps.isEmpty()) {
                        EmptyState(
                            icon = Icons.Outlined.AutoAwesome,
                            title = "No matching chapters",
                            body = "Try clearing your subject filter or search query.",
                            modifier = Modifier.fillMaxSize()
                        )
                    } else if (syllabusViewMode == SyllabusViewMode.Priority) {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.xs),
                            verticalArrangement = Arrangement.spacedBy(Spacing.xs)
                        ) {
                            itemsIndexed(prioritySorted, key = { _, ch -> ch.id }) { idx, ch ->
                                val weightFrac = ((ch.mcqCount + ch.writtenCount * 2).toFloat() / maxWeight).coerceIn(0.06f, 1f)
                                val matchedLesson = remember(ch.id, lessonsMeta, subjects) { matchLessonForChapter(ch, lessonsMeta, subjects) }
                                SmCard {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text("#${idx + 1} · ${ch.subjectName}", style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold), color = c.primary)
                                        Text("${ch.mcqCount} MCQs · ${ch.writtenCount} Written", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                    }
                                    Spacer(Modifier.height(4.dp))
                                    Text(ch.chapterName, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = c.textPrimary)
                                    Spacer(Modifier.height(8.dp))
                                    ProgressTrack(progress = weightFrac)
                                    Spacer(Modifier.height(8.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        if (matchedLesson != null) {
                                            SecondaryButton("Read", onClick = { activeLessonId = matchedLesson.id })
                                        }
                                        PrimaryButton("Practice MCQs", onClick = { onOpenPracticeForSubject(ch.subjectName) }, modifier = Modifier.weight(1f))
                                    }
                                }
                            }
                            item { Spacer(Modifier.height(16.dp)) }
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.xs),
                            verticalArrangement = Arrangement.spacedBy(Spacing.sm)
                        ) {
                            items(grouped, key = { it.key }) { (subjName, chList) ->
                                val isExpanded = expandedSyllabusGroups[subjName] != false
                                val totalMcq = chList.sumOf { it.mcqCount }
                                val totalWrt = chList.sumOf { it.writtenCount }
                                val resolvedSubjId = resolvePrepSubjectIdForSyllabus(
                                    subjName,
                                    chList.firstOrNull()?.subjectId.orEmpty(),
                                    subjects
                                )
                                val matchedSubject = resolvedSubjId?.let { id -> subjects.firstOrNull { it.id == id } }
                                val subjDone = matchedSubject?.let { ms -> lessonsMeta.count { it.subjectId == ms.id && completedIds.contains(it.id) } } ?: 0
                                val subjTotal = matchedSubject?.let { ms -> lessonsMeta.count { it.subjectId == ms.id } } ?: 0

                                SmCard {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().clickable {
                                            expandedSyllabusGroups = expandedSyllabusGroups + (subjName to !isExpanded)
                                        },
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(Modifier.weight(1f)) {
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                                Text(subjName, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = c.textPrimary)
                                                Badge("${chList.size} ch", BadgeTone.Accent)
                                            }
                                            Text(
                                                buildList {
                                                    add("$totalMcq MCQs · $totalWrt Written")
                                                    if (subjTotal > 0) add("$subjDone/$subjTotal read")
                                                }.joinToString(" · "),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = c.textSecondary
                                            )
                                        }
                                        Icon(
                                            if (isExpanded) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                                            contentDescription = if (isExpanded) "Collapse" else "Expand",
                                            tint = c.textMuted
                                        )
                                    }

                                    if (isExpanded) {
                                        Spacer(Modifier.height(10.dp))
                                        Hairline()
                                        Spacer(Modifier.height(8.dp))
                                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                            chList.forEachIndexed { idx, ch ->
                                                val weightFrac = ((ch.mcqCount + ch.writtenCount * 2).toFloat() / maxWeight).coerceIn(0.06f, 1f)
                                                val matchedLesson = matchLessonForChapter(ch, lessonsMeta, subjects)
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .clip(RoundedCornerShape(Radius.control))
                                                        .background(c.surfaceVariant.copy(alpha = 0.45f))
                                                        .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control))
                                                        .padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                                ) {
                                                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                                        Text(
                                                            "${idx + 1}. ${ch.chapterName}",
                                                            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                                            color = c.textPrimary,
                                                            modifier = Modifier.weight(1f)
                                                        )
                                                        Text(
                                                            "${ch.mcqCount} MCQ",
                                                            style = MaterialTheme.typography.labelSmall,
                                                            color = c.primary
                                                        )
                                                    }
                                                    ProgressTrack(progress = weightFrac)
                                                    Row(
                                                        Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Text("${ch.writtenCount} Written Qs", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                            if (matchedLesson != null) {
                                                                FilterPill("Read", selected = false, onClick = { activeLessonId = matchedLesson.id })
                                                            }
                                                            FilterPill("Drill MCQs", selected = true, onClick = { onOpenPracticeForSubject(ch.subjectName) })
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            item { Spacer(Modifier.height(16.dp)) }
                        }
                    }
                }
            }
            else -> LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = Spacing.gutter, end = Spacing.gutter, top = Spacing.xs, bottom = Spacing.xl),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                if (nextUnreadInTrack != null && searchQuery.isBlank() && subjectStatusFilter == SubjectStatusFilter.All) {
                    item(key = "resume-spotlight") {
                        val trackPct = if (allTrackLessons.isNotEmpty()) doneInTrack.toFloat() / allTrackLessons.size else 0f
                        SmCard {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    if (doneInTrack > 0) "CONTINUE READING" else "START STUDYING",
                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                    color = c.primary
                                )
                                Text("$doneInTrack/${allTrackLessons.size} read", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                            }
                            Spacer(Modifier.height(4.dp))
                            Text(nextUnreadInTrack.titleEn, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = c.textPrimary)
                            Spacer(Modifier.height(8.dp))
                            ProgressTrack(progress = trackPct)
                            Spacer(Modifier.height(10.dp))
                            PrimaryButton(
                                text = if (doneInTrack > 0) "Resume Lesson" else "Start Lesson 1",
                                icon = Icons.Outlined.PlayArrow,
                                onClick = { activeLessonId = nextUnreadInTrack.id },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }

                if (directLessonHits.isNotEmpty()) {
                    item(key = "direct-hits") {
                        SmCard {
                            Text("Matching Lessons (${directLessonHits.size})", style = MaterialTheme.typography.labelLarge, color = c.primary)
                            Spacer(Modifier.height(8.dp))
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                directLessonHits.forEach { hit ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(Radius.control))
                                            .background(c.surfaceVariant.copy(alpha = 0.5f))
                                            .clickable { activeLessonId = hit.id }
                                            .padding(horizontal = 10.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(hit.titleEn, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium), color = c.textPrimary, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = c.textMuted, modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }
                }

                item(key = "status-filters") {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                        items(SubjectStatusFilter.entries) { st ->
                            FilterPill(st.label, selected = subjectStatusFilter == st, onClick = { subjectStatusFilter = st })
                        }
                    }
                }

                if (filteredSubjects.isEmpty()) {
                    item {
                        EmptyState(
                            icon = Icons.Outlined.Menu,
                            title = "No matching modules",
                            body = "Try clearing your search or status filter."
                        )
                    }
                } else {
                    items(filteredSubjects, key = { it.id }) { subj ->
                        val subjLessons = lessonsMeta.filter { it.subjectId == subj.id }
                        val doneCount = subjLessons.count { completedIds.contains(it.id) }
                        val total = subjLessons.size.coerceAtLeast(subj.lessonCount)
                        val pct = if (total > 0) doneCount.toFloat() / total else 0f
                        val isDone = total > 0 && doneCount >= total

                        SmCard(onClick = { selectedSubject = subj; searchQuery = "" }) {
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                Column(Modifier.weight(1f)) {
                                    Text(subj.titleEn, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                                    if (subj.titleBn.isNotBlank() && subj.titleBn != subj.titleEn) {
                                        Text(subj.titleBn, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                                    }
                                }
                                Badge(
                                    text = if (isDone) "Completed" else "$total lessons",
                                    tone = if (isDone) BadgeTone.Success else BadgeTone.Accent
                                )
                            }
                            if (subj.description.isNotBlank()) {
                                Spacer(Modifier.height(4.dp))
                                Text(subj.description, style = MaterialTheme.typography.bodySmall, color = c.textMuted, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                            Spacer(Modifier.height(10.dp))
                            ProgressTrack(progress = pct)
                            Spacer(Modifier.height(6.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("$doneCount / $total read", style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                                val bankName = resolveBankSubjectName(subj)
                                val displayMcqs = if (subj.mcqCount > 0) subj.mcqCount
                                else chapters.filter { it.subjectName.equals(bankName, ignoreCase = true) }.sumOf { it.mcqCount }
                                val displayWritten = if (subj.writtenCount > 0) subj.writtenCount
                                else chapters.filter { it.subjectName.equals(bankName, ignoreCase = true) }.sumOf { it.writtenCount }
                                if (displayMcqs > 0 || displayWritten > 0) {
                                    Text("$displayMcqs MCQs · $displayWritten Written", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LinkedQuestionCard(
    item: PrepLinkedQuestion,
    index: Int,
    fontScale: Float = 1f,
    onMcqAnswered: (Boolean?) -> Unit = {}
) {
    val c = AppTheme.colors
    var selected by remember(item.id) { mutableStateOf<String?>(null) }
    var revealWritten by remember(item.id) { mutableStateOf(false) }
    val opts = item.opts?.entries?.toList().orEmpty()
    val truth = item.ans.orEmpty().trim().uppercase()

    SmCard {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Badge(text = if (opts.isNotEmpty()) "MCQ ${index + 1}" else "Written ${index + 1}", tone = BadgeTone.Accent)
            item.paper?.name?.let { name ->
                Text(name, style = MaterialTheme.typography.labelSmall, color = c.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        Spacer(Modifier.height(8.dp))
        PrepMarkdownView(markdown = item.q, fontScale = fontScale)

        if (opts.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                opts.forEach { (k, valText) ->
                    val kUp = k.uppercase()
                    val picked = selected == kUp
                    val right = truth.isNotEmpty() && kUp == truth
                    val bg = when {
                        selected == null -> c.surfaceVariant.copy(alpha = 0.5f)
                        right -> c.successContainer
                        picked -> c.errorContainer
                        else -> c.surfaceVariant.copy(alpha = 0.5f)
                    }
                    val brd = when {
                        selected == null -> c.cardBorder
                        right -> c.success
                        picked -> c.error
                        else -> c.cardBorder
                    }
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(Radius.control))
                            .background(bg)
                            .border(1.dp, brd, RoundedCornerShape(Radius.control))
                            .clickable {
                                selected = kUp
                                onMcqAnswered(if (truth.isNotEmpty()) kUp == truth else null)
                            }
                            .padding(10.dp)
                    ) {
                        Text("$kUp. ", fontWeight = FontWeight.Bold, color = c.textPrimary)
                        Text(valText, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f))
                    }
                }
            }
            if (selected != null && (!item.explanation.isNullOrBlank() || truth.isNotEmpty())) {
                Spacer(Modifier.height(8.dp))
                if (truth.isNotEmpty()) {
                    Text("Answer: $truth", style = MaterialTheme.typography.labelMedium, color = c.success)
                }
                item.explanation?.takeIf { it.isNotBlank() }?.let { exp ->
                    Spacer(Modifier.height(4.dp))
                    PrepMarkdownView(markdown = exp, fontScale = fontScale)
                }
            }
        } else if (!item.ans.isNullOrBlank() || !item.explanation.isNullOrBlank()) {
            Spacer(Modifier.height(8.dp))
            SecondaryButton(if (revealWritten) "Hide Guidance" else "Show Answer", onClick = { revealWritten = !revealWritten })
            if (revealWritten) {
                Spacer(Modifier.height(8.dp))
                PrepMarkdownView(markdown = (item.ans ?: item.explanation).orEmpty(), fontScale = fontScale)
            }
        }
    }
}
