package org.armorclub.studymate.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.AutoStories
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.Newspaper
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Quiz
import androidx.compose.material.icons.outlined.Speed
import androidx.compose.material.icons.outlined.Style
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.armorclub.studymate.data.model.StudyPlan
import org.armorclub.studymate.data.model.StudyPlanDay
import org.armorclub.studymate.data.repository.PrepRepository
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Spacing

@Composable
fun PrepHomeBanner(
    prepRepository: PrepRepository,
    onOpenLibrary: (String) -> Unit,
    onOpenPracticeTab: (String) -> Unit,
    onOpenViva: () -> Unit,
    onOpenStudyPlans: () -> Unit,
    onOpenResourcesSection: (String) -> Unit
) {
    val c = AppTheme.colors
    val summary by prepRepository.dashboardSummary.collectAsState()

    var activePlan by remember { mutableStateOf<StudyPlan?>(null) }
    var todayPlanDay by remember { mutableStateOf<StudyPlanDay?>(null) }
    var nextSittingN by remember { mutableIntStateOf(1) }
    var totalSittings by remember { mutableIntStateOf(0) }
    var doneDaysCount by remember { mutableIntStateOf(0) }
    var totalDaysCount by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) {
        prepRepository.refreshDashboardSummary()
        val (plans, memberships) = prepRepository.getStudyPlansWithMemberships()
        val chosen = plans.firstOrNull { memberships[it.id]?.isActive == true }
            ?: plans.firstOrNull { memberships.containsKey(it.id) }
        activePlan = chosen
        if (chosen != null) {
            val (days, done) = prepRepository.getStudyPlanDays(chosen.id)
            doneDaysCount = done.size
            totalDaysCount = days.size
            val next = days.firstOrNull { it.id !in done } ?: days.firstOrNull()
            todayPlanDay = next
            if (next != null) {
                val sitMap = prepRepository.getSittingProgressMap(listOf(next.id))
                val doneSits = sitMap[next.id].orEmpty()
                totalSittings = next.sittings.size
                nextSittingN = next.sittings.firstOrNull { it.n !in doneSits }?.n ?: 1
            }
        }
    }

    val s = summary
    val accuracy = if (s != null && s.mcqSolved > 0) "${(s.mcqCorrect * 100) / s.mcqSolved}%" else "—"

    Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        // 0. TODAY Active Study Plan Hero Card
        val plan = activePlan
        if (plan != null) {
            val day = todayPlanDay
            val nextSitTitle = day?.sittings?.firstOrNull { it.n == nextSittingN }?.titleEn
                ?: day?.subject?.ifBlank { day.module }
                ?: "Continue your daily schedule"
            val pct = if (totalDaysCount > 0) doneDaysCount.toFloat() / totalDaysCount.toFloat() else 0f
            SmCard(onClick = onOpenStudyPlans) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                        Badge("TODAY", BadgeTone.Accent)
                        if (day != null) {
                            val sitText = if (totalSittings > 0) "Day ${day.day} · Sitting $nextSittingN of $totalSittings" else "Day ${day.day}"
                            Text(sitText, style = MaterialTheme.typography.labelMedium, color = c.primary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    FilterPill("Continue", selected = true, onClick = onOpenStudyPlans)
                }
                Spacer(Modifier.height(6.dp))
                Text(plan.title, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(nextSitTitle, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (totalDaysCount > 0) {
                    Spacer(Modifier.height(8.dp))
                    ProgressTrack(pct)
                }
            }
        } else {
            SmCard(onClick = onOpenStudyPlans) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                    Icon(Icons.Outlined.PlayArrow, null, tint = c.primary, modifier = Modifier.size(24.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Pick Your Study Plan", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("21 daily roadmaps (Bank, BPSC, BUET-set, Govt, AD ICT)", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                    Icon(Icons.AutoMirrored.Outlined.ArrowForward, null, tint = c.primary, modifier = Modifier.size(18.dp))
                }
            }
        }

        // 1. Personal Accuracy & Progress Strip (matching ARBS 4-metric bar)
        SmCard {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Your Study Metrics", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                s?.openCircularsCount?.takeIf { it > 0 }?.let { open ->
                    Badge("$open Open Jobs", BadgeTone.Success)
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.xxs)) {
                StatChip("Accuracy", accuracy, Modifier.weight(1f))
                StatChip("Answered", "${s?.mcqSolved ?: 0}", Modifier.weight(1f))
                StatChip("Read", "${s?.lessonsRead ?: 0}/${s?.lessonsTotal ?: 451}", Modifier.weight(1f))
                StatChip("Viva", "${s?.vivaMastered ?: 0}/${s?.vivaTotal ?: 250}", Modifier.weight(1f))
            }
        }

        // 2. "Start studying" 2-column grid + Full-width Speed Drill CTA
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Start studying", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
            FilterPill("Syllabus", false, { onOpenLibrary("syllabus") })
        }

        Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                StartStudyingCard("MCQ", "20,398 Qs · By subject", Icons.Outlined.Quiz, Modifier.weight(1f)) { onOpenPracticeTab("bank") }
                StartStudyingCard("Study Contents", "397 EN/BN lessons", Icons.Outlined.AutoStories, Modifier.weight(1f)) { onOpenLibrary("learn") }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                StartStudyingCard("Written", "7,283 written guides", Icons.Outlined.EditNote, Modifier.weight(1f)) { onOpenPracticeTab("written") }
                StartStudyingCard("Mock Test", "Timed & negative mark", Icons.Outlined.Timer, Modifier.weight(1f)) { onOpenPracticeTab("models") }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                StartStudyingCard("Question Bank", "358 papers · Orgs", Icons.Outlined.Layers, Modifier.weight(1f)) { onOpenPracticeTab("past") }
                StartStudyingCard("Viva Prep", "250 cards & mock viva", Icons.Outlined.Style, Modifier.weight(1f)) { onOpenViva() }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                StartStudyingCard("AD Crash Course", "54 targeted lessons", Icons.Outlined.LocalFireDepartment, Modifier.weight(1f)) { onOpenLibrary("bb-ad-ict") }
                StartStudyingCard("Study Plans", "21 official roadmaps", Icons.Outlined.CalendarToday, Modifier.weight(1f)) { onOpenStudyPlans() }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                StartStudyingCard("Live Exams", "39 full mock papers", Icons.Outlined.Quiz, Modifier.weight(1f)) { onOpenPracticeTab("live") }
                StartStudyingCard("Daily Digests", "28 PDF briefings", Icons.Outlined.Newspaper, Modifier.weight(1f)) { onOpenResourcesSection("digests") }
            }
        }

        // Full-width Speed Drill highlight
        SmCard(onClick = { onOpenPracticeTab("speed") }) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                Icon(Icons.Outlined.Speed, null, tint = c.primary, modifier = Modifier.size(28.dp))
                Column(Modifier.weight(1f)) {
                    Text("Maths & Rapid Speed Drill", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    Text("20 questions in 20 min · 60s target per question", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                }
                Icon(Icons.AutoMirrored.Outlined.ArrowForward, null, tint = c.primary, modifier = Modifier.size(18.dp))
            }
        }

        // 3. Jobs & Circulars preview feed
        val openCircs = s?.openCirculars.orEmpty()
        if (openCircs.isNotEmpty()) {
            SmCard(onClick = { onOpenResourcesSection("circulars") }) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Outlined.WorkOutline, null, tint = c.success, modifier = Modifier.size(18.dp))
                        Text("Open Job Circulars (${s?.openCircularsCount ?: openCircs.size})", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    }
                    Text("See all", style = MaterialTheme.typography.labelMedium, color = c.primary)
                }
                Spacer(Modifier.height(6.dp))
                openCircs.take(3).forEach { job ->
                    Text(
                        "• ${job.orgName}: ${job.title}",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
private fun StatChip(label: String, value: String, modifier: Modifier = Modifier) {
    val c = AppTheme.colors
    Column(modifier.padding(vertical = 2.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = c.primary)
        Text(label, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
    }
}

@Composable
private fun StartStudyingCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    val c = AppTheme.colors
    SmCard(onClick = onClick, modifier = modifier, padding = 12.dp) {
        Icon(icon, null, tint = c.primary, modifier = Modifier.size(20.dp))
        Spacer(Modifier.height(6.dp))
        Text(title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(subtitle, style = MaterialTheme.typography.labelSmall, color = c.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}
