package org.armorclub.studymate.ui.components

import org.armorclub.studymate.util.StoreRules

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.WorkspacePremium
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.armorclub.studymate.data.model.AccessLevels
import org.armorclub.studymate.data.model.BillingCycle
import org.armorclub.studymate.data.model.PaymentMethodRow
import org.armorclub.studymate.data.model.PricingPlanRow
import org.armorclub.studymate.data.repository.AccessRepository
import org.armorclub.studymate.data.repository.EnrollmentRepository
import org.armorclub.studymate.data.repository.PremiumSheet
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

private fun taka(amount: Double, currency: String = "৳") = currency + "%,d".format(Locale.US, amount.toInt())

/** "Until 12 Mar 2027", or "Lifetime access". */
fun formatEnds(endsAt: String?): String {
    if (endsAt.isNullOrBlank()) return "Lifetime access"
    return runCatching {
        "Until " + OffsetDateTime.parse(endsAt).format(DateTimeFormatter.ofPattern("d MMM yyyy", Locale.US))
    }.getOrDefault("Active")
}

/**
 * Shown at the top of a premium section for users without access. Explains the free
 * preview and offers Upgrade / Redeem. Renders nothing when the user has access.
 */
/**
 * The user's access level. Use it as a LaunchedEffect key so premium lists reload
 * after an upgrade, a redeemed code or a revoke.
 */
@Composable
fun rememberAccessLevel(): Int {
    val repo = AccessRepository.instance ?: return 0
    val state by repo.state.collectAsState()
    return state.level
}

/** Whether the user may use a feature under the current rules (reacts to plan changes). */
@Composable
fun rememberCanUse(feature: String): Boolean {
    val repo = AccessRepository.instance ?: return true
    val state by repo.state.collectAsState()
    return state.canUse(feature)
}

@Composable
fun PremiumBanner(feature: String, modifier: Modifier = Modifier) {
    val repo = AccessRepository.instance ?: return
    val state by repo.state.collectAsState()
    if (!state.loaded || state.canUse(feature)) return
    val rule = state.rules[feature]
    val needed = rule?.requiredLevel ?: 1
    val preview = when {
        rule?.freeLimit != null && rule.freeLimit > 0 ->
            "Free preview: ${rule.freeLimit} ${rule.limitUnit}".trim()
        else -> "${rule?.label ?: "This section"} is part of ${AccessLevels.label(needed)}"
    }
    val c = AppTheme.colors
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(Radius.card))
            .background(c.primaryContainer)
            .padding(Spacing.md)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Outlined.WorkspacePremium, contentDescription = null, tint = c.primary, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(Spacing.xs))
            Text(preview, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        }
        Text(
            if (StoreRules.canSell) "Upgrade to ${AccessLevels.label(needed)} to unlock everything here."
            else "Members get everything here.",
            style = MaterialTheme.typography.bodySmall,
            color = c.textSecondary,
            modifier = Modifier.padding(top = 2.dp)
        )
        if (StoreRules.canSell) {
            Spacer(Modifier.height(Spacing.sm))
            Row(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                PrimaryButton("See plans", onClick = { repo.showUpgrade() })
                SecondaryButton("Redeem code", icon = Icons.Outlined.CardGiftcard, onClick = { repo.showRedeem() })
            }
        }
    }
}

/** Full-screen lock for a section with no free preview. */
@Composable
fun PremiumLock(feature: String, modifier: Modifier = Modifier) {
    val repo = AccessRepository.instance ?: return
    val state by repo.state.collectAsState()
    val rule = state.rules[feature]
    val c = AppTheme.colors
    Column(modifier.fillMaxWidth().padding(Spacing.xl), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(48.dp).clip(CircleShape).background(c.primaryContainer), contentAlignment = Alignment.Center) {
            Icon(Icons.Outlined.Lock, contentDescription = null, tint = c.primary)
        }
        Spacer(Modifier.height(Spacing.sm))
        Text(
            if (StoreRules.canSell) "${rule?.label ?: "This section"} is a ${AccessLevels.label(rule?.requiredLevel ?: 1)} feature"
            else "${rule?.label ?: "This section"} is for members",
            style = MaterialTheme.typography.titleMedium,
            color = c.textPrimary,
            textAlign = TextAlign.Center
        )
        rule?.description?.takeIf { it.isNotBlank() }?.let {
            Text(it, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, textAlign = TextAlign.Center)
        }
        if (StoreRules.canSell) {
            Spacer(Modifier.height(Spacing.md))
            Row(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                PrimaryButton("See plans", onClick = { repo.showUpgrade() })
                SecondaryButton("Redeem code", onClick = { repo.showRedeem() })
            }
        }
    }
}

/** Hosts the Upgrade and Redeem sheets once for the whole app. */
@Composable
fun PremiumSheetsHost(enrollmentRepository: EnrollmentRepository) {
    if (!StoreRules.canSell) return
    val repo = AccessRepository.instance ?: return
    val sheet by repo.sheet.collectAsState()
    when (sheet) {
        PremiumSheet.UPGRADE -> UpgradeSheet(repo, enrollmentRepository, onDismiss = { repo.hideSheet() })
        PremiumSheet.REDEEM -> RedeemSheet(repo, onDismiss = { repo.hideSheet() })
        PremiumSheet.NONE -> Unit
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RedeemSheet(repo: AccessRepository, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    var code by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var success by remember { mutableStateOf<Pair<String, String?>?>(null) }
    val c = AppTheme.colors

    ModalBottomSheet(onDismissRequest = { if (!busy) onDismiss() }, containerColor = c.surfaceElevated) {
        Column(Modifier.padding(start = Spacing.gutter, end = Spacing.gutter, bottom = Spacing.xl).imePadding()) {
            val done = success
            if (done != null) {
                Text("${done.first} is active", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                Text(formatEnds(done.second), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                Spacer(Modifier.height(Spacing.md))
                PrimaryButton("Start studying", onClick = onDismiss, modifier = Modifier.fillMaxWidth())
                return@Column
            }
            Text("Redeem a code", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
            Text("Enter a code from NiyogNest or your institute.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            Spacer(Modifier.height(Spacing.md))
            OutlinedTextField(
                value = code,
                onValueChange = { code = it.take(40); error = null },
                placeholder = { Text("SM-XXXXXXXXXX") },
                singleLine = true,
                textStyle = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace, textAlign = TextAlign.Center),
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Characters,
                    autoCorrectEnabled = false,
                    keyboardType = KeyboardType.Ascii
                ),
                // Keep exactly what was typed and only show it in capitals: rewriting the text
                // while the keyboard is mid-word made it drop letters. It is uppercased on submit.
                visualTransformation = { TransformedText(AnnotatedString(it.text.uppercase()), OffsetMapping.Identity) },
                shape = RoundedCornerShape(Radius.control),
                colors = fieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
            error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.error, modifier = Modifier.padding(top = Spacing.xs)) }
            Spacer(Modifier.height(Spacing.md))
            PrimaryButton(
                text = if (busy) "Checking…" else "Redeem",
                enabled = !busy && code.trim().length >= 6,
                onClick = {
                    scope.launch {
                        busy = true
                        val r = repo.redeem(code.trim().uppercase())
                        busy = false
                        if (r.ok) success = (r.planName ?: "Premium") to r.endsAt
                        else error = r.error ?: "This code is invalid, expired or already used."
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun UpgradeSheet(repo: AccessRepository, enrollmentRepository: EnrollmentRepository, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    val c = AppTheme.colors
    val state by repo.state.collectAsState()

    var plans by remember { mutableStateOf<List<PricingPlanRow>?>(null) }
    var methods by remember { mutableStateOf<List<PaymentMethodRow>>(emptyList()) }
    var plan by remember { mutableStateOf<PricingPlanRow?>(null) }
    var cycle by remember { mutableStateOf(BillingCycle.QUARTERLY) }
    var step by remember { mutableStateOf(0) } // 0 choose, 1 pay, 2 submitted
    var methodId by remember { mutableStateOf<String?>(null) }
    var sender by remember { mutableStateOf("") }
    var trx by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        val p = repo.plans()
        plans = p
        plan = p.firstOrNull { it.isFeatured && it.accessLevel > state.level } ?: p.firstOrNull { it.accessLevel > state.level } ?: p.firstOrNull()
        methods = enrollmentRepository.paymentMethodsGlobal()
        methodId = methods.firstOrNull()?.id
    }

    ModalBottomSheet(
        onDismissRequest = { if (!busy) onDismiss() },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = c.surfaceElevated
    ) {
        Column(
            Modifier
                .padding(start = Spacing.gutter, end = Spacing.gutter, bottom = Spacing.xl)
                .imePadding()
                .verticalScroll(rememberScrollState())
        ) {
            val chosen = plan
            when {
                plans == null -> Box(Modifier.fillMaxWidth().padding(Spacing.xl), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = c.primary, strokeWidth = 2.dp)
                }

                step == 2 -> {
                    Text("Payment sent for review", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                    Text(
                        "An admin checks your TrxID and turns on ${chosen?.name ?: "your plan"}, usually within a few hours. You'll see it in Account.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.textSecondary
                    )
                    Spacer(Modifier.height(Spacing.md))
                    PrimaryButton("Done", onClick = onDismiss, modifier = Modifier.fillMaxWidth())
                }

                step == 0 || chosen == null -> {
                    Text("Go premium", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                    Text(
                        if (state.level > 0) "You're on ${AccessLevels.label(state.level)}. Extend or upgrade below."
                        else "Unlock the full question bank, mocks, written answers, library and viva.",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary
                    )
                    Spacer(Modifier.height(Spacing.md))
                    SegmentedChoice(options = BillingCycle.entries, selected = cycle, label = { it.label }, onSelect = { cycle = it })
                    Spacer(Modifier.height(Spacing.sm))
                    plans.orEmpty().forEach { p ->
                        val selected = p.id == chosen?.id
                        Column(
                            Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp)
                                .clip(RoundedCornerShape(Radius.card))
                                .border(if (selected) 2.dp else 1.dp, if (selected) c.primary else c.cardBorder, RoundedCornerShape(Radius.card))
                                .background(if (selected) c.primaryContainer else c.cardBackground)
                                .clickable { plan = p }
                                .padding(Spacing.md)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(p.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.weight(1f))
                                Text(
                                    if (p.price(cycle) > 0) taka(p.price(cycle), p.currency) + cycle.suffix else "—",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = c.textPrimary
                                )
                            }
                            if (p.tagline.isNotBlank()) Text(p.tagline, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                    }
                    Spacer(Modifier.height(Spacing.md))
                    PrimaryButton(
                        "Continue",
                        enabled = chosen != null && chosen.price(cycle) > 0,
                        onClick = { step = 1 },
                        modifier = Modifier.fillMaxWidth()
                    )
                    GhostButton("I have a code", onClick = { repo.showRedeem() }, modifier = Modifier.fillMaxWidth())
                }

                else -> {
                    Text("Pay for ${chosen.name}", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                    Text("${taka(chosen.price(cycle), chosen.currency)} · ${cycle.label}", style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                    Spacer(Modifier.height(Spacing.md))
                    if (methods.isEmpty()) {
                        Text(
                            "Payment details aren't set up yet. Contact support, or redeem a code if you have one.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = c.textSecondary
                        )
                    } else {
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                            methods.forEach { m -> FilterPill(m.label, selected = m.id == methodId, onClick = { methodId = m.id }) }
                        }
                        methods.firstOrNull { it.id == methodId }?.let { m ->
                            Spacer(Modifier.height(Spacing.sm))
                            SmCard(padding = Spacing.md) {
                                if (m.accountType.isNotBlank()) Text(m.accountType, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(m.accountNumber, style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace), color = c.textPrimary, modifier = Modifier.weight(1f))
                                    GhostButton("Copy", icon = Icons.Outlined.ContentCopy, onClick = {
                                        clipboard.setText(AnnotatedString(m.cleanNumber))
                                        Toast.makeText(context, "${m.label} number copied", Toast.LENGTH_SHORT).show()
                                    })
                                }
                                m.steps(taka(chosen.price(cycle), chosen.currency)).forEachIndexed { i, s ->
                                    Text("${i + 1}. $s", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(Spacing.md))
                    OutlinedTextField(
                        value = sender, onValueChange = { sender = it; error = null }, label = { Text("Number you sent from") },
                        singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        shape = RoundedCornerShape(Radius.control), colors = fieldColors(), modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(Spacing.xs))
                    OutlinedTextField(
                        value = trx, onValueChange = { trx = it.trim(); error = null }, label = { Text("Transaction ID (TrxID)") },
                        singleLine = true, keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                        shape = RoundedCornerShape(Radius.control), colors = fieldColors(), modifier = Modifier.fillMaxWidth()
                    )
                    error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.error, modifier = Modifier.padding(top = Spacing.xs)) }
                    Spacer(Modifier.height(Spacing.md))
                    PrimaryButton(
                        text = if (busy) "Sending…" else "Submit payment",
                        enabled = !busy,
                        onClick = {
                            when {
                                sender.trim().length < 5 -> error = "Enter the number you paid from."
                                trx.length < 4 -> error = "Enter the Transaction ID from your receipt."
                                else -> scope.launch {
                                    busy = true
                                    val label = methods.firstOrNull { it.id == methodId }?.label ?: "Other"
                                    val err = repo.submitPayment(chosen, cycle, label, sender, trx, "")
                                    busy = false
                                    if (err == null) step = 2 else error = err
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    GhostButton("Back", onClick = { step = 0 }, modifier = Modifier.fillMaxWidth())
                }
            }
        }
    }
}

@Composable
private fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = AppTheme.colors.primary,
    unfocusedBorderColor = AppTheme.colors.cardBorder,
    focusedLabelColor = AppTheme.colors.primary,
    unfocusedLabelColor = AppTheme.colors.textMuted,
    focusedTextColor = AppTheme.colors.textPrimary,
    unfocusedTextColor = AppTheme.colors.textPrimary,
    cursorColor = AppTheme.colors.primary,
    focusedContainerColor = Color.Transparent,
    unfocusedContainerColor = Color.Transparent
)
