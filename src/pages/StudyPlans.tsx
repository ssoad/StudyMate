import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, BookOpen, CalendarDays, Layers, Plus } from 'lucide-react';
import { buttonClass } from '../components/Button';
import { ActivePlanHub } from '../components/prep/ActivePlanHub';
import { PlanCatalogView } from '../components/prep/PlanCatalogView';
import { PlanPreviewModal } from '../components/prep/PlanPreviewModal';
import { useAuthStore, roleFor } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { useCanUse } from '../lib/access';
import {
  studyPlanService,
  type ExamStage,
  type LibraryPlan,
  type PlanDay,
  type PublicPlanSummary,
} from '../lib/studyPlans';

type ViewTab = 'active' | 'catalog' | 'mine';

export function StudyPlans() {
  const { user, role } = useAuthStore();
  const canCreatePlans = useCanUse('study_plans') || role === 'admin';
  const navigate = useNavigate();
  const addToast = useToastStore((s) => s.addToast);
  const [params, setParams] = useSearchParams();

  const rawTab = params.get('tab');
  const requestedTab: ViewTab =
    rawTab === 'browse' || rawTab === 'catalog'
      ? 'catalog'
      : rawTab === 'mine'
      ? 'mine'
      : 'active';

  const [library, setLibrary] = useState<LibraryPlan[] | null>(null);
  const [publicPlans, setPublicPlans] = useState<PublicPlanSummary[] | null>(null);
  const [activeDays, setActiveDays] = useState<PlanDay[]>([]);
  const [doneDays, setDoneDays] = useState<Set<string>>(new Set());
  const [sittingProgress, setSittingProgress] = useState<Record<string, Set<number>>>({});
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [previewPlan, setPreviewPlan] = useState<PublicPlanSummary | null>(null);
  const [working, setWorking] = useState(false);

  const activePlan: LibraryPlan | null =
    library && library.length > 0 ? library.find((p) => p.is_active) || library[0] : null;

  const effectiveTab: ViewTab = !user
    ? 'catalog'
    : requestedTab === 'active' && library !== null && library.length === 0
    ? 'catalog'
    : requestedTab;

  const setView = (view: ViewTab) => {
    if (view === 'active') setParams({}, { replace: true });
    else if (view === 'catalog') setParams({ tab: 'browse' }, { replace: true });
    else setParams({ tab: 'mine' }, { replace: true });
  };

  const refreshLibrary = async () => {
    if (!user) return [];
    const list = await studyPlanService.library(user.id);
    setLibrary(list);
    return list;
  };

  useEffect(() => {
    let cancelled = false;
    studyPlanService.listPublic().then((res) => {
      if (!cancelled) setPublicPlans(res);
    });
    if (user) {
      studyPlanService.library(user.id).then((res) => {
        if (!cancelled) setLibrary(res);
      });
    } else {
      setLibrary([]);
    }
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Load days & progress for the currently active plan when viewing Hub
  useEffect(() => {
    if (!user || !activePlan || effectiveTab !== 'active') return;
    let cancelled = false;
    setLoadingDetail(true);
    (async () => {
      const { days } = await studyPlanService.get(activePlan.id);
      if (cancelled) return;
      setActiveDays(days);
      const dayIds = days.map((d) => d.id);
      const [doneSet, sitMap] = await Promise.all([
        studyPlanService.completedDayIds(user.id, dayIds),
        studyPlanService.sittingProgressMap(user.id, dayIds),
      ]);
      if (!cancelled) {
        setDoneDays(doneSet);
        setSittingProgress(sitMap);
      }
    })().finally(() => {
      if (!cancelled) setLoadingDetail(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, activePlan?.id, effectiveTab]);

  const handleStartPlan = async (plan: PublicPlanSummary) => {
    if (!user) {
      setPreviewPlan(null);
      navigate(`/login?redirect=${encodeURIComponent(`/study-plan/${plan.id}`)}`);
      return;
    }
    setWorking(true);
    const err = await studyPlanService.setActive(plan.id);
    setWorking(false);
    if (err) {
      addToast(`Could not switch plan: ${err}`, 'error');
      return;
    }
    setPreviewPlan(null);
    await refreshLibrary();
    setView('active');
    addToast(`Started “${plan.title}” — existing progress is preserved.`, 'success');
  };

  const handleSaveStage = async (stage: ExamStage, targetDate: string | null) => {
    if (!user || !activePlan) return;
    const err = await studyPlanService.updateStage(activePlan.id, stage, targetDate);
    if (err) {
      addToast(`Could not update stage: ${err}`, 'error');
      return;
    }
    await refreshLibrary();
    addToast('Updated your preparation stage.', 'success');
  };

  const handleToggleDay = async (day: PlanDay) => {
    if (!user || !activePlan) return;
    const nowDone = !doneDays.has(day.id);
    const err = await studyPlanService.setDayDone(user.id, day.id, nowDone);
    if (err) {
      addToast(`Couldn't update: ${err}`, 'error');
      return;
    }
    setDoneDays((prev) => {
      const next = new Set(prev);
      if (nowDone) next.add(day.id);
      else next.delete(day.id);
      return next;
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-14">
      {/* Breadcrumb & Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-[var(--text-muted)]">
          <Link to="/" className="hover:text-[var(--text-main)] inline-flex items-center gap-1">
            <ArrowLeft size={14} /> Dashboard
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--text-main)]">Study Plan</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user && library && library.length > 0 && (
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5">
              <button
                type="button"
                onClick={() => setView('active')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  effectiveTab === 'active'
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                Active Plan
              </button>
              <button
                type="button"
                onClick={() => setView('mine')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  effectiveTab === 'mine'
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                My Plans ({library.length})
              </button>
              <button
                type="button"
                onClick={() => setView('catalog')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  effectiveTab === 'catalog'
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                All Roadmaps ({publicPlans?.length || 22})
              </button>
            </div>
          )}

          {user && canCreatePlans && (
            <Link to="/study-plan/new" className={buttonClass('secondary', 'sm')}>
              <Plus size={14} /> Custom Plan
            </Link>
          )}
        </div>
      </div>

      {/* Main View */}
      {library === null && user ? (
        <div className="space-y-4">
          <div className="h-52 animate-pulse rounded-3xl bg-[var(--surface-hover)]" />
          <div className="grid gap-4 lg:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
            ))}
          </div>
        </div>
      ) : effectiveTab === 'active' && activePlan ? (
        loadingDetail && activeDays.length === 0 ? (
          <div className="space-y-4">
            <div className="h-52 animate-pulse rounded-3xl bg-[var(--surface-hover)]" />
            <div className="grid gap-4 lg:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
              ))}
            </div>
          </div>
        ) : (
          <ActivePlanHub
            plan={activePlan}
            days={activeDays}
            doneDays={doneDays}
            sittingProgress={sittingProgress}
            isFollowing={activePlan.relation === 'following'}
            isOwner={activePlan.owner_id === user?.id}
            canEdit={activePlan.owner_id === user?.id || role === 'admin' || roleFor(user) === 'admin'}
            isActivePlan={true}
            examStage={activePlan.exam_stage}
            targetDate={activePlan.target_date}
            startedAt={activePlan.started_at}
            working={working}
            onChangePost={() => setView('catalog')}
            onSaveStage={handleSaveStage}
            onToggleDayDone={handleToggleDay}
          />
        )
      ) : effectiveTab === 'mine' && user ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-main)]">Your Saved & Custom Plans</h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Switch your active track anytime or edit custom schedules.
              </p>
            </div>
            {canCreatePlans && (
              <Link to="/study-plan/new" className={buttonClass('primary', 'sm')}>
                <Plus size={15} /> Create custom plan
              </Link>
            )}
          </div>

          {!library || library.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center space-y-3">
              <CalendarDays size={30} className="mx-auto text-[var(--text-muted)]" />
              <div className="text-base font-semibold text-[var(--text-main)]">No saved plans yet</div>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Choose a curated post-wise roadmap or build your own schedule.
              </p>
              <button type="button" onClick={() => setView('catalog')} className={buttonClass('primary', 'sm')}>
                Browse 21 Official Roadmaps
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {library.map((p) => {
                const pct = p.day_count ? Math.round((p.done_count / p.day_count) * 100) : 0;
                return (
                  <div
                    key={p.id}
                    className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 bg-[var(--surface)] ${
                      p.is_active ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]/35' : 'border-[var(--border)]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-base text-[var(--text-main)] line-clamp-2">{p.title}</h3>
                        {p.is_official && <BadgeCheck size={17} className="shrink-0 text-[var(--primary)]" />}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {p.is_active && (
                          <span className="rounded-full bg-[var(--primary)]/14 px-2.5 py-0.5 font-bold text-[var(--primary)]">
                            Active Plan
                          </span>
                        )}
                        <span className="rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 text-[var(--text-muted)]">
                          {p.relation === 'owner' ? 'Custom' : 'Followed'}
                        </span>
                      </div>
                      <div className="space-y-1 pt-1">
                        <div className="flex justify-between text-xs text-[var(--text-muted)]">
                          <span>
                            {p.done_count} of {p.day_count} days
                          </span>
                          <span className="font-semibold text-[var(--text-main)]">{pct}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
                          <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                      <Link to={`/study-plan/${p.id}`} className={buttonClass('secondary', 'sm')}>
                        <BookOpen size={14} /> Open Hub
                      </Link>
                      {!p.is_active && (
                        <button
                          type="button"
                          disabled={working}
                          onClick={async () => {
                            setWorking(true);
                            await studyPlanService.setActive(p.id);
                            await refreshLibrary();
                            setWorking(false);
                            setView('active');
                          }}
                          className={buttonClass('primary', 'sm')}
                        >
                          <Layers size={14} /> Set Active
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <PlanCatalogView
          plans={publicPlans}
          library={library}
          activePlanId={activePlan?.id}
          onPreview={(p) => setPreviewPlan(p)}
          onSelectPlan={handleStartPlan}
          onBackToActive={activePlan ? () => setView('active') : undefined}
        />
      )}

      <PlanPreviewModal
        plan={previewPlan}
        isActive={Boolean(previewPlan && activePlan?.id === previewPlan.id)}
        onClose={() => setPreviewPlan(null)}
        onStartPlan={handleStartPlan}
      />
    </div>
  );
}
