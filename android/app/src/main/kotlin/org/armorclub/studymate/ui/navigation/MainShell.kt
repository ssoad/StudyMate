package org.armorclub.studymate.ui.navigation

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Login
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.AutoStories
import androidx.compose.material.icons.outlined.BrightnessAuto
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.ListAlt
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.MenuBook
import androidx.compose.material.icons.outlined.Newspaper
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Quiz
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Speed
import androidx.compose.material.icons.outlined.Style
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDrawerState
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.navigation.NavHostController
import kotlinx.coroutines.launch
import org.armorclub.studymate.R
import org.armorclub.studymate.data.model.LeaderboardEntry
import org.armorclub.studymate.data.repository.AuthRepository
import org.armorclub.studymate.data.repository.CourseRepository
import org.armorclub.studymate.data.repository.EnrollmentRepository
import org.armorclub.studymate.data.repository.PrepRepository
import org.armorclub.studymate.data.repository.ProgressRepository
import org.armorclub.studymate.data.repository.ThemeMode
import org.armorclub.studymate.data.repository.ThemeRepository
import org.armorclub.studymate.player.PlayerManager
import org.armorclub.studymate.ui.components.Hairline
import org.armorclub.studymate.ui.components.InitialsAvatar
import org.armorclub.studymate.ui.components.ListRow
import org.armorclub.studymate.ui.components.PrimaryButton
import org.armorclub.studymate.ui.components.SecondaryButton
import org.armorclub.studymate.ui.components.SmDialogCard
import org.armorclub.studymate.ui.components.smDrawerItemColors
import org.armorclub.studymate.ui.components.smNavBarItemColors
import org.armorclub.studymate.ui.components.PremiumLock
import org.armorclub.studymate.ui.components.rememberCanUse
import org.armorclub.studymate.ui.screens.CourseListScreen
import org.armorclub.studymate.ui.screens.PracticeHubScreen
import org.armorclub.studymate.ui.screens.PrepLibraryScreen
import org.armorclub.studymate.ui.screens.SignInRequiredScreen
import org.armorclub.studymate.ui.screens.ProfileScreen
import org.armorclub.studymate.ui.screens.QuizLaunchPayload
import org.armorclub.studymate.ui.screens.ResourcesScreen
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius
import org.armorclub.studymate.ui.theme.Spacing

private enum class Tab(val label: String, val icon: ImageVector) {
    Home("Home", Icons.Outlined.Home),
    Library("Library", Icons.Outlined.AutoStories),
    Practice("Practice", Icons.Outlined.Quiz),
    Resources("Jobs", Icons.Outlined.WorkOutline),
    Account("Account", Icons.Outlined.Person)
}

private enum class InfoDialog { Exams, Leaderboard, Discussion }

@Composable
internal fun MainShell(
    navController: NavHostController,
    courseRepository: CourseRepository,
    authRepository: AuthRepository,
    progressRepository: ProgressRepository,
    enrollmentRepository: EnrollmentRepository,
    prepRepository: PrepRepository,
    playerManager: PlayerManager,
    themeRepository: ThemeRepository,
    onLaunchQuiz: (QuizLaunchPayload) -> Unit,
    onOpenViva: () -> Unit,
    onOpenStudyPlans: () -> Unit,
    onOpenMyLearning: () -> Unit
) {
    var tab by rememberSaveable { mutableStateOf(Tab.Home) }
    var libraryTrack by rememberSaveable { mutableStateOf("learn") }
    var practiceTab by rememberSaveable { mutableStateOf("bank") }
    var practiceSubject by rememberSaveable { mutableStateOf("All") }
    var resourceSection by rememberSaveable { mutableStateOf("circulars") }
    var dialog by remember { mutableStateOf<InfoDialog?>(null) }
    val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val openDrawer: () -> Unit = { scope.launch { drawerState.open() } }
    fun closeDrawerThen(action: () -> Unit) {
        scope.launch { drawerState.close() }
        action()
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            val currentUser by authRepository.currentUser.collectAsState()
            val enrollments by enrollmentRepository.enrollments.collectAsState()
            val showVideoCourses = remember(currentUser, enrollments) {
                val u = currentUser
                val isAdmin = u != null && (
                    u.role.equals("admin", ignoreCase = true) ||
                    u.email.equals("admin@studymate.org", ignoreCase = true) ||
                    u.email.equals("admin@studymate.local", ignoreCase = true)
                )
                isAdmin || (u != null && enrollments.values.any { it.isApproved })
            }
            AppDrawer(
                authRepository = authRepository,
                themeRepository = themeRepository,
                prepRepository = prepRepository,
                currentTab = tab,
                showVideoCourses = showVideoCourses,
                onSelectTab = { t -> closeDrawerThen { tab = t } },
                onOpenLibraryTrack = { tr -> closeDrawerThen { libraryTrack = tr; tab = Tab.Library } },
                onOpenPracticeTab = { pTab -> closeDrawerThen { practiceTab = pTab; tab = Tab.Practice } },
                onOpenResourceSection = { sec -> closeDrawerThen { resourceSection = sec; tab = Tab.Resources } },
                onOpenViva = { closeDrawerThen(onOpenViva) },
                onOpenStudyPlans = { closeDrawerThen(onOpenStudyPlans) },
                onOpenMyLearning = { closeDrawerThen(onOpenMyLearning) },
                onOpenDialog = { d -> closeDrawerThen { dialog = d } },
                onOpenSettings = { closeDrawerThen { navController.navigate(Screen.Settings.route) } },
                onSignOut = { closeDrawerThen { authRepository.signOut() } }
            )
        }
    ) {
        Scaffold(
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            containerColor = AppTheme.colors.background,
            bottomBar = {
                Column {
                    Hairline()
                    NavigationBar(
                        containerColor = AppTheme.colors.bottomNavBackground,
                        tonalElevation = 0.dp
                    ) {
                        Tab.entries.forEach { t ->
                            NavigationBarItem(
                                selected = tab == t,
                                onClick = { tab = t },
                                icon = { Icon(t.icon, contentDescription = null) },
                                label = { Text(t.label, style = MaterialTheme.typography.labelSmall) },
                                colors = smNavBarItemColors()
                            )
                        }
                    }
                }
            }
        ) { innerPadding ->
            val signedInUser by authRepository.currentUser.collectAsState()
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(bottom = innerPadding.calculateBottomPadding())
            ) {
                AnimatedContent(
                    targetState = tab,
                    transitionSpec = { fadeIn(tween(160)) togetherWith fadeOut(tween(120)) },
                    label = "tab"
                ) { current ->
                    when (current) {
                        Tab.Home -> CourseListScreen(
                            courseRepository = courseRepository,
                            authRepository = authRepository,
                            enrollmentRepository = enrollmentRepository,
                            playerManager = playerManager,
                            onCourseClick = { navController.navigate(Screen.CourseDetail.createRoute(it)) },
                            onResumeLessonClick = { c, l -> navController.navigate(Screen.LessonPlayer.createRoute(c, l)) },
                            onProfileClick = { tab = Tab.Account },
                            onOpenDrawer = openDrawer,
                            prepRepository = prepRepository,
                            onOpenLibrary = { tr -> libraryTrack = tr; tab = Tab.Library },
                            onOpenPracticeTab = { pTab -> practiceSubject = "All"; practiceTab = pTab; tab = Tab.Practice },
                            onOpenViva = onOpenViva,
                            onOpenStudyPlans = onOpenStudyPlans,
                            onOpenResourcesSection = { sec -> resourceSection = sec; tab = Tab.Resources }
                        )
                        Tab.Library -> if (signedInUser == null) SignInRequiredScreen(
                            title = "Library",
                            subtitle = "Lessons, syllabus and notes",
                            icon = Icons.Outlined.MenuBook,
                            heading = "Sign in to open the Library",
                            body = "Lessons, the full syllabus and your reading progress are kept with your account.",
                            onOpenDrawer = openDrawer,
                            onSignIn = { tab = Tab.Account }
                        ) else PrepLibraryScreen(
                            prepRepository = prepRepository,
                            initialTrack = libraryTrack,
                            onOpenDrawer = openDrawer,
                            onOpenPracticeForSubject = { subj -> practiceSubject = subj; practiceTab = "bank"; tab = Tab.Practice }
                        )
                        Tab.Practice -> if (signedInUser == null) SignInRequiredScreen(
                            title = "Practice Hub",
                            subtitle = "Question bank, past papers and timed drills",
                            icon = Icons.Outlined.Quiz,
                            heading = "Sign in to start practising",
                            body = "The MCQ bank, past papers and mock tests need an account, so your scores and mistakes are saved.",
                            onOpenDrawer = openDrawer,
                            onSignIn = { tab = Tab.Account }
                        ) else PracticeHubScreen(
                            prepRepository = prepRepository,
                            initialTab = practiceTab,
                            initialSubject = practiceSubject,
                            onOpenDrawer = openDrawer,
                            onLaunchQuiz = onLaunchQuiz
                        )
                        Tab.Resources -> ResourcesScreen(
                            courseRepository = courseRepository,
                            authRepository = authRepository,
                            enrollmentRepository = enrollmentRepository,
                            onViewResource = { title, url -> navController.navigate(Screen.DocumentReader.createRoute(title, url)) },
                            onCourseClick = { navController.navigate(Screen.CourseDetail.createRoute(it)) },
                            onOpenDrawer = openDrawer,
                            prepRepository = prepRepository,
                            initialSection = resourceSection,
                            onOpenViva = onOpenViva,
                            onOpenPracticeTab = { pTab -> practiceTab = pTab; tab = Tab.Practice }
                        )
                        Tab.Account -> ProfileScreen(
                            authRepository = authRepository,
                            courseRepository = courseRepository,
                            themeRepository = themeRepository,
                            progressRepository = progressRepository,
                            enrollmentRepository = enrollmentRepository,
                            onNavigateToSettings = { navController.navigate(Screen.Settings.route) },
                            onSelectCourse = { navController.navigate(Screen.CourseDetail.createRoute(it)) },
                            onOpenDrawer = openDrawer
                        )
                    }
                }
            }
        }
    }

    when (dialog) {
        InfoDialog.Exams -> InfoDialogFrame(
            icon = Icons.Outlined.Assignment,
            title = "Practice exams",
            onDismiss = { dialog = null }
        ) {
            Text(
                "Mock tests for C, data structures, DBMS, digital logic, networks and OOP are in each module's question bank under Resources.",
                style = MaterialTheme.typography.bodyMedium,
                color = AppTheme.colors.textSecondary
            )
            Spacer(Modifier.height(Spacing.lg))
            PrimaryButton("Open question banks", onClick = { dialog = null; tab = Tab.Resources }, modifier = Modifier.fillMaxWidth())
        }
        InfoDialog.Leaderboard -> InfoDialogFrame(
            icon = Icons.Outlined.EmojiEvents,
            title = "Leaderboard",
            onDismiss = { dialog = null }
        ) {
            if (rememberCanUse("leaderboard")) LeaderboardList(courseRepository) else PremiumLock("leaderboard")
            Spacer(Modifier.height(Spacing.md))
            SecondaryButton("Close", onClick = { dialog = null }, modifier = Modifier.fillMaxWidth())
        }
        InfoDialog.Discussion -> InfoDialogFrame(
            icon = Icons.Outlined.Forum,
            title = "Discussion",
            onDismiss = { dialog = null }
        ) {
            Text(
                "Questions about a lecture? Add them to the lecture's notes, or contact the instructor through support.",
                style = MaterialTheme.typography.bodyMedium,
                color = AppTheme.colors.textSecondary
            )
            Spacer(Modifier.height(Spacing.lg))
            SecondaryButton("Got it", onClick = { dialog = null }, modifier = Modifier.fillMaxWidth())
        }
        null -> Unit
    }
}

@Composable
private fun AppDrawer(
    authRepository: AuthRepository,
    themeRepository: ThemeRepository,
    prepRepository: PrepRepository,
    currentTab: Tab,
    showVideoCourses: Boolean,
    onSelectTab: (Tab) -> Unit,
    onOpenLibraryTrack: (String) -> Unit,
    onOpenPracticeTab: (String) -> Unit,
    onOpenResourceSection: (String) -> Unit,
    onOpenViva: () -> Unit,
    onOpenStudyPlans: () -> Unit,
    onOpenMyLearning: () -> Unit,
    onOpenDialog: (InfoDialog) -> Unit,
    onOpenSettings: () -> Unit,
    onSignOut: () -> Unit
) {
    val user by authRepository.currentUser.collectAsState()
    val isLoggedIn by authRepository.isLoggedIn.collectAsState()
    val themeMode by themeRepository.themeMode.collectAsState()
    val prepCourses by prepRepository.courseSummaries.collectAsState()

    LaunchedEffect(Unit) {
        prepRepository.getCourseSummaries()
    }

    ModalDrawerSheet(
        drawerContainerColor = AppTheme.colors.drawerBackground,
        drawerContentColor = AppTheme.colors.textPrimary,
        drawerShape = RoundedCornerShape(topEnd = Radius.sheet, bottomEnd = Radius.sheet)
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(vertical = Spacing.md)
        ) {
            Row(
                Modifier.padding(horizontal = Spacing.lg, vertical = Spacing.xs),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ic_studymate_logo),
                    contentDescription = null,
                    modifier = Modifier.size(28.dp).clip(RoundedCornerShape(Radius.xs))
                )
                Spacer(Modifier.width(Spacing.sm))
                Text("NiyogNest", style = MaterialTheme.typography.titleLarge)
            }

            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(horizontal = Spacing.sm, vertical = Spacing.xs)
                    .clip(RoundedCornerShape(Radius.control))
                    .clickable { onSelectTab(Tab.Account) }
                    .padding(Spacing.sm),
                verticalAlignment = Alignment.CenterVertically
            ) {
                InitialsAvatar(user?.fullName ?: "Guest", size = 40.dp)
                Spacer(Modifier.width(Spacing.sm))
                Column(Modifier.weight(1f)) {
                    Text(user?.fullName ?: "Guest", style = MaterialTheme.typography.titleSmall)
                    Text(
                        user?.email ?: "Sign in to sync your progress",
                        style = MaterialTheme.typography.bodySmall,
                        color = AppTheme.colors.textSecondary,
                        maxLines = 1
                    )
                }
            }

            Hairline(Modifier.padding(vertical = Spacing.xs))

            DrawerItem("Home", Icons.Outlined.Home, currentTab == Tab.Home) { onSelectTab(Tab.Home) }

            DrawerGroupLabel("LEARN")
            if (showVideoCourses) {
                DrawerItem("My Video Courses", Icons.Outlined.MenuBook, onClick = onOpenMyLearning)
            }
            DrawerItem("Study Plan", Icons.Outlined.CalendarToday, onClick = onOpenStudyPlans)
            DrawerItem("Syllabus", Icons.Outlined.ListAlt) { onOpenLibraryTrack("syllabus") }
            val navCourses = prepCourses.filter { it.showInNav }
            if (navCourses.isEmpty()) {
                DrawerItem("Study Contents", Icons.Outlined.AutoStories, currentTab == Tab.Library) { onOpenLibraryTrack("learn") }
            } else {
                navCourses.forEach { course ->
                    DrawerItem(
                        label = course.title,
                        icon = if (course.isCrash) Icons.Outlined.LocalFireDepartment else Icons.Outlined.AutoStories,
                        selected = currentTab == Tab.Library && !course.isCrash,
                        badge = if (course.isCrash && course.lessonCount > 0) "${course.lessonCount}" else null
                    ) { onOpenLibraryTrack(course.key) }
                }
            }
            DrawerItem("News & Digests", Icons.Outlined.Newspaper) { onOpenResourceSection("digests") }

            DrawerGroupLabel("PRACTICE")
            DrawerItem("MCQ", Icons.Outlined.Quiz, currentTab == Tab.Practice) { onOpenPracticeTab("bank") }
            DrawerItem("Written", Icons.Outlined.EditNote) { onOpenPracticeTab("written") }
            DrawerItem("Question Bank", Icons.Outlined.Layers) { onOpenPracticeTab("past") }
            DrawerItem("Mock Test", Icons.Outlined.Timer) { onOpenPracticeTab("models") }
            DrawerItem("Live Exams", Icons.Outlined.Quiz) { onOpenPracticeTab("live") }
            DrawerItem("My Mistakes", Icons.Outlined.WarningAmber) { onOpenPracticeTab("mistakes") }
            DrawerItem("Maths Speed Drill", Icons.Outlined.Speed) { onOpenPracticeTab("speed") }
            DrawerItem("Viva Preparation", Icons.Outlined.Style, onClick = onOpenViva)

            DrawerGroupLabel("COMMUNITY")
            DrawerItem("Jobs & Circulars", Icons.Outlined.WorkOutline, currentTab == Tab.Resources) { onOpenResourceSection("circulars") }
            DrawerItem("Course Files", Icons.Outlined.Folder) { onOpenResourceSection("files") }
            DrawerItem("Leaderboard", Icons.Outlined.EmojiEvents) { onOpenDialog(InfoDialog.Leaderboard) }
            DrawerItem("Discussion", Icons.Outlined.Forum) { onOpenDialog(InfoDialog.Discussion) }

            Hairline(Modifier.padding(vertical = Spacing.xs))

            DrawerItem(
                label = "Theme",
                icon = when (themeMode) {
                    ThemeMode.LIGHT -> Icons.Outlined.LightMode
                    ThemeMode.SYSTEM -> Icons.Outlined.BrightnessAuto
                    else -> Icons.Outlined.DarkMode
                },
                badge = themeMode.title,
                onClick = { themeRepository.toggleTheme() }
            )
            DrawerItem("Settings", Icons.Outlined.Settings, onClick = onOpenSettings)
            if (isLoggedIn) {
                DrawerItem("Sign out", Icons.AutoMirrored.Outlined.Logout, onClick = onSignOut)
            } else {
                DrawerItem("Sign in", Icons.AutoMirrored.Outlined.Login) { onSelectTab(Tab.Account) }
            }
        }
    }
}

@Composable
private fun DrawerGroupLabel(title: String) {
    Text(
        text = title,
        style = MaterialTheme.typography.labelSmall,
        color = AppTheme.colors.textMuted,
        modifier = Modifier.padding(start = Spacing.lg, top = Spacing.sm, bottom = 2.dp)
    )
}

@Composable
private fun DrawerItem(
    label: String,
    icon: ImageVector,
    selected: Boolean = false,
    badge: String? = null,
    onClick: () -> Unit
) {
    NavigationDrawerItem(
        icon = { Icon(icon, contentDescription = null) },
        label = { Text(label, style = MaterialTheme.typography.bodyLarge) },
        badge = badge?.let { { Text(it, style = MaterialTheme.typography.labelMedium, color = AppTheme.colors.textSecondary) } },
        selected = selected,
        onClick = onClick,
        shape = RoundedCornerShape(Radius.control),
        colors = smDrawerItemColors(),
        modifier = Modifier.padding(horizontal = Spacing.sm).height(48.dp)
    )
}

@Composable
private fun InfoDialogFrame(
    icon: ImageVector,
    title: String,
    onDismiss: () -> Unit,
    content: @Composable () -> Unit
) {
    Dialog(onDismissRequest = onDismiss) {
        SmDialogCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(icon, contentDescription = null, tint = AppTheme.colors.textSecondary, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(Spacing.xs))
                Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            }
            Spacer(Modifier.height(Spacing.sm))
            content()
        }
    }
}

@Composable
private fun LeaderboardList(courseRepository: CourseRepository) {
    var entries by remember { mutableStateOf<List<LeaderboardEntry>?>(null) }
    LaunchedEffect(Unit) { entries = courseRepository.getLeaderboard(10) }

    val list = entries
    when {
        list == null -> Box(Modifier.fillMaxWidth().height(120.dp), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(24.dp), color = AppTheme.colors.primary)
        }
        list.isEmpty() -> Text(
            "The leaderboard isn't available right now. Check your connection and try again.",
            style = MaterialTheme.typography.bodyMedium,
            color = AppTheme.colors.textSecondary
        )
        else -> Column(verticalArrangement = Arrangement.spacedBy(0.dp)) {
            list.forEachIndexed { i, e ->
                ListRow(
                    title = e.fullName?.takeIf { it.isNotBlank() } ?: "Student",
                    showDivider = i != list.lastIndex,
                    leading = {
                        Text(
                            "${i + 1}",
                            style = MaterialTheme.typography.titleSmall,
                            color = if (i < 3) AppTheme.colors.primary else AppTheme.colors.textMuted,
                            modifier = Modifier.width(20.dp)
                        )
                    },
                    trailing = {
                        Text("${e.points} pts", style = MaterialTheme.typography.labelMedium, color = AppTheme.colors.textSecondary)
                    }
                )
            }
        }
    }
}
