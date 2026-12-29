package org.armorclub.studymate.ui.screens

import org.armorclub.studymate.util.StoreRules

import org.armorclub.studymate.ui.components.formatEnds
import org.armorclub.studymate.data.model.AccessLevels
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material.icons.outlined.WorkspacePremium
import android.widget.Toast
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.DeleteForever
import androidx.compose.material.icons.outlined.Policy
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Chat
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Palette
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.TextButton
import androidx.compose.ui.layout.ContentScale
import coil.compose.AsyncImage
import org.armorclub.studymate.data.BundledCourses
import org.armorclub.studymate.ui.components.Hairline
import org.armorclub.studymate.ui.components.RowTint
import org.armorclub.studymate.ui.components.SettingsGroup
import org.armorclub.studymate.ui.components.SettingsRow
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.armorclub.studymate.BuildConfig
import org.armorclub.studymate.R
import org.armorclub.studymate.data.model.Course
import org.armorclub.studymate.data.repository.AuthRepository
import org.armorclub.studymate.data.repository.CourseRepository
import org.armorclub.studymate.data.repository.EnrollmentRepository
import org.armorclub.studymate.data.repository.ProgressRepository
import org.armorclub.studymate.data.repository.ThemeMode
import org.armorclub.studymate.data.repository.ThemeRepository
import org.armorclub.studymate.ui.components.Badge
import org.armorclub.studymate.ui.components.BadgeTone
import org.armorclub.studymate.ui.components.FilterPill
import org.armorclub.studymate.ui.components.GhostButton
import org.armorclub.studymate.ui.components.InitialsAvatar
import org.armorclub.studymate.ui.components.ListRow
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.ProgressTrack
import org.armorclub.studymate.ui.components.ScreenHeader
import org.armorclub.studymate.ui.components.SecondaryButton
import org.armorclub.studymate.ui.components.SectionHeader
import org.armorclub.studymate.ui.components.SmCard
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing
import org.armorclub.studymate.data.auth.GoogleSignIn
import org.armorclub.studymate.ui.components.GoogleSignInButton
import org.armorclub.studymate.ui.components.OrDivider
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization

@Composable
fun ProfileScreen(
    authRepository: AuthRepository,
    courseRepository: CourseRepository,
    themeRepository: ThemeRepository,
    progressRepository: ProgressRepository,
    enrollmentRepository: EnrollmentRepository,
    onNavigateToSettings: () -> Unit,
    onSelectCourse: (String) -> Unit,
    onOpenDrawer: () -> Unit = {}
) {
    val currentUser by authRepository.currentUser.collectAsState()
    val isLoggedIn by authRepository.isLoggedIn.collectAsState()

    Column(
        Modifier
            .fillMaxSize()
            .statusBarsPadding()
    ) {
        val signedIn = isLoggedIn && currentUser != null
        // Signed out, this is an auth screen: just the menu, no title or settings.
        ScreenHeader(
            title = if (signedIn) "Account" else "",
            leading = {
                IconButton(onClick = onOpenDrawer) {
                    Icon(Icons.Outlined.Menu, contentDescription = "Open menu", tint = AppTheme.colors.textPrimary)
                }
            },
            actions = if (signedIn) {
                {
                    IconButton(onClick = onNavigateToSettings) {
                        Icon(Icons.Outlined.Settings, contentDescription = "Settings", tint = AppTheme.colors.textPrimary)
                    }
                }
            } else null
        )

        val user = currentUser
        if (isLoggedIn && user != null) {
            SignedInContent(
                userName = user.fullName,
                email = user.email,
                role = user.role,
                points = user.points,
                courseRepository = courseRepository,
                progressRepository = progressRepository,
                enrollmentRepository = enrollmentRepository,
                themeRepository = themeRepository,
                currentUser = user,
                onSelectCourse = onSelectCourse,
                onOpenSettings = onNavigateToSettings,
                onSaveProfile = { name, bio -> authRepository.updateProfile(name, bio) },
                onSignOut = { authRepository.signOut() },
                onDeleteAccount = { authRepository.deleteAccount() }
            )
        } else {
            SignInContent(authRepository = authRepository)
        }
    }
}

private data class CourseProgressRow(val course: Course, val done: Int, val total: Int)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SignedInContent(
    userName: String,
    email: String,
    role: String,
    points: Int,
    courseRepository: CourseRepository,
    progressRepository: ProgressRepository,
    enrollmentRepository: EnrollmentRepository,
    themeRepository: ThemeRepository,
    currentUser: org.armorclub.studymate.data.model.UserProfile,
    onSelectCourse: (String) -> Unit,
    onOpenSettings: () -> Unit,
    onSaveProfile: suspend (name: String, bio: String) -> String?,
    onSignOut: () -> Unit,
    onDeleteAccount: suspend () -> String?
) {
    val context = LocalContext.current
    val deleteScope = rememberCoroutineScope()
    var confirmDelete by remember { mutableStateOf(false) }
    var deleteText by remember { mutableStateOf("") }
    var deleting by remember { mutableStateOf(false) }
    var deleteError by remember { mutableStateOf<String?>(null) }
    var showEditProfile by remember { mutableStateOf(false) }
    var courses by remember { mutableStateOf<List<Course>>(emptyList()) }
    val progressMap by progressRepository.progressMap.collectAsState()
    val enrollments by enrollmentRepository.enrollments.collectAsState()
    val themeMode by themeRepository.themeMode.collectAsState()
    var showThemeSheet by remember { mutableStateOf(false) }
    var confirmSignOut by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { courses = courseRepository.getCourses() }

    val userId = progressRepository.getGuestOrUserId()
    val rows = remember(courses, progressMap, enrollments) {
        courses.mapNotNull { c ->
            val total = c.sections.sumOf { it.lessons.size }
            val done = progressRepository.getCompletedCount(userId, c)
            val enrolled = enrollmentRepository.isCourseApproved(c.id, currentUser, c.price)
            if (enrolled || done > 0) CourseProgressRow(c, done, total) else null
        }
    }
    val lessonsDone = rows.sumOf { it.done }
    val enrolledCount = remember(courses, enrollments) {
        courses.count { enrollmentRepository.isCourseApproved(it.id, currentUser, it.price) }
    }
    val isAdmin = role == "admin"

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Spacing.gutter, end = Spacing.gutter, bottom = Spacing.xl)
    ) {
        // Profile card
        item(key = "profile") {
            Column(
                Modifier
                    .fillMaxWidth()
                    .padding(top = Spacing.sm)
                    .clip(RoundedCornerShape(Radius.card))
                    .background(AppTheme.colors.cardBackground)
                    .border(1.dp, AppTheme.colors.cardBorder, RoundedCornerShape(Radius.card))
            ) {
                Row(Modifier.padding(Spacing.md), verticalAlignment = Alignment.CenterVertically) {
                    val avatar = currentUser.avatarUrl?.takeIf { it.isNotBlank() }
                    if (avatar != null) {
                        AsyncImage(
                            model = courseRepository.resolveResourceUrl(avatar),
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.size(60.dp).clip(CircleShape)
                        )
                    } else {
                        InitialsAvatar(userName, size = 60.dp)
                    }
                    Spacer(Modifier.width(Spacing.md))
                    Column(Modifier.weight(1f)) {
                        Text(userName, style = MaterialTheme.typography.titleLarge, color = AppTheme.colors.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(email, style = MaterialTheme.typography.bodyMedium, color = AppTheme.colors.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Spacer(Modifier.height(Spacing.xxs))
                        Badge(if (isAdmin) "Admin" else "Student", tone = if (isAdmin) BadgeTone.Accent else BadgeTone.Neutral)
                    }
                }
                currentUser.bio?.takeIf { it.isNotBlank() }?.let {
                    Text(
                        it,
                        style = MaterialTheme.typography.bodyMedium,
                        color = AppTheme.colors.textSecondary,
                        modifier = Modifier.padding(start = Spacing.md, end = Spacing.md, bottom = Spacing.sm)
                    )
                }
                SecondaryButton(
                    text = "Edit profile",
                    icon = Icons.Outlined.Edit,
                    onClick = { showEditProfile = true },
                    modifier = Modifier.fillMaxWidth().padding(start = Spacing.md, end = Spacing.md, bottom = Spacing.md)
                )
                Hairline()
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
                    StatCell("Points", points.toString(), Modifier.weight(1f))
                    VerticalHairline()
                    StatCell("Lessons done", lessonsDone.toString(), Modifier.weight(1f))
                    VerticalHairline()
                    StatCell("Enrolled", enrolledCount.toString(), Modifier.weight(1f))
                }
            }
        }

        // Membership
        item(key = "membership") {
            val access = org.armorclub.studymate.data.repository.AccessRepository.instance
            val accessState = access?.state?.collectAsState()?.value
            val current = accessState?.summary?.subscriptions?.firstOrNull()
            val level = accessState?.level ?: 0
            SettingsGroup(title = "Membership") {
                SettingsRow(
                    title = if (level > 0 && current != null) current.planName else "Free plan",
                    subtitle = if (level > 0 && current != null) "${AccessLevels.label(level)} · ${formatEnds(current.endsAt)}"
                    else if (StoreRules.canSell) "Upgrade for the full question bank, mocks, written answers and library"
                    else "Members get the full question bank, mocks, written answers and library",
                    icon = Icons.Outlined.WorkspacePremium,
                    tint = if (level > 0) RowTint.Success else RowTint.Accent,
                    showChevron = StoreRules.canSell && level < 2,
                    onClick = if (StoreRules.canSell && level < 2) ({ access?.showUpgrade() }) else null
                )
                if (StoreRules.canSell) SettingsRow(
                    title = "Redeem a code",
                    icon = Icons.Outlined.CardGiftcard,
                    tint = RowTint.Neutral,
                    showChevron = true,
                    divider = true,
                    onClick = { access?.showRedeem() }
                )
            }
        }

        // Courses (strictly shown only if assigned to at least one course)
        if (rows.isNotEmpty()) {
            item(key = "courses") {
                SettingsGroup(title = "Your courses") {
                    rows.forEachIndexed { i, row ->
                        CourseProgressItem(row, divider = i > 0, onClick = { onSelectCourse(row.course.id) })
                    }
                }
            }
        }

        // Preferences
        item(key = "prefs") {
            SettingsGroup(title = "Preferences") {
                SettingsRow(
                    title = "Appearance",
                    icon = Icons.Outlined.Palette,
                    value = themeMode.title,
                    showChevron = true,
                    onClick = { showThemeSheet = true }
                )
                SettingsRow(
                    title = "Settings",
                    subtitle = "Storage, offline cache and app info",
                    icon = Icons.Outlined.Settings,
                    tint = RowTint.Neutral,
                    showChevron = true,
                    divider = true,
                    onClick = onOpenSettings
                )
            }
        }

        // Support
        item(key = "support") {
            SettingsGroup(title = "Support") {
                SettingsRow(
                    title = "Share NiyogNest",
                    icon = Icons.Outlined.Share,
                    tint = RowTint.Neutral,
                    showChevron = true,
                    onClick = {
                        context.startActivity(
                            Intent.createChooser(
                                Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, "Prepare for AD (ICT) with NiyogNest: ${BundledCourses.FALLBACK_WEB_URL}")
                                },
                                "Share NiyogNest"
                            )
                        )
                    }
                )
                SettingsRow(
                    title = "Open website",
                    icon = Icons.Outlined.Language,
                    tint = RowTint.Neutral,
                    value = Uri.parse(BundledCourses.FALLBACK_WEB_URL).host,
                    showChevron = true,
                    divider = true,
                    onClick = {
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BundledCourses.FALLBACK_WEB_URL))) }
                    }
                )
                SettingsRow(
                    title = "Privacy policy",
                    icon = Icons.Outlined.Policy,
                    tint = RowTint.Neutral,
                    showChevron = true,
                    divider = true,
                    onClick = {
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BundledCourses.FALLBACK_WEB_URL.trimEnd('/') + "/privacy"))) }
                    }
                )
                SettingsRow(
                    title = "Contact support on WhatsApp",
                    icon = Icons.Outlined.Chat,
                    tint = RowTint.Neutral,
                    value = StoreRules.SUPPORT_WHATSAPP,
                    showChevron = true,
                    divider = true,
                    onClick = {
                        val digits = StoreRules.SUPPORT_WHATSAPP.filter { it.isDigit() }
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$digits"))) }
                    }
                )
                SettingsRow(
                    title = "Email support",
                    icon = Icons.Outlined.Email,
                    tint = RowTint.Neutral,
                    value = StoreRules.SUPPORT_EMAIL,
                    showChevron = true,
                    divider = true,
                    onClick = {
                        runCatching { context.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:${StoreRules.SUPPORT_EMAIL}"))) }
                    }
                )
            }
        }

        // Session
        item(key = "session") {
            SettingsGroup {
                SettingsRow(
                    title = "Sign out",
                    icon = Icons.AutoMirrored.Outlined.Logout,
                    destructive = true,
                    onClick = { confirmSignOut = true }
                )
                SettingsRow(
                    title = "Delete account",
                    subtitle = "Permanently delete your account and data",
                    icon = Icons.Outlined.DeleteForever,
                    destructive = true,
                    divider = true,
                    onClick = { deleteText = ""; deleteError = null; confirmDelete = true }
                )
            }
            Text(
                "NiyogNest ${BuildConfig.VERSION_NAME}",
                style = MaterialTheme.typography.bodySmall,
                color = AppTheme.colors.textMuted,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(top = Spacing.lg)
            )
        }
    }

    if (showThemeSheet) {
        ModalBottomSheet(
            onDismissRequest = { showThemeSheet = false },
            containerColor = AppTheme.colors.surfaceElevated
        ) {
            Column(Modifier.padding(start = Spacing.gutter, end = Spacing.gutter, bottom = Spacing.xl)) {
                Text("Appearance", style = MaterialTheme.typography.titleMedium, color = AppTheme.colors.textPrimary)
                Spacer(Modifier.height(Spacing.sm))
                ThemeMode.entries.forEach { mode ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(Radius.control))
                            .clickable {
                                themeRepository.setThemeMode(mode)
                                showThemeSheet = false
                            }
                            .padding(vertical = Spacing.sm, horizontal = Spacing.xs),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(mode.title, style = MaterialTheme.typography.bodyLarge, color = AppTheme.colors.textPrimary)
                            Text(mode.description, style = MaterialTheme.typography.bodySmall, color = AppTheme.colors.textSecondary)
                        }
                        RadioButton(
                            selected = themeMode == mode,
                            onClick = {
                                themeRepository.setThemeMode(mode)
                                showThemeSheet = false
                            },
                            colors = RadioButtonDefaults.colors(selectedColor = AppTheme.colors.primary, unselectedColor = AppTheme.colors.textMuted)
                        )
                    }
                }
            }
        }
    }

    if (showEditProfile) {
        EditProfileSheet(
            initialName = currentUser.fullName,
            initialBio = currentUser.bio.orEmpty(),
            onSave = onSaveProfile,
            onDismiss = { showEditProfile = false }
        )
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { if (!deleting) confirmDelete = false },
            containerColor = AppTheme.colors.surfaceElevated,
            title = { Text("Delete your account?", color = AppTheme.colors.textPrimary) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                    Text(
                        "This permanently deletes $email and everything in it: progress, test results, study plans, posts, uploads and any paid plan. It can't be undone.",
                        color = AppTheme.colors.textSecondary
                    )
                    OutlinedTextField(
                        value = deleteText,
                        onValueChange = { deleteText = it },
                        singleLine = true,
                        enabled = !deleting,
                        label = { Text("Type DELETE to confirm") }
                    )
                    deleteError?.let { Text(it, color = AppTheme.colors.error, style = MaterialTheme.typography.bodySmall) }
                }
            },
            confirmButton = {
                TextButton(
                    enabled = deleteText.trim() == "DELETE" && !deleting,
                    onClick = {
                        deleting = true
                        deleteError = null
                        deleteScope.launch {
                            val err = onDeleteAccount()
                            deleting = false
                            if (err == null) {
                                confirmDelete = false
                                Toast.makeText(context, "Your account has been deleted", Toast.LENGTH_LONG).show()
                            } else {
                                deleteError = err
                            }
                        }
                    }
                ) { Text(if (deleting) "Deleting…" else "Delete", color = AppTheme.colors.error) }
            },
            dismissButton = {
                TextButton(enabled = !deleting, onClick = { confirmDelete = false }) { Text("Cancel", color = AppTheme.colors.textSecondary) }
            }
        )
    }

    if (confirmSignOut) {
        AlertDialog(
            onDismissRequest = { confirmSignOut = false },
            containerColor = AppTheme.colors.surfaceElevated,
            title = { Text("Sign out?", color = AppTheme.colors.textPrimary) },
            text = { Text("Your progress is saved to your account. Notes stay on this device.", color = AppTheme.colors.textSecondary) },
            confirmButton = {
                TextButton(onClick = {
                    confirmSignOut = false
                    onSignOut()
                    Toast.makeText(context, "Signed out", Toast.LENGTH_SHORT).show()
                }) { Text("Sign out", color = AppTheme.colors.error) }
            },
            dismissButton = {
                TextButton(onClick = { confirmSignOut = false }) { Text("Cancel", color = AppTheme.colors.textSecondary) }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EditProfileSheet(
    initialName: String,
    initialBio: String,
    onSave: suspend (String, String) -> String?,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var name by rememberSaveable { mutableStateOf(initialName) }
    var bio by rememberSaveable { mutableStateOf(initialBio) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = { if (!saving) onDismiss() }, containerColor = AppTheme.colors.surfaceElevated) {
        Column(
            Modifier
                .padding(start = Spacing.gutter, end = Spacing.gutter, bottom = Spacing.xl)
                .imePadding()
        ) {
            Text("Edit profile", style = MaterialTheme.typography.titleMedium, color = AppTheme.colors.textPrimary)
            Spacer(Modifier.height(Spacing.md))
            SmTextField(value = name, onValueChange = { name = it.take(60); error = null }, label = "Name")
            Spacer(Modifier.height(Spacing.sm))
            OutlinedTextField(
                value = bio,
                onValueChange = { bio = it.take(300) },
                label = { Text("Bio") },
                supportingText = { Text("${bio.length}/300") },
                minLines = 3,
                shape = RoundedCornerShape(Radius.control),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = AppTheme.colors.primary,
                    unfocusedBorderColor = AppTheme.colors.cardBorder,
                    focusedLabelColor = AppTheme.colors.primary,
                    unfocusedLabelColor = AppTheme.colors.textMuted,
                    focusedTextColor = AppTheme.colors.textPrimary,
                    unfocusedTextColor = AppTheme.colors.textPrimary,
                    cursorColor = AppTheme.colors.primary
                ),
                modifier = Modifier.fillMaxWidth()
            )
            error?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = AppTheme.colors.error)
            }
            Text(
                "Your photo can be changed on the website.",
                style = MaterialTheme.typography.bodySmall,
                color = AppTheme.colors.textMuted,
                modifier = Modifier.padding(top = Spacing.xs)
            )
            Spacer(Modifier.height(Spacing.md))
            PrimaryButton(
                text = if (saving) "Saving…" else "Save",
                enabled = !saving && name.trim().length >= 2,
                onClick = {
                    scope.launch {
                        saving = true
                        val err = onSave(name, bio)
                        saving = false
                        if (err == null) {
                            Toast.makeText(context, "Profile saved", Toast.LENGTH_SHORT).show()
                            onDismiss()
                        } else {
                            error = err
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
private fun StatCell(label: String, value: String, modifier: Modifier = Modifier) {
    Column(modifier.padding(vertical = Spacing.sm), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, style = MaterialTheme.typography.titleLarge, color = AppTheme.colors.textPrimary, maxLines = 1)
        Text(label, style = MaterialTheme.typography.bodySmall, color = AppTheme.colors.textSecondary, maxLines = 1)
    }
}

@Composable
private fun VerticalHairline() {
    Box(Modifier.fillMaxHeight().padding(vertical = Spacing.sm).width(1.dp).background(AppTheme.colors.divider))
}

@Composable
private fun CourseProgressItem(row: CourseProgressRow, divider: Boolean, onClick: () -> Unit) {
    val progress = if (row.total == 0) 0f else row.done.toFloat() / row.total
    Column {
        if (divider) Box(Modifier.padding(start = Spacing.md).fillMaxWidth().height(1.dp).background(AppTheme.colors.divider))
        Row(
            Modifier
                .fillMaxWidth()
                .clickable(onClick = onClick)
                .padding(Spacing.md),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                Modifier
                    .width(72.dp)
                    .aspectRatio(16f / 9f)
                    .clip(RoundedCornerShape(Radius.xs))
                    .background(AppTheme.colors.thumbnailPlaceholder)
            ) {
                if (row.course.thumbnailUrl.isNotBlank()) {
                    AsyncImage(model = row.course.thumbnailUrl, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                }
            }
            Spacer(Modifier.width(Spacing.sm))
            Column(Modifier.weight(1f)) {
                Text(row.course.title, style = MaterialTheme.typography.bodyLarge, color = AppTheme.colors.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${row.done} of ${row.total} lessons · ${(progress * 100).toInt()}%", style = MaterialTheme.typography.bodySmall, color = AppTheme.colors.textSecondary)
                Spacer(Modifier.height(6.dp))
                ProgressTrack(progress)
            }
            Spacer(Modifier.width(Spacing.xs))
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = AppTheme.colors.textMuted, modifier = Modifier.size(20.dp))
        }
    }
}

@Composable
private fun SignInContent(authRepository: AuthRepository) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current

    var isSignUp by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by rememberSaveable { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    // Which action is running, so only that button shows a spinner.
    var busy by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val loading = busy != null

    fun submit() {
        if (loading) return
        if (isSignUp && name.isBlank()) {
            error = "Enter your name."
            return
        }
        if (email.isBlank() || password.isBlank()) {
            error = "Enter your email and password."
            return
        }
        if (isSignUp && password.length < 8) {
            error = "Password must be at least 8 characters."
            return
        }
        focus.clearFocus()
        scope.launch {
            busy = "email"
            error = null
            val result = if (isSignUp) authRepository.signUp(email.trim(), password, name.trim())
            else authRepository.signIn(email.trim(), password)
            busy = null
            result.onSuccess {
                Toast.makeText(context, "Welcome, ${it.fullName}", Toast.LENGTH_SHORT).show()
            }.onFailure { err ->
                error = err.localizedMessage ?: "Couldn't sign in. Try again."
            }
        }
    }

    fun googleSignIn() {
        if (loading) return
        scope.launch {
            busy = "google"
            error = null
            val token = GoogleSignIn.requestIdToken(context)
            when {
                token.isSuccess -> authRepository.signInWithGoogle(token.getOrThrow())
                    .onSuccess { Toast.makeText(context, "Welcome, ${it.fullName}", Toast.LENGTH_SHORT).show() }
                    .onFailure { err -> error = err.localizedMessage ?: "Couldn't sign in with Google. Try again." }
                else -> token.exceptionOrNull()?.message?.takeIf { it.isNotBlank() }?.let { error = it }
            }
            busy = null
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().imePadding(),
        contentPadding = PaddingValues(start = Spacing.gutter, end = Spacing.gutter, bottom = Spacing.xl),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        item(key = "brand") {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.widthIn(max = 420.dp).padding(top = Spacing.xl, bottom = Spacing.xl)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ic_studymate_logo),
                    contentDescription = null,
                    modifier = Modifier
                        .size(72.dp)
                        .shadow(18.dp, RoundedCornerShape(Radius.card), ambientColor = AppTheme.colors.brandStart.copy(alpha = 0.35f), spotColor = AppTheme.colors.brandStart.copy(alpha = 0.5f))
                        .clip(RoundedCornerShape(Radius.card))
                )
                Spacer(Modifier.height(Spacing.lg))
                Text(
                    if (isSignUp) "Create your account" else "Welcome back",
                    style = MaterialTheme.typography.headlineMedium,
                    color = AppTheme.colors.textPrimary,
                    textAlign = TextAlign.Center
                )
                Spacer(Modifier.height(Spacing.xs))
                Text(
                    if (isSignUp) "Save your progress and notes, and study on any device."
                    else "Sign in to pick up where you left off.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = AppTheme.colors.textSecondary,
                    textAlign = TextAlign.Center
                )
            }
        }

        item(key = "form") {
            Column(
                Modifier.widthIn(max = 420.dp).fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                GoogleSignInButton(
                    onClick = ::googleSignIn,
                    enabled = !loading || busy == "google",
                    loading = busy == "google",
                    modifier = Modifier.fillMaxWidth()
                )
                OrDivider("or continue with email", Modifier.padding(vertical = Spacing.xs))
                if (isSignUp) {
                    SmTextField(
                        value = name,
                        onValueChange = { name = it; error = null },
                        label = "Full name",
                        imeAction = ImeAction.Next
                    )
                }
                SmTextField(
                    value = email,
                    onValueChange = { email = it; error = null },
                    label = "Email",
                    keyboardType = KeyboardType.Email,
                    imeAction = ImeAction.Next
                )
                SmTextField(
                    value = password,
                    onValueChange = { password = it; error = null },
                    label = "Password",
                    keyboardType = KeyboardType.Password,
                    imeAction = ImeAction.Done,
                    onDone = ::submit,
                    supporting = if (isSignUp) "At least 8 characters" else null,
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    trailing = {
                        IconButton(onClick = { showPassword = !showPassword }) {
                            Icon(
                                if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                contentDescription = if (showPassword) "Hide password" else "Show password",
                                tint = AppTheme.colors.textMuted
                            )
                        }
                    }
                )
                error?.let {
                    Text(
                        it,
                        style = MaterialTheme.typography.bodySmall,
                        color = AppTheme.colors.error,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(Radius.xs))
                            .background(AppTheme.colors.errorContainer)
                            .padding(horizontal = Spacing.sm, vertical = Spacing.xs)
                    )
                }
                PrimaryButton(
                    text = if (isSignUp) "Create account" else "Sign in",
                    onClick = ::submit,
                    enabled = !loading || busy == "email",
                    loading = busy == "email",
                    modifier = Modifier.fillMaxWidth().padding(top = Spacing.xxs).heightIn(min = 48.dp)
                )
                Row(
                    Modifier.fillMaxWidth().padding(top = Spacing.xs),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        if (isSignUp) "Already have an account?" else "New to NiyogNest?",
                        style = MaterialTheme.typography.bodyMedium,
                        color = AppTheme.colors.textSecondary
                    )
                    GhostButton(
                        text = if (isSignUp) "Sign in" else "Create an account",
                        onClick = { isSignUp = !isSignUp; error = null }
                    )
                }
                if (BuildConfig.DEBUG) {
                    GhostButton(
                        text = "Demo sign in (debug build only)",
                        contentColor = AppTheme.colors.textMuted,
                        onClick = {
                            if (!loading) scope.launch {
                                busy = "demo"
                                error = null
                                val result = authRepository.signInAsDemo()
                                busy = null
                                result.onFailure { err -> error = err.localizedMessage }
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }
    }
}

@Composable
private fun SmTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    keyboardType: KeyboardType = KeyboardType.Text,
    imeAction: ImeAction = ImeAction.Default,
    onDone: (() -> Unit)? = null,
    supporting: String? = null,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailing: (@Composable () -> Unit)? = null
) {
    val c = AppTheme.colors
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        singleLine = true,
        visualTransformation = visualTransformation,
        keyboardOptions = KeyboardOptions(
            keyboardType = keyboardType,
            imeAction = imeAction,
            capitalization = if (keyboardType == KeyboardType.Text) KeyboardCapitalization.Words else KeyboardCapitalization.None,
            autoCorrectEnabled = keyboardType == KeyboardType.Text
        ),
        keyboardActions = KeyboardActions(onDone = { onDone?.invoke() }),
        supportingText = supporting?.let { { Text(it) } },
        trailingIcon = trailing,
        shape = RoundedCornerShape(Radius.control),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = c.primary,
            unfocusedBorderColor = c.cardBorder,
            focusedLabelColor = c.primary,
            unfocusedLabelColor = c.textMuted,
            cursorColor = c.primary,
            focusedTextColor = c.textPrimary,
            unfocusedTextColor = c.textPrimary,
            focusedContainerColor = c.cardBackground,
            unfocusedContainerColor = c.cardBackground
        ),
        modifier = Modifier.fillMaxWidth()
    )
}
