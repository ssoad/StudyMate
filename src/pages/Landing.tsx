import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Download,
  Flame,
  Layers,
  PlayCircle,
  Quote,
  Smartphone,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import { MarketingShell } from '../components/marketing/MarketingShell';
import { PricingCardsSection } from '../components/marketing/PricingCardsSection';
import { buttonClass } from '../components/Button';
import { APK_URL, detectPlatform, useAndroidRelease } from '../lib/appRelease';
import { dataService, type Course } from '../lib/dataService';
import { formatTaka } from '../lib/paymentAccounts';
import { prepService } from '../lib/prepService';
import {
  DEFAULT_MARKETING_CONFIG,
  DEFAULT_PRICING_PLANS,
  pricingService,
  type BillingCycle,
  type PricingPlan,
  type SiteMarketingConfig,
} from '../lib/pricingService';
import type { PrepDashboardSummary } from '../types/prep';

const BENTO_FEATURES = [
  {
    icon: CalendarDays,
    slug: 'study-plans',
    tone: 'text-[var(--primary)] bg-[var(--primary-soft)]',
    badge: '21 Official Tracks',
    title: 'Personalized Study Roadmaps',
    body: 'Track-specific daily schedules for Bank, BPSC, BUET-set, NTRCA, Govt IT, and BB AD (ICT) — with 8 focused sittings per day and exam countdowns.',
  },
  {
    icon: Target,
    slug: 'mcq-bank',
    tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12',
    badge: '20,398+ Questions',
    title: 'Verified MCQ, Written & Mock Engine',
    body: 'Instant answer grading, rich explanations, negative-mark exam simulation (-0.25), Speed Drills, and automatic Mistake Recovery queues.',
  },
  {
    icon: PlayCircle,
    slug: 'video-courses',
    tone: 'text-amber-600 dark:text-amber-400 bg-amber-500/12',
    badge: 'Web + Mobile',
    title: 'HD Video Courses & Lecture Notes',
    body: 'Structured video cohorts with chapter-wise PDFs, timestamps, bookmarks, and seamless resume positions across devices.',
  },
  {
    icon: BookOpen,
    slug: 'library',
    tone: 'text-sky-600 dark:text-sky-400 bg-sky-500/12',
    badge: 'EN / BN · Crash Course',
    title: 'Study Library & AD (ICT) Crash Course',
    body: 'Concept articles with rendered diagrams, bilingual Bengali summaries, and 250 active-recall Viva flashcards ready for interview prep.',
  },
  {
    icon: Briefcase,
    slug: 'viva-career',
    tone: 'text-rose-600 dark:text-rose-400 bg-rose-500/12',
    badge: 'Live Alerts',
    title: 'Job Circulars & Daily Digests',
    body: 'Track open IT recruitment deadlines, circular timelines, and daily PDF GK briefings inside the same study hub.',
  },
  {
    icon: Smartphone,
    slug: 'android-sync',
    tone: 'text-purple-600 dark:text-purple-400 bg-purple-500/12',
    badge: 'Native Android',
    title: 'Android Companion App with Sync',
    body: 'Study anywhere on Android with offline downloaded lectures, daily sitting checklists, and synchronized quiz analytics.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Choose your exam track & current stage',
    body: 'Pick Bank IT, BPSC, BUET-set, Govt, or BB AD (ICT), set your exam date, and calibrate intensity from Foundation to Viva.',
  },
  {
    step: '02',
    title: 'Execute 8 focused daily sittings',
    body: 'Every day breaks down readings, verified MCQs, written prompts, and revision into concrete 30–60 minute blocks.',
  },
  {
    step: '03',
    title: 'Simulate exams & patch mistakes',
    body: 'Run weighted mocks matching actual exam section distributions, then review every missed question until accuracy crosses 85%.',
  },
];

export function Landing() {
  const isAndroid = detectPlatform() === 'android';
  const release = useAndroidRelease();

  const [config, setConfig] = useState<SiteMarketingConfig>(DEFAULT_MARKETING_CONFIG);
  const [plans, setPlans] = useState<PricingPlan[]>(DEFAULT_PRICING_PLANS);
  const [cycle, setCycle] = useState<BillingCycle>(DEFAULT_MARKETING_CONFIG.default_cycle);
  const [summary, setSummary] = useState<PrepDashboardSummary | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [previewTab, setPreviewTab] = useState<'plan' | 'practice' | 'library'>('plan');

  useEffect(() => {
    document.title = 'StudyMate | Structured Exam Preparation & Video Cohorts';
    pricingService.getPublicData().then(({ plans: loadedPlans, config: loadedConfig }) => {
      setPlans(loadedPlans);
      setConfig(loadedConfig);
      setCycle(loadedConfig.default_cycle || 'quarterly');
    });
    prepService.getDashboardSummary().then((s) => setSummary(s));
    dataService.getCourses().then((list) => setCourses(list.slice(0, 3)));
  }, []);

  const statsStrip = [
    { label: 'Verified & Past MCQs', value: summary?.mcqsTotal ? `${summary.mcqsTotal.toLocaleString()}+` : '20,398+' },
    { label: 'Written Questions', value: summary?.writtenTotal ? `${summary.writtenTotal.toLocaleString()}+` : '7,283+' },
    { label: 'Past Exam & Mock Papers', value: summary?.papersTotal ? `${summary.papersTotal.toLocaleString()}` : '397' },
    { label: 'Library Lessons', value: summary?.lessonsTotal ? `${summary.lessonsTotal.toLocaleString()}` : '451' },
    { label: 'Official Study Roadmaps', value: summary?.officialPlansCount ? `${summary.officialPlansCount}` : '21' },
    { label: 'Viva Prep Flashcards', value: summary?.vivaTotal ? `${summary.vivaTotal}` : '250' },
  ];

  return (
    <MarketingShell config={config}>
      {/* ================================================================
          HERO SECTION
      ================================================================ */}
      <section className="relative overflow-hidden border-b border-[var(--border)] bg-gradient-to-b from-[var(--primary)]/8 via-[var(--background)] to-[var(--background)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[760px] -translate-x-1/2 rounded-full bg-[var(--primary)]/14 blur-3xl"
        />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-12 pb-16 sm:pt-20 sm:pb-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6">
              {config.hero_badge && (
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-3.5 py-1 text-xs font-semibold text-[var(--primary)]">
                  <Sparkles size={13} />
                  <span>{config.hero_badge}</span>
                </div>
              )}

              <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-main)] sm:text-5xl sm:leading-[1.1]">
                {config.hero_title}
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-[var(--text-muted)] max-w-xl">
                {config.hero_subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={config.hero_primary_cta_href || '/login?mode=signup'}
                  className={buttonClass('primary', 'lg', 'shadow-lg shadow-[var(--primary)]/20 rounded-2xl')}
                >
                  {config.hero_primary_cta_label || 'Start Free Preparation'} <ArrowRight size={17} />
                </Link>
                <Link
                  to={config.hero_secondary_cta_href || '/features'}
                  className={buttonClass('secondary', 'lg', 'rounded-2xl')}
                >
                  {config.hero_secondary_cta_label || 'Explore Features'}
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-500" /> Free 21-track roadmaps
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-500" /> Web & Android sync
                </span>
                {release && (
                  <a
                    href={APK_URL}
                    download
                    className={
                      isAndroid
                        ? buttonClass('secondary', 'sm', '!rounded-xl')
                        : 'inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] hover:underline'
                    }
                  >
                    <Download size={14} />
                    Android App v{release.versionName}
                  </a>
                )}
              </div>
            </div>

            {/* Right Interactive Product Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden">
                {/* Mock Window Chrome & Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-hover)]/60 px-4 py-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                  </div>
                  <div role="tablist" aria-label="Workspace preview" className="flex items-center gap-1">
                    {[
                      { id: 'plan' as const, label: 'Study Plan' },
                      { id: 'practice' as const, label: 'Mock & MCQ' },
                      { id: 'library' as const, label: 'Library' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={previewTab === t.id}
                        onClick={() => setPreviewTab(t.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          previewTab === t.id
                            ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Preview Body */}
                <div className="p-5 sm:p-6 space-y-4">
                  {previewTab === 'plan' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                            <Flame size={13} /> Today · Day 14 of 120
                          </div>
                          <h2 className="mt-1 text-base font-bold text-[var(--text-main)]">
                            Bangladesh Bank: Assistant Director (ICT)
                          </h2>
                          <p className="text-xs text-[var(--text-muted)]">
                            Phase 1 · Core Architecture & Data Structures · Exam in 42 days
                          </p>
                        </div>
                        <span className="rounded-xl bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                          6 / 8 Done
                        </span>
                      </div>

                      {/* Mini 4x2 Sitting Tiles matching real StudyMate Hub */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { n: 'S1', name: 'Normalization', type: 'Lesson', cls: 'border-b-2 border-b-[var(--primary)]', done: true },
                          { n: 'S2', name: 'SQL Queries', type: '30 MCQs', cls: 'border-b-2 border-b-[var(--primary)]', done: true },
                          { n: 'S3', name: 'Normalization', type: 'Written', cls: 'border-b-2 border-b-amber-500', done: true },
                          { n: 'S4', name: 'Arithmetic', type: 'Lesson', cls: 'border-b-2 border-b-amber-500', done: false },
                          { n: 'S5', name: 'English Idioms', type: '25 MCQs', cls: 'border-b-2 border-b-amber-500', done: false },
                          { n: 'S6', name: 'BGP & Routing', type: 'Past Qs', cls: 'border-b-2 border-b-[var(--primary)]', done: false },
                          { n: 'S7', name: 'Mistakes', type: 'Review', cls: 'border-b-2 border-b-emerald-500', done: false },
                          { n: 'S8', name: 'Weekly Mock', type: '100 Qs', cls: 'border-b-2 border-b-emerald-500', done: false },
                        ].map((s) => (
                          <div
                            key={s.n}
                            className={`rounded-xl border border-[var(--border)] bg-[var(--background)] p-2.5 ${s.cls} ${
                              s.done ? 'opacity-80' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] font-bold">
                              <span className="text-[var(--text-muted)]">{s.n}</span>
                              {s.done ? (
                                <CheckCircle2 size={12} className="text-emerald-500" />
                              ) : (
                                <span className="text-[var(--primary)]">{s.type}</span>
                              )}
                            </div>
                            <div className="mt-1 truncate text-xs font-semibold text-[var(--text-main)]">
                              {s.name}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/50 px-3.5 py-2.5 text-xs">
                        <span className="text-[var(--text-muted)]">Weightage: IT 78% · Maths 11% · GK 9% · Writing 2%</span>
                        <Link to="/study-plan" className="font-semibold text-[var(--primary)] hover:underline shrink-0">
                          Explore Plans →
                        </Link>
                      </div>
                    </div>
                  )}

                  {previewTab === 'practice' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                          <Timer size={12} /> Timed Mock · -0.25 Negative Mark
                        </span>
                        <span className="font-mono text-xs font-bold text-[var(--text-main)] tabular-nums">44:18 remaining</span>
                      </div>
                      <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 space-y-3">
                        <p className="text-sm font-semibold text-[var(--text-main)]">
                          Which normal form eliminates transitive functional dependencies on a candidate key?
                        </p>
                        <div className="grid sm:grid-cols-2 gap-2 text-xs">
                          <div className="rounded-xl border border-[var(--border)] px-3 py-2 text-[var(--text-muted)]">A. 1NF (First Normal Form)</div>
                          <div className="rounded-xl border border-[var(--border)] px-3 py-2 text-[var(--text-muted)]">B. 2NF (Partial Dependency)</div>
                          <div className="rounded-xl border border-emerald-500 bg-emerald-500/12 px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-300">
                            C. 3NF (Third Normal Form) ✓
                          </div>
                          <div className="rounded-xl border border-[var(--border)] px-3 py-2 text-[var(--text-muted)]">D. Unnormalized Form</div>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Explanation unlocked automatically after each selection, synced with your Mistake Recovery queue.
                        </p>
                      </div>
                    </div>
                  )}

                  {previewTab === 'library' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="badge badge-primary">AD (ICT) Crash Course</span>
                        <span className="text-xs font-medium text-[var(--text-muted)]">EN + BN Toggle · 250 Viva Cards</span>
                      </div>
                      <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-main)]">
                          <Layers size={14} className="text-[var(--primary)]" /> OSI vs TCP/IP Encapsulation & Subnetting
                        </div>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          High-yield architectural diagrams, CIDR subnetting cheat sheets, SQL join comparisons, and direct Practice Bank links on every chapter.
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                          <span className="rounded-lg border border-[var(--border)] px-2.5 py-1 font-medium">371+ Computer MCQs</span>
                          <span className="rounded-lg border border-[var(--border)] px-2.5 py-1 font-medium">83 Written Prompts</span>
                          <span className="rounded-lg border border-[var(--border)] px-2.5 py-1 font-medium">Past Paper Links</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          LIVE METRICS TRUST STRIP
      ================================================================ */}
      <section className="border-b border-[var(--border)] bg-[var(--surface)]/50">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6">
            {statsStrip.map((st) => (
              <div key={st.label} className="space-y-1">
                <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--primary)] tabular-nums">
                  {st.value}
                </div>
                <div className="text-xs font-medium text-[var(--text-muted)]">{st.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================
          FEATURES BENTO GRID
      ================================================================ */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
              Complete Prep Operating System
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-main)]">
              Built to replace scattered PDFs, playlists, and sheets.
            </h2>
          </div>
          <Link to="/features" className={buttonClass('secondary', 'sm', 'self-start sm:self-auto shrink-0')}>
            All features in detail <ArrowRight size={14} />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {BENTO_FEATURES.map(({ icon: Icon, slug, tone, badge, title, body }) => (
            <Link
              key={slug}
              to={`/features#${slug}`}
              className="mwg-scroll-reveal group flex flex-col justify-between rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 hover:border-[var(--primary)]/60 hover:shadow-md transition-all"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-5">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${tone}`}>
                    <Icon size={20} />
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--background)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                    {badge}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{body}</p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)]">
                Inspect workflow <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ================================================================
          HOW IT WORKS
      ================================================================ */}
      <section className="border-y border-[var(--border)] bg-[var(--surface)]/45">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 space-y-10">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Guided Method</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-main)]">
              From overwhelmed syllabus to daily execution in 60 seconds.
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {WORKFLOW_STEPS.map((w) => (
              <div
                key={w.step}
                className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--primary-soft)] font-mono text-xs font-bold text-[var(--primary)]">
                  {w.step}
                </span>
                <h3 className="text-base font-bold text-[var(--text-main)]">{w.title}</h3>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">{w.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================
          ADMIN-CONFIGURABLE PRICING PREVIEW
      ================================================================ */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
            Flexible Plans & Cohort Access
          </span>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-main)]">
            Start free. Upgrade when you need the full bank & video cohorts.
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-muted)]">
            Transparent pricing managed directly from the Admin Panel, with bKash, Nagad & Bank transfer support.
          </p>
        </div>

        <PricingCardsSection
          plans={plans}
          config={config}
          cycle={cycle}
          onCycleChange={setCycle}
          compact
        />

        <div className="text-center">
          <Link to="/pricing" className={buttonClass('secondary', 'md', 'rounded-2xl')}>
            See full feature comparison matrix & checkout <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ================================================================
          VIDEO COURSES SPOTLIGHT (REAL COURSES FROM DB)
      ================================================================ */}
      {courses.length > 0 && (
        <section className="border-t border-[var(--border)] bg-[var(--surface)]/45">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                  Instructor-Led Courses
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-main)]">
                  Structured Video Cohorts
                </h2>
              </div>
              <Link to="/courses" className={buttonClass('secondary', 'sm')}>
                Browse all courses <ArrowRight size={14} />
              </Link>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {courses.map((course) => (
                <Link
                  key={course.id}
                  to={`/courses/${course.id}`}
                  className="group flex flex-col justify-between rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--primary)]/60 hover:shadow-md transition-all"
                >
                  <div>
                    <div className="aspect-video w-full bg-[var(--surface-hover)] relative overflow-hidden">
                      {course.thumbnail_url ? (
                        <img
                          src={course.thumbnail_url}
                          alt={course.title}
                          className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[var(--text-muted)]">
                          <PlayCircle size={36} />
                        </div>
                      )}
                      {course.category && (
                        <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                          {course.category}
                        </span>
                      )}
                    </div>
                    <div className="p-5 space-y-2">
                      <h3 className="text-base font-bold text-[var(--text-main)] group-hover:text-[var(--primary)] line-clamp-2">
                        {course.title}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2">{course.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--border)] px-5 py-3.5 text-xs">
                    <span className="font-bold text-sm text-[var(--text-main)]">
                      {(course.price ?? 0) > 0 ? formatTaka(course.price ?? 0) : 'Free Access'}
                    </span>
                    <span className="font-semibold text-[var(--primary)]">View curriculum →</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ================================================================
          TESTIMONIALS & ACCESSIBLE FAQ PREVIEW
      ================================================================ */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24 space-y-16">
        {config.testimonials.length > 0 && (
          <div className="space-y-8">
            <div className="text-center max-w-xl mx-auto space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                Built With Candidates
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-main)]">
                Designed around real daily study constraints
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {config.testimonials.slice(0, 3).map((item, idx) => (
                <figure
                  key={`${item.name}-${idx}`}
                  className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Quote size={18} className="text-[var(--primary)] opacity-75" />
                      {item.badge && (
                        <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <blockquote className="text-sm leading-relaxed text-[var(--text-main)]">
                      "{item.quote}"
                    </blockquote>
                  </div>
                  <figcaption className="border-t border-[var(--border)] pt-3">
                    <div className="text-sm font-bold text-[var(--text-main)]">{item.name}</div>
                    <div className="text-xs text-[var(--text-muted)]">{item.role}</div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}

        {/* Native <details> FAQ Preview */}
        {config.faqs.length > 0 && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-main)]">
                  Quick Answers
                </h2>
                <p className="text-sm text-[var(--text-muted)] mt-1">
                  Everything about accounts, pricing, and offline sync.
                </p>
              </div>
              <Link to="/faq" className="text-sm font-semibold text-[var(--primary)] hover:underline">
                View all FAQs →
              </Link>
            </div>

            <div className="mwg-accordion space-y-3">
              {config.faqs.slice(0, 4).map((faq, idx) => (
                <details key={`landing-faq-${idx}`}>
                  <summary>{faq.q}</summary>
                  <div className="px-5 pb-4 pt-1 text-sm leading-relaxed text-[var(--text-muted)]">
                    {faq.a}
                  </div>
                </details>
              ))}
            </div>
          </div>
        )}

        {/* Bottom CTA Card */}
        <div className="rounded-3xl border border-[var(--primary)]/30 bg-gradient-to-br from-[var(--primary)]/14 via-[var(--surface)] to-emerald-500/8 p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-lg">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-main)]">
              Ready to organize every study sitting?
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-muted)]">
              Create your free account in 10 seconds, pick an official roadmap or video cohort, and start Day 1 today.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link to="/login?mode=signup" className={buttonClass('primary', 'lg', 'rounded-2xl')}>
              Start Free Account <ArrowRight size={17} />
            </Link>
            <Link to="/pricing" className={buttonClass('secondary', 'lg', 'rounded-2xl')}>
              Compare Pricing
            </Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
