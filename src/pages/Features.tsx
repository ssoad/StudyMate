import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Download,
  PlayCircle,
  Smartphone,
  Target,
  Zap,
} from 'lucide-react';
import { MarketingShell } from '../components/marketing/MarketingShell';
import { buttonClass } from '../components/Button';
import { APK_URL, useAndroidRelease } from '../lib/appRelease';
import {
  DEFAULT_MARKETING_CONFIG,
  pricingService,
  type SiteMarketingConfig,
} from '../lib/pricingService';
import { useCanSeeVideoCourses } from '../lib/access';
import { useAuthStore } from '../store/authStore';

interface DeepFeature {
  id: string;
  badge: string;
  title: string;
  summary: string;
  bullets: string[];
  ctaLabel: string;
  ctaHref: string;
  icon: typeof CalendarDays;
  mockCard: {
    label: string;
    metric: string;
    items: string[];
  };
}

const DEEP_FEATURES: DeepFeature[] = [
  {
    id: 'study-plans',
    badge: '21 Official Tracks',
    title: 'Personalized Study Roadmaps & Daily Sittings',
    summary:
      'Pick from 21 structured plans covering Bank Officer/IT, BPSC Non-Cadre, BUET-set patterns, NTRCA, Govt ICT, and Bangladesh Bank AD (ICT).',
    bullets: [
      'Stage selector ("Where are you now?") adapts to Foundation, Applied, Preli Fixed, Written, or Viva',
      '8 bite-sized sittings per day color-coded by Tech, Non-Tech, and Timed Mock/Review',
      'Custom Plan Editor with Excel/CSV schedule import & instant team share codes',
    ],
    ctaLabel: 'Browse Study Plans',
    ctaHref: '/study-plan',
    icon: CalendarDays,
    mockCard: {
      label: 'Active Hub · Day 14',
      metric: '8 Sittings / Day',
      items: ['Inline Lessons + Return Pill', 'Chapter MCQ Drills', 'Written Prompts & Models', 'Weekly Weighted Mocks'],
    },
  },
  {
    id: 'mcq-bank',
    badge: '20,398+ Verified Questions',
    title: 'MCQ Bank, Written Guides & Past Question Simulator',
    summary:
      'Stop jumping between disconnected PDF keys. Practice topic-by-topic or sit full 100-question negative-mark mocks.',
    bullets: [
      'Verified MCQ keys with step-by-step explanations and Focus Mode keyboard shortcuts',
      '7,283+ Written prompts paired with structured engineering & CS model guides',
      '358 past recruitment papers + 39 live mocks + automatic Mistake Recovery queue',
    ],
    ctaLabel: 'Open Practice Hub',
    ctaHref: '/exams?tab=bank',
    icon: Target,
    mockCard: {
      label: 'Exam Simulator',
      metric: '397 Papers',
      items: ['Timer + Question Navigator', '-0.25 Negative Marking', '20-Min Maths Speed Drill', 'Bookmark & Mistake Filters'],
    },
  },
  {
    id: 'library',
    badge: 'Bilingual EN + BN',
    title: 'Structured Library, Diagrams & AD (ICT) Crash Course',
    summary:
      'Read focused CS, Networking, DBMS, OS, Software Engineering, Bangla, English, and Maths notes with zero clutter.',
    bullets: [
      '397 Core Library articles plus 54 high-yield Bangladesh Bank AD (ICT) Crash Course lessons',
      'Crisp inline SVG architecture & network diagrams rendered cleanly in Light & AMOLED Dark themes',
      '250 active-recall Viva flashcards categorized by technical panel difficulty',
    ],
    ctaLabel: 'Explore Library',
    ctaHref: '/library',
    icon: BookOpen,
    mockCard: {
      label: 'Interactive Knowledge Base',
      metric: '451+ Lessons',
      items: ['Syllabus Topic Frequency', 'Rendered Technical SVGs', 'Linked Past Exam Questions', 'Viva Flashcards (250)'],
    },
  },
  {
    id: 'video-courses',
    badge: 'HD Cohorts',
    title: 'Video Courses with Timestamped Notes & Handouts',
    summary:
      'Learn complex algorithms, SQL optimization, and system design directly from structured video playlists.',
    bullets: [
      'Resume exact playback position automatically across Web browser and Android app',
      'Per-lesson markdown notes, downloadable lecture slides, and instant Speed/Chapter controls',
      'Free preview lessons on published cohorts before committing to enrollment',
    ],
    ctaLabel: 'Browse Video Courses',
    ctaHref: '/courses',
    icon: PlayCircle,
    mockCard: {
      label: 'Cohort Classroom',
      metric: 'Auto-Resume',
      items: ['Module Playlist Tree', 'Downloadable PDF Slides', 'Timestamped Personal Notes', 'Exam Checkpoints'],
    },
  },
  {
    id: 'viva-career',
    badge: 'Career Readiness',
    title: 'Viva Board Prep, Job Circulars & Daily Digests',
    summary:
      'Everything from written qualification to final interview — monitor real circular deadlines and revise daily briefs.',
    bullets: [
      'Active & upcoming Bangladesh Bank, BPSC, and Govt IT circulars with fee/apply timelines',
      'Daily current affairs PDF digests readable inline or offline',
      'Discussion forum & global leaderboard to benchmark mock scores with peers',
    ],
    ctaLabel: 'Explore Resources',
    ctaHref: '/resources?tab=circulars',
    icon: Briefcase,
    mockCard: {
      label: 'Career & Briefings',
      metric: '28+ Digests',
      items: ['Open Job Deadlines', '250 Technical Viva Q&A', 'Daily PDF Briefings', 'Community File Sharing'],
    },
  },
  {
    id: 'android-sync',
    badge: 'Native Android App',
    title: 'Offline-Capable Android Companion App',
    summary:
      'Built in native Kotlin + Jetpack Compose with pure #000000 AMOLED Dark support and local ExoPlayer caching.',
    bullets: [
      'Take your 120-day roadmap, MCQ sprints, and downloaded lessons anywhere without internet',
      'One-tap sign-in shares the exact same progress database with Web',
      'Download latest signed APK directly with automatic in-app release notices',
    ],
    ctaLabel: 'See Pricing & Access',
    ctaHref: '/pricing',
    icon: Smartphone,
    mockCard: {
      label: 'Android Compose App',
      metric: 'Web ↔ Mobile Sync',
      items: ['AMOLED Dark Mode', 'Offline Video Caching', 'Full Study Plan Sittings', 'Speed Drill & Past Papers'],
    },
  },
];

function FeaturesBody({ config }: { config: SiteMarketingConfig }) {
  const { user } = useAuthStore();
  const canSeeVideoCourses = useCanSeeVideoCourses();
  const release = useAndroidRelease();
  const features = canSeeVideoCourses
    ? DEEP_FEATURES
    : DEEP_FEATURES.filter((f) => f.id !== 'video-courses');

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-16">
      {/* Header */}
      <header className="max-w-3xl space-y-4">
        <span className="badge badge-primary">Platform Capabilities</span>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--text-main)]">
          Every tool required for consistent daily exam preparation.
        </h1>
        <p className="text-base sm:text-lg text-[var(--text-muted)]">
          {config.hero_subtitle}
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          {features.map((f) => (
            <a
              key={f.id}
              href={`#${f.id}`}
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--text-main)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
            >
              {f.badge}
            </a>
          ))}
        </div>
      </header>

      {/* Feature Showcases */}
      <div className="space-y-12">
        {features.map((f, idx) => {
          const Icon = f.icon;
          const reverse = idx % 2 === 1;
          return (
            <section
              key={f.id}
              id={f.id}
              className="scroll-mt-24 grid gap-8 lg:grid-cols-12 lg:items-center rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 lg:p-10"
            >
              <div className={`lg:col-span-7 space-y-4 ${reverse ? 'lg:order-2' : ''}`}>
                <div className="inline-flex items-center gap-2 rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
                  <Icon size={14} /> {f.badge}
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]">{f.title}</h2>
                <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">{f.summary}</p>
                <ul className="space-y-2.5 pt-1 text-sm text-[var(--text-main)]">
                  {f.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2.5">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-500" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2 flex flex-wrap gap-3">
                  <Link
                    to={user || f.ctaHref === '/study-plan' || f.ctaHref === '/courses' || f.ctaHref === '/pricing' ? f.ctaHref : `/login?redirect=${encodeURIComponent(f.ctaHref)}`}
                    className={buttonClass('primary', 'sm', 'rounded-xl')}
                  >
                    {f.ctaLabel} <ArrowRight size={14} />
                  </Link>
                  {f.id === 'android-sync' && release && (
                    <a href={APK_URL} download className={buttonClass('secondary', 'sm', 'rounded-xl')}>
                      <Download size={14} /> Download APK v{release.versionName}
                    </a>
                  )}
                </div>
              </div>

              <div className={`lg:col-span-5 ${reverse ? 'lg:order-1' : ''}`}>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {f.mockCard.label}
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      {f.mockCard.metric}
                    </span>
                  </div>
                  <div className="grid gap-2">
                    {f.mockCard.items.map((item) => (
                      <div
                        key={item}
                        className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-main)]"
                      >
                        <Zap size={13} className="text-[var(--primary)] shrink-0" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Bottom CTA */}
      <div className="rounded-3xl border border-[var(--border)] bg-gradient-to-r from-[var(--primary)]/12 to-emerald-500/8 p-8 text-center space-y-4">
        <Award size={28} className="mx-auto text-[var(--primary)]" />
        <h2 className="text-2xl font-bold text-[var(--text-main)]">Ready to pick your plan?</h2>
        <p className="text-sm text-[var(--text-muted)] max-w-lg mx-auto">
          Compare Starter Free, Pro Exam Prep, and All-Access Batch options — configurable anytime by your institute admin.
        </p>
        <div className="flex justify-center gap-3">
          <Link to="/pricing" className={buttonClass('primary', 'md', 'rounded-xl')}>
            View Pricing <ArrowRight size={15} />
          </Link>
          <Link to="/faq" className={buttonClass('secondary', 'md', 'rounded-xl')}>
            Read FAQ
          </Link>
        </div>
      </div>
    </div>
  );
}

export function Features() {
  const { user } = useAuthStore();
  const [config, setConfig] = useState<SiteMarketingConfig>(DEFAULT_MARKETING_CONFIG);

  useEffect(() => {
    document.title = 'Features | StudyMate';
    pricingService.getPublicData().then(({ config: cfg }) => setConfig(cfg));
  }, []);

  const body: ReactNode = <FeaturesBody config={config} />;

  return user ? <>{body}</> : <MarketingShell config={config}>{body}</MarketingShell>;
}
