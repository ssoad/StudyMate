import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarDays,
  Flame,
  GraduationCap,
  Layers,
  Newspaper,
  PenLine,
  PlayCircle,
  Radio,
  Target,
  Timer,
  Zap,
} from 'lucide-react';
import { prepService } from '../../lib/prepService';
import { useCanSeeVideoCourses } from '../../lib/access';
import { usePrepCatalogStore } from '../../store/prepCatalogStore';
import type { PrepDashboardSummary, PrepExamPaperSummary } from '../../types/prep';

export function usePrepDashboardSummary() {
  const { summary: catalogSummary, loadCatalog } = usePrepCatalogStore();
  const [liveExams, setLiveExams] = useState<PrepExamPaperSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      loadCatalog(),
      prepService.getExamPapers({ sourceKind: 'live_mock', pageSize: 3 }).catch(() => ({ items: [] as PrepExamPaperSummary[], total: 0 })),
    ]).then(([, mocks]) => {
      if (!cancelled) {
        setLiveExams(mocks.items || []);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadCatalog]);

  return { summary: catalogSummary, liveExams, loading };
}

export function PrepCommandLaunchpad({ summary }: { summary: PrepDashboardSummary | null }) {
  const s = summary;
  const canSeeVideoCourses = useCanSeeVideoCourses();
  const courses = usePrepCatalogStore((st) => st.courses);

  const resolvedCourses = courses.length > 0 ? courses : s?.courses || [];
  const primaryLearn = resolvedCourses.find((c) => !c.is_crash);
  const crashCourses = resolvedCourses.filter((c) => c.is_crash);

  const cards = [
    {
      title: 'MCQ Practice',
      desc: 'Past-exam & topical questions by subject',
      meta: s?.mcqsTotal ? `${s.mcqsTotal.toLocaleString()} MCQs` : 'MCQ Bank',
      cta: s && s.mcqSolved > 0 ? 'Continue' : 'Start',
      to: '/exams?tab=bank',
      icon: <Target size={18} />,
      tint: 'bg-indigo-500/12 text-indigo-500',
    },
    {
      title: primaryLearn?.title || 'Study Contents',
      desc: 'Bilingual EN & বাংলা lessons across subjects',
      meta: primaryLearn?.lesson_count
        ? `${primaryLearn.lesson_count} lessons`
        : s?.lessonsTotal
        ? `${s.lessonsTotal} lessons`
        : 'Library',
      cta: s && s.lessonsRead > 0 ? 'Resume' : 'Start',
      to: `/library?course=${encodeURIComponent(primaryLearn?.key || 'learn')}`,
      icon: <BookOpen size={18} />,
      tint: 'bg-sky-500/12 text-sky-500',
    },
    {
      title: 'Written Practice',
      desc: 'Past written questions with model guides',
      meta: s?.writtenTotal ? `${s.writtenTotal.toLocaleString()} Qs` : 'Written Bank',
      cta: 'Start',
      to: '/exams?tab=written',
      icon: <PenLine size={18} />,
      tint: 'bg-emerald-500/12 text-emerald-500',
    },
    {
      title: 'Mock Test',
      desc: 'Timed tests with negative marking',
      meta: `${s?.examAttemptsCount || 0} completed`,
      cta: s && s.examAttemptsCount > 0 ? 'Build another' : 'Take your first',
      to: '/exams?tab=models',
      icon: <Timer size={18} />,
      tint: 'bg-purple-500/12 text-purple-500',
    },
    {
      title: 'Question Bank',
      desc: 'Every past paper by organization & year',
      meta: s?.papersTotal ? `${s.papersTotal} papers` : 'Past Papers',
      cta: 'Browse papers',
      to: '/exams?tab=past',
      icon: <Layers size={18} />,
      tint: 'bg-amber-500/12 text-amber-500',
    },
    {
      title: 'Viva Preparation',
      desc: 'Board Q&As, examiner tips & mock viva',
      meta: s?.vivaTotal ? `${s?.vivaMastered || 0}/${s.vivaTotal} mastered` : 'Mock Viva',
      cta: 'Start',
      to: '/resources?tab=viva',
      icon: <Award size={18} />,
      tint: 'bg-teal-500/12 text-teal-500',
    },
    ...crashCourses.map((course) => ({
      title: course.title,
      desc: course.description || 'High-yield rapid revision with linked Qs',
      meta: `${course.lesson_count} crash lessons`,
      cta: 'Open crash course',
      to: `/library?course=${encodeURIComponent(course.key)}`,
      icon: <Flame size={18} />,
      tint: 'bg-orange-500/12 text-orange-500',
    })),
    {
      title: 'Study Plan & Syllabus',
      desc: 'Post-wise daily roadmaps & frequency guide',
      meta: s?.officialPlansCount ? `${s.officialPlansCount} roadmaps` : 'Roadmaps',
      cta: 'Open plan',
      to: '/study-plan',
      icon: <CalendarDays size={18} />,
      tint: 'bg-cyan-500/12 text-cyan-500',
    },
    ...(canSeeVideoCourses
      ? [
          {
            title: 'Video Courses & PiP',
            desc: 'Full video lectures, transcripts & AI notes',
            meta: 'Watch & revise',
            cta: 'Browse courses',
            to: '/courses',
            icon: <PlayCircle size={18} />,
            tint: 'bg-rose-500/12 text-rose-500',
          },
        ]
      : []),
  ];

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-[var(--text-main)] font-[var(--font-heading)]">
          Start studying
        </h2>
        <Link
          to="/library?tab=syllabus"
          className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1"
        >
          View full syllabus <ArrowRight size={12} />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            to={card.to}
            className="p-4 sm:p-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col justify-between gap-3 group"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.tint}`}>
                  {card.icon}
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--surface-hover)] text-[var(--text-muted)]">
                  {card.meta}
                </span>
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors">
                  {card.title}
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">{card.desc}</p>
              </div>
            </div>

            <div className="text-xs font-semibold text-[var(--primary)] inline-flex items-center gap-1 pt-1">
              <span>{card.cta}</span>
              <ArrowRight size={12} className="group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        ))}
      </div>

      {/* Full-width Speed Drill Banner */}
      <Link
        to="/exams?tab=speed"
        className="block p-4 sm:p-5 rounded-2xl border border-[var(--border)] bg-gradient-to-r from-[var(--primary)]/10 via-[var(--surface)] to-amber-500/8 hover:border-[var(--primary)] transition-all shadow-xs group"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/14 text-amber-500 flex items-center justify-center shrink-0">
              <Zap size={19} />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors">
                Maths & Rapid Speed Drill
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                20 questions in 20 minutes — train against a 60s-per-question pace with negative marking.
              </p>
            </div>
          </div>
          <span className="btn btn-primary btn-sm inline-flex items-center gap-1.5 self-start sm:self-center shrink-0">
            Start a drill <ArrowRight size={13} />
          </span>
        </div>
      </Link>
    </section>
  );
}

export function PrepLiveExamsPreview({ liveExams }: { liveExams: PrepExamPaperSummary[] }) {
  if (liveExams.length === 0) return null;

  return (
    <section className="space-y-3 pt-2">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-[var(--text-main)] font-[var(--font-heading)] flex items-center gap-2">
            <Radio size={17} className="text-emerald-500" />
            <span>Live Mock Exams</span>
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Full-length papers with timer & negative marking.
          </p>
        </div>
        <Link
          to="/exams?tab=live"
          className="text-xs font-semibold text-[var(--primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>See all</span>
          <ArrowRight size={12} />
        </Link>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
        {liveExams.slice(0, 3).map((exam) => (
          <div
            key={exam.paper_key}
            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 font-semibold">
                  ● Open
                </span>
                <span className="text-[var(--text-muted)]">
                  {exam.mcq_count} MCQs · {exam.duration_minutes} min · -{exam.negative_mark}
                </span>
              </div>
              <div className="text-sm font-bold text-[var(--text-main)] truncate">{exam.title}</div>
            </div>
            <Link
              to="/exams?tab=live"
              className="btn btn-secondary btn-sm shrink-0 inline-flex items-center gap-1 self-start sm:self-center"
            >
              Start <ArrowRight size={13} />
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}

export function PrepDigestsPreview({ summary }: { summary: PrepDashboardSummary | null }) {
  const digests = summary?.latestDigests || [];
  if (digests.length === 0) return null;

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Newspaper size={17} className="text-[var(--primary)]" />
          <h3 className="text-base font-bold text-[var(--text-main)] font-[var(--font-heading)]">
            Latest Daily News Digests
          </h3>
        </div>
        <Link
          to="/resources?tab=digests"
          className="text-xs font-semibold text-[var(--primary)] hover:underline flex items-center gap-1"
        >
          <span>All {summary?.digestsTotal ?? digests.length} issues</span>
          <ArrowRight size={12} />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {digests.slice(0, 3).map((d) => (
          <Link
            key={d.digest_date}
            to="/resources?tab=digests"
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--primary)] transition-colors group"
          >
            <div className="h-32 bg-[var(--surface-hover)] relative overflow-hidden border-b border-[var(--border)]">
              {d.cover_url && (
                <img
                  src={d.cover_url}
                  alt={d.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                />
              )}
              <span className="absolute top-2 left-2 rounded-md bg-black/75 text-white px-2 py-0.5 text-[10px] font-semibold">
                {d.digest_date}
              </span>
            </div>
            <div className="p-3">
              <div className="text-xs font-bold text-[var(--text-main)] line-clamp-1">{d.title}</div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                {d.pages} pages · {d.file_size_label}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function PrepCircularsAndAttemptsSidebar({ summary }: { summary: PrepDashboardSummary | null }) {
  const circulars = summary?.openCirculars || [];
  const attempts = summary?.recentAttempts || [];

  return (
    <div className="space-y-4">
      {circulars.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase size={17} className="text-emerald-500" />
              <h3 className="text-base font-bold text-[var(--text-main)] font-[var(--font-heading)]">
                Jobs & Circulars
              </h3>
            </div>
            <Link
              to="/resources?tab=circulars"
              className="text-xs font-semibold text-[var(--primary)] hover:underline flex items-center gap-1"
            >
              <span>See all ({summary?.openCircularsCount ?? circulars.length})</span>
              <ArrowRight size={12} />
            </Link>
          </div>

          <div className="p-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)] space-y-2.5">
            {circulars.slice(0, 4).map((c) => (
              <Link
                key={c.slug}
                to="/resources?tab=circulars"
                className="pt-2.5 first:pt-0 block group"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-[var(--primary)] truncate">{c.org_name}</span>
                  {c.deadline_at && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1 shrink-0">
                      <Calendar size={10} /> Apply by {c.deadline_at.slice(0, 10)}
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-[var(--text-main)] group-hover:text-[var(--primary)] line-clamp-1 mt-0.5">
                  {c.title}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {attempts.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GraduationCap size={17} className="text-purple-500" />
              <h3 className="text-base font-bold text-[var(--text-main)] font-[var(--font-heading)]">
                Recent Mock Scores
              </h3>
            </div>
            <Link
              to="/exams?tab=models"
              className="text-xs font-semibold text-[var(--primary)] hover:underline flex items-center gap-1"
            >
              <span>History</span>
              <ArrowRight size={12} />
            </Link>
          </div>

          <div className="p-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)] space-y-2">
            {attempts.slice(0, 3).map((a) => (
              <div key={a.id} className="pt-2 first:pt-0 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-main)] truncate">{a.title}</span>
                <span className="font-bold text-[var(--primary)] shrink-0">
                  {a.score}/{a.max_marks}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
