package org.armorclub.studymate.ui.screens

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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.armorclub.studymate.data.model.PrepExamPaperWritten
import org.armorclub.studymate.data.model.QuizQuestionItem
import org.armorclub.studymate.data.repository.PrepRepository
import org.armorclub.studymate.ui.components.Badge
import org.armorclub.studymate.ui.components.BadgeTone
import org.armorclub.studymate.ui.components.FilterPill
import org.armorclub.studymate.ui.components.Hairline
import org.armorclub.studymate.ui.components.PrepMarkdownView
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.SecondaryButton
import org.armorclub.studymate.ui.components.SmCard
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing

private fun formatTimer(secs: Int): String {
    val s = secs.coerceAtLeast(0)
    return "%02d:%02d".format(s / 60, s % 60)
}

@Composable
fun QuizRunnerScreen(
    title: String,
    sourceKind: String,
    paperKey: String,
    durationMinutes: Int,
    negativeMark: Double,
    questions: List<QuizQuestionItem>,
    writtenQuestions: List<PrepExamPaperWritten>,
    prepRepository: PrepRepository,
    onClose: () -> Unit
) {
    val c = AppTheme.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val answers = remember(paperKey, questions.size) { mutableStateMapOf<String, String>() }
    var flaggedIds by remember(paperKey) { mutableStateOf<Set<String>>(emptySet()) }
    var currentIdx by remember(paperKey) { mutableIntStateOf(0) }
    var secondsLeft by remember(paperKey, durationMinutes) { mutableIntStateOf((durationMinutes.coerceAtLeast(1)) * 60) }
    var elapsedSeconds by remember(paperKey) { mutableIntStateOf(0) }
    var submitted by remember(paperKey) { mutableStateOf(false) }
    var submitting by remember(paperKey) { mutableStateOf(false) }
    var reviewFilter by remember { mutableStateOf("all") }

    fun submitQuiz() {
        if (submitted || submitting) return
        submitting = true
        submitted = true

        var correct = 0
        var wrong = 0
        var gradable = 0
        val cleanAnswers = mutableMapOf<String, String>()

        for (q in questions) {
            val truth = q.correctOption.orEmpty().trim().uppercase()
            if (truth.isNotEmpty()) gradable++
            val picked = answers[q.id].orEmpty().trim().uppercase()
            if (picked.isNotEmpty()) {
                cleanAnswers[q.id] = picked
                if (truth.isNotEmpty()) {
                    if (picked == truth) correct++ else wrong++
                }
            }
        }
        val rawScore = correct - wrong * negativeMark
        val score = kotlin.math.round(rawScore * 100.0) / 100.0
        val maxMarks = (if (gradable > 0) gradable else questions.size).toDouble()

        scope.launch {
            prepRepository.saveExamAttempt(
                sourceKind = sourceKind,
                paperKey = paperKey,
                title = title,
                totalQuestions = questions.size,
                answeredCount = cleanAnswers.size,
                correctCount = correct,
                wrongCount = wrong,
                score = score,
                maxMarks = maxMarks,
                durationSeconds = elapsedSeconds,
                answers = cleanAnswers
            )
            if (sourceKind == "custom_quiz") {
                for (q in questions.take(50)) {
                    val picked = answers[q.id].orEmpty().trim().uppercase()
                    val truth = q.correctOption.orEmpty().trim().uppercase()
                    if (picked.isNotEmpty() && truth.isNotEmpty()) {
                        prepRepository.recordMcqAttempt(q.id, picked, picked == truth, null)
                    }
                }
            }
            submitting = false
            Toast.makeText(context, "Submitted · Score $score / ${maxMarks.toInt()}", Toast.LENGTH_LONG).show()
        }
    }

    LaunchedEffect(paperKey, submitted) {
        if (submitted || questions.isEmpty()) return@LaunchedEffect
        while (!submitted && secondsLeft > 0) {
            delay(1000L)
            elapsedSeconds++
            secondsLeft--
        }
        if (!submitted && secondsLeft == 0) {
            submitQuiz()
        }
    }

    Column(Modifier.fillMaxSize().background(c.background).statusBarsPadding().navigationBarsPadding()) {
        // Header bar
        Row(
            Modifier.fillMaxWidth().background(c.surface).padding(horizontal = Spacing.sm, vertical = Spacing.xs),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onClose) {
                Icon(Icons.Outlined.Close, "Close", tint = c.textPrimary)
            }
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val sub = if (questions.isEmpty() && writtenQuestions.isNotEmpty()) {
                    "${writtenQuestions.size} written questions · Self-practice"
                } else {
                    "${answers.size}/${questions.size} answered · -$negativeMark neg"
                }
                Text(sub, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
            }
            if (questions.isNotEmpty()) {
                Row(
                    Modifier
                        .clip(RoundedCornerShape(Radius.control))
                        .background(if (secondsLeft < 60 && !submitted) c.errorContainer else c.surfaceVariant)
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Outlined.Schedule, null, tint = if (secondsLeft < 60 && !submitted) c.error else c.primary, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(
                        formatTimer(if (submitted) elapsedSeconds else secondsLeft),
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        color = if (secondsLeft < 60 && !submitted) c.error else c.textPrimary
                    )
                }
            }
        }
        Hairline()

        if (submitted) {
            val correctCount = questions.count { q ->
                val t = q.correctOption.orEmpty().trim().uppercase()
                t.isNotEmpty() && answers[q.id]?.uppercase() == t
            }
            val wrongCount = questions.count { q ->
                val t = q.correctOption.orEmpty().trim().uppercase()
                val p = answers[q.id].orEmpty().trim().uppercase()
                t.isNotEmpty() && p.isNotEmpty() && p != t
            }
            val gradable = questions.count { !it.correctOption.isNullOrBlank() }.coerceAtLeast(questions.size)
            val score = kotlin.math.round((correctCount - wrongCount * negativeMark) * 100.0) / 100.0

            val reviewList = questions.filter { q ->
                val t = q.correctOption.orEmpty().trim().uppercase()
                val p = answers[q.id].orEmpty().trim().uppercase()
                when (reviewFilter) {
                    "wrong" -> t.isNotEmpty() && p.isNotEmpty() && p != t
                    "skipped" -> p.isEmpty()
                    else -> true
                }
            }

            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                item {
                    SmCard {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                            Icon(Icons.Outlined.EmojiEvents, null, tint = c.primary, modifier = Modifier.size(32.dp))
                            Column(Modifier.weight(1f)) {
                                Text("Score: $score / $gradable", style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
                                Text("$correctCount Correct · $wrongCount Wrong · Time ${formatTimer(elapsedSeconds)}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            }
                        }
                        Spacer(Modifier.height(Spacing.sm))
                        SecondaryButton(
                            "Retake Exam",
                            onClick = {
                                answers.clear()
                                flaggedIds = emptySet()
                                currentIdx = 0
                                secondsLeft = durationMinutes.coerceAtLeast(1) * 60
                                elapsedSeconds = 0
                                submitted = false
                            }
                        )
                    }
                }
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                        item { FilterPill("All (${questions.size})", reviewFilter == "all", { reviewFilter = "all" }) }
                        item { FilterPill("Wrong ($wrongCount)", reviewFilter == "wrong", { reviewFilter = "wrong" }) }
                        item { FilterPill("Skipped (${questions.size - answers.size})", reviewFilter == "skipped", { reviewFilter = "skipped" }) }
                    }
                }
                itemsIndexed(reviewList) { idx, q ->
                    QuizQuestionCard(
                        q = q,
                        index = questions.indexOf(q).takeIf { it >= 0 } ?: idx,
                        picked = answers[q.id],
                        submitted = true,
                        flagged = false,
                        onPick = {},
                        onToggleFlag = {}
                    )
                }
                if (writtenQuestions.isNotEmpty()) {
                    item {
                        SmCard {
                            Text("Written Section (${writtenQuestions.size})", style = MaterialTheme.typography.titleSmall, color = c.primary)
                            Spacer(Modifier.height(6.dp))
                            writtenQuestions.forEachIndexed { i, w ->
                                Text("${i + 1}. ${w.q}", style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                                Spacer(Modifier.height(6.dp))
                            }
                        }
                    }
                }
            }
        } else if (questions.isEmpty()) {
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                item {
                    Text("Written Questions (${writtenQuestions.size})", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                }
                itemsIndexed(writtenQuestions) { idx, w ->
                    SmCard {
                        Badge("Written ${idx + 1}", BadgeTone.Accent)
                        Spacer(Modifier.height(6.dp))
                        PrepMarkdownView(w.q)
                    }
                }
            }
        } else {
            val safeIdx = currentIdx.coerceIn(0, questions.lastIndex)
            val q = questions[safeIdx]

            LazyRow(
                contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.xs),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                itemsIndexed(questions) { i, item ->
                    val isCur = i == safeIdx
                    val isAns = !answers[item.id].isNullOrEmpty()
                    val isFlg = flaggedIds.contains(item.id)
                    Box(
                        Modifier
                            .size(34.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(
                                when {
                                    isCur -> c.primary
                                    isFlg -> c.warningContainer
                                    isAns -> c.successContainer
                                    else -> c.surfaceVariant
                                }
                            )
                            .clickable { currentIdx = i },
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            "${i + 1}",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                            color = when {
                                isCur -> c.onPrimary
                                isFlg -> c.warning
                                isAns -> c.success
                                else -> c.textSecondary
                            }
                        )
                    }
                }
            }

            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(Spacing.gutter),
                verticalArrangement = Arrangement.spacedBy(Spacing.md)
            ) {
                item {
                    QuizQuestionCard(
                        q = q,
                        index = safeIdx,
                        picked = answers[q.id],
                        submitted = false,
                        flagged = flaggedIds.contains(q.id),
                        onPick = { opt ->
                            if (answers[q.id] == opt) answers.remove(q.id) else answers[q.id] = opt
                        },
                        onToggleFlag = {
                            flaggedIds = if (flaggedIds.contains(q.id)) flaggedIds - q.id else flaggedIds + q.id
                        }
                    )
                }
                item {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                        SecondaryButton(
                            "Previous",
                            onClick = { if (safeIdx > 0) currentIdx = safeIdx - 1 },
                            enabled = safeIdx > 0,
                            modifier = Modifier.weight(1f)
                        )
                        SecondaryButton(
                            "Next",
                            onClick = { if (safeIdx < questions.lastIndex) currentIdx = safeIdx + 1 },
                            enabled = safeIdx < questions.lastIndex,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            Surface(color = c.surface) {
                Row(
                    Modifier.fillMaxWidth().padding(Spacing.gutter),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("${questions.size - answers.size} remaining", style = MaterialTheme.typography.bodySmall, color = c.textMuted)
                    PrimaryButton("Submit & Grade", onClick = ::submitQuiz)
                }
            }
        }
    }
}

@Composable
private fun QuizQuestionCard(
    q: QuizQuestionItem,
    index: Int,
    picked: String?,
    submitted: Boolean,
    flagged: Boolean,
    onPick: (String) -> Unit,
    onToggleFlag: () -> Unit
) {
    val c = AppTheme.colors
    val truth = q.correctOption.orEmpty().trim().uppercase()
    val pUp = picked.orEmpty().trim().uppercase()

    SmCard {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Badge("Q${index + 1}", BadgeTone.Accent)
                if (q.subject.isNotBlank()) Text(q.subject, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
            }
            if (!submitted) {
                IconButton(onClick = onToggleFlag) {
                    Icon(Icons.Outlined.Flag, "Flag", tint = if (flagged) c.warning else c.textMuted)
                }
            } else if (truth.isNotEmpty()) {
                Icon(
                    Icons.Outlined.CheckCircle,
                    null,
                    tint = if (pUp == truth) c.success else c.error,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(q.question, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium), color = c.textPrimary)
        Spacer(Modifier.height(12.dp))

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            q.options.forEach { (k, label) ->
                val kUp = k.uppercase()
                val isPicked = pUp == kUp
                val isRight = truth.isNotEmpty() && kUp == truth
                val bg = when {
                    !submitted && isPicked -> c.primaryContainer
                    !submitted -> c.surfaceVariant.copy(alpha = 0.5f)
                    isRight -> c.successContainer
                    isPicked -> c.errorContainer
                    else -> c.surfaceVariant.copy(alpha = 0.45f)
                }
                val brd = when {
                    !submitted && isPicked -> c.primary
                    !submitted -> c.cardBorder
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
                        .clickable(enabled = !submitted) { onPick(kUp) }
                        .padding(12.dp)
                ) {
                    Text("$kUp. ", fontWeight = FontWeight.Bold, color = c.textPrimary)
                    Text(label, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f))
                }
            }
        }

        if (submitted && (truth.isNotEmpty() || q.explanation.isNotBlank())) {
            Spacer(Modifier.height(10.dp))
            Hairline()
            Spacer(Modifier.height(8.dp))
            if (truth.isNotEmpty()) {
                Text("Correct Option: $truth", style = MaterialTheme.typography.labelMedium, color = c.success)
            }
            if (q.explanation.isNotBlank()) {
                Spacer(Modifier.height(4.dp))
                PrepMarkdownView(q.explanation)
            }
        }
    }
}
