import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Clock,
  Eye,
  FileText,
  Layers,
  PenLine,
  Play,
  Radio,
  Sparkles,
  Target,
} from 'lucide-react';
import { Button, buttonClass } from '../components/Button';
import { RichLessonContent } from '../components/RichLessonContent';
import { LockedItem } from '../components/PremiumGate';
import { QuizRunnerModal, type NormalizedQuizQuestion } from '../components/QuizRunnerModal';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { prepService } from '../lib/prepService';
import {
  computeDayDateLabel,
  studyPlanService,
  type PlanDay,
  type PlanMembership,
  type PlanSitting,
  type StudyPlan,
} from '../lib/studyPlans';
import type {
  PrepLessonMeta,
  PrepMcq,
  PrepMcqAttempt,
  PrepWrittenProgress,
  PrepWrittenQuestion,
} from '../types/prep';

interface SittingBundle {
  loading: boolean;
  lessons: PrepLessonMeta[];
  mcqs: PrepMcq[];
  written: PrepWrittenQuestion[];
  reviewMcqs: PrepMcq[];
}

function modeBadge(mode: PlanSitting['mode']) {
  switch (mode) {
    case 'mcq':
      return { label: 'MCQ Drill', icon: <Target size={12} />, cls: 'bg-[var(--primary-soft)] text-[var(--primary)]' };
    case 'written':
      return { label: 'Written Practice', icon: <PenLine size={12} />, cls: 'bg-amber-500/14 text-amber-700 dark:text-amber-300' };
    case 'mock':
      return { label: 'Timed Mock', icon: <Radio size={12} />, cls: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300' };
    case 'review':
      return { label: 'Mistake Recovery', icon: <AlertTriangle size={12} />, cls: 'bg-rose-500/14 text-rose-700 dark:text-rose-300' };
    case 'mixed':
      return { label: 'Mixed Session', icon: <Sparkles size={12} />, cls: 'bg-purple-500/14 text-purple-700 dark:text-purple-300' };
    default:
      return { label: 'Concept Lesson', icon: <BookOpen size={12} />, cls: 'bg-sky-500/14 text-sky-700 dark:text-sky-300' };
  }
}

export function StudyPlanDayWorkspace() {
  const { id = '', dayNumber = '1' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const requestedDayNum = Math.max(1, Number(dayNumber) || 1);
  const requestedSitting = Number(searchParams.get('sitting')) || 0;

  const [plan, setPlan] = useState<StudyPlan | null | undefined>(undefined);
  const [days, setDays] = useState<PlanDay[]>([]);
  const [membership, setMembership] = useState<PlanMembership | null>(null);
  const [dayDone, setDayDone] = useState(false);
  const [doneSittings, setDoneSittings] = useState<Set<number>>(new Set());

  const [activeSittingN, setActiveSittingN] = useState<number>(requestedSitting || 1);
  const [expandedParts, setExpandedParts] = useState<Record<string, boolean>>({});
  const [sittingBundles, setSittingBundles] = useState<Record<number, SittingBundle>>({});
  const [sittingFilter, setSittingFilter] = useState<'all' | 'remaining' | 'done'>('all');

  // Interactive inline question state
  const [mcqAttempts, setMcqAttempts] = useState<Record<string, PrepMcqAttempt>>({});
  const [writtenProgress, setWrittenProgress] = useState<Record<string, PrepWrittenProgress>>({});
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});
  const [revealedExplanations, setRevealedExplanations] = useState<Record<string, boolean>>({});
  const [customChecklistDone, setCustomChecklistDone] = useState<Record<number, boolean>>({});

  // Weighted Timed Mock runner modal
  const [runnerOpen, setRunnerOpen] = useState(false);
  const [runnerTitle, setRunnerTitle] = useState('');
  const [runnerKey, setRunnerKey] = useState('plan-mock');
  const [runnerDuration, setRunnerDuration] = useState(60);
  const [runnerQuestions, setRunnerQuestions] = useState<NormalizedQuizQuestion[]>([]);
  const [launchingMock, setLaunchingMock] = useState(false);

  // Load plan & days
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { plan: p, days: dList } = await studyPlanService.get(id);
      if (cancelled) return;
      setPlan(p);
      setDays(dList);
      if (user && p) {
        const mem = await studyPlanService.getMembership(user.id, p.id);
        if (!cancelled) setMembership(mem);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, user?.id]);

  const currentDayIndex = useMemo(
    () => days.findIndex((d) => d.day === requestedDayNum),
    [days, requestedDayNum]
  );
  const currentDay: PlanDay | null =
    currentDayIndex >= 0 ? days[currentDayIndex] : days[0] ?? null;
  const prevDay = currentDayIndex > 0 ? days[currentDayIndex - 1] : null;
  const nextDay = currentDayIndex >= 0 && currentDayIndex < days.length - 1 ? days[currentDayIndex + 1] : null;

  const sittings: PlanSitting[] = useMemo(() => currentDay?.sittings || [], [currentDay]);

  // Load day done + sitting completion whenever currentDay changes
  useEffect(() => {
    if (!currentDay) return;
    setSittingBundles({});
    setCustomChecklistDone({});
    setRevealedAnswers({});
    setRevealedExplanations({});

    let cancelled = false;
    (async () => {
      if (!user) {
        setDayDone(false);
        setDoneSittings(new Set());
        setMcqAttempts({});
        setWrittenProgress({});
        setActiveSittingN(requestedSitting || sittings[0]?.n || 1);
        return;
      }
      try {
        const [doneSet, sitMap] = await Promise.all([
          studyPlanService.completedDayIds(user.id, [currentDay.id]),
          studyPlanService.sittingProgressMap(user.id, [currentDay.id]),
        ]);
        if (cancelled) return;
        const isD = doneSet.has(currentDay.id);
        const completedSits = sitMap[currentDay.id] ?? new Set<number>();
        setDayDone(isD);
        setDoneSittings(completedSits);

        if (requestedSitting > 0 && sittings.some((s) => s.n === requestedSitting)) {
          setActiveSittingN(requestedSitting);
        } else {
          const firstNext = sittings.find((s) => !completedSits.has(s.n))?.n ?? sittings[0]?.n ?? 1;
          setActiveSittingN(firstNext);
        }
      } catch {
        // Ignore stale or aborted fetches during rapid day transitions or logout
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentDay?.id, user?.id, requestedSitting]);

  // Lazily fetch content ONLY for the focused session
  useEffect(() => {
    if (!currentDay || sittings.length === 0 || !user) return;
    const sitN = activeSittingN;
    if (sittingBundles[sitN]) return;
    const sit = sittings.find((x) => x.n === sitN);
    if (!sit || sit.mode === 'mock') return;

    let cancelled = false;
    setSittingBundles((prev) => ({
      ...prev,
      [sitN]: { loading: true, lessons: [], mcqs: [], written: [], reviewMcqs: [] },
    }));

    (async () => {
      try {
        const lessonIds = Array.from(
          new Set((sit.lesson_parts || []).map((lp) => lp.lesson_id).filter(Boolean))
        );
        const [lessons, mcqs, written, reviewRes] = await Promise.all([
          sit.mode === 'lesson' || sit.mode === 'mixed'
            ? prepService.getLessonsByIdsOrChapter(lessonIds, sit.chapter_name || sit.title_en)
            : Promise.resolve([] as PrepLessonMeta[]),
          sit.mode === 'mcq' || sit.kind === 'revision' || (sit.mode === 'mixed' && (sit.mcq_count ?? 0) > 0)
            ? prepService.getMcqsSlice({
                chapter: sit.chapter_name || sit.title_en,
                subject: sit.subject_name,
                offset: sit.mcq_offset ?? 0,
                limit: sit.mcq_count && sit.mcq_count > 0 ? sit.mcq_count : 25,
                origin: sit.kind === 'revision' ? 'exam' : 'all',
              })
            : Promise.resolve([] as PrepMcq[]),
          sit.mode === 'written' || (sit.mode === 'mixed' && (sit.written_count ?? 0) > 0)
            ? prepService.getWrittenSlice({
                chapter: sit.chapter_name || sit.title_en,
                subject: sit.subject_name,
                offset: sit.written_offset ?? 0,
                limit: sit.written_count && sit.written_count > 0 ? sit.written_count : 5,
              })
            : Promise.resolve([] as PrepWrittenQuestion[]),
          sit.mode === 'review'
            ? prepService.getFilteredReviewMcqs(user.id, 'mistakes')
            : Promise.resolve({ items: [] as PrepMcq[], attempts: {} as Record<string, PrepMcqAttempt> }),
        ]);
        if (cancelled) return;

        if (mcqs.length > 0) {
          const att = await prepService.getMcqAttempts(
            user.id,
            mcqs.map((m) => m.id)
          );
          if (!cancelled) setMcqAttempts((prev) => ({ ...prev, ...att }));
        }
        if (Object.keys(reviewRes.attempts).length > 0 && !cancelled) {
          setMcqAttempts((prev) => ({ ...prev, ...reviewRes.attempts }));
        }
        if (written.length > 0) {
          const wp = await prepService.getWrittenProgress(
            user.id,
            written.map((w) => w.id)
          );
          if (!cancelled) setWrittenProgress((prev) => ({ ...prev, ...wp }));
        }

        if (!cancelled) {
          setSittingBundles((prev) => ({
            ...prev,
            [sitN]: {
              loading: false,
              lessons,
              mcqs,
              written,
              reviewMcqs: reviewRes.items,
            },
          }));
        }
      } catch {
        if (!cancelled) {
          setSittingBundles((prev) => ({
            ...prev,
            [sitN]: { loading: false, lessons: [], mcqs: [], written: [], reviewMcqs: [] },
          }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeSittingN, currentDay?.id, user?.id, sittings.length]);

  // Keyboard shortcuts [ prev day, ] next day
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (runnerOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '[' && prevDay) navigate(`/study-plan/${id}/day/${prevDay.day}`);
      else if (e.key === ']' && nextDay) navigate(`/study-plan/${id}/day/${nextDay.day}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, prevDay?.day, nextDay?.day, runnerOpen]);

  const toggleDayDone = async () => {
    if (!user || !currentDay) {
      navigate(`/login?redirect=${encodeURIComponent(`/study-plan/${id}/day/${requestedDayNum}`)}`);
      return;
    }
    const next = !dayDone;
    const err = await studyPlanService.setDayDone(user.id, currentDay.id, next);
    if (err) {
      addToast(`Couldn't update day: ${err}`, 'error');
      return;
    }
    setDayDone(next);
    addToast(next ? `Day ${currentDay.day} completed!` : `Day ${currentDay.day} marked pending`, 'success');
  };

  const toggleSittingDone = async (sittingN: number, advanceNext = false) => {
    if (!user || !currentDay) {
      navigate(`/login?redirect=${encodeURIComponent(`/study-plan/${id}/day/${requestedDayNum}`)}`);
      return;
    }
    const currentlyDone = doneSittings.has(sittingN);
    const next = advanceNext ? true : !currentlyDone;
    if (next !== currentlyDone) {
      const err = await studyPlanService.setSittingDone(user.id, currentDay.id, sittingN, next);
      if (err) {
        addToast(`Couldn't update session: ${err}`, 'error');
        return;
      }
      const updated = new Set(doneSittings);
      if (next) updated.add(sittingN);
      else updated.delete(sittingN);
      setDoneSittings(updated);

      if (next && sittings.length > 0 && updated.size >= sittings.length && !dayDone) {
        await studyPlanService.setDayDone(user.id, currentDay.id, true);
        setDayDone(true);
        addToast(`All ${sittings.length} sessions complete — Day ${currentDay.day} finished!`, 'success');
      } else if (!next && dayDone) {
        await studyPlanService.setDayDone(user.id, currentDay.id, false);
        setDayDone(false);
      }
    }

    if (advanceNext) {
      const curIdx = sittings.findIndex((s) => s.n === sittingN);
      const nextSit =
        sittings.find((s, i) => i > curIdx && !doneSittings.has(s.n)) ??
        sittings[curIdx + 1] ??
        null;
      if (nextSit) {
        setActiveSittingN(nextSit.n);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const handleMcqOption = async (mcq: PrepMcq, keyOpt: string) => {
    if (!user) return;
    const upper = keyOpt.toUpperCase();
    const truth = (mcq.correct_option || '').trim().toUpperCase();
    const isCorrect = truth ? upper === truth : null;
    const prev = mcqAttempts[mcq.id];
    const saved = await prepService.recordMcqAttempt(user.id, mcq.id, upper, isCorrect, prev);
    if (saved) setMcqAttempts((m) => ({ ...m, [mcq.id]: saved }));
  };

  const handleMcqBookmark = async (mcq: PrepMcq) => {
    if (!user) return;
    const prev = mcqAttempts[mcq.id];
    const next = !prev?.is_bookmarked;
    const saved = await prepService.toggleMcqBookmark(user.id, mcq.id, next, prev);
    if (saved) {
      setMcqAttempts((m) => ({ ...m, [mcq.id]: saved }));
      addToast(next ? 'Bookmarked question' : 'Bookmark removed', 'info');
    }
  };

  const handleToggleWrittenDone = async (wq: PrepWrittenQuestion, markDone?: boolean, toggleBm?: boolean) => {
    if (!user) return;
    const prev = writtenProgress[wq.id];
    const nextDone = markDone !== undefined ? markDone : Boolean(prev?.is_done);
    const nextBm = toggleBm !== undefined ? toggleBm : Boolean(prev?.is_bookmarked);
    await prepService.saveWrittenProgress(user.id, wq.id, {
      is_done: nextDone,
      is_bookmarked: nextBm,
      user_notes: prev?.user_notes || '',
    });
    setWrittenProgress((p) => ({
      ...p,
      [wq.id]: {
        user_id: user.id,
        question_id: wq.id,
        is_done: nextDone,
        is_bookmarked: nextBm,
        user_notes: prev?.user_notes || '',
        updated_at: new Date().toISOString(),
      },
    }));
  };

  const launchWeightedMock = async (sitting: PlanSitting) => {
    setLaunchingMock(true);
    try {
      const totalQ = sitting.mock?.questions || plan?.metadata?.mock?.questions || 60;
      const dur = sitting.mock?.minutes || plan?.metadata?.mock?.minutes || 60;
      const mix = plan?.metadata?.section_mix || [];
      const qs = await prepService.generateWeightedMock({
        sectionMix: mix,
        totalQuestions: Math.min(100, totalQ),
      });
      if (qs.length === 0) {
        addToast('No verified MCQs available right now.', 'info');
        return;
      }
      setRunnerTitle(`${plan?.title || 'Study Plan'} — Day ${currentDay?.day} Mock (${qs.length} Qs)`);
      setRunnerKey(`plan:${id}:day:${currentDay?.day}:${Date.now()}`);
      setRunnerDuration(dur);
      setRunnerQuestions(
        qs.map((m) => ({
          id: m.id,
          question: m.question,
          options: m.options || {},
          correctOption: m.correct_option ?? null,
          explanation: m.explanation || '',
          subject: m.subject,
        }))
      );
      setRunnerOpen(true);
    } finally {
      setLaunchingMock(false);
    }
  };

  if (plan === undefined) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="h-32 animate-pulse rounded-3xl bg-[var(--surface-hover)]" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4 h-80 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
          <div className="lg:col-span-8 h-96 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
        </div>
      </div>
    );
  }

  if (plan === null || !currentDay) {
    return (
      <div className="mx-auto max-w-md py-16 text-center space-y-3">
        <h1 className="text-xl font-bold text-[var(--text-main)]">Day not found</h1>
        <p className="text-sm text-[var(--text-muted)]">This study plan or day is unavailable.</p>
        <Link to={`/study-plan/${id}`} className={buttonClass('secondary', 'sm')}>
          Back to Study Plan
        </Link>
      </div>
    );
  }

  if (currentDay.locked) {
    return (
      <LockedItem feature="study_plans" title={`Day ${currentDay.day}${currentDay.module ? ` · ${currentDay.module}` : ''} is locked`}>
        <Link to={`/study-plan/${id}`} className={buttonClass('secondary')}>
          Back to plan
        </Link>
      </LockedItem>
    );
  }

  const { dateStr, isToday } = computeDayDateLabel(currentDay.day, membership?.started_at);
  const completedCount = dayDone ? sittings.length : doneSittings.size;
  const totalSittings = sittings.length;
  const pct = totalSittings > 0 ? Math.round((completedCount / totalSittings) * 100) : dayDone ? 100 : 0;

  const activeSit = sittings.find((s) => s.n === activeSittingN) || sittings[0] || null;
  const activeBundle = activeSit ? sittingBundles[activeSit.n] : undefined;
  const activeSitIdx = activeSit ? sittings.findIndex((s) => s.n === activeSit.n) : -1;
  const prevSit = activeSitIdx > 0 ? sittings[activeSitIdx - 1] : null;
  const nextSit = activeSitIdx >= 0 && activeSitIdx < sittings.length - 1 ? sittings[activeSitIdx + 1] : null;

  const visibleQueueSittings = sittings.filter((s) => {
    const isSitDone = dayDone || doneSittings.has(s.n);
    if (sittingFilter === 'remaining') return !isSitDone;
    if (sittingFilter === 'done') return isSitDone;
    return true;
  });

  const topicBadges = Array.from(
    new Map(
      sittings
        .filter((s) => s.kind !== 'mock' && s.title_en && s.topic_stats)
        .map((s) => [s.title_en, s.topic_stats!])
    ).entries()
  );

  const currentWorkspaceUrl = `/study-plan/${id}/day/${currentDay.day}`;

  // MCQ live score for active session
  const activeMcqList = activeSit
    ? activeSit.mode === 'review'
      ? activeBundle?.reviewMcqs ?? []
      : activeBundle?.mcqs ?? []
    : [];
  const activeAnswered = activeMcqList.filter((m) => Boolean(mcqAttempts[m.id]?.selected_option)).length;
  const activeCorrect = activeMcqList.filter((m) => mcqAttempts[m.id]?.is_correct === true).length;

  return (
    <div className="mx-auto max-w-6xl min-w-0 space-y-5 pb-16">
      {/* ================================================================
          COMPACT TOP DAY HEADER BAR
      ================================================================ */}
      <header className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link to={`/study-plan/${id}`} className={buttonClass('secondary', 'sm', 'shrink-0')}>
              <ArrowLeft size={14} /> Roadmap
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                <span>Day {currentDay.day} of {days.length} · {dateStr}</span>
                {isToday && (
                  <span className="rounded-full bg-[var(--primary)] px-2 py-0.5 text-[10px] text-white">TODAY</span>
                )}
              </div>
              <h1 className="text-base sm:text-xl font-extrabold text-[var(--text-main)] truncate">
                {currentDay.subject || currentDay.module || activeSit?.title_en || `Day ${currentDay.day}`}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!prevDay}
              onClick={() => prevDay && navigate(`/study-plan/${id}/day/${prevDay.day}`)}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--background)] text-[var(--text-main)] hover:border-[var(--primary)] disabled:opacity-35"
              aria-label="Previous day"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              disabled={!nextDay}
              onClick={() => nextDay && navigate(`/study-plan/${id}/day/${nextDay.day}`)}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--background)] text-[var(--text-main)] hover:border-[var(--primary)] disabled:opacity-35"
              aria-label="Next day"
            >
              <ChevronRight size={15} />
            </button>
            <Button
              variant={dayDone ? 'secondary' : 'primary'}
              size="sm"
              icon={<CheckCircle2 size={14} />}
              onClick={toggleDayDone}
            >
              {dayDone ? 'Day Complete' : 'Finish Day'}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="h-2 flex-1 min-w-[140px] overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                dayDone ? 'bg-emerald-500' : 'bg-[var(--primary)]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs font-bold text-[var(--text-main)] tabular-nums shrink-0">
            {totalSittings > 0 ? `${completedCount}/${totalSittings} sessions (${pct}%)` : `${pct}%`}
          </span>
        </div>

        {topicBadges.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {topicBadges.map(([name, stats]) => (
              <div
                key={name}
                className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-1 text-[11px]"
              >
                <span className="font-bold text-[var(--text-main)]">{name}</span>
                <span className="text-[var(--text-muted)]">
                  {stats.exam_mcq_count ? `${stats.exam_mcq_count} past · ` : ''}
                  {stats.mcq_count} MCQs · {stats.written_count} Written
                </span>
              </div>
            ))}
          </div>
        )}
      </header>

      {/* ================================================================
          MASTER-DETAIL SPLIT STUDIO OR LEGACY CUSTOM DAY CARD
      ================================================================ */}
      {sittings.length === 0 || !activeSit ? (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--text-main)]">
              {currentDay.module || currentDay.subject || 'Daily Study Plan'}
            </h2>
            <span className="badge">{currentDay.hours}h · {currentDay.mcq_target} MCQs · {currentDay.written_target} Written</span>
          </div>

          {currentDay.detailed_topics && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 text-sm text-[var(--text-main)] whitespace-pre-wrap leading-relaxed">
              {currentDay.detailed_topics}
            </div>
          )}

          {currentDay.practice_checklist && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Checklist
              </div>
              <div className="space-y-1.5">
                {currentDay.practice_checklist
                  .split('\n')
                  .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
                  .filter(Boolean)
                  .map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCustomChecklistDone((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 py-2.5 text-left text-sm hover:border-[var(--primary)]"
                    >
                      {customChecklistDone[idx] ? (
                        <CheckCircle2 size={17} className="text-emerald-500 shrink-0" />
                      ) : (
                        <Circle size={17} className="text-[var(--text-muted)] shrink-0" />
                      )}
                      <span className={customChecklistDone[idx] ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-main)]'}>
                        {item}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border)]">
            <Link to={`/exams?tab=bank&subject=${encodeURIComponent(currentDay.subject || 'All')}`} className={buttonClass('primary', 'sm')}>
              <Target size={14} /> Practice Subject MCQs
            </Link>
            <Link to={`/exams?tab=written`} className={buttonClass('secondary', 'sm')}>
              <PenLine size={14} /> Written Practice
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start min-w-0">
          {/* MOBILE / TABLET HORIZONTAL SESSION STRIP (< lg) */}
          <div className="lg:hidden min-w-0 max-w-full">
            <div
              role="tablist"
              aria-label="Daily study sessions"
              className="flex min-w-0 max-w-full gap-2 overflow-x-auto pb-1"
            >
              {sittings.map((sit) => {
                const selected = sit.n === activeSit.n;
                const isSitDone = dayDone || doneSittings.has(sit.n);
                return (
                  <button
                    key={sit.n}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveSittingN(sit.n)}
                    className={`shrink-0 inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
                        : isSitDone
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-main)]'
                    }`}
                  >
                    <span className="font-bold">#{sit.n}</span>
                    <span className="max-w-[130px] truncate">{sit.title_en}</span>
                    {isSitDone && <CheckCircle2 size={13} />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* DESKTOP STICKY SESSION QUEUE (lg+) */}
          <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-6 space-y-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Session Queue ({completedCount}/{totalSittings})
              </h2>
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--background)] p-0.5 text-[10px] font-semibold">
                {(['all', 'remaining', 'done'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSittingFilter(k)}
                    className={`rounded-md px-2 py-0.5 capitalize ${
                      sittingFilter === k ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              {visibleQueueSittings.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">No sessions in this filter.</p>
              ) : (
                visibleQueueSittings.map((sit) => {
                  const selected = sit.n === activeSit.n;
                  const isSitDone = dayDone || doneSittings.has(sit.n);
                  const badge = modeBadge(sit.mode);
                  return (
                    <button
                      key={sit.n}
                      type="button"
                      onClick={() => setActiveSittingN(sit.n)}
                      className={`w-full flex items-start gap-3 rounded-2xl border p-3 text-left transition-all ${
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)]/55 ring-1 ring-[var(--primary)]/30'
                          : isSitDone
                          ? 'border-[var(--border)] bg-[var(--background)]/45 opacity-80 hover:opacity-100'
                          : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]/40'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                          isSitDone
                            ? 'bg-emerald-500 text-white'
                            : selected
                            ? 'bg-[var(--primary)] text-white'
                            : 'bg-[var(--surface-hover)] text-[var(--text-main)]'
                        }`}
                      >
                        {isSitDone ? <CheckCircle2 size={14} /> : sit.n}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold text-[var(--text-main)] leading-snug line-clamp-2">
                          {sit.title_en}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span>~{sit.minutes}m</span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* RIGHT ACTIVE SESSION FOCUS STUDIO */}
          <section className="min-w-0 lg:col-span-8 rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xs">
            {/* Session Studio Header */}
            {(() => {
              const badge = modeBadge(activeSit.mode);
              const isSitDone = dayDone || doneSittings.has(activeSit.n);
              return (
                <div className="border-b border-[var(--border)] bg-gradient-to-r from-[var(--primary)]/8 via-[var(--surface)] to-[var(--surface)] p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Session {activeSit.n} of {totalSittings}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                        {badge.icon} {badge.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                        <Clock size={12} /> ~{activeSit.minutes} min
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-2xl font-extrabold text-[var(--text-main)] leading-snug">
                      {activeSit.title_en}
                    </h2>
                    {activeSit.subject_name && (
                      <p className="text-xs text-[var(--text-muted)]">{activeSit.subject_name}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSittingDone(activeSit.n, false)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors shrink-0 inline-flex items-center gap-1.5 ${
                      isSitDone
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-main)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {isSitDone ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                    {isSitDone ? 'Completed' : 'Mark Done'}
                  </button>
                </div>
              );
            })()}

            {/* Session Interactive Content Body */}
            <div className="min-w-0 p-4 sm:p-6 space-y-5">
              {!user ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-6 text-center space-y-3">
                  <h3 className="text-base font-bold text-[var(--text-main)]">
                    Sign in to access this study session
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                    Your lessons, verified MCQs, written prompts, and session completions sync cleanly once signed in.
                  </p>
                  <Link
                    to={`/login?redirect=${encodeURIComponent(currentWorkspaceUrl)}`}
                    className={buttonClass('primary', 'sm')}
                  >
                    Sign In to Continue
                  </Link>
                </div>
              ) : activeSit.mode === 'mock' ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[var(--primary)]/30 bg-[var(--background)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                        Weighted Timed Exam Simulation
                      </div>
                      <div className="text-lg font-extrabold text-[var(--text-main)]">
                        {activeSit.mock?.questions || plan.metadata?.mock?.questions || 60} MCQs ·{' '}
                        {activeSit.mock?.minutes || plan?.metadata?.mock?.minutes || 60} minutes
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">
                        {activeSit.mock?.format || plan.metadata?.mock?.format || 'Proportional syllabus mix with -0.25 negative marking.'}
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={launchingMock}
                      icon={<Play size={16} />}
                      onClick={() => launchWeightedMock(activeSit)}
                    >
                      {launchingMock ? 'Building Mock...' : 'Start Timed Mock'}
                    </Button>
                  </div>

                  <Link
                    to="/exams?tab=mistakes"
                    className="block rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs hover:border-amber-500 transition-colors"
                  >
                    <div className="font-bold text-amber-700 dark:text-amber-300">
                      After the mock: review every missed question →
                    </div>
                    <p className="text-[var(--text-muted)] mt-0.5">
                      Wrong answers sync automatically into your Mistake Recovery queue.
                    </p>
                  </Link>
                </div>
              ) : activeBundle?.loading || !activeBundle ? (
                <div className="space-y-3">
                  <div className="h-24 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
                  <div className="h-24 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
                </div>
              ) : (
                <>
                  {/* 1. Concept Readings */}
                  {(activeSit.mode === 'lesson' || activeSit.mode === 'mixed') && (
                    <div className="space-y-3">
                      {activeSit.lesson_parts && activeSit.lesson_parts.length > 0 ? (
                        Array.from(
                          activeSit.lesson_parts.reduce((acc, lp) => {
                            acc.set(lp.lesson_id, [...(acc.get(lp.lesson_id) ?? []), lp]);
                            return acc;
                          }, new Map<string, typeof activeSit.lesson_parts>())
                        ).map(([lessonId, parts]) => {
                          const metaLesson = activeBundle.lessons.find((l) => l.id === lessonId);
                          const firstP = parts[0].part + 1;
                          const lastP = parts[parts.length - 1].part + 1;
                          const totalParts = parts[0].parts || parts.length;
                          const mins = parts.reduce((acc, p) => acc + p.minutes, 0);
                          const partKey = `${activeSit.n}:${lessonId}`;
                          const partsOpen = Boolean(expandedParts[partKey]);
                          const readerUrl = `/library?lesson=${encodeURIComponent(lessonId)}&returnTo=${encodeURIComponent(currentWorkspaceUrl)}&returnLabel=${encodeURIComponent(`Day ${currentDay.day}`)}`;

                          return (
                            <div key={lessonId} className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 sm:p-5 space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="space-y-1 min-w-0">
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                                    Core Concept Guide
                                  </span>
                                  <h3 className="text-base font-bold text-[var(--text-main)]">
                                    {metaLesson?.title_en || activeSit.title_en}
                                  </h3>
                                  <p className="text-xs text-[var(--text-muted)]">
                                    {totalParts > 1 ? `Parts ${firstP}–${lastP} of ${totalParts} · ~${mins} min` : `~${mins} min`}
                                  </p>
                                </div>
                                <Link to={readerUrl} className={buttonClass('primary', 'sm', 'self-start sm:self-center shrink-0')}>
                                  <BookOpen size={14} /> Open in Reader
                                </Link>
                              </div>

                              {parts.length > 0 && (
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedParts((prev) => ({ ...prev, [partKey]: !prev[partKey] }))}
                                    className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1"
                                  >
                                    {partsOpen ? 'Hide sub-sections' : `Jump to sub-section (${parts.length})`}
                                    {partsOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                  </button>
                                  {partsOpen && (
                                    <div className="mt-2.5 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                                      {parts.map((pt, idx) => (
                                        <Link
                                          key={idx}
                                          to={readerUrl}
                                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-[var(--surface-hover)]/60"
                                        >
                                          <span className="font-medium text-[var(--text-main)]">{pt.title_en}</span>
                                          <span className="shrink-0 text-[var(--text-muted)]">{pt.minutes}m →</span>
                                        </Link>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      ) : activeBundle.lessons.length > 0 ? (
                        activeBundle.lessons.map((les) => {
                          const readerUrl = `/library?lesson=${encodeURIComponent(les.id)}&returnTo=${encodeURIComponent(currentWorkspaceUrl)}&returnLabel=${encodeURIComponent(`Day ${currentDay.day}`)}`;
                          return (
                            <div key={les.id} className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-0.5 min-w-0">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                                  Concept Reading · ~{les.minutes} min
                                </span>
                                <h3 className="text-sm font-bold text-[var(--text-main)]">{les.title_en}</h3>
                                {les.title_bn && <p className="text-xs text-[var(--text-muted)]">{les.title_bn}</p>}
                              </div>
                              <Link to={readerUrl} className={buttonClass('primary', 'sm', 'self-start sm:self-center shrink-0')}>
                                <BookOpen size={14} /> Read
                              </Link>
                            </div>
                          );
                        })
                      ) : (
                        <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs text-[var(--text-muted)]">
                            Review core concepts for <strong className="text-[var(--text-main)]">{activeSit.title_en}</strong> in the Library.
                          </span>
                          <Link to="/library?tab=syllabus" className={buttonClass('secondary', 'sm')}>
                            Open Syllabus <ArrowRight size={13} />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 2. Inline MCQs + Live Accuracy Pill */}
                  {activeMcqList.length > 0 && (
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--background)] px-4 py-2.5 text-xs">
                        <span className="font-semibold text-[var(--text-main)]">
                          {activeSit.mode === 'review' ? 'Mistake Recovery Drill' : 'Verified Practice Set'}
                        </span>
                        <span className="text-[var(--text-muted)] tabular-nums">
                          {activeAnswered}/{activeMcqList.length} answered
                          {activeAnswered > 0 && ` · ${Math.round((activeCorrect / activeAnswered) * 100)}% accuracy`}
                        </span>
                      </div>

                      {activeMcqList.map((mcq, qIdx) => {
                        const att = mcqAttempts[mcq.id];
                        const picked = (att?.selected_option || '').trim().toUpperCase();
                        const truth = (mcq.correct_option || '').trim().toUpperCase();
                        const hasKey = mcq.has_verified_answer && Boolean(truth);
                        const showExp = Boolean(revealedExplanations[mcq.id]);
                        const opts = Object.entries(mcq.options || {});

                        return (
                          <div key={mcq.id} className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 sm:p-5 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="rounded-md bg-[var(--surface-hover)] px-2 py-0.5 font-bold text-[var(--text-main)]">
                                  Q{qIdx + 1}
                                </span>
                                <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 font-semibold text-[var(--primary)]">
                                  {mcq.origin === 'exam' ? 'Past Exam' : 'Practice'}
                                </span>
                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                  {mcq.subject}
                                </span>
                              </div>
                              {user && (
                                <button
                                  type="button"
                                  onClick={() => handleMcqBookmark(mcq)}
                                  className={`p-1.5 rounded-lg border ${
                                    att?.is_bookmarked
                                      ? 'border-amber-500/50 bg-amber-500/10 text-amber-500'
                                      : 'border-[var(--border)] text-[var(--text-muted)]'
                                  }`}
                                  aria-label="Bookmark question"
                                >
                                  <Bookmark size={14} />
                                </button>
                              )}
                            </div>

                            <div className="text-sm font-medium text-[var(--text-main)] leading-relaxed">
                              <RichLessonContent markdown={mcq.question} />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {opts.map(([optKey, val]) => {
                                const upper = optKey.toUpperCase();
                                const isPicked = picked === upper;
                                const isTruth = hasKey && truth === upper;
                                let cls =
                                  'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] text-[var(--text-main)]';
                                if (picked) {
                                  if (isTruth) cls = 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
                                  else if (isPicked && hasKey && !isTruth) cls = 'border-rose-500 bg-rose-500/12 text-rose-700 dark:text-rose-300';
                                  else if (isPicked) cls = 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--text-main)]';
                                }
                                return (
                                  <button
                                    key={optKey}
                                    type="button"
                                    onClick={() => handleMcqOption(mcq, upper)}
                                    className={`w-full min-w-0 flex items-start gap-2 rounded-xl border px-3 py-2 text-left text-xs sm:text-sm transition-colors ${cls}`}
                                  >
                                    <span className="font-bold shrink-0">{upper}.</span>
                                    <span className="min-w-0 break-words">{val}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {picked && !hasKey && (
                              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                                Saved choice {picked} (published answer key pending)
                              </div>
                            )}

                            {mcq.explanation && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => setRevealedExplanations((p) => ({ ...p, [mcq.id]: !p[mcq.id] }))}
                                  className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1"
                                >
                                  <Eye size={13} />
                                  {showExp ? 'Hide explanation' : picked ? 'Show explanation' : 'Explanation · answer first'}
                                </button>
                                {showExp && (
                                  <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
                                    <RichLessonContent markdown={mcq.explanation} />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 3. Inline Written Prompts */}
                  {activeBundle.written.length > 0 && (
                    <div className="space-y-3">
                      {activeBundle.written.map((wq, wIdx) => {
                        const wp = writtenProgress[wq.id];
                        const isOpenAns = Boolean(revealedAnswers[wq.id]);
                        return (
                          <div key={wq.id} className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 sm:p-5 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="rounded-md bg-[var(--surface-hover)] px-2 py-0.5 font-bold text-[var(--text-main)]">
                                  W{wIdx + 1}
                                </span>
                                <span className="rounded-full bg-amber-500/14 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                  Written · ~15m
                                </span>
                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                  {wq.subject}
                                </span>
                              </div>
                              {user && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleWrittenDone(wq, undefined, !wp?.is_bookmarked)}
                                  className={`p-1.5 rounded-lg border ${
                                    wp?.is_bookmarked
                                      ? 'border-amber-500/50 bg-amber-500/10 text-amber-500'
                                      : 'border-[var(--border)] text-[var(--text-muted)]'
                                  }`}
                                  aria-label="Bookmark written question"
                                >
                                  <Bookmark size={14} />
                                </button>
                              )}
                            </div>

                            <div className="text-sm font-medium text-[var(--text-main)] leading-relaxed">
                              <RichLessonContent markdown={wq.question} />
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {wq.body?.trim() || wq.model_answer?.trim() ? (
                                <button
                                  type="button"
                                  onClick={() => setRevealedAnswers((p) => ({ ...p, [wq.id]: !p[wq.id] }))}
                                  className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                                >
                                  <FileText size={13} />
                                  {isOpenAns ? 'Hide Model Guide' : 'Show Model Guide'}
                                </button>
                              ) : (
                                <span className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                                  Exam Prompt · practice on paper
                                </span>
                              )}
                              {user && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleWrittenDone(wq, !wp?.is_done)}
                                  className={`btn btn-sm inline-flex items-center gap-1.5 ${
                                    wp?.is_done ? 'btn-primary' : 'btn-secondary'
                                  }`}
                                >
                                  <CheckCircle2 size={13} />
                                  {wp?.is_done ? 'Solved' : 'Mark Solved'}
                                </button>
                              )}
                            </div>

                            {isOpenAns && (wq.body || wq.model_answer) && (
                              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-sm">
                                <RichLessonContent markdown={wq.body || wq.model_answer} />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(activeSit.mode === 'mcq' || activeSit.mode === 'written' || activeSit.kind === 'revision') && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[var(--text-muted)]">
                      <span>Want deeper practice for {activeSit.title_en}?</span>
                      <Link
                        to={
                          activeSit.mode === 'written'
                            ? `/exams?tab=written&q=${encodeURIComponent(activeSit.title_en)}`
                            : `/exams?tab=bank&chapter=${encodeURIComponent(activeSit.chapter_name || activeSit.title_en)}`
                        }
                        className="font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1"
                      >
                        <Layers size={12} /> Open full question bank →
                      </Link>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Bottom Studio Navigation Footer */}
            <div className="border-t border-[var(--border)] bg-[var(--background)]/65 px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={!prevSit}
                onClick={() => prevSit && setActiveSittingN(prevSit.n)}
              >
                <ChevronLeft size={14} /> Previous Session
              </Button>

              <Button
                variant="primary"
                size="md"
                onClick={() => toggleSittingDone(activeSit.n, true)}
                icon={<ArrowRight size={15} />}
              >
                {nextSit
                  ? doneSittings.has(activeSit.n)
                    ? `Go to Session ${nextSit.n}`
                    : `Complete & Next Session`
                  : doneSittings.has(activeSit.n)
                  ? 'All Sessions Done'
                  : `Complete Session ${activeSit.n}`}
              </Button>
            </div>
          </section>
        </div>
      )}

      <QuizRunnerModal
        isOpen={runnerOpen}
        onClose={() => setRunnerOpen(false)}
        title={runnerTitle}
        sourceKind="custom_quiz"
        paperKey={runnerKey}
        durationMinutes={runnerDuration}
        negativeMark={0.25}
        questions={runnerQuestions}
      />
    </div>
  );
}
