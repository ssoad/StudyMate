import { create } from 'zustand';
import { supabase } from './supabase';

/**
 * Premium access. Levels: 0 = free, 1 = Pro, 2 = All-Access (see pricing_plans.access_level).
 * The server enforces everything with row level security; these helpers only decide what
 * to show (upgrade prompts, locked states). Rules come from the admin-editable
 * feature_access table.
 */
export type AccessLevel = 0 | 1 | 2;

export const LEVEL_LABEL: Record<AccessLevel, string> = { 0: 'Free', 1: 'Pro', 2: 'All-Access' };

export type FeatureKey =
  | 'study_plans' | 'job_circulars' | 'discussion' | 'leaderboard'
  | 'library' | 'mcq_bank' | 'written_bank' | 'past_papers' | 'live_mocks'
  | 'viva_cards' | 'digests' | 'exams';

export interface FeatureRule {
  key: FeatureKey;
  label: string;
  description: string;
  required_level: AccessLevel;
  free_limit: number | null;
  limit_unit: string;
  sort_order: number;
}

export interface ActiveSubscription {
  id: string;
  plan_name: string;
  access_level: AccessLevel;
  source: 'payment' | 'admin' | 'coupon';
  starts_at: string;
  ends_at: string | null;
}

export interface SubscriptionRow extends ActiveSubscription {
  user_id: string;
  plan_id: string | null;
  status: 'active' | 'revoked';
  note: string;
  created_at: string;
  revoked_at: string | null;
  user?: { email: string | null; full_name: string | null } | null;
}

export interface Coupon {
  id: string;
  code: string;
  plan_id: string | null;
  plan_name: string;
  access_level: AccessLevel;
  duration_days: number | null;
  max_redemptions: number | null;
  redemption_count: number;
  expires_at: string | null;
  is_active: boolean;
  note: string;
  created_at: string;
}

function msg(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message);
  return 'Something went wrong';
}

export const accessService = {
  async myAccess(): Promise<{ level: AccessLevel; subscriptions: ActiveSubscription[] }> {
    const { data, error } = await supabase!.rpc('my_access');
    if (error || !data) return { level: 0, subscriptions: [] };
    const d = data as { level: number; subscriptions: ActiveSubscription[] };
    return { level: (Math.max(0, Math.min(2, Number(d.level) || 0)) as AccessLevel), subscriptions: d.subscriptions ?? [] };
  },

  async rules(): Promise<FeatureRule[]> {
    const { data } = await supabase!.from('feature_access').select('*').order('sort_order');
    return (data as FeatureRule[]) ?? [];
  },

  async totals(): Promise<Record<string, number>> {
    const { data } = await supabase!.rpc('premium_content_totals');
    return (data as Record<string, number>) ?? {};
  },

  async redeem(code: string): Promise<{ ok: boolean; error?: string; plan_name?: string; ends_at?: string | null }> {
    const { data, error } = await supabase!.rpc('redeem_coupon', { p_code: code });
    if (error) return { ok: false, error: msg(error) };
    return data as { ok: boolean; error?: string; plan_name?: string; ends_at?: string | null };
  },

  // ---------- admin ----------
  async listSubscriptions(): Promise<SubscriptionRow[]> {
    const { data } = await supabase!
      .from('user_subscriptions')
      .select('*, user:profiles!user_subscriptions_user_id_fkey(email, full_name)')
      .order('created_at', { ascending: false })
      .limit(500);
    return (data as SubscriptionRow[]) ?? [];
  },

  async grant(userId: string, planId: string, days: number | null, note: string): Promise<string | null> {
    const { error } = await supabase!.rpc('admin_grant_subscription', { p_user: userId, p_plan: planId, p_days: days, p_note: note });
    return error ? msg(error) : null;
  },

  async revoke(subscriptionId: string): Promise<string | null> {
    const { error } = await supabase!.rpc('admin_revoke_subscription', { p_subscription: subscriptionId });
    return error ? msg(error) : null;
  },

  async listCoupons(): Promise<Coupon[]> {
    const { data } = await supabase!.from('coupons').select('*').order('created_at', { ascending: false }).limit(1000);
    return (data as Coupon[]) ?? [];
  },

  async createCoupons(input: {
    planId: string;
    days: number | null;
    count: number;
    maxRedemptions: number | null;
    expiresAt: string | null;
    code: string | null;
    note: string;
  }): Promise<{ codes: string[]; error: string | null }> {
    const { data, error } = await supabase!.rpc('admin_create_coupons', {
      p_plan: input.planId,
      p_days: input.days,
      p_count: input.count,
      p_max_redemptions: input.maxRedemptions,
      p_expires_at: input.expiresAt,
      p_code: input.code,
      p_note: input.note,
    });
    if (error) return { codes: [], error: msg(error) };
    return { codes: (data as string[]) ?? [], error: null };
  },

  async setCouponActive(id: string, active: boolean): Promise<string | null> {
    const { error } = await supabase!.from('coupons').update({ is_active: active }).eq('id', id);
    return error ? msg(error) : null;
  },

  async updateRule(key: FeatureKey, patch: Partial<Pick<FeatureRule, 'required_level' | 'free_limit' | 'label' | 'description'>>): Promise<string | null> {
    const { error } = await supabase!.from('feature_access').update({ ...patch, updated_at: new Date().toISOString() }).eq('key', key);
    return error ? msg(error) : null;
  },
};

interface AccessState {
  loaded: boolean;
  level: AccessLevel;
  subscriptions: ActiveSubscription[];
  rules: Record<string, FeatureRule>;
  totals: Record<string, number>;
  refresh: () => Promise<void>;
  reset: () => void;
}

export const useAccessStore = create<AccessState>((set) => ({
  loaded: false,
  level: 0,
  subscriptions: [],
  rules: {},
  totals: {},
  refresh: async () => {
    const [access, rules, totals] = await Promise.all([accessService.myAccess(), accessService.rules(), accessService.totals()]);
    set({
      loaded: true,
      level: access.level,
      subscriptions: access.subscriptions,
      rules: Object.fromEntries(rules.map((r) => [r.key, r])),
      totals,
    });
  },
  reset: () => set({ loaded: false, level: 0, subscriptions: [] }),
}));

/** Whether the current user may use a feature. Unknown features need Pro, matching the server. */
export function useCanUse(key: FeatureKey): boolean {
  return useAccessStore((s) => s.level >= (s.rules[key]?.required_level ?? 1));
}

/** The subscription that sets the user's level (highest level, latest end), if any. */
export function currentSubscription(subs: ActiveSubscription[]): ActiveSubscription | null {
  return subs[0] ?? null;
}

export function formatEnds(endsAt: string | null): string {
  if (!endsAt) return 'Lifetime access';
  return `Until ${new Date(endsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

// ---------- redeem dialog open state (shared by banners, profile, pricing) ----------
interface RedeemState {
  open: boolean;
  show: () => void;
  hide: () => void;
}
export const useRedeemDialog = create<RedeemState>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));

// ---------- video course visibility (admin + explicitly assigned users only) ----------
interface CourseAccessState {
  loaded: boolean;
  canSeeVideoCourses: boolean;
  assignedCount: number;
  refresh: (userId?: string | null, isAdmin?: boolean) => Promise<void>;
  reset: () => void;
}

export const useCourseAccessStore = create<CourseAccessState>((set) => ({
  loaded: false,
  canSeeVideoCourses: false,
  assignedCount: 0,
  refresh: async (userId, isAdmin = false) => {
    if (!userId) {
      set({ loaded: true, canSeeVideoCourses: false, assignedCount: 0 });
      return;
    }
    if (isAdmin) {
      set({ loaded: true, canSeeVideoCourses: true, assignedCount: 1 });
      return;
    }
    try {
      const { count, error } = await supabase!
        .from('courses')
        .select('id', { count: 'exact', head: true });
      if (error) {
        set({ loaded: true, canSeeVideoCourses: false, assignedCount: 0 });
        return;
      }
      const n = count ?? 0;
      set({ loaded: true, canSeeVideoCourses: n > 0, assignedCount: n });
    } catch {
      set({ loaded: true, canSeeVideoCourses: false, assignedCount: 0 });
    }
  },
  reset: () => set({ loaded: false, canSeeVideoCourses: false, assignedCount: 0 }),
}));

/** True only for admins or students explicitly assigned to at least one video course. */
export function useCanSeeVideoCourses(): boolean {
  return useCourseAccessStore((s) => s.canSeeVideoCourses);
}
