import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Flame,
  LayoutGrid,
  List,
  Lock,
  Pencil,
  Plus,
  Radio,
  Search,
  Share2,
  SlidersHorizontal,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { Button, buttonClass } from '../Button';
import { UpgradeBanner } from '../PremiumGate';
import {
  computeDayDateLabel,
  daysUntilDate,
  EXAM_STAGE_OPTIONS,
  extractPlanLane,
  minTargetDateStr,
  type ExamStage,
  type PlanDay,
  type PlanSitting,
  type StudyPlan,
} from '../../lib/studyPlans';

interface ActivePlanHubProps {
  plan: StudyPlan;
  days: PlanDay[];
  doneDays: Set<string>;
  sittingProgress: Record<string, Set<number>>;
  isFollowing: boolean;
  isOwner: boolean;
  canEdit: boolean;
  isActivePlan: boolean;
  examStage: ExamStage;
  targetDate: string | null;
  startedAt: string | null;
  working?: boolean;
  copiedShare?: boolean;
  onChangePost?: () => void;
  onSaveStage?: (stage: ExamStage, targetDate: string | null) => Promise<void> | void;
  onSetActive?: () => Promise<void> | void;
  onFollow?: () => Promise<void> | void;
  onUnfollow?: () => Promise<void> | void;
  onShare?: () => void;
  onCopy?: () => void;
  onDelete?: () => void;
  onToggleDayDone?: (day: PlanDay) => Promise<void> | void;
}

function sittingSegmentColor(s: PlanSitting, isDone: boolean): string {
  if (isDone) return 'bg-emerald-500';
  if (s.kind === 'mock' || s.mode === 'mock' || s.kind === 'review' || s.mode === 'review') {
    return 'bg-emerald-500/30 dark:bg-emerald-500/35';
  }
  if (s.track === 'nontech') return 'bg-amber-500/35 dark:bg-amber-400/35';
  return 'bg-[var(--primary)]/30 dark:bg-[var(--primary)]/40';
}

function sittingTypeIcon(mode: PlanSitting['mode']) {
  if (mode === 'mock') return <Radio size={12} className="text-emerald-500" />;
  if (mode === 'mcq' || mode === 'review') return <Target size={12} className="text-[var(--primary)]" />;
  if (mode === 'written') return <Pencil size={12} className="text-amber-500" />;
  return <BookOpen size={12} className="text-sky-500" />;
}

export function ActivePlanHub({
  plan,
  days,
  doneDays,
  sittingProgress,
  isFollowing,
  isOwner,
  canEdit,
  isActivePlan,
  examStage,
  targetDate,
  startedAt,
  working = false,
  copiedShare = false,
  onChangePost,
  onSaveStage,
  onSetActive,
  onFollow,
  onUnfollow,
  onShare,
  onCopy,
  onDelete,
  onToggleDayDone,
}: ActivePlanHubProps) {
  const inLibrary = isOwner || isFollowing;
  const meta = plan.metadata || {};
  const phases = meta.phases || [];

  const nextDay = useMemo(
    () => days.find((d) => !d.locked && !doneDays.has(d.id)) || days.find((d) => !d.locked) || days[0],
    [days, doneDays]
  );
  const lockedCount = useMemo(() => days.filter((d) => d.locked).length, [days]);
  const lockedDay = (d: PlanDay, compact: boolean) => (
    <Link
      key={d.id}
      to={`/study-plan/${plan.id}/day/${d.day}`}
      className={
        compact
          ? 'flex items-center gap-3 px-4 py-3.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]/45'
          : 'min-w-0 flex items-center gap-3 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text-muted)] hover:border-[var(--primary)]/45'
      }
    >
      <Lock size={16} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold uppercase tracking-wider">Day {d.day} · Week {d.week}</span>
        <span className="block truncate text-sm font-semibold text-[var(--text-main)]">{d.module || d.subject || `Day ${d.day}`}</span>
      </span>
      <span className="shrink-0 text-xs font-semibold text-[var(--primary)]">Unlock</span>
    </Link>
  );
  const [selectedWeek, setSelectedWeek] = useState<number>(nextDay?.week || days[0]?.week || 1);
  const [topicFilter, setTopicFilter] = useState('');
  const [viewLayout, setViewLayout] = useState<'cards' | 'agenda'>('cards');

  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [draftStage, setDraftStage] = useState<ExamStage>(examStage);
  const [draftDate, setDraftDate] = useState<string>(targetDate || '');
  const [savingStage, setSavingStage] = useState(false);
  const [dateErr, setDateErr] = useState<string | null>(null);

  const stageMeta = EXAM_STAGE_OPTIONS.find((s) => s.id === examStage) || EXAM_STAGE_OPTIONS[0];
  const daysLeft = daysUntilDate(targetDate);

  const weeks = useMemo(() => {
    const map = new Map<number, PlanDay[]>();
    for (const d of days) map.set(d.week, [...(map.get(d.week) ?? []), d]);
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [days]);

  const effectiveWeek = weeks.some(([w]) => w === selectedWeek) ? selectedWeek : (weeks[0]?.[0] ?? 1);

  const visibleDays = useMemo(() => {
    const q = topicFilter.trim().toLowerCase();
    if (q) {
      return days.filter((d) => {
        const sNames = (d.sittings || []).map((s) => `${s.title_en} ${s.subject_name || ''}`).join(' ');
        return `${d.module} ${d.subject} ${d.detailed_topics} ${d.phase} ${sNames} day ${d.day}`
          .toLowerCase()
          .includes(q);
      });
    }
    return weeks.find(([w]) => w === effectiveWeek)?.[1] ?? [];
  }, [days, weeks, effectiveWeek, topicFilter]);

  const activePhaseInfo = useMemo(() => {
    const currentDayNum = nextDay?.day ?? 1;
    const match = phases.find((p) => currentDayNum >= p.fromDay && currentDayNum <= p.toDay);
    if (match) {
      const doneInPhase = days.filter((d) => d.day >= match.fromDay && d.day <= match.toDay && doneDays.has(d.id)).length;
      const totalInPhase = Math.max(1, match.days);
      return {
        current: match,
        currentInPhase: currentDayNum - match.fromDay + 1,
        totalInPhase,
        pct: Math.round((doneInPhase / totalInPhase) * 100),
      };
    }
    const pct = days.length ? Math.round((doneDays.size / days.length) * 100) : 0;
    return {
      current: { phase: 1, key: 'core', title_en: nextDay?.phase || 'Core Roadmap', days: days.length, fromDay: 1, toDay: days.length },
      currentInPhase: nextDay?.day || 1,
      totalInPhase: days.length || 1,
      pct,
    };
  }, [phases, days, doneDays, nextDay]);

  const overallPct = days.length ? Math.round((doneDays.size / days.length) * 100) : 0;

  const nextDaySittings = nextDay?.sittings || [];
  const nextDayDoneSet = nextDay ? (sittingProgress[nextDay.id] ?? new Set<number>()) : new Set<number>();
  const nextPendingSitting = nextDaySittings.find((s) => !nextDayDoneSet.has(s.n)) || nextDaySittings[0];

  const handleSaveStage = async () => {
    const opt = EXAM_STAGE_OPTIONS.find((o) => o.id === draftStage);
    if (opt?.needsDate) {
      if (!draftDate) {
        setDateErr('Choose an exam date at least 3 days from today.');
        return;
      }
      const diff = daysUntilDate(draftDate);
      if (diff === null || diff < 3) {
        setDateErr('Pick a date at least 3 days ahead.');
        return;
      }
    }
    setDateErr(null);
    setSavingStage(true);
    try {
      await onSaveStage?.(draftStage, opt?.needsDate ? draftDate : null);
      setStageModalOpen(false);
    } finally {
      setSavingStage(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ================================================================
          1. COMPACT TRACK UTILITY STRIP
      ================================================================ */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 sm:px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary)]">
            <Compass size={12} /> {extractPlanLane(plan)}
          </span>
          <h1 className="text-sm sm:text-base font-bold text-[var(--text-main)] truncate max-w-[420px]">
            {plan.title}
          </h1>
          {plan.is_official && <BadgeCheck size={15} className="text-[var(--primary)] shrink-0" aria-label="Official track" />}
          {isActivePlan && (
            <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              Active
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {onSaveStage && (
            <Button
              variant="secondary"
              size="sm"
              icon={<SlidersHorizontal size={13} />}
              onClick={() => {
                setDraftStage(examStage);
                setDraftDate(targetDate || minTargetDateStr(14));
                setDateErr(null);
                setStageModalOpen(true);
              }}
            >
              Stage: {stageMeta.title}
            </Button>
          )}
          {onChangePost && (
            <Button variant="secondary" size="sm" onClick={onChangePost}>
              Switch Track
            </Button>
          )}
          {!isActivePlan && onSetActive && (
            <Button variant="primary" size="sm" onClick={onSetActive} disabled={working}>
              Activate
            </Button>
          )}
          {!isOwner && onFollow && onUnfollow && (
            <Button
              variant="ghost"
              size="sm"
              onClick={isFollowing ? onUnfollow : onFollow}
              disabled={working}
              icon={isFollowing ? <Check size={13} /> : <Plus size={13} />}
            >
              {isFollowing ? 'Saved' : 'Save'}
            </Button>
          )}
          {canEdit && (
            <Link to={`/study-plan/${plan.id}/edit`} className={buttonClass('ghost', 'sm')}>
              <Pencil size={13} /> Edit
            </Link>
          )}
          {plan.visibility !== 'private' && onShare && (
            <Button variant="ghost" size="sm" onClick={onShare} icon={copiedShare ? <Check size={13} /> : <Share2 size={13} />}>
              {copiedShare ? 'Copied' : 'Share'}
            </Button>
          )}
          {onCopy && (
            <Button variant="ghost" size="sm" onClick={onCopy} disabled={working} icon={<Copy size={13} />} aria-label="Duplicate plan" />
          )}
          {canEdit && onDelete && (
            <Button variant="ghost" size="sm" onClick={onDelete} icon={<Trash2 size={13} />} className="!text-[var(--error)]" aria-label="Delete plan" />
          )}
        </div>
      </header>

      {/* ================================================================
          2. MISSION CONTROL SPLIT CARD (Today Focus + Live Queue)
      ================================================================ */}
      {nextDay && (
        <section className="rounded-3xl border border-[var(--border)] bg-gradient-to-br from-[var(--primary)]/10 via-[var(--surface)] to-[var(--surface)] overflow-hidden shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 min-w-0">
            {/* Left Focus Launchpad */}
            <div className="min-w-0 lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                  <Flame size={14} /> Up Next · Day {nextDay.day} of {days.length}
                  {daysLeft !== null && daysLeft >= 0 && (
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] normal-case text-amber-700 dark:text-amber-300">
                      {daysLeft === 0 ? 'Exam today' : `${daysLeft}d to exam`}
                    </span>
                  )}
                </div>

                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-main)]">
                  {nextDay.subject || nextDay.module || nextPendingSitting?.title_en || `Day ${nextDay.day} Study Session`}
                </h2>

                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  {activePhaseInfo.current.title_en} · {doneDays.size}/{days.length} days complete ({overallPct}%)
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium text-[var(--text-muted)]">
                    <span>Overall Roadmap Completion</span>
                    <span className="font-bold text-[var(--text-main)] tabular-nums">{overallPct}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-hover)]">
                    <div
                      className="h-full rounded-full bg-[var(--primary)] transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(2, overallPct))}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Link
                    to={`/study-plan/${plan.id}/day/${nextDay.day}${nextPendingSitting ? `?sitting=${nextPendingSitting.n}` : ''}`}
                    className={buttonClass('primary', 'md', 'rounded-xl shadow-sm')}
                  >
                    {nextDayDoneSet.size > 0
                      ? `Resume Session ${nextPendingSitting?.n || 1}`
                      : `Start Day ${nextDay.day}`}
                    <ArrowRight size={16} />
                  </Link>
                  {targetDate && (
                    <span className="text-xs text-[var(--text-muted)]">Target date: {targetDate}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Right Session Queue Preview */}
            <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[var(--border)] bg-[var(--background)]/55 p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <span>Day {nextDay.day} Queue</span>
                <span className="tabular-nums text-[var(--primary)]">
                  {nextDaySittings.length > 0 ? `${nextDayDoneSet.size}/${nextDaySittings.length} done` : `${nextDay.hours}h planned`}
                </span>
              </div>

              {nextDaySittings.length > 0 ? (
                <div className="space-y-1.5 max-h-[215px] overflow-y-auto pr-1">
                  {nextDaySittings.map((s) => {
                    const done = doneDays.has(nextDay.id) || nextDayDoneSet.has(s.n);
                    const isNext = nextPendingSitting?.n === s.n && !done;
                    return (
                      <Link
                        key={s.n}
                        to={`/study-plan/${plan.id}/day/${nextDay.day}?sitting=${s.n}`}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                          isNext
                            ? 'border-[var(--primary)]/50 bg-[var(--primary-soft)]/50 text-[var(--text-main)]'
                            : done
                            ? 'border-[var(--border)] bg-[var(--surface)]/50 text-[var(--text-muted)] opacity-75'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-main)] hover:border-[var(--primary)]/40'
                        }`}
                      >
                        <span className="shrink-0">
                          {done ? <CheckCircle2 size={14} className="text-emerald-500" /> : sittingTypeIcon(s.mode)}
                        </span>
                        <span className={`flex-1 truncate font-medium ${done ? 'line-through' : ''}`}>
                          {s.n}. {s.title_en}
                        </span>
                        <span className="shrink-0 text-[10px] text-[var(--text-muted)] tabular-nums">
                          {s.minutes}m
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--text-muted)] space-y-2">
                  <p className="line-clamp-3 text-[var(--text-main)]">{nextDay.detailed_topics || nextDay.module}</p>
                  <span>MCQ target: {nextDay.mcq_target} · Written: {nextDay.written_target}</span>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================================================================
          3. SCHEDULE EXPLORER CONTROLS (Phases + Weeks + Search + Layout Switch)
      ================================================================ */}
      {days.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            {/* Phase jump chips */}
            {phases.length > 1 ? (
              <div className="flex flex-wrap gap-1.5">
                {phases.map((ph) => {
                  const firstDayInPhase = days.find((d) => d.day >= ph.fromDay && d.day <= ph.toDay);
                  const activeInPhase =
                    firstDayInPhase && visibleDays.some((d) => d.day >= ph.fromDay && d.day <= ph.toDay);
                  return (
                    <button
                      key={ph.key}
                      type="button"
                      disabled={!firstDayInPhase}
                      onClick={() => {
                        if (firstDayInPhase) {
                          setTopicFilter('');
                          setSelectedWeek(firstDayInPhase.week);
                        }
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors disabled:opacity-45 ${
                        activeInPhase
                          ? 'border-[var(--primary)]/50 bg-[var(--primary-soft)] text-[var(--primary)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      Phase {ph.phase} · {ph.title_en.replace(/^Phase \d+:\s*/i, '')}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <CalendarDays size={14} /> {weeks.length} Weeks · {days.length} Days
              </div>
            )}

            {/* Search & Cards/Agenda toggle */}
            <div className="flex items-center gap-2">
              <label className="relative flex-1 sm:w-64">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  placeholder="Find topic or day (e.g. SQL)..."
                  className="input !py-1.5 !pl-8 !text-xs w-full rounded-xl"
                />
              </label>
              <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5 shrink-0" role="group" aria-label="Schedule layout">
                <button
                  type="button"
                  onClick={() => setViewLayout('cards')}
                  aria-pressed={viewLayout === 'cards'}
                  className={`rounded-lg p-1.5 text-xs transition-colors ${
                    viewLayout === 'cards' ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                  title="Card Grid"
                >
                  <LayoutGrid size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewLayout('agenda')}
                  aria-pressed={viewLayout === 'agenda'}
                  className={`rounded-lg p-1.5 text-xs transition-colors ${
                    viewLayout === 'agenda' ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                  title="Compact Agenda List"
                >
                  <List size={15} />
                </button>
              </div>
            </div>
          </div>

          {/* Week Horizontal Scroller */}
          {!topicFilter.trim() && (
            <div className="flex min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1">
              {weeks.map(([weekNum, wdays]) => {
                const isSelected = weekNum === effectiveWeek;
                const weekDoneCount = wdays.filter((d) => doneDays.has(d.id)).length;
                const allDone = inLibrary && weekDoneCount === wdays.length;
                return (
                  <button
                    key={weekNum}
                    type="button"
                    onClick={() => setSelectedWeek(weekNum)}
                    className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                        : allDone
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    Week {weekNum}
                    {weekDoneCount > 0 ? ` (${weekDoneCount}/${wdays.length})` : ''}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          4. CLEAN SCHEDULE VIEWS (Calm 2-Col Cards OR Scannable Agenda)
      ================================================================ */}
      {lockedCount > 0 && <UpgradeBanner feature="study_plans" />}

      {days.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--text-muted)]">
          This study plan has no scheduled days yet.
        </div>
      ) : visibleDays.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-main)]">No days match “{topicFilter}”</p>
          <Button variant="secondary" size="sm" onClick={() => setTopicFilter('')}>
            Clear search
          </Button>
        </div>
      ) : viewLayout === 'cards' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 min-w-0">
          {visibleDays.map((d) => {
            if (d.locked) return lockedDay(d, false);
            const sittings = d.sittings || [];
            const dayDone = doneDays.has(d.id);
            const doneSitSet = sittingProgress[d.id] ?? new Set<number>();
            const totalItems = sittings.length;
            const completedSits = dayDone ? totalItems : doneSitSet.size;
            const totalMin = sittings.reduce((acc, s) => acc + (s.minutes || 0), 0) || Math.round(d.hours * 60);
            const topics = Array.from(
              new Set(sittings.filter((s) => s.kind !== 'mock' && s.title_en).map((s) => s.title_en))
            );
            const primaryTopic = topics[0] || d.module || d.subject || `Day ${d.day}`;
            const topicChips = topics.slice(0, 3);
            const isNextDay = nextDay?.id === d.id;
            const { dateStr } = computeDayDateLabel(d.day, startedAt);

            return (
              <article
                key={d.id}
                className={`min-w-0 rounded-2xl border bg-[var(--surface)] p-5 flex flex-col justify-between gap-4 transition-all ${
                  isNextDay
                    ? 'border-[var(--primary)]/70 ring-1 ring-[var(--primary)]/25 shadow-sm'
                    : dayDone
                    ? 'border-emerald-500/40'
                    : 'border-[var(--border)] hover:border-[var(--primary)]/45'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        <span>Day {d.day} · {dateStr}</span>
                        {isNextDay && !dayDone && (
                          <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                            Up Next
                          </span>
                        )}
                        {dayDone && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            Completed
                          </span>
                        )}
                      </div>
                      <Link
                        to={`/study-plan/${plan.id}/day/${d.day}`}
                        className="block text-base font-bold text-[var(--text-main)] hover:text-[var(--primary)] transition-colors line-clamp-1"
                      >
                        {primaryTopic}
                      </Link>
                    </div>

                    {onToggleDayDone && (
                      <button
                        type="button"
                        onClick={() => onToggleDayDone(d)}
                        title={dayDone ? 'Mark day incomplete' : 'Mark day complete'}
                        className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-emerald-500 shrink-0"
                      >
                        <CheckCircle2 size={20} className={dayDone ? 'text-emerald-500' : ''} />
                      </button>
                    )}
                  </div>

                  {/* Clean Topic Pills */}
                  {topicChips.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {topicChips.map((tc) => (
                        <span
                          key={tc}
                          className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] truncate max-w-[190px]"
                        >
                          {tc}
                        </span>
                      ))}
                    </div>
                  ) : (
                    d.detailed_topics && (
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2">{d.detailed_topics}</p>
                    )
                  )}

                  {/* Sleek 8-Segment Visual Session Bar instead of cluttered 8 mini boxes */}
                  {sittings.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex gap-1.5" role="group" aria-label={`Day ${d.day} sessions`}>
                        {sittings.map((s) => {
                          const sDone = dayDone || doneSitSet.has(s.n);
                          return (
                            <Link
                              key={s.n}
                              to={`/study-plan/${plan.id}/day/${d.day}?sitting=${s.n}`}
                              title={`Session ${s.n}: ${s.title_en} (${s.minutes}m)`}
                              className={`h-2.5 flex-1 rounded-full transition-all hover:opacity-80 ${sittingSegmentColor(s, sDone)}`}
                            />
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>{completedSits} of {totalItems} sessions complete</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock size={11} /> ~{totalMin}m
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {typeof d.exam_share === 'number' && d.exam_share > 0
                      ? `${d.exam_share}% exam weight`
                      : sittings.length === 0
                      ? `${d.mcq_target} MCQs · ${d.written_target} Written`
                      : `Week ${d.week}`}
                  </span>
                  <Link
                    to={`/study-plan/${plan.id}/day/${d.day}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    Open Day Workspace <ArrowRight size={13} />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Ultra-Scannable Compact Agenda View */
        <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          {visibleDays.map((d) => {
            if (d.locked) return lockedDay(d, true);
            const sittings = d.sittings || [];
            const dayDone = doneDays.has(d.id);
            const doneSitSet = sittingProgress[d.id] ?? new Set<number>();
            const totalItems = sittings.length;
            const completedSits = dayDone ? totalItems : doneSitSet.size;
            const primaryTopic =
              sittings.find((s) => s.kind !== 'mock')?.title_en || d.subject || d.module || `Day ${d.day}`;
            const totalMin = sittings.reduce((acc, s) => acc + (s.minutes || 0), 0) || Math.round(d.hours * 60);

            return (
              <div
                key={d.id}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--surface-hover)]/45 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onToggleDayDone?.(d)}
                    className="shrink-0 text-[var(--text-muted)] hover:text-emerald-500"
                    title={dayDone ? 'Mark incomplete' : 'Mark complete'}
                  >
                    <CheckCircle2 size={18} className={dayDone ? 'text-emerald-500' : ''} />
                  </button>
                  <span className="rounded-lg bg-[var(--background)] border border-[var(--border)] px-2 py-0.5 font-mono text-xs font-bold shrink-0">
                    Day {d.day}
                  </span>
                  <Link
                    to={`/study-plan/${plan.id}/day/${d.day}`}
                    className="truncate text-sm font-semibold text-[var(--text-main)] hover:text-[var(--primary)]"
                  >
                    {primaryTopic}
                  </Link>
                </div>

                <div className="flex items-center gap-4 shrink-0 text-xs text-[var(--text-muted)]">
                  {totalItems > 0 && (
                    <span className="tabular-nums font-medium">{completedSits}/{totalItems}</span>
                  )}
                  <span className="tabular-nums hidden sm:inline">~{totalMin}m</span>
                  <Link
                    to={`/study-plan/${plan.id}/day/${d.day}`}
                    className={buttonClass('secondary', 'sm', '!py-1')}
                  >
                    Open
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================
          STAGE CALIBRATION MODAL (Clean Focused Dialog vs Inline Clutter)
      ================================================================ */}
      {stageModalOpen && onSaveStage && (
        <div className="menu-sheet-backdrop" onClick={() => setStageModalOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Calibrate Preparation Stage"
            className="menu-sheet !max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[var(--text-main)]">Calibrate Study Stage</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Adjust intensity & countdown without affecting completed work.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStageModalOpen(false)}
                className="btn btn-ghost btn-sm !p-2"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="menu-sheet-body space-y-4">
              <div className="space-y-2">
                {EXAM_STAGE_OPTIONS.map((opt) => {
                  const picked = draftStage === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDraftStage(opt.id);
                        setDateErr(null);
                      }}
                      className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                        picked
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)]/55 ring-1 ring-[var(--primary)]/35'
                          : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--text-muted)]/60'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          picked ? 'border-[var(--primary)] bg-[var(--primary)]' : 'border-[var(--text-muted)]'
                        }`}
                      >
                        {picked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">{opt.title}</div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{opt.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {EXAM_STAGE_OPTIONS.find((o) => o.id === draftStage)?.needsDate && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--text-main)]">
                    Target Exam Date
                  </label>
                  <input
                    type="date"
                    min={minTargetDateStr(3)}
                    value={draftDate}
                    onChange={(e) => {
                      setDraftDate(e.target.value);
                      setDateErr(null);
                    }}
                    className="input text-sm"
                  />
                  {dateErr && <p className="text-xs text-[var(--error)]">{dateErr}</p>}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" size="sm" onClick={() => setStageModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" disabled={savingStage} onClick={handleSaveStage}>
                  {savingStage ? 'Saving...' : 'Save Calibration'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
