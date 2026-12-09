import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { buttonClass } from '../components/Button';
import { ActivePlanHub } from '../components/prep/ActivePlanHub';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { useCanUse } from '../lib/access';
import {
  shareUrl,
  studyPlanService,
  type ExamStage,
  type PlanDay,
  type PlanMembership,
  type StudyPlan,
} from '../lib/studyPlans';

export function StudyPlanDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user, role } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);
  const canCopy = useCanUse('study_plans') || role === 'admin';

  const [plan, setPlan] = useState<StudyPlan | null | undefined>(undefined);
  const [days, setDays] = useState<PlanDay[]>([]);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [sittingProgress, setSittingProgress] = useState<Record<string, Set<number>>>({});
  const [membership, setMembership] = useState<PlanMembership | null>(null);
  const [working, setWorking] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { plan, days } = await studyPlanService.get(id);
      if (cancelled) return;
      setPlan(plan);
      setDays(days);
      if (user && plan) {
        const dayIds = days.map((d) => d.id);
        const [doneIds, sitMap, mem] = await Promise.all([
          studyPlanService.completedDayIds(user.id, dayIds),
          studyPlanService.sittingProgressMap(user.id, dayIds),
          studyPlanService.getMembership(user.id, plan.id),
        ]);
        if (!cancelled) {
          setDone(doneIds);
          setSittingProgress(sitMap);
          setMembership(mem);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, user?.id]);

  const isOwner = !!user && !!plan && plan.owner_id === user.id;
  const canEdit = isOwner || role === 'admin';
  const following = Boolean(membership);

  const requireUser = () => {
    if (user) return true;
    navigate(`/login?redirect=${encodeURIComponent(`/study-plan/${id}`)}`);
    return false;
  };

  const toggleDay = async (day: PlanDay) => {
    if (!requireUser() || !plan) return;
    const nowDone = !done.has(day.id);
    if (nowDone && !isOwner && !following) {
      const err = await studyPlanService.follow(user!.id, plan.id);
      if (!err) {
        const mem = await studyPlanService.getMembership(user!.id, plan.id);
        setMembership(mem);
      }
    }
    const err = await studyPlanService.setDayDone(user!.id, day.id, nowDone);
    if (err) {
      addToast(`Couldn't update: ${err}`, 'error');
      return;
    }
    setDone((prev) => {
      const next = new Set(prev);
      if (nowDone) next.add(day.id);
      else next.delete(day.id);
      return next;
    });
  };

  const setActivePlan = async () => {
    if (!requireUser() || !plan) return;
    setWorking(true);
    const err = await studyPlanService.setActive(plan.id);
    setWorking(false);
    if (err) {
      addToast(`Couldn't activate plan: ${err}`, 'error');
      return;
    }
    const mem = await studyPlanService.getMembership(user!.id, plan.id);
    setMembership(mem);
    addToast('Set as your active study plan', 'success');
  };

  const saveStage = async (stage: ExamStage, targetDate: string | null) => {
    if (!requireUser() || !plan) return;
    const err = await studyPlanService.updateStage(plan.id, stage, targetDate);
    if (err) {
      addToast(`Couldn't update stage: ${err}`, 'error');
      return;
    }
    const mem = await studyPlanService.getMembership(user!.id, plan.id);
    setMembership(mem);
    addToast('Updated your preparation stage', 'success');
  };

  const follow = async () => {
    if (!requireUser() || !plan) return;
    setWorking(true);
    const err = await studyPlanService.setActive(plan.id);
    setWorking(false);
    if (err) addToast(`Couldn't add plan: ${err}`, 'error');
    else {
      const mem = await studyPlanService.getMembership(user!.id, plan.id);
      setMembership(mem);
      addToast('Started this study plan', 'success');
    }
  };

  const unfollow = async () => {
    if (!user || !plan) return;
    setWorking(true);
    const err = await studyPlanService.unfollow(user.id, plan.id);
    setWorking(false);
    if (err) addToast(`Couldn't remove plan: ${err}`, 'error');
    else {
      setMembership(null);
      addToast('Removed from your plans. Your progress is kept if you add it again.', 'info');
    }
  };

  const makeCopy = async () => {
    if (!requireUser() || !plan) return;
    setWorking(true);
    const { planId, error } = await studyPlanService.copy(plan.id);
    setWorking(false);
    if (error || !planId) addToast(`Couldn't copy: ${error}`, 'error');
    else {
      addToast('Copied to your plans. It starts private.', 'success');
      navigate(`/study-plan/${planId}/edit`);
    }
  };

  const share = async () => {
    if (!plan) return;
    if (plan.visibility === 'private') {
      addToast('This plan is private. Change it to "Link only" or "Public" in Edit to share it.', 'info');
      return;
    }
    const url = shareUrl(plan.share_code);
    try {
      if (navigator.share) await navigator.share({ title: plan.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        addToast('Share link copied', 'success');
      }
    } catch {
      /* cancelled */
    }
  };

  const remove = async () => {
    if (!plan || !window.confirm(`Delete "${plan.title}"? Everyone following it loses it too. This can't be undone.`)) return;
    const err = await studyPlanService.remove(plan.id);
    if (err) addToast(`Couldn't delete: ${err}`, 'error');
    else {
      addToast('Plan deleted', 'success');
      navigate('/study-plan');
    }
  };

  if (plan === undefined) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="h-52 animate-pulse rounded-3xl bg-[var(--surface-hover)]" />
        <div className="grid gap-4 lg:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
          ))}
        </div>
      </div>
    );
  }

  if (plan === null) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-semibold text-[var(--text-main)]">Plan not found</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          It may be private, deleted, or you need to open it from its share link.
        </p>
        <Link to="/study-plan?tab=browse" className={buttonClass('secondary', 'md', 'mt-4')}>
          Browse plans
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-14">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-[var(--text-muted)]">
          <Link to="/" className="hover:text-[var(--text-main)]">Dashboard</Link>
          <span>/</span>
          <Link to="/study-plan?tab=browse" className="hover:text-[var(--text-main)]">Study Plans</Link>
          <span>/</span>
          <span className="truncate font-semibold text-[var(--text-main)] max-w-[240px] sm:max-w-md">
            {plan.title}
          </span>
        </div>

        <Link to="/study-plan?tab=browse" className={buttonClass('secondary', 'sm')}>
          <ArrowLeft size={14} /> All Plans
        </Link>
      </div>

      <ActivePlanHub
        plan={plan}
        days={days}
        doneDays={done}
        sittingProgress={sittingProgress}
        isFollowing={following}
        isOwner={isOwner}
        canEdit={canEdit}
        isActivePlan={Boolean(membership?.is_active)}
        examStage={membership?.exam_stage || 'preparing'}
        targetDate={membership?.target_date || null}
        startedAt={membership?.started_at || null}
        working={working}
        copiedShare={copied}
        onChangePost={() => navigate('/study-plan?tab=browse')}
        onSaveStage={user ? saveStage : undefined}
        onSetActive={user ? setActivePlan : undefined}
        onFollow={follow}
        onUnfollow={unfollow}
        onShare={share}
        onCopy={user && canCopy ? makeCopy : undefined}
        onDelete={canEdit ? remove : undefined}
        onToggleDayDone={toggleDay}
      />
    </div>
  );
}
