import { supabase } from './supabase';

/**
 * Study plans: 21 curated post-wise official roadmaps plus user-created and shared plans.
 * Supports Active Plan selection, Exam Stage pacing ("Where are you now?"), multi-phase tracking,
 * and per-sitting completion inside study_plan_sitting_progress.
 */
export type PlanVisibility = 'private' | 'unlisted' | 'public';

export type ExamStage =
  | 'preparing'
  | 'prelim_coming'
  | 'prelim_written_same'
  | 'passed_prelim'
  | 'passed_written';

export interface PlanSectionMix {
  name: string;
  pct: number;
  marks?: number;
}

export interface PlanPhaseMeta {
  phase: number;
  key: string;
  title_en: string;
  title_bn?: string;
  days: number;
  fromDay: number;
  toDay: number;
}

export interface PlanMockMeta {
  format?: string;
  minutes?: number;
  questions?: number;
}

export interface PlanMetadata {
  plan_key?: string;
  lane?: string;
  title_bn?: string;
  common?: boolean;
  total_days?: number;
  hours_per_day?: number;
  sittings_per_day?: number;
  sitting_minutes?: number;
  section_mix?: PlanSectionMix[];
  mock?: PlanMockMeta;
  phases?: PlanPhaseMeta[];
  totals?: {
    mcq?: number;
    lessons?: number;
    written?: { write?: number; outline?: number };
    questionBank?: number;
    lessonMinutes?: number;
  };
  exam_share_at_phase1_end?: number;
}

export interface SittingLessonPart {
  lesson_id: string;
  part: number;
  parts: number;
  title_en: string;
  title_bn?: string;
  minutes: number;
}

export interface PlanSitting {
  n: number;
  kind: 'topic' | 'mock' | 'revision' | 'review';
  track?: 'tech' | 'nontech' | null;
  mode: 'lesson' | 'mcq' | 'written' | 'mixed' | 'mock' | 'review';
  title_en: string;
  title_bn?: string;
  chapter_name?: string;
  subject_name?: string;
  minutes: number;
  mcq_count?: number;
  mcq_offset?: number;
  written_count?: number;
  written_offset?: number;
  review_count?: number;
  lesson_parts?: SittingLessonPart[];
  mock?: PlanMockMeta;
  topic_stats?: {
    subject_name: string;
    mcq_count: number;
    written_count: number;
    exam_mcq_count?: number;
  };
}

export interface StudyPlan {
  id: string;
  owner_id: string | null;
  title: string;
  description: string;
  visibility: PlanVisibility;
  is_official: boolean;
  share_code: string;
  copied_from: string | null;
  metadata?: PlanMetadata;
  created_at: string;
  updated_at: string;
  owner?: { full_name: string | null } | null;
}

export interface PlanDay {
  id: string;
  plan_id: string;
  week: number;
  day: number;
  phase: string;
  subject: string;
  module: string;
  detailed_topics: string;
  hours: number;
  mcq_target: number;
  written_target: number;
  pyq_target: number;
  practice_checklist: string;
  daily_deliverable: string;
  source: string;
  sittings?: PlanSitting[];
  exam_share?: number;
  /** Outline-only day: the reader's plan level doesn't include it (see study_plan_day_outline). */
  locked?: boolean;
}

export type PlanDayInput = Omit<PlanDay, 'id' | 'plan_id' | 'sittings' | 'exam_share'>;

export interface PlanMembership {
  user_id: string;
  plan_id: string;
  is_active: boolean;
  exam_stage: ExamStage;
  target_date: string | null;
  started_at: string;
}

export interface PublicPlanSummary {
  id: string;
  title: string;
  description: string;
  is_official: boolean;
  owner_name: string;
  share_code: string;
  day_count: number;
  follower_count: number;
  metadata?: PlanMetadata;
  updated_at: string;
}

export interface PlanByCode {
  id: string;
  title: string;
  description: string;
  visibility: PlanVisibility;
  is_official: boolean;
  owner_name: string;
  day_count: number;
  created_at: string;
}

/** A plan in the user's library, with their progress and active state. */
export interface LibraryPlan extends StudyPlan {
  relation: 'owner' | 'following';
  day_count: number;
  done_count: number;
  is_active: boolean;
  exam_stage: ExamStage;
  target_date: string | null;
  started_at: string;
}

export const EXAM_STAGE_OPTIONS: Array<{
  id: ExamStage;
  title: string;
  subtitle: string;
  needsDate?: boolean;
}> = [
  { id: 'preparing', title: 'Preparing', subtitle: 'No circular yet — balanced steady pacing' },
  {
    id: 'prelim_coming',
    title: 'Prelim coming',
    subtitle: 'I know the prelim date — prioritize MCQ & Core coverage',
    needsDate: true,
  },
  {
    id: 'prelim_written_same',
    title: 'Prelim + written on the same day',
    subtitle: 'Admit card combines MCQ and written together',
    needsDate: true,
  },
  { id: 'passed_prelim', title: 'Passed the prelim', subtitle: 'Written exam is next — focus on written guides' },
  { id: 'passed_written', title: 'Passed the written', subtitle: 'Viva board is next — focus on viva & revision' },
];

export const SECTION_BAR_COLOR: Record<string, string> = {
  it: 'bg-[var(--primary)]',
  maths: 'bg-amber-500',
  'writing/translation': 'bg-emerald-500',
  gk: 'bg-rose-500',
  bangla: 'bg-sky-500',
  english: 'bg-violet-500',
};

export function sectionColorClass(name: string): string {
  const key = name.trim().toLowerCase();
  return SECTION_BAR_COLOR[key] || 'bg-[var(--primary)]';
}

export function extractPlanLane(plan: Pick<StudyPlan, 'title' | 'is_official' | 'metadata'>): string {
  if (plan.metadata?.lane) return plan.metadata.lane;
  if (!plan.is_official) return 'Custom & Community';
  const prefix = plan.title.split(':')[0]?.trim() || 'Other';
  if (prefix === 'Bangladesh Bank') return 'Bank';
  if (prefix === 'Overall') return 'For Everyone';
  return prefix;
}

export function computeDayDateLabel(dayNum: number, startedAt?: string | null): { dateStr: string; isToday: boolean } {
  const base = startedAt ? new Date(`${startedAt}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return { dateStr: `Day ${dayNum}`, isToday: dayNum === 1 };
  const target = new Date(base);
  target.setDate(base.getDate() + Math.max(0, dayNum - 1));
  const now = new Date();
  const isToday =
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate();
  const dateStr = target.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return { dateStr, isToday };
}

export function minTargetDateStr(daysAhead = 3): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

export function daysUntilDate(targetDate?: string | null): number | null {
  if (!targetDate) return null;
  const target = new Date(`${targetDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

const PLAN_COLUMNS =
  'id, owner_id, title, description, visibility, is_official, share_code, copied_from, metadata, created_at, updated_at';
const DAY_COLUMNS =
  'id, plan_id, week, day, phase, subject, module, detailed_topics, hours, mcq_target, written_target, pyq_target, practice_checklist, daily_deliverable, source, sittings, exam_share';

export const VISIBILITY_LABEL: Record<PlanVisibility, string> = {
  private: 'Private',
  unlisted: 'Link only',
  public: 'Public',
};

export const VISIBILITY_HELP: Record<PlanVisibility, string> = {
  private: 'Only you can see it.',
  unlisted: 'Anyone with the link can view and add it.',
  public: 'Listed in Browse for everyone.',
};

export function emptyDay(prev?: PlanDayInput): PlanDayInput {
  return {
    week: prev?.week ?? 1,
    day: prev ? prev.day + 1 : 1,
    phase: prev?.phase ?? '',
    subject: '',
    module: '',
    detailed_topics: '',
    hours: prev?.hours ?? 2,
    mcq_target: 0,
    written_target: 0,
    pyq_target: 0,
    practice_checklist: '',
    daily_deliverable: '',
    source: '',
  };
}

export function shareUrl(code: string): string {
  return `${window.location.origin}/study-plan/join/${code}`;
}

/** Sort key: week, then day. */
export function byWeekDay(a: Pick<PlanDay, 'week' | 'day'>, b: Pick<PlanDay, 'week' | 'day'>) {
  return a.week - b.week || a.day - b.day;
}

function errMessage(error: unknown): string {
  if (!error) return 'Something went wrong';
  if (typeof error === 'object' && error && 'message' in error) return String((error as { message: unknown }).message);
  return String(error);
}

/**
 * Days the reader's plan doesn't include come back from the outline only; add them as
 * locked placeholders so plan pages still show the whole schedule.
 */
function withLockedDays(
  days: PlanDay[],
  outline: { id: string; plan_id: string; week: number; day: number; phase: string; subject: string; module: string; hours: number; locked: boolean }[]
): PlanDay[] {
  const have = new Set(days.map((d) => d.id));
  const locked: PlanDay[] = outline
    .filter((o) => o.locked && !have.has(o.id))
    .map((o) => ({
      ...o,
      detailed_topics: '',
      mcq_target: 0,
      written_target: 0,
      pyq_target: 0,
      practice_checklist: '',
      daily_deliverable: '',
      source: '',
      sittings: [],
      locked: true,
    }));
  return [...days, ...locked];
}

export const studyPlanService = {
  /** Plans you own plus plans you follow, ordered with active plan first. */
  async library(userId: string): Promise<LibraryPlan[]> {
    const [owned, followed] = await Promise.all([
      supabase!.from('study_plans').select(PLAN_COLUMNS).eq('owner_id', userId).order('updated_at', { ascending: false }),
      supabase!
        .from('study_plan_members')
        .select(`plan_id, is_active, exam_stage, target_date, started_at, added_at, plan:study_plans(${PLAN_COLUMNS})`)
        .eq('user_id', userId)
        .order('is_active', { ascending: false })
        .order('added_at', { ascending: false }),
    ]);

    const memberMeta = new Map<
      string,
      { is_active: boolean; exam_stage: ExamStage; target_date: string | null; started_at: string }
    >();
    for (const row of (followed.data ?? []) as unknown as {
      plan_id: string;
      is_active?: boolean;
      exam_stage?: ExamStage;
      target_date?: string | null;
      started_at?: string;
    }[]) {
      memberMeta.set(row.plan_id, {
        is_active: Boolean(row.is_active),
        exam_stage: row.exam_stage || 'preparing',
        target_date: row.target_date ?? null,
        started_at: row.started_at || new Date().toISOString().slice(0, 10),
      });
    }

    const plans: LibraryPlan[] = [];
    const todayIso = new Date().toISOString().slice(0, 10);
    for (const p of (owned.data ?? []) as StudyPlan[]) {
      const m = memberMeta.get(p.id);
      plans.push({
        ...p,
        relation: 'owner',
        day_count: 0,
        done_count: 0,
        is_active: m?.is_active ?? false,
        exam_stage: m?.exam_stage ?? 'preparing',
        target_date: m?.target_date ?? null,
        started_at: m?.started_at ?? todayIso,
      });
    }
    for (const row of (followed.data ?? []) as unknown as {
      is_active?: boolean;
      exam_stage?: ExamStage;
      target_date?: string | null;
      started_at?: string;
      plan: StudyPlan | null;
    }[]) {
      if (row.plan && !plans.some((p) => p.id === row.plan!.id)) {
        plans.push({
          ...row.plan,
          relation: 'following',
          day_count: 0,
          done_count: 0,
          is_active: Boolean(row.is_active),
          exam_stage: row.exam_stage || 'preparing',
          target_date: row.target_date ?? null,
          started_at: row.started_at || todayIso,
        });
      }
    }
    if (plans.length === 0) return plans;

    // Ensure at least one plan acts as primary/active if user has plans
    if (!plans.some((p) => p.is_active)) {
      plans[0].is_active = true;
    }

    const ids = plans.map((p) => p.id);
    const { data: days } = await supabase!.from('study_plan_days').select('id, plan_id').in('plan_id', ids);
    const dayIds = (days ?? []).map((d) => d.id as string);
    const done = new Set<string>();
    if (dayIds.length) {
      for (let i = 0; i < dayIds.length; i += 150) {
        const { data } = await supabase!
          .from('study_plan_progress')
          .select('day_id')
          .eq('user_id', userId)
          .in('day_id', dayIds.slice(i, i + 150));
        for (const r of data ?? []) done.add(r.day_id as string);
      }
    }
    for (const d of days ?? []) {
      const plan = plans.find((p) => p.id === d.plan_id);
      if (!plan) continue;
      plan.day_count += 1;
      if (done.has(d.id as string)) plan.done_count += 1;
    }

    plans.sort((a, b) => Number(b.is_active) - Number(a.is_active));
    return plans;
  },

  async listPublic(): Promise<PublicPlanSummary[]> {
    const { data } = await supabase!.rpc('list_public_study_plans');
    return ((data ?? []) as PublicPlanSummary[]).map((p) => ({
      ...p,
      day_count: Number(p.day_count),
      follower_count: Number(p.follower_count),
    }));
  },

  async get(planId: string): Promise<{ plan: StudyPlan | null; days: PlanDay[] }> {
    const [{ data: plan }, { data: days }, { data: outline }] = await Promise.all([
      supabase!.from('study_plans').select(`${PLAN_COLUMNS}, owner:profiles!study_plans_owner_id_fkey(full_name)`).eq('id', planId).maybeSingle(),
      supabase!.from('study_plan_days').select(DAY_COLUMNS).eq('plan_id', planId),
      supabase!.from('study_plan_day_outline').select('id, plan_id, week, day, phase, subject, module, hours, locked').eq('plan_id', planId),
    ]);
    return { plan: (plan as StudyPlan | null) ?? null, days: withLockedDays((days ?? []) as PlanDay[], outline ?? []).sort(byWeekDay) };
  },

  async getMembership(userId: string, planId: string): Promise<PlanMembership | null> {
    const { data } = await supabase!
      .from('study_plan_members')
      .select('user_id, plan_id, is_active, exam_stage, target_date, started_at')
      .eq('user_id', userId)
      .eq('plan_id', planId)
      .maybeSingle();
    return (data as PlanMembership | null) ?? null;
  },

  async setActive(planId: string, examStage?: ExamStage, targetDate?: string | null): Promise<string | null> {
    const { error } = await supabase!.rpc('set_active_study_plan', {
      p_plan_id: planId,
      p_exam_stage: examStage ?? null,
      p_target_date: targetDate || null,
    });
    return error ? errMessage(error) : null;
  },

  async updateStage(planId: string, examStage: ExamStage, targetDate: string | null): Promise<string | null> {
    const { error } = await supabase!.rpc('update_study_plan_stage', {
      p_plan_id: planId,
      p_exam_stage: examStage,
      p_target_date: targetDate || null,
    });
    return error ? errMessage(error) : null;
  },

  async getByCode(code: string): Promise<PlanByCode | null> {
    const { data } = await supabase!.rpc('get_study_plan_by_code', { p_code: code });
    const row = (data as PlanByCode[] | null)?.[0];
    return row ? { ...row, day_count: Number(row.day_count) } : null;
  },

  async isFollowing(userId: string, planId: string): Promise<boolean> {
    const { data } = await supabase!.from('study_plan_members').select('plan_id').eq('user_id', userId).eq('plan_id', planId).maybeSingle();
    return !!data;
  },

  async follow(userId: string, planId: string): Promise<string | null> {
    const { error } = await supabase!.from('study_plan_members').insert({ user_id: userId, plan_id: planId });
    return error && error.code !== '23505' ? errMessage(error) : null;
  },

  async joinByCode(code: string): Promise<{ planId: string | null; error: string | null }> {
    const { data, error } = await supabase!.rpc('join_study_plan', { p_code: code });
    return { planId: (data as string | null) ?? null, error: error ? errMessage(error) : null };
  },

  async unfollow(userId: string, planId: string): Promise<string | null> {
    const { error } = await supabase!.from('study_plan_members').delete().eq('user_id', userId).eq('plan_id', planId);
    return error ? errMessage(error) : null;
  },

  async copy(planId: string): Promise<{ planId: string | null; error: string | null }> {
    const { data, error } = await supabase!.rpc('copy_study_plan', { p_plan_id: planId });
    return { planId: (data as string | null) ?? null, error: error ? errMessage(error) : null };
  },

  async create(input: { title: string; description: string; visibility: PlanVisibility; is_official?: boolean; owner_id: string }) {
    const { data, error } = await supabase!.from('study_plans').insert(input).select(PLAN_COLUMNS).single();
    return { plan: (data as StudyPlan | null) ?? null, error: error ? errMessage(error) : null };
  },

  async update(planId: string, input: Partial<Pick<StudyPlan, 'title' | 'description' | 'visibility' | 'is_official'>>) {
    const { error } = await supabase!.from('study_plans').update(input).eq('id', planId);
    return error ? errMessage(error) : null;
  },

  async remove(planId: string) {
    const { error } = await supabase!.from('study_plans').delete().eq('id', planId);
    return error ? errMessage(error) : null;
  },

  /** Replace all days of a plan (used by the editor and spreadsheet import). */
  async saveDays(planId: string, days: (PlanDayInput & { id?: string })[]): Promise<string | null> {
    const { data: existing } = await supabase!.from('study_plan_days').select('id').eq('plan_id', planId);
    const keep = new Set(days.filter((d) => d.id).map((d) => d.id));
    const toDelete = (existing ?? []).map((r) => r.id as string).filter((id) => !keep.has(id));
    if (toDelete.length) {
      const { error } = await supabase!.from('study_plan_days').delete().in('id', toDelete);
      if (error) return errMessage(error);
    }
    const rows = days.map(({ id, ...d }) => ({ ...(id ? { id } : {}), ...d, plan_id: planId }));
    const updates = rows.filter((r) => 'id' in r);
    const inserts = rows.filter((r) => !('id' in r));
    if (updates.length) {
      const { error } = await supabase!.from('study_plan_days').upsert(updates);
      if (error) return errMessage(error);
    }
    if (inserts.length) {
      const { error } = await supabase!.from('study_plan_days').insert(inserts);
      if (error) return errMessage(error);
    }
    await supabase!.from('study_plans').update({ updated_at: new Date().toISOString() }).eq('id', planId);
    return null;
  },

  async completedDayIds(userId: string, dayIds: string[]): Promise<Set<string>> {
    const done = new Set<string>();
    for (let i = 0; i < dayIds.length; i += 150) {
      const { data } = await supabase!.from('study_plan_progress').select('day_id').eq('user_id', userId).in('day_id', dayIds.slice(i, i + 150));
      for (const r of data ?? []) done.add(r.day_id as string);
    }
    return done;
  },

  async setDayDone(userId: string, dayId: string, done: boolean): Promise<string | null> {
    const { error } = done
      ? await supabase!.from('study_plan_progress').insert({ user_id: userId, day_id: dayId })
      : await supabase!.from('study_plan_progress').delete().eq('user_id', userId).eq('day_id', dayId);
    return error && error.code !== '23505' ? errMessage(error) : null;
  },

  /** Map day_id -> Set of completed sitting numbers (1..8). */
  async sittingProgressMap(userId: string, dayIds: string[]): Promise<Record<string, Set<number>>> {
    const map: Record<string, Set<number>> = {};
    for (let i = 0; i < dayIds.length; i += 150) {
      const { data } = await supabase!
        .from('study_plan_sitting_progress')
        .select('day_id, sitting_n')
        .eq('user_id', userId)
        .in('day_id', dayIds.slice(i, i + 150));
      for (const r of (data ?? []) as { day_id: string; sitting_n: number }[]) {
        if (!map[r.day_id]) map[r.day_id] = new Set();
        map[r.day_id].add(r.sitting_n);
      }
    }
    return map;
  },

  async setSittingDone(userId: string, dayId: string, sittingN: number, done: boolean): Promise<string | null> {
    const { error } = done
      ? await supabase!.from('study_plan_sitting_progress').insert({ user_id: userId, day_id: dayId, sitting_n: sittingN })
      : await supabase!.from('study_plan_sitting_progress').delete().eq('user_id', userId).eq('day_id', dayId).eq('sitting_n', sittingN);
    return error && error.code !== '23505' ? errMessage(error) : null;
  },

  /** The active plan's next unfinished day + sitting counts, for Dashboard Hero & Study Plan Hub. */
  async nextUp(userId: string): Promise<{ plan: LibraryPlan; day: PlanDay; doneSittings: Set<number> } | null> {
    const library = await this.library(userId);
    const ordered = library.filter((p) => p.day_count > p.done_count);
    for (const plan of ordered) {
      const { days } = await this.get(plan.id);
      const done = await this.completedDayIds(userId, days.map((d) => d.id));
      const next = days.find((d) => !done.has(d.id));
      if (next) {
        const sMap = await this.sittingProgressMap(userId, [next.id]);
        return { plan, day: next, doneSittings: sMap[next.id] ?? new Set() };
      }
    }
    return null;
  },
};

/** Parse a spreadsheet (CSV/XLSX) in the long-standing column order into plan days. */
export async function parsePlanSpreadsheet(file: File): Promise<PlanDayInput[]> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer());
  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
  const out: PlanDayInput[] = [];
  for (let i = 1; i < rows.length; i++) {
    const c = rows[i] as unknown[] | undefined;
    if (!c || c.length === 0) continue;
    const first = String(c[0] ?? '').trim();
    if (!first || first.startsWith('Phase')) continue;
    const s = (n: number) => String(c[n] ?? '').trim();
    const n = (k: number) => Math.max(0, Number(c[k]) || 0);
    out.push({
      week: Math.max(1, n(0)) || 1,
      day: Math.max(1, n(1)) || 1,
      phase: s(2),
      subject: s(3),
      module: s(4),
      detailed_topics: s(5),
      hours: Math.min(24, n(6)),
      mcq_target: n(7),
      written_target: n(8),
      pyq_target: n(9),
      practice_checklist: s(10),
      daily_deliverable: s(11),
      source: s(14),
    });
  }
  return out;
}
