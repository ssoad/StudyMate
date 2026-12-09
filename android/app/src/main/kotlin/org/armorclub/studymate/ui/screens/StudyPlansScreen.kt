package org.armorclub.studymate.ui.screens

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
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.MenuBook
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Quiz
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.launch
import org.armorclub.studymate.data.model.PlanSectionMix
import org.armorclub.studymate.data.model.PlanSitting
import org.armorclub.studymate.data.model.PrepLesson
import org.armorclub.studymate.data.model.PrepLessonMeta
import org.armorclub.studymate.data.model.PrepMcq
import org.armorclub.studymate.data.model.PrepMcqAttempt
import org.armorclub.studymate.data.model.PrepWrittenProgress
import org.armorclub.studymate.data.model.PrepWrittenQuestion
import org.armorclub.studymate.data.model.QuizQuestionItem
import org.armorclub.studymate.data.model.StudyPlan
import org.armorclub.studymate.data.model.StudyPlanDay
import androidx.compose.material.icons.outlined.Lock
import org.armorclub.studymate.data.model.StudyPlanMemberRow
import org.armorclub.studymate.data.repository.PrepRepository
import org.armorclub.studymate.ui.components.Badge
import org.armorclub.studymate.ui.components.BadgeTone
import org.armorclub.studymate.ui.components.EmptyState
import org.armorclub.studymate.ui.components.FilterPill
import org.armorclub.studymate.ui.components.Hairline
import org.armorclub.studymate.ui.components.PrepMarkdownView
import org.armorclub.studymate.ui.components.PremiumBanner
import org.armorclub.studymate.ui.components.PremiumLock
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.rememberAccessLevel
import org.armorclub.studymate.ui.components.ProgressTrack
import org.armorclub.studymate.ui.components.ScreenHeader
import org.armorclub.studymate.ui.components.SearchField
import org.armorclub.studymate.ui.components.SecondaryButton
import org.armorclub.studymate.ui.components.SmCard
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing

private enum class StudyPlanViewMode { Hub, Catalog, DayWorkspace }

private data class ExamStageOption(val key: String, val label: String, val hint: String)

private val EXAM_STAGES = listOf(
    ExamStageOption("preparing", "Just starting / Preparing", "Full phase-by-phase syllabus path"),
    ExamStageOption("applied", "Circular out / Applied", "Balanced speed + core written prep"),
    ExamStageOption("exam_soon", "Preli exam date fixed", "High-yield MCQs, mocks & past papers"),
    ExamStageOption("prelim_passed", "Preli passed — Written prep", "Written descriptive guides & coding"),
    ExamStageOption("viva_soon", "Written passed — Viva soon", "Quick summaries & interview polish")
)

private data class SittingContentState(
    val loading: Boolean = true,
    val lessonMetas: List<PrepLessonMeta> = emptyList(),
    val mcqs: List<PrepMcq> = emptyList(),
    val mcqAttempts: Map<String, PrepMcqAttempt> = emptyMap(),
    val written: List<PrepWrittenQuestion> = emptyList(),
    val writtenProgress: Map<String, PrepWrittenProgress> = emptyMap()
)

@Composable
fun StudyPlansScreen(
    prepRepository: PrepRepository,
    onBackClick: () -> Unit,
    onLaunchQuiz: (QuizLaunchPayload) -> Unit = {}
) {
    val c = AppTheme.colors
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    var plans by remember { mutableStateOf<List<StudyPlan>>(emptyList()) }
    var memberships by remember { mutableStateOf<Map<String, StudyPlanMemberRow>>(emptyMap()) }
    var loading by remember { mutableStateOf(true) }

    var viewMode by remember { mutableStateOf(StudyPlanViewMode.Hub) }
    var activePlan by remember { mutableStateOf<StudyPlan?>(null) }

    var days by remember { mutableStateOf<List<StudyPlanDay>>(emptyList()) }
    var doneDayIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var sittingProgress by remember { mutableStateOf<Map<String, Set<Int>>>(emptyMap()) }
    var daysLoading by remember { mutableStateOf(false) }

    var selectedDayNum by remember { mutableIntStateOf(1) }
    var initialSittingN by remember { mutableIntStateOf(1) }

    var previewPlan by remember { mutableStateOf<StudyPlan?>(null) }
    var showJoinDialog by remember { mutableStateOf(false) }

    fun loadPlanDays(plan: StudyPlan) {
        daysLoading = true
        scope.launch {
            val (fetchedDays, done) = prepRepository.getStudyPlanDays(plan.id)
            val sMap = prepRepository.getSittingProgressMap(fetchedDays.map { it.id })
            days = fetchedDays
            doneDayIds = done
            sittingProgress = sMap
            daysLoading = false
        }
    }

    fun reloadAll(preferredPlanId: String? = null, forceView: StudyPlanViewMode? = null) {
        loading = true
        scope.launch {
            val (pList, mMap) = prepRepository.getStudyPlansWithMemberships()
            plans = pList
            memberships = mMap
            val chosen = (preferredPlanId?.let { id -> pList.firstOrNull { it.id == id } })
                ?: pList.firstOrNull { mMap[it.id]?.isActive == true }
                ?: pList.firstOrNull { mMap.containsKey(it.id) }
            activePlan = chosen
            if (chosen != null) {
                viewMode = forceView ?: StudyPlanViewMode.Hub
                loadPlanDays(chosen)
            } else {
                viewMode = forceView ?: StudyPlanViewMode.Catalog
            }
            loading = false
        }
    }

    val accessLevel = rememberAccessLevel()
    // Reload after an upgrade, redeemed code or revoke so locked days open or close.
    LaunchedEffect(accessLevel) { reloadAll(activePlan?.id) }

    fun openDayWorkspace(dayNum: Int, sittingN: Int? = null) {
        val targetDay = days.firstOrNull { it.day == dayNum } ?: days.firstOrNull()
        if (targetDay == null) {
            Toast.makeText(context, "No days available in this plan yet", Toast.LENGTH_SHORT).show()
            return
        }
        val doneSet = sittingProgress[targetDay.id].orEmpty()
        val firstPending = targetDay.sittings.firstOrNull { it.n !in doneSet }?.n ?: targetDay.sittings.firstOrNull()?.n ?: 1
        selectedDayNum = targetDay.day
        initialSittingN = sittingN ?: firstPending
        viewMode = StudyPlanViewMode.DayWorkspace
    }

    if (loading) {
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            ScreenHeader(
                title = "Study Plans",
                leading = { IconButton(onClick = onBackClick) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = c.textPrimary) } }
            )
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = c.primary)
            }
        }
        return
    }

    when (viewMode) {
        StudyPlanViewMode.Catalog -> {
            PlanCatalogView(
                plans = plans,
                memberships = memberships,
                hasActivePlan = activePlan != null,
                onBack = {
                    if (activePlan != null) viewMode = StudyPlanViewMode.Hub else onBackClick()
                },
                onPreviewPlan = { previewPlan = it },
                onStartPlan = { plan ->
                    scope.launch {
                        val ok = prepRepository.setActiveStudyPlan(plan.id)
                        if (ok) {
                            Toast.makeText(context, "Switched to ${plan.title}", Toast.LENGTH_SHORT).show()
                            reloadAll(preferredPlanId = plan.id, forceView = StudyPlanViewMode.Hub)
                        } else {
                            activePlan = plan
                            viewMode = StudyPlanViewMode.Hub
                            loadPlanDays(plan)
                        }
                    }
                },
                onOpenJoinCode = { showJoinDialog = true }
            )
        }

        StudyPlanViewMode.DayWorkspace -> {
            val plan = activePlan
            val dayObj = days.firstOrNull { it.day == selectedDayNum }
            if (plan == null || dayObj == null) {
                viewMode = if (plan != null) StudyPlanViewMode.Hub else StudyPlanViewMode.Catalog
            } else if (dayObj.locked) {
                Column(Modifier.fillMaxSize().statusBarsPadding()) {
                    ScreenHeader(
                        title = "Day ${dayObj.day}",
                        leading = {
                            IconButton(onClick = { viewMode = StudyPlanViewMode.Hub }) {
                                Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = c.textPrimary)
                            }
                        }
                    )
                    Text(
                        dayObj.module.ifBlank { dayObj.subject },
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textPrimary,
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                    PremiumLock("study_plans")
                }
            } else {
                DayWorkspaceView(
                    plan = plan,
                    day = dayObj,
                    allDays = days,
                    isDayDone = dayObj.id in doneDayIds,
                    doneSittings = sittingProgress[dayObj.id].orEmpty(),
                    initialSittingN = initialSittingN,
                    prepRepository = prepRepository,
                    onBack = { viewMode = StudyPlanViewMode.Hub },
                    onNavigateDay = { newDay -> openDayWorkspace(newDay, null) },
                    onToggleDayDone = { nextDone ->
                        scope.launch {
                            if (prepRepository.toggleStudyPlanDayDone(dayObj.id, nextDone)) {
                                doneDayIds = if (nextDone) doneDayIds + dayObj.id else doneDayIds - dayObj.id
                            }
                        }
                    },
                    onToggleSittingDone = { sittingN, nextDone ->
                        scope.launch {
                            if (prepRepository.toggleStudyPlanSittingDone(dayObj.id, sittingN, nextDone)) {
                                val prevSet = sittingProgress[dayObj.id].orEmpty()
                                val updatedSet = if (nextDone) prevSet + sittingN else prevSet - sittingN
                                sittingProgress = sittingProgress + (dayObj.id to updatedSet)
                                if (nextDone && dayObj.sittings.isNotEmpty() && updatedSet.size >= dayObj.sittings.size && dayObj.id !in doneDayIds) {
                                    if (prepRepository.toggleStudyPlanDayDone(dayObj.id, true)) {
                                        doneDayIds = doneDayIds + dayObj.id
                                    }
                                }
                            }
                        }
                    },
                    onLaunchQuiz = onLaunchQuiz
                )
            }
        }

        StudyPlanViewMode.Hub -> {
            val plan = activePlan
            if (plan == null) {
                viewMode = StudyPlanViewMode.Catalog
            } else {
                ActivePlanHubView(
                    plan = plan,
                    membership = memberships[plan.id],
                    days = days,
                    daysLoading = daysLoading,
                    doneDayIds = doneDayIds,
                    sittingProgress = sittingProgress,
                    onBack = onBackClick,
                    onChangePost = { viewMode = StudyPlanViewMode.Catalog },
                    onOpenDay = { dayNum, sittingN -> openDayWorkspace(dayNum, sittingN) },
                    onToggleDayDone = { dayObj, nextDone ->
                        scope.launch {
                            if (prepRepository.toggleStudyPlanDayDone(dayObj.id, nextDone)) {
                                doneDayIds = if (nextDone) doneDayIds + dayObj.id else doneDayIds - dayObj.id
                            }
                        }
                    },
                    onSaveStage = { stageKey, targetDate ->
                        scope.launch {
                            val ok = prepRepository.updateStudyPlanStage(plan.id, stageKey, targetDate)
                            if (ok) {
                                val prev = memberships[plan.id] ?: StudyPlanMemberRow(planId = plan.id, isActive = true)
                                memberships = memberships + (plan.id to prev.copy(examStage = stageKey, targetDate = targetDate))
                                Toast.makeText(context, "Study pace updated", Toast.LENGTH_SHORT).show()
                            } else {
                                Toast.makeText(context, "Sign in to save personal stage", Toast.LENGTH_SHORT).show()
                            }
                        }
                    }
                )
            }
        }
    }

    previewPlan?.let { pPlan ->
        PlanPreviewDialog(
            plan = pPlan,
            isActive = memberships[pPlan.id]?.isActive == true,
            prepRepository = prepRepository,
            onDismiss = { previewPlan = null },
            onStartPlan = {
                previewPlan = null
                scope.launch {
                    val ok = prepRepository.setActiveStudyPlan(pPlan.id)
                    if (ok) {
                        Toast.makeText(context, "Activated ${pPlan.title}", Toast.LENGTH_SHORT).show()
                        reloadAll(preferredPlanId = pPlan.id, forceView = StudyPlanViewMode.Hub)
                    } else {
                        activePlan = pPlan
                        viewMode = StudyPlanViewMode.Hub
                        loadPlanDays(pPlan)
                    }
                }
            }
        )
    }

    if (showJoinDialog) {
        var joinCode by remember { mutableStateOf("") }
        var joining by remember { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { if (!joining) showJoinDialog = false },
            title = { Text("Join Study Plan") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Enter a teacher or study-group share code.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    OutlinedTextField(
                        value = joinCode,
                        onValueChange = { joinCode = it },
                        placeholder = { Text("e.g. AD-ICT-120") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                TextButton(
                    enabled = joinCode.trim().length >= 3 && !joining,
                    onClick = {
                        joining = true
                        scope.launch {
                            val planId = prepRepository.joinStudyPlanByCode(joinCode)
                            joining = false
                            if (planId != null) {
                                prepRepository.setActiveStudyPlan(planId)
                                showJoinDialog = false
                                Toast.makeText(context, "Joined study plan!", Toast.LENGTH_SHORT).show()
                                reloadAll(preferredPlanId = planId, forceView = StudyPlanViewMode.Hub)
                            } else {
                                Toast.makeText(context, "Invalid code or sign-in required", Toast.LENGTH_SHORT).show()
                            }
                        }
                    }
                ) { Text(if (joining) "Joining..." else "Join") }
            },
            dismissButton = {
                TextButton(onClick = { if (!joining) showJoinDialog = false }) { Text("Cancel") }
            }
        )
    }
}

// =========================================================================
// 1. ACTIVE PLAN HUB
// =========================================================================

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ActivePlanHubView(
    plan: StudyPlan,
    membership: StudyPlanMemberRow?,
    days: List<StudyPlanDay>,
    daysLoading: Boolean,
    doneDayIds: Set<String>,
    sittingProgress: Map<String, Set<Int>>,
    onBack: () -> Unit,
    onChangePost: () -> Unit,
    onOpenDay: (Int, Int?) -> Unit,
    onToggleDayDone: (StudyPlanDay, Boolean) -> Unit,
    onSaveStage: (String, String?) -> Unit
) {
    val c = AppTheme.colors
    val context = LocalContext.current

    var showStageEditor by remember { mutableStateOf(false) }
    var stageDraft by remember(membership?.examStage) { mutableStateOf(membership?.examStage ?: "preparing") }
    var targetDateDraft by remember(membership?.targetDate) { mutableStateOf(membership?.targetDate.orEmpty()) }

    var selectedPhase by remember(plan.id) { mutableStateOf("All") }
    var selectedWeek by remember(plan.id) { mutableIntStateOf(0) }
    var topicSearch by remember(plan.id) { mutableStateOf("") }

    val nextDay = remember(days, doneDayIds) {
        days.firstOrNull { !it.locked && it.id !in doneDayIds } ?: days.firstOrNull { !it.locked } ?: days.firstOrNull()
    }
    val currentDayNum = nextDay?.day ?: 1
    val totalDaysCount = days.size.coerceAtLeast(plan.metadata.totalDays.coerceAtLeast(1))
    val doneCount = doneDayIds.size
    val overallPct = if (totalDaysCount > 0) (doneCount * 100f / totalDaysCount).coerceIn(0f, 100f) else 0f

    val phaseOptions = remember(days, plan.metadata.phases) {
        val fromDays = days.map { it.phase.ifBlank { "1" } }.distinct()
        listOf("All") + fromDays
    }
    val weekOptions = remember(days) {
        listOf(0) + days.map { it.week }.distinct().sorted()
    }

    val filteredDays = remember(days, selectedPhase, selectedWeek, topicSearch) {
        val term = topicSearch.trim().lowercase()
        days.filter { d ->
            val phaseOk = selectedPhase == "All" || d.phase.ifBlank { "1" } == selectedPhase
            val weekOk = selectedWeek == 0 || d.week == selectedWeek
            val searchOk = term.isEmpty() ||
                d.subject.lowercase().contains(term) ||
                d.module.lowercase().contains(term) ||
                d.detailedTopics.lowercase().contains(term) ||
                "day ${d.day}".contains(term) ||
                d.sittings.any { it.titleEn.lowercase().contains(term) || it.chapterName.lowercase().contains(term) }
            phaseOk && weekOk && searchOk
        }
    }

    val daysRemaining = remember(membership?.targetDate) { daysUntilYmd(membership?.targetDate) }
    val curStageMeta = EXAM_STAGES.firstOrNull { it.key == (membership?.examStage ?: "preparing") } ?: EXAM_STAGES.first()

    val curPhaseTitle = remember(nextDay, plan.metadata.phases) {
        val pNum = nextDay?.phase?.toIntOrNull() ?: 1
        plan.metadata.phases.firstOrNull { it.phase == pNum }?.titleEn
            ?: plan.metadata.phases.firstOrNull { it.phase.toString() == nextDay?.phase }?.titleEn
            ?: "Core Foundation & Practice"
    }

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        ScreenHeader(
            title = plan.title,
            subtitle = "Day $currentDayNum of $totalDaysCount · $doneCount done",
            leading = {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = c.textPrimary)
                }
            },
            actions = {
                FilterPill(
                    text = "Switch Track",
                    selected = false,
                    onClick = onChangePost,
                    modifier = Modifier.padding(end = Spacing.xs)
                )
            }
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.xs),
            verticalArrangement = Arrangement.spacedBy(Spacing.sm)
        ) {
            // MISSION CONTROL HERO CARD
            item {
                val nextDayDoneSits = nextDay?.let { sittingProgress[it.id].orEmpty() }.orEmpty()
                val nextUndoneSit = nextDay?.sittings?.firstOrNull { it.n !in nextDayDoneSits }
                    ?: nextDay?.sittings?.firstOrNull()

                SmCard {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Badge("DAY $currentDayNum OF $totalDaysCount", BadgeTone.Accent)
                        if (daysRemaining != null) {
                            Badge(
                                text = if (daysRemaining >= 0) "${daysRemaining}d to exam" else "Exam passed",
                                tone = if (daysRemaining in 0..14) BadgeTone.Warning else BadgeTone.Neutral
                            )
                        }
                        FilterPill(
                            text = "Stage: ${curStageMeta.label}",
                            selected = showStageEditor,
                            onClick = { showStageEditor = true }
                        )
                    }

                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Phase ${nextDay?.phase?.ifBlank { "1" } ?: "1"} · $curPhaseTitle",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = c.textPrimary
                    )
                    Spacer(Modifier.height(6.dp))
                    ProgressTrack(progress = overallPct / 100f)
                    Spacer(Modifier.height(6.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(
                            "${overallPct.toInt()}% complete · ${doneCount}/$totalDaysCount days",
                            style = MaterialTheme.typography.labelSmall,
                            color = c.textSecondary,
                            modifier = Modifier.weight(1f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        val hrs = plan.metadata.hoursPerDay.takeIf { it > 0 } ?: 2.0
                        val sits = plan.metadata.sittingsPerDay.takeIf { it > 0 } ?: 8
                        Text(
                            "~${hrs}h/day · $sits sessions",
                            style = MaterialTheme.typography.labelSmall,
                            color = c.textMuted
                        )
                    }

                    if (nextDay != null && nextDay.sittings.isNotEmpty()) {
                        Spacer(Modifier.height(12.dp))
                        Hairline()
                        Spacer(Modifier.height(10.dp))
                        Row(
                            Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                "TODAY'S SESSION QUEUE",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                color = c.primary
                            )
                            Text(
                                "${nextDayDoneSits.size}/${nextDay.sittings.size} done",
                                style = MaterialTheme.typography.labelSmall,
                                color = c.textMuted
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(nextDay.sittings, key = { "hero-sit-${it.n}" }) { s ->
                                val isDone = s.n in nextDayDoneSits
                                val isNext = nextUndoneSit?.n == s.n && !isDone
                                val bg = when {
                                    isDone -> c.successContainer.copy(alpha = 0.7f)
                                    isNext -> c.primaryContainer
                                    else -> c.surfaceVariant.copy(alpha = 0.5f)
                                }
                                val borderColor = when {
                                    isDone -> c.success
                                    isNext -> c.primary
                                    else -> c.cardBorder
                                }
                                val fg = when {
                                    isDone -> c.success
                                    isNext -> c.primary
                                    else -> c.textPrimary
                                }
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(bg)
                                        .border(1.dp, borderColor, CircleShape)
                                        .clickable { onOpenDay(nextDay.day, s.n) }
                                        .padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    if (isDone) {
                                        Icon(Icons.Outlined.CheckCircle, null, tint = c.success, modifier = Modifier.size(13.dp))
                                    }
                                    Text(
                                        "${s.n} · ${compactModeLabel(s)}",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                        color = fg
                                    )
                                }
                            }
                        }
                    }

                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PrimaryButton(
                            text = if (nextUndoneSit != null) "Resume Day $currentDayNum · S${nextUndoneSit.n}" else "Continue Day $currentDayNum",
                            icon = Icons.Outlined.PlayArrow,
                            onClick = { onOpenDay(currentDayNum, nextUndoneSit?.n) },
                            modifier = Modifier.weight(1f)
                        )
                        SecondaryButton(
                            text = "All Tracks",
                            onClick = onChangePost
                        )
                    }
                }
            }

            // SECTION MIX STRIP IF PRESENT
            if (plan.metadata.sectionMix.isNotEmpty()) {
                item {
                    SmCard(padding = 12.dp) {
                        Text("Syllabus Weightage", style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                        Spacer(Modifier.height(6.dp))
                        SectionMixBar(plan.metadata.sectionMix)
                    }
                }
            }

            // FILTERS
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SearchField(
                        value = topicSearch,
                        onValueChange = { topicSearch = it },
                        placeholder = "Filter by topic, chapter, or day..."
                    )
                    if (phaseOptions.size > 2) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                            items(phaseOptions) { p ->
                                FilterPill(
                                    text = if (p == "All") "All Phases" else "Phase $p",
                                    selected = selectedPhase == p,
                                    onClick = { selectedPhase = p }
                                )
                            }
                        }
                    }
                    if (weekOptions.size > 2) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                            items(weekOptions) { w ->
                                FilterPill(
                                    text = if (w == 0) "All Weeks" else "W$w",
                                    selected = selectedWeek == w,
                                    onClick = { selectedWeek = w }
                                )
                            }
                        }
                    }
                }
            }

            if (daysLoading) {
                item {
                    Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = c.primary)
                    }
                }
            } else if (filteredDays.isEmpty()) {
                item {
                    EmptyState(
                        icon = Icons.Outlined.Flag,
                        title = "No matching days",
                        body = "Try clearing the phase, week, or topic filter.",
                        actionText = "Reset filters",
                        onAction = {
                            selectedPhase = "All"
                            selectedWeek = 0
                            topicSearch = ""
                        }
                    )
                }
            } else {
                if (days.any { it.locked }) {
                    item { PremiumBanner("study_plans") }
                }
                items(filteredDays, key = { it.id }) { d ->
                    DayOverviewCard(
                        day = d,
                        isToday = d.day == currentDayNum,
                        isDone = d.id in doneDayIds,
                        doneSittings = sittingProgress[d.id].orEmpty(),
                        onOpenDay = { sittingN -> onOpenDay(d.day, sittingN) },
                        onToggleDone = { onToggleDayDone(d, d.id !in doneDayIds) }
                    )
                }
            }
            item { Spacer(Modifier.height(16.dp)) }
        }
    }

    if (showStageEditor) {
        Dialog(
            onDismissRequest = { showStageEditor = false },
            properties = DialogProperties(usePlatformDefaultWidth = false)
        ) {
            Surface(
                shape = RoundedCornerShape(Radius.sheet),
                color = c.surfaceElevated,
                border = BorderStroke(1.dp, c.cardBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(Spacing.gutter)
                    .heightIn(max = 640.dp)
            ) {
                Column(Modifier.fillMaxWidth().padding(Spacing.md)) {
                    Row(
                        Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                "Calibrate Study Stage",
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = c.textPrimary
                            )
                            Text(
                                "Tune daily pacing and target timeline",
                                style = MaterialTheme.typography.labelSmall,
                                color = c.textSecondary
                            )
                        }
                        IconButton(onClick = { showStageEditor = false }) {
                            Icon(Icons.Outlined.Close, "Close", tint = c.textSecondary)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Column(
                        modifier = Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        EXAM_STAGES.forEach { st ->
                            val picked = stageDraft == st.key
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(Radius.control))
                                    .background(if (picked) c.primaryContainer else c.surfaceVariant.copy(alpha = 0.45f))
                                    .border(1.dp, if (picked) c.primary else c.cardBorder, RoundedCornerShape(Radius.control))
                                    .clickable { stageDraft = st.key }
                                    .padding(horizontal = 10.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = if (picked) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                                    contentDescription = null,
                                    tint = if (picked) c.primary else c.textMuted,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(Modifier.width(8.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(st.label, style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
                                    Text(st.hint, style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                                }
                            }
                        }
                        Spacer(Modifier.height(4.dp))
                        OutlinedTextField(
                            value = targetDateDraft,
                            onValueChange = { targetDateDraft = it },
                            label = { Text("Target Exam Date (YYYY-MM-DD, optional)") },
                            placeholder = { Text("2026-12-25") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        SecondaryButton(text = "Cancel", onClick = { showStageEditor = false })
                        PrimaryButton(
                            text = "Save Stage",
                            onClick = {
                                val cleanDate = targetDateDraft.trim().takeIf { it.isNotEmpty() }
                                if (cleanDate != null) {
                                    val delta = daysUntilYmd(cleanDate)
                                    if (delta == null) {
                                        Toast.makeText(context, "Use YYYY-MM-DD format", Toast.LENGTH_SHORT).show()
                                        return@PrimaryButton
                                    }
                                    if (delta < 3) {
                                        Toast.makeText(context, "Target date must be at least 3 days ahead", Toast.LENGTH_SHORT).show()
                                        return@PrimaryButton
                                    }
                                }
                                onSaveStage(stageDraft, cleanDate)
                                showStageEditor = false
                            },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun DayOverviewCard(
    day: StudyPlanDay,
    isToday: Boolean,
    isDone: Boolean,
    doneSittings: Set<Int>,
    onOpenDay: (Int?) -> Unit,
    onToggleDone: () -> Unit
) {
    val c = AppTheme.colors
    if (day.locked) {
        SmCard(onClick = { onOpenDay(null) }) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Lock, contentDescription = "Locked", tint = c.textSecondary, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("DAY ${day.day} · WEEK ${day.week}", style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                    Text(
                        day.module.ifBlank { day.subject }.ifBlank { "Study Day ${day.day}" },
                        style = MaterialTheme.typography.titleSmall,
                        color = c.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Text("Unlock", style = MaterialTheme.typography.labelMedium, color = c.primary)
            }
        }
        return
    }
    val sittings = day.sittings
    val totalMin = if (sittings.isNotEmpty()) sittings.sumOf { it.minutes } else (day.hours * 60).toInt()
    val doneSits = sittings.count { it.n in doneSittings }
    val headline = when {
        day.subject.isNotBlank() && day.module.isNotBlank() -> "${day.subject} · ${day.module}"
        day.subject.isNotBlank() -> day.subject
        sittings.isNotEmpty() -> sittings.map { it.chapterName.ifBlank { it.subjectName } }.filter { it.isNotBlank() }.distinct().take(2).joinToString(" · ")
        else -> day.detailedTopics.lineSequence().firstOrNull().orEmpty().ifBlank { "Study Day ${day.day}" }
    }

    SmCard(onClick = { onOpenDay(null) }) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                Text("DAY ${day.day}", style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold), color = c.textPrimary)
                if (isToday && !isDone) Badge("TODAY", BadgeTone.Accent)
                if (isDone) Badge("DONE", BadgeTone.Success)
                if (day.examShare >= 1.0) Badge("${day.examShare.toInt()}% exam", BadgeTone.Warning)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (sittings.isNotEmpty()) {
                    Text(
                        "$doneSits/${sittings.size}",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (doneSits == sittings.size) c.success else c.textMuted,
                        modifier = Modifier.padding(end = 2.dp)
                    )
                }
                IconButton(onClick = onToggleDone, modifier = Modifier.size(32.dp)) {
                    Icon(
                        imageVector = if (isDone) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                        contentDescription = if (isDone) "Mark pending" else "Mark done",
                        tint = if (isDone) c.success else c.textMuted,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }

        Spacer(Modifier.height(4.dp))
        Text(
            text = headline,
            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
            color = c.textPrimary,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = if (sittings.isNotEmpty()) "${sittings.size} sessions · ${totalMin}m · Week ${day.week}"
            else "${day.hours}h · MCQ ${day.mcqTarget} · Written ${day.writtenTarget} · PYQ ${day.pyqTarget}",
            style = MaterialTheme.typography.labelSmall,
            color = c.textSecondary
        )

        if (sittings.isNotEmpty()) {
            val topicTags = remember(sittings) {
                sittings.map { it.chapterName.ifBlank { it.subjectName } }
                    .filter { it.isNotBlank() }
                    .distinct()
                    .take(3)
            }
            if (topicTags.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    topicTags.forEach { tag ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(Radius.xs))
                                .background(c.surfaceVariant.copy(alpha = 0.6f))
                                .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.xs))
                                .padding(horizontal = 7.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = tag,
                                style = MaterialTheme.typography.labelSmall,
                                color = c.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth().height(9.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                sittings.forEach { sit ->
                    val isSitDone = sit.n in doneSittings
                    val accent = sittingAccentColor(sit)
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clip(RoundedCornerShape(4.dp))
                            .background(if (isSitDone) c.success else accent.copy(alpha = 0.45f))
                            .clickable { onOpenDay(sit.n) }
                    )
                }
            }

            Spacer(Modifier.height(8.dp))
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "$doneSits of ${sittings.size} sessions done",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (doneSits == sittings.size) c.success else c.textMuted
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.clickable { onOpenDay(null) }
                ) {
                    Text(
                        "Open Studio",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = c.primary
                    )
                    Icon(
                        Icons.AutoMirrored.Outlined.KeyboardArrowRight,
                        contentDescription = null,
                        tint = c.primary,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
        }
    }
}

// =========================================================================
// 2. CHOOSE YOUR PLAN CATALOG & PREVIEW MODAL
// =========================================================================

@Composable
private fun PlanCatalogView(
    plans: List<StudyPlan>,
    memberships: Map<String, StudyPlanMemberRow>,
    hasActivePlan: Boolean,
    onBack: () -> Unit,
    onPreviewPlan: (StudyPlan) -> Unit,
    onStartPlan: (StudyPlan) -> Unit,
    onOpenJoinCode: () -> Unit
) {
    val c = AppTheme.colors
    var search by remember { mutableStateOf("") }
    var laneFilter by remember { mutableStateOf("All") }

    val lanes = listOf("All", "Universal", "Bank", "BPSC", "BUET-set", "Govt", "NTRCA", "Custom")

    val featuredPlan = remember(plans) {
        plans.firstOrNull { it.metadata.common || it.metadata.planKey == "all" }
    }

    val filtered = remember(plans, search, laneFilter) {
        val term = search.trim().lowercase()
        plans.filter { p ->
            val lane = p.metadata.lane
            val laneOk = when (laneFilter) {
                "All" -> true
                "Universal" -> p.metadata.common || p.metadata.planKey == "all"
                "Custom" -> !p.isOfficial
                else -> lane.equals(laneFilter, ignoreCase = true) || p.title.contains(laneFilter, ignoreCase = true)
            }
            val searchOk = term.isEmpty() ||
                p.title.lowercase().contains(term) ||
                p.description.lowercase().contains(term) ||
                p.metadata.titleBn.lowercase().contains(term) ||
                lane.lowercase().contains(term)
            laneOk && searchOk
        }
    }

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        ScreenHeader(
            title = "Exam Roadmaps",
            subtitle = "${plans.size} structured StudyMate tracks",
            leading = {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = c.textPrimary)
                }
            },
            actions = {
                FilterPill("Join code", selected = false, onClick = onOpenJoinCode, modifier = Modifier.padding(end = Spacing.xs))
            }
        )

        Column(Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.xxs), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SearchField(
                value = search,
                onValueChange = { search = it },
                placeholder = "Search Bank, BPSC, BUET-set, Govt..."
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                items(lanes) { lane ->
                    FilterPill(lane, selected = laneFilter == lane, onClick = { laneFilter = lane })
                }
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(Spacing.gutter),
            verticalArrangement = Arrangement.spacedBy(Spacing.sm)
        ) {
            if (featuredPlan != null && (laneFilter == "All" || laneFilter == "Universal") && search.isBlank()) {
                item(key = "featured-${featuredPlan.id}") {
                    SmCard {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Badge("UNIVERSAL MASTER TRACK", BadgeTone.Accent)
                            if (memberships[featuredPlan.id]?.isActive == true) Badge("Your Active Track", BadgeTone.Success)
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(featuredPlan.title, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = c.textPrimary)
                        if (featuredPlan.description.isNotBlank()) {
                            Spacer(Modifier.height(2.dp))
                            Text(featuredPlan.description, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        if (featuredPlan.metadata.sectionMix.isNotEmpty()) {
                            Spacer(Modifier.height(8.dp))
                            SectionMixBar(featuredPlan.metadata.sectionMix)
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            SecondaryButton("Preview", onClick = { onPreviewPlan(featuredPlan) })
                            PrimaryButton(
                                text = if (memberships[featuredPlan.id]?.isActive == true) "Open Track" else "Start Track",
                                onClick = { onStartPlan(featuredPlan) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            if (filtered.isEmpty()) {
                item {
                    EmptyState(
                        icon = Icons.Outlined.AutoAwesome,
                        title = "No matching study plans",
                        body = "Try another keyword or clear your track filter."
                    )
                }
            } else {
                items(filtered, key = { it.id }) { p ->
                    val isAct = memberships[p.id]?.isActive == true
                    val isFollowed = memberships.containsKey(p.id)
                    SmCard(onClick = { onPreviewPlan(p) }) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                                Badge(
                                    text = p.metadata.lane.ifBlank { if (p.isOfficial) "Official" else "Custom" },
                                    tone = if (p.isOfficial) BadgeTone.Accent else BadgeTone.Neutral
                                )
                                if (isAct) Badge("Active", BadgeTone.Success)
                                else if (isFollowed) Badge("Joined", BadgeTone.Neutral)
                            }
                            if (p.shareCode.isNotBlank()) {
                                Text(p.shareCode, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(p.title, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = c.textPrimary)
                        if (p.metadata.titleBn.isNotBlank()) {
                            Text(p.metadata.titleBn, style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                        }
                        if (p.description.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(p.description, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        val metaLine = buildList {
                            if (p.metadata.totalDays > 0) add("${p.metadata.totalDays} days")
                            if (p.metadata.hoursPerDay > 0) add("${p.metadata.hoursPerDay}h/day")
                            if (p.metadata.sittingsPerDay > 0) add("${p.metadata.sittingsPerDay} sessions/day")
                        }.joinToString(" · ")
                        if (metaLine.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(metaLine, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                        }
                        if (p.metadata.sectionMix.isNotEmpty()) {
                            Spacer(Modifier.height(8.dp))
                            SectionMixBar(p.metadata.sectionMix)
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            SecondaryButton("Preview", onClick = { onPreviewPlan(p) })
                            PrimaryButton(
                                text = if (isAct) "Open Track" else "Start Track",
                                onClick = { onStartPlan(p) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            if (hasActivePlan) {
                item {
                    SecondaryButton("Back to Active Track", onClick = onBack, modifier = Modifier.fillMaxWidth())
                }
            }
            item { Spacer(Modifier.height(16.dp)) }
        }
    }
}

@Composable
private fun PlanPreviewDialog(
    plan: StudyPlan,
    isActive: Boolean,
    prepRepository: PrepRepository,
    onDismiss: () -> Unit,
    onStartPlan: () -> Unit
) {
    val c = AppTheme.colors
    var previewDays by remember(plan.id) { mutableStateOf<List<StudyPlanDay>>(emptyList()) }
    var loadingDays by remember(plan.id) { mutableStateOf(true) }

    LaunchedEffect(plan.id) {
        loadingDays = true
        val (dList, _) = prepRepository.getStudyPlanDays(plan.id)
        previewDays = dList.take(7)
        loadingDays = false
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = RoundedCornerShape(Radius.sheet),
            color = c.surfaceElevated,
            border = BorderStroke(1.dp, c.cardBorder),
            modifier = Modifier
                .fillMaxWidth()
                .padding(Spacing.gutter)
                .heightIn(max = 680.dp)
        ) {
            Column(Modifier.fillMaxWidth().padding(Spacing.md)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(Modifier.weight(1f)) {
                        Badge(plan.metadata.lane.ifBlank { "Study Plan" }, BadgeTone.Accent)
                        Spacer(Modifier.height(4.dp))
                        Text(plan.title, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = c.textPrimary)
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Outlined.Close, "Close", tint = c.textSecondary)
                    }
                }

                Column(
                    modifier = Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (plan.description.isNotBlank()) {
                        Text(plan.description, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MetricMiniBox("Total Days", "${plan.metadata.totalDays.takeIf { it > 0 } ?: "—"}", Modifier.weight(1f))
                        MetricMiniBox("Daily Pace", "${plan.metadata.hoursPerDay}h", Modifier.weight(1f))
                        MetricMiniBox("Sessions", "${plan.metadata.sittingsPerDay}", Modifier.weight(1f))
                    }

                    if (plan.metadata.sectionMix.isNotEmpty()) {
                        Text("Syllabus Distribution", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                        SectionMixBar(plan.metadata.sectionMix)
                    }

                    if (plan.metadata.phases.isNotEmpty()) {
                        Text("Roadmap Phases", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                        plan.metadata.phases.forEach { ph ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Phase ${ph.phase}: ${ph.titleEn}", style = MaterialTheme.typography.bodySmall, color = c.textPrimary, modifier = Modifier.weight(1f))
                                Text("${ph.days}d", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                            }
                        }
                    }

                    Text("Sample Week 1 Schedule", style = MaterialTheme.typography.labelLarge, color = c.primary)
                    if (loadingDays) {
                        CircularProgressIndicator(color = c.primary, modifier = Modifier.size(24.dp))
                    } else if (previewDays.isEmpty()) {
                        Text("Detailed daily schedule ready on start.", style = MaterialTheme.typography.bodySmall, color = c.textMuted)
                    } else {
                        previewDays.forEach { d ->
                            SmCard(padding = 10.dp) {
                                Text("Day ${d.day} · ${d.subject.ifBlank { d.module }.ifBlank { "Phase ${d.phase}" }}", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                                if (d.sittings.isNotEmpty()) {
                                    Text(
                                        d.sittings.take(4).joinToString(" · ") { it.titleEn },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = c.textSecondary,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                } else if (d.detailedTopics.isNotBlank()) {
                                    Text(d.detailedTopics, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                }

                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SecondaryButton("Close", onClick = onDismiss)
                    PrimaryButton(
                        text = if (isActive) "Open Track" else "Activate This Track",
                        onClick = onStartPlan,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

// =========================================================================
// 3. DAILY SITTING WORKSPACE + INLINE LESSON READER
// =========================================================================

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DayWorkspaceView(
    plan: StudyPlan,
    day: StudyPlanDay,
    allDays: List<StudyPlanDay>,
    isDayDone: Boolean,
    doneSittings: Set<Int>,
    initialSittingN: Int,
    prepRepository: PrepRepository,
    onBack: () -> Unit,
    onNavigateDay: (Int) -> Unit,
    onToggleDayDone: (Boolean) -> Unit,
    onToggleSittingDone: (Int, Boolean) -> Unit,
    onLaunchQuiz: (QuizLaunchPayload) -> Unit
) {
    val c = AppTheme.colors
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    var expandedSittingN by remember(day.id, initialSittingN) {
        val valid = day.sittings.firstOrNull { it.n == initialSittingN }?.n
            ?: day.sittings.firstOrNull { it.n !in doneSittings }?.n
            ?: day.sittings.firstOrNull()?.n
            ?: 1
        mutableIntStateOf(valid)
    }
    var sittingContentCache by remember(day.id) { mutableStateOf<Map<Int, SittingContentState>>(emptyMap()) }
    var readerLesson by remember { mutableStateOf<PrepLesson?>(null) }
    var readerLoading by remember { mutableStateOf(false) }

    val prevDay = remember(allDays, day.day) { allDays.lastOrNull { it.day < day.day }?.day }
    val nextDay = remember(allDays, day.day) { allDays.firstOrNull { it.day > day.day }?.day }

    // Fetch content for expanded sitting when needed
    LaunchedEffect(day.id, expandedSittingN) {
        val sit = day.sittings.firstOrNull { it.n == expandedSittingN } ?: return@LaunchedEffect
        if (sittingContentCache.containsKey(sit.n) && sittingContentCache[sit.n]?.loading == false) return@LaunchedEffect
        sittingContentCache = sittingContentCache + (sit.n to SittingContentState(loading = true))

        val lessonMetas = if (sit.lessonParts.isNotEmpty() || sit.mode == "lesson") {
            prepRepository.getLessonsByIdsOrChapter(
                lessonIds = sit.lessonParts.map { it.lessonId }.filter { it.isNotBlank() },
                chapterName = sit.chapterName
            )
        } else emptyList()

        val mcqs = when {
            sit.mode == "review" -> {
                val (rev, _) = prepRepository.getReviewMcqs("mistakes")
                rev.take(sit.reviewCount.coerceIn(5, 25))
            }
            sit.mcqCount > 0 || sit.mode == "mcq" -> {
                prepRepository.getMcqsSlice(
                    chapter = sit.chapterName,
                    subject = sit.subjectName,
                    offset = sit.mcqOffset,
                    limit = sit.mcqCount.coerceIn(5, 25)
                )
            }
            else -> emptyList()
        }

        val mcqAttempts = if (mcqs.isNotEmpty()) prepRepository.getMcqAttempts(mcqs.map { it.id }) else emptyMap()

        val written = if (sit.writtenCount > 0 || sit.mode == "written") {
            prepRepository.getWrittenSlice(
                chapter = sit.chapterName,
                subject = sit.subjectName,
                offset = sit.writtenOffset,
                limit = sit.writtenCount.coerceIn(1, 6)
            )
        } else emptyList()

        val writtenProgress = if (written.isNotEmpty()) prepRepository.getWrittenProgress(written.map { it.id }) else emptyMap()

        sittingContentCache = sittingContentCache + (sit.n to SittingContentState(
            loading = false,
            lessonMetas = lessonMetas,
            mcqs = mcqs,
            mcqAttempts = mcqAttempts,
            written = written,
            writtenProgress = writtenProgress
        ))
    }

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        ScreenHeader(
            title = "Day ${day.day} · Phase ${day.phase.ifBlank { "1" }}",
            subtitle = plan.title,
            leading = {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back to Hub", tint = c.textPrimary)
                }
            },
            actions = {
                IconButton(onClick = { prevDay?.let(onNavigateDay) }, enabled = prevDay != null) {
                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowLeft, "Previous Day", tint = if (prevDay != null) c.textPrimary else c.textMuted)
                }
                IconButton(onClick = { nextDay?.let(onNavigateDay) }, enabled = nextDay != null) {
                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, "Next Day", tint = if (nextDay != null) c.textPrimary else c.textMuted)
                }
                IconButton(onClick = { onToggleDayDone(!isDayDone) }) {
                    Icon(
                        imageVector = if (isDayDone) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                        contentDescription = "Mark Day Done",
                        tint = if (isDayDone) c.success else c.textMuted
                    )
                }
            }
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(Spacing.gutter),
            verticalArrangement = Arrangement.spacedBy(Spacing.sm)
        ) {
            // FOCUS STUDIO DAY HEADER + HORIZONTAL SESSION SWITCHER
            item {
                SmCard {
                    val topics = day.sittings.mapNotNull { it.topicStats }.distinctBy { it.subjectName }
                    val totalMin = if (day.sittings.isNotEmpty()) day.sittings.sumOf { it.minutes } else (day.hours * 60).toInt()
                    val doneCountInDay = day.sittings.count { it.n in doneSittings }

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            day.subject.ifBlank { day.module }.ifBlank { "Focus Studio" },
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = c.textPrimary,
                            modifier = Modifier.weight(1f)
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            if (day.sittings.isNotEmpty()) {
                                Badge(
                                    "$doneCountInDay/${day.sittings.size} done",
                                    if (doneCountInDay == day.sittings.size) BadgeTone.Success else BadgeTone.Accent
                                )
                            }
                            Badge("${totalMin}m", BadgeTone.Neutral)
                        }
                    }

                    if (day.detailedTopics.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            day.detailedTopics,
                            style = MaterialTheme.typography.bodySmall,
                            color = c.textSecondary,
                            maxLines = 3,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    if (topics.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            val sumMcq = topics.sumOf { it.mcqCount }
                            val sumWrt = topics.sumOf { it.writtenCount }
                            val sumExam = topics.sumOf { it.examMcqCount }
                            if (sumMcq > 0) Badge("$sumMcq MCQs in bank", BadgeTone.Accent)
                            if (sumWrt > 0) Badge("$sumWrt Written Qs", BadgeTone.Neutral)
                            if (sumExam > 0) Badge("$sumExam Past Exam Qs", BadgeTone.Success)
                        }
                    }

                    if (day.sittings.isNotEmpty()) {
                        Spacer(Modifier.height(10.dp))
                        ProgressTrack(
                            progress = doneCountInDay.toFloat() / day.sittings.size.coerceAtLeast(1)
                        )
                        Spacer(Modifier.height(10.dp))
                        // Horizontal scrollable session tab strip (replaces stacked 8-accordion wall)
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(day.sittings, key = { "tab-${day.id}-${it.n}" }) { s ->
                                val sDone = s.n in doneSittings
                                val sSelected = expandedSittingN == s.n
                                val tabBg = when {
                                    sSelected -> c.primary
                                    sDone -> c.successContainer.copy(alpha = 0.8f)
                                    else -> c.surfaceVariant.copy(alpha = 0.6f)
                                }
                                val tabBorder = when {
                                    sSelected -> c.primary
                                    sDone -> c.success
                                    else -> c.cardBorder
                                }
                                val tabFg = when {
                                    sSelected -> c.onPrimary
                                    sDone -> c.success
                                    else -> c.textPrimary
                                }
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(tabBg)
                                        .border(1.dp, tabBorder, CircleShape)
                                        .clickable { expandedSittingN = s.n }
                                        .padding(horizontal = 12.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    if (sDone && !sSelected) {
                                        Icon(Icons.Outlined.CheckCircle, null, tint = c.success, modifier = Modifier.size(14.dp))
                                    }
                                    Text(
                                        "${s.n} · ${compactModeLabel(s)}",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = tabFg
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (day.sittings.isNotEmpty()) {
                val activeSit = day.sittings.firstOrNull { it.n == expandedSittingN } ?: day.sittings.first()
                val activeIdx = day.sittings.indexOfFirst { it.n == activeSit.n }.coerceAtLeast(0)
                val prevSit = day.sittings.getOrNull(activeIdx - 1)
                val nextSit = day.sittings.getOrNull(activeIdx + 1)

                item(key = "active-studio-${day.id}-${activeSit.n}") {
                    val sit = activeSit
                    val isSitDone = sit.n in doneSittings
                    val content = sittingContentCache[sit.n]
                    val accentColor = sittingAccentColor(sit)

                    ActiveSittingStudioCard(
                        sitting = sit,
                        totalSittings = day.sittings.size,
                        hasPrevious = prevSit != null,
                        nextSittingN = nextSit?.n,
                        isDone = isSitDone,
                        accentColor = accentColor,
                        content = content,
                        onToggleDone = { onToggleSittingDone(sit.n, !isSitDone) },
                        onPrevious = { prevSit?.let { expandedSittingN = it.n } },
                        onCompleteAndNext = {
                            if (!isSitDone) onToggleSittingDone(sit.n, true)
                            if (nextSit != null) {
                                expandedSittingN = nextSit.n
                            } else {
                                Toast.makeText(context, "Day ${day.day} sessions finished!", Toast.LENGTH_SHORT).show()
                            }
                        },
                        onOpenLesson = { lessonId ->
                            readerLoading = true
                            scope.launch {
                                val loaded = prepRepository.getLesson(lessonId)
                                readerLoading = false
                                if (loaded != null) readerLesson = loaded
                                else Toast.makeText(context, "Could not open lesson", Toast.LENGTH_SHORT).show()
                            }
                        },
                        onAnswerMcq = { mcq, picked ->
                            scope.launch {
                                val curMap = content?.mcqAttempts.orEmpty()
                                val prev = curMap[mcq.id]
                                val truth = mcq.correctOption.orEmpty().trim().uppercase()
                                val saved = prepRepository.recordMcqAttempt(mcq.id, picked, if (truth.isNotEmpty()) picked == truth else null, prev)
                                if (saved != null && content != null) {
                                    sittingContentCache = sittingContentCache + (sit.n to content.copy(mcqAttempts = curMap + (mcq.id to saved)))
                                }
                            }
                        },
                        onBookmarkMcq = { mcq ->
                            scope.launch {
                                val curMap = content?.mcqAttempts.orEmpty()
                                val prev = curMap[mcq.id]
                                val saved = prepRepository.toggleMcqBookmark(mcq.id, !(prev?.isBookmarked ?: false), prev)
                                if (saved != null && content != null) {
                                    sittingContentCache = sittingContentCache + (sit.n to content.copy(mcqAttempts = curMap + (mcq.id to saved)))
                                }
                            }
                        },
                        onToggleWrittenDone = { q, doneNext ->
                            scope.launch {
                                val curMap = content?.writtenProgress.orEmpty()
                                val prev = curMap[q.id]
                                val ok = prepRepository.saveWrittenProgress(q.id, doneNext, prev?.isBookmarked == true, prev?.userNotes.orEmpty())
                                if (ok && content != null) {
                                    val updated = PrepWrittenProgress(
                                        questionId = q.id,
                                        isDone = doneNext,
                                        isBookmarked = prev?.isBookmarked == true,
                                        userNotes = prev?.userNotes.orEmpty()
                                    )
                                    sittingContentCache = sittingContentCache + (sit.n to content.copy(writtenProgress = curMap + (q.id to updated)))
                                }
                            }
                        },
                        onLaunchMock = {
                            scope.launch {
                                val qCount = sit.mock?.questions?.takeIf { it > 0 } ?: 50
                                val dur = sit.mock?.minutes?.takeIf { it > 0 } ?: sit.minutes.coerceAtLeast(15)
                                Toast.makeText(context, "Building weighted mock ($qCount Qs)...", Toast.LENGTH_SHORT).show()
                                val mockQs = prepRepository.generateWeightedMock(plan.metadata.sectionMix, qCount)
                                if (mockQs.isEmpty()) {
                                    Toast.makeText(context, "Could not generate mock right now", Toast.LENGTH_SHORT).show()
                                } else {
                                    onLaunchQuiz(
                                        QuizLaunchPayload(
                                            title = "${plan.title} · Day ${day.day} Mock",
                                            sourceKind = "study_plan_mock",
                                            paperKey = "plan-${plan.id}-day-${day.day}",
                                            durationMinutes = dur,
                                            negativeMark = 0.25,
                                            questions = mockQs.map { m ->
                                                QuizQuestionItem(m.id, m.question, m.options, m.correctOption, m.explanation, m.subject)
                                            }
                                        )
                                    )
                                }
                            }
                        }
                    )
                }
            } else {
                // FALLBACK FOR LEGACY CUSTOM / AD (ICT) PLANS WITHOUT JSON SITTINGS
                item {
                    SmCard {
                        Text("Practice Plan & Targets", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                        Spacer(Modifier.height(6.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            MetricMiniBox("MCQs", "${day.mcqTarget}", Modifier.weight(1f))
                            MetricMiniBox("Written", "${day.writtenTarget}", Modifier.weight(1f))
                            MetricMiniBox("PYQs", "${day.pyqTarget}", Modifier.weight(1f))
                        }
                        if (day.practiceChecklist.isNotBlank()) {
                            Spacer(Modifier.height(10.dp))
                            Text("Checklist", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                            Text(day.practiceChecklist, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                        if (day.dailyDeliverable.isNotBlank()) {
                            Spacer(Modifier.height(10.dp))
                            Text("Deliverable", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                            Text(day.dailyDeliverable, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                        Spacer(Modifier.height(12.dp))
                        PrimaryButton(
                            text = "Launch ${day.subject.ifBlank { "Day ${day.day}" }} Quiz",
                            icon = Icons.Outlined.PlayArrow,
                            onClick = {
                                scope.launch {
                                    val qs = prepRepository.generateCustomQuiz(subject = day.subject.takeIf { it.isNotBlank() }, onlyVerified = true, limit = 20)
                                    if (qs.isEmpty()) {
                                        Toast.makeText(context, "No matching MCQs found", Toast.LENGTH_SHORT).show()
                                    } else {
                                        onLaunchQuiz(
                                            QuizLaunchPayload(
                                                title = "Day ${day.day} · ${day.subject.ifBlank { plan.title }}",
                                                sourceKind = "custom_quiz",
                                                paperKey = "plan-${plan.id}-day-${day.day}",
                                                durationMinutes = 15,
                                                negativeMark = 0.25,
                                                questions = qs.map { m -> QuizQuestionItem(m.id, m.question, m.options, m.correctOption, m.explanation, m.subject) }
                                            )
                                        )
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
            item { Spacer(Modifier.height(20.dp)) }
        }
    }

    if (readerLoading) {
        Dialog(onDismissRequest = {}) {
            Box(Modifier.size(80.dp).clip(RoundedCornerShape(Radius.card)).background(c.surfaceElevated), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = c.primary)
            }
        }
    }

    readerLesson?.let { lesson ->
        InlineLessonReaderDialog(
            lesson = lesson,
            onDismiss = { readerLesson = null },
            onMarkCompleted = {
                scope.launch {
                    prepRepository.setLessonCompleted(lesson.id, true)
                    Toast.makeText(context, "Lesson marked as read", Toast.LENGTH_SHORT).show()
                }
            }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ActiveSittingStudioCard(
    sitting: PlanSitting,
    totalSittings: Int,
    hasPrevious: Boolean,
    nextSittingN: Int?,
    isDone: Boolean,
    accentColor: Color,
    content: SittingContentState?,
    onToggleDone: () -> Unit,
    onPrevious: () -> Unit,
    onCompleteAndNext: () -> Unit,
    onOpenLesson: (String) -> Unit,
    onAnswerMcq: (PrepMcq, String) -> Unit,
    onBookmarkMcq: (PrepMcq) -> Unit,
    onToggleWrittenDone: (PrepWrittenQuestion, Boolean) -> Unit,
    onLaunchMock: () -> Unit
) {
    val c = AppTheme.colors
    val shape = RoundedCornerShape(Radius.card)
    val mcqs = content?.mcqs.orEmpty()
    val answeredCount = mcqs.count { content?.mcqAttempts?.containsKey(it.id) == true }
    val correctCount = mcqs.count { mcq ->
        val sel = content?.mcqAttempts?.get(mcq.id)?.selectedOption.orEmpty().trim().uppercase()
        val truth = mcq.correctOption.orEmpty().trim().uppercase()
        sel.isNotEmpty() && truth.isNotEmpty() && sel == truth
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .clip(shape)
            .background(c.cardBackground)
            .border(1.dp, accentColor.copy(alpha = 0.55f), shape)
    ) {
        Box(
            Modifier
                .width(4.dp)
                .fillMaxHeight()
                .background(accentColor)
        )
        Column(Modifier.weight(1f).padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f)) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            "Session ${sitting.n} of $totalSittings",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                            color = accentColor
                        )
                        Badge(compactModeLabel(sitting), BadgeTone.Neutral)
                        if (sitting.minutes > 0) {
                            Text("${sitting.minutes}m", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                        }
                        if (answeredCount > 0 && mcqs.isNotEmpty()) {
                            val accPct = (correctCount * 100) / answeredCount.coerceAtLeast(1)
                            Badge(
                                "$answeredCount/${mcqs.size} · $accPct% acc",
                                if (accPct >= 70) BadgeTone.Success else BadgeTone.Warning
                            )
                        }
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        sitting.titleEn.ifBlank { sitting.chapterName }.ifBlank { "Study Session ${sitting.n}" },
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = c.textPrimary
                    )
                    if (sitting.chapterName.isNotBlank() || sitting.subjectName.isNotBlank()) {
                        Text(
                            listOf(sitting.subjectName, sitting.chapterName).filter { it.isNotBlank() }.joinToString(" · "),
                            style = MaterialTheme.typography.labelSmall,
                            color = c.textSecondary,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                IconButton(onClick = onToggleDone, modifier = Modifier.size(34.dp)) {
                    Icon(
                        imageVector = if (isDone) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                        contentDescription = if (isDone) "Completed" else "Mark done",
                        tint = if (isDone) c.success else c.textMuted,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }

            Spacer(Modifier.height(10.dp))
            Hairline()
            Spacer(Modifier.height(12.dp))

            if (content == null || content.loading) {
                Box(Modifier.fillMaxWidth().padding(vertical = 24.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = c.primary, modifier = Modifier.size(28.dp))
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    // 1. LESSON PARTS OR MATCHED LESSONS
                    if (sitting.lessonParts.isNotEmpty() || content.lessonMetas.isNotEmpty()) {
                        Text("Lesson Readings", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                        if (sitting.lessonParts.isNotEmpty()) {
                            sitting.lessonParts.forEach { part ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(Radius.control))
                                        .background(c.surfaceVariant.copy(alpha = 0.5f))
                                        .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control))
                                        .clickable { if (part.lessonId.isNotBlank()) onOpenLesson(part.lessonId) }
                                        .padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(Icons.Outlined.MenuBook, null, tint = c.primary, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(part.titleEn.ifBlank { "Concept Lesson" }, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium), color = c.textPrimary)
                                        Text("Part ${part.part.coerceAtLeast(1)}/${part.parts.coerceAtLeast(1)} · ${part.minutes} min", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                    }
                                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = c.textMuted)
                                }
                            }
                        } else {
                            content.lessonMetas.forEach { meta ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(Radius.control))
                                        .background(c.surfaceVariant.copy(alpha = 0.5f))
                                        .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control))
                                        .clickable { onOpenLesson(meta.id) }
                                        .padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(Icons.Outlined.MenuBook, null, tint = c.primary, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(meta.titleEn, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium), color = c.textPrimary)
                                        Text("${meta.minutes} min · ${meta.questionCount} linked Qs", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                    }
                                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = c.textMuted)
                                }
                            }
                        }
                    }

                    // 2. WEIGHTED TIMED MOCK LAUNCHER
                    if (sitting.mode == "mock") {
                        val qCnt = sitting.mock?.questions?.takeIf { it > 0 } ?: 50
                        val mDur = sitting.mock?.minutes?.takeIf { it > 0 } ?: sitting.minutes.coerceAtLeast(15)
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(Radius.control))
                                .background(c.successContainer.copy(alpha = 0.35f))
                                .border(1.dp, c.success.copy(alpha = 0.5f), RoundedCornerShape(Radius.control))
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Icon(Icons.Outlined.Schedule, null, tint = c.success, modifier = Modifier.size(18.dp))
                                Text("Weighted Timed Mock", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                            }
                            Text(
                                "$qCnt MCQs sampled proportionally from this exam track's syllabus weightage · $mDur minutes timer · -0.25 negative marking.",
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textSecondary
                            )
                            PrimaryButton("Launch Timed Mock ($qCnt Qs)", icon = Icons.Outlined.PlayArrow, onClick = onLaunchMock, modifier = Modifier.fillMaxWidth())
                        }
                    }

                    // 3. INLINE MCQS / MISTAKE REVIEW
                    if (content.mcqs.isNotEmpty()) {
                        Text(
                            if (sitting.mode == "review") "Mistake Review (${content.mcqs.size})" else "Inline Practice MCQs (${content.mcqs.size})",
                            style = MaterialTheme.typography.labelLarge,
                            color = c.textPrimary
                        )
                        content.mcqs.forEachIndexed { idx, mcq ->
                            InlineMcqCard(
                                index = idx + 1,
                                mcq = mcq,
                                attempt = content.mcqAttempts[mcq.id],
                                onAnswer = { picked -> onAnswerMcq(mcq, picked) },
                                onBookmark = { onBookmarkMcq(mcq) }
                            )
                        }
                    } else if (sitting.mode == "review") {
                        Text("Zero recorded mistakes! Great work — complete this session below.", style = MaterialTheme.typography.bodySmall, color = c.success)
                    } else if (sitting.mode == "mcq") {
                        Text("No MCQs matched this chapter filter yet.", style = MaterialTheme.typography.bodySmall, color = c.textMuted)
                    }

                    // 4. INLINE WRITTEN PROMPTS
                    if (content.written.isNotEmpty()) {
                        Text("Written Prompts & Model Guides (${content.written.size})", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                        content.written.forEach { wq ->
                            InlineWrittenCard(
                                item = wq,
                                progress = content.writtenProgress[wq.id],
                                onToggleDone = { nextDone -> onToggleWrittenDone(wq, nextDone) }
                            )
                        }
                    }

                    Hairline()
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (hasPrevious) {
                            SecondaryButton(
                                text = "Previous",
                                onClick = onPrevious
                            )
                        }
                        PrimaryButton(
                            text = if (nextSittingN != null) "Complete & Session $nextSittingN"
                            else if (isDone) "Session Completed ✓"
                            else "Complete Day Session ✓",
                            onClick = onCompleteAndNext,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun InlineMcqCard(
    index: Int,
    mcq: PrepMcq,
    attempt: PrepMcqAttempt?,
    onAnswer: (String) -> Unit,
    onBookmark: () -> Unit
) {
    val c = AppTheme.colors
    val selected = attempt?.selectedOption.orEmpty().trim().uppercase()
    val truth = mcq.correctOption.orEmpty().trim().uppercase()
    val bookmarked = attempt?.isBookmarked == true

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(Radius.control))
            .background(c.surface)
            .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control))
            .padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(
                "$index. ${mcq.question}",
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                color = c.textPrimary,
                modifier = Modifier.weight(1f)
            )
            IconButton(onClick = onBookmark, modifier = Modifier.size(28.dp)) {
                Icon(
                    imageVector = if (bookmarked) Icons.Outlined.Bookmark else Icons.Outlined.BookmarkBorder,
                    contentDescription = "Bookmark",
                    tint = if (bookmarked) c.warning else c.textMuted,
                    modifier = Modifier.size(18.dp)
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            mcq.options.forEach { (key, label) ->
                val kUp = key.uppercase()
                val isPicked = selected == kUp
                val isRight = truth.isNotEmpty() && kUp == truth
                val bg = when {
                    selected.isEmpty() -> c.surfaceVariant.copy(alpha = 0.45f)
                    isRight -> c.successContainer
                    truth.isNotEmpty() && isPicked -> c.errorContainer
                    isPicked -> c.primaryContainer
                    else -> c.surfaceVariant.copy(alpha = 0.35f)
                }
                val brd = when {
                    selected.isEmpty() -> c.cardBorder
                    isRight -> c.success
                    truth.isNotEmpty() && isPicked -> c.error
                    isPicked -> c.primary
                    else -> c.cardBorder
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(Radius.xs))
                        .background(bg)
                        .border(1.dp, brd, RoundedCornerShape(Radius.xs))
                        .clickable { onAnswer(kUp) }
                        .padding(horizontal = 10.dp, vertical = 8.dp)
                ) {
                    Text("$kUp. ", fontWeight = FontWeight.Bold, color = c.textPrimary, style = MaterialTheme.typography.bodySmall)
                    Text(label, style = MaterialTheme.typography.bodySmall, color = c.textPrimary, modifier = Modifier.weight(1f))
                }
            }
        }

        if (selected.isNotEmpty() && (truth.isNotEmpty() || mcq.explanation.isNotBlank())) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(Radius.xs))
                    .background(c.surfaceVariant.copy(alpha = 0.4f))
                    .padding(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (truth.isNotEmpty()) {
                    Text("Answer: $truth", style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold), color = c.success)
                }
                if (mcq.explanation.isNotBlank()) {
                    PrepMarkdownView(mcq.explanation)
                }
            }
        }
    }
}

@Composable
private fun InlineWrittenCard(
    item: PrepWrittenQuestion,
    progress: PrepWrittenProgress?,
    onToggleDone: (Boolean) -> Unit
) {
    val c = AppTheme.colors
    var expanded by remember(item.id) { mutableStateOf(false) }
    val done = progress?.isDone == true

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(Radius.control))
            .background(c.surface)
            .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control))
            .padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Badge(item.subject.ifBlank { "Written" }, BadgeTone.Neutral)
            IconButton(onClick = { onToggleDone(!done) }, modifier = Modifier.size(28.dp)) {
                Icon(
                    Icons.Outlined.CheckCircle,
                    "Mark studied",
                    tint = if (done) c.success else c.textMuted,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
        PrepMarkdownView(item.question)
        val guide = item.modelAnswer.ifBlank { item.body }
        if (guide.isNotBlank()) {
            SecondaryButton(
                text = if (expanded) "Hide Model Guide" else "Reveal Model Guide",
                icon = Icons.Outlined.EditNote,
                onClick = { expanded = !expanded }
            )
            if (expanded) {
                PrepMarkdownView(guide)
            }
        }
    }
}

@Composable
private fun InlineLessonReaderDialog(
    lesson: PrepLesson,
    onDismiss: () -> Unit,
    onMarkCompleted: () -> Unit
) {
    val c = AppTheme.colors
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            color = c.background,
            modifier = Modifier.fillMaxSize().statusBarsPadding()
        ) {
            Column(Modifier.fillMaxSize()) {
                ScreenHeader(
                    title = lesson.titleEn,
                    subtitle = "${lesson.minutes} min · Lesson Reader",
                    leading = {
                        IconButton(onClick = onDismiss) {
                            Icon(Icons.Outlined.Close, "Close Reader", tint = c.textPrimary)
                        }
                    },
                    actions = {
                        FilterPill("Mark Read", selected = true, onClick = {
                            onMarkCompleted()
                            onDismiss()
                        }, modifier = Modifier.padding(end = Spacing.xs))
                    }
                )
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = Spacing.gutter, vertical = Spacing.sm),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    val body = lesson.bodyEn.ifBlank { lesson.shortEn }.ifBlank { lesson.bulletsEn }
                    if (body.isNotBlank()) PrepMarkdownView(body)
                    if (lesson.bodyBn.isNotBlank()) {
                        Hairline()
                        Text("Bangla Summary", style = MaterialTheme.typography.labelLarge, color = c.primary)
                        PrepMarkdownView(lesson.bodyBn)
                    }
                    Spacer(Modifier.height(24.dp))
                }
            }
        }
    }
}

// =========================================================================
// SHARED HELPERS & VISUAL COMPONENTS
// =========================================================================

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SectionMixBar(mix: List<PlanSectionMix>) {
    val c = AppTheme.colors
    val totalPct = mix.sumOf { it.pct }.coerceAtLeast(1.0)
    val palette = listOf(
        c.primary,
        c.success,
        c.warning,
        Color(0xFF0EA5E9),
        Color(0xFFEC4899),
        Color(0xFF8B5CF6)
    )

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(RoundedCornerShape(4.dp))
                .background(c.divider)
        ) {
            mix.forEachIndexed { idx, item ->
                val frac = (item.pct / totalPct).toFloat().coerceAtLeast(0.02f)
                Box(
                    Modifier
                        .weight(frac)
                        .fillMaxHeight()
                        .background(palette[idx % palette.size])
                )
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            mix.forEachIndexed { idx, item ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(Modifier.size(7.dp).clip(CircleShape).background(palette[idx % palette.size]))
                    Text(
                        "${item.name} ${item.pct.toInt()}%",
                        style = MaterialTheme.typography.labelSmall,
                        color = c.textSecondary
                    )
                }
            }
        }
    }
}

@Composable
private fun MetricMiniBox(label: String, value: String, modifier: Modifier = Modifier) {
    val c = AppTheme.colors
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(Radius.control))
            .background(c.surfaceVariant.copy(alpha = 0.45f))
            .padding(vertical = 8.dp, horizontal = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(value, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = c.primary)
        Text(label, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
    }
}

@Composable
private fun sittingAccentColor(sitting: PlanSitting): Color {
    val c = AppTheme.colors
    return when {
        sitting.mode == "mock" || sitting.mode == "review" -> c.success
        sitting.track.equals("nontech", ignoreCase = true) -> c.warning
        sitting.track.equals("tech", ignoreCase = true) -> c.primary
        sitting.mode == "written" -> c.warning
        else -> c.primary
    }
}

private fun compactModeLabel(sitting: PlanSitting): String {
    return when (sitting.mode.lowercase()) {
        "lesson" -> "Lesson"
        "mcq" -> "MCQ"
        "written" -> "Written"
        "mock" -> "Mock"
        "review" -> "Review"
        else -> sitting.kind.replaceFirstChar { it.uppercase() }.ifBlank { "Study" }
    }
}

private fun daysUntilYmd(ymd: String?): Long? {
    val cleaned = ymd?.trim()?.takeIf { Regex("""^\d{4}-\d{2}-\d{2}$""").matches(it) } ?: return null
    return runCatching {
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { isLenient = false }
        val target = sdf.parse(cleaned) ?: return null
        val todayCal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val diffMs = target.time - todayCal.timeInMillis
        TimeUnit.MILLISECONDS.toDays(diffMs)
    }.getOrNull()
}
