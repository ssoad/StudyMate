import { supabase } from './supabase';

export type BillingCycle = 'monthly' | 'quarterly' | 'lifetime';

export interface PricingFeature {
  text: string;
  included: boolean;
}

export interface PricingPlan {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  badge_text: string;
  currency: string;
  price_monthly: number;
  price_quarterly: number;
  price_lifetime: number;
  original_price_monthly: number | null;
  original_price_quarterly: number | null;
  original_price_lifetime: number | null;
  billing_note: string;
  course_id: string | null;
  cta_label: string;
  cta_href: string;
  features: PricingFeature[];
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
  /** 0 = free, 1 = Pro, 2 = All-Access. Video courses are separate (per-course enrollment). */
  access_level?: 0 | 1 | 2;
}

export type PricingPlanInput = Omit<PricingPlan, 'id'>;

export interface PricingComparisonRow {
  category: string;
  feature: string;
  values: Record<string, string | boolean>;
}

export interface MarketingTestimonial {
  name: string;
  role: string;
  badge: string;
  quote: string;
}

export interface MarketingFaqItem {
  category: string;
  q: string;
  a: string;
}

export interface CycleLabels {
  monthly: string;
  quarterly: string;
  lifetime: string;
  quarterly_badge: string;
  lifetime_badge: string;
}

export interface SiteMarketingConfig {
  id: string;
  hero_badge: string;
  hero_title: string;
  hero_subtitle: string;
  hero_primary_cta_label: string;
  hero_primary_cta_href: string;
  hero_secondary_cta_label: string;
  hero_secondary_cta_href: string;
  promo_enabled: boolean;
  promo_badge: string;
  promo_text: string;
  promo_href: string;
  currency_symbol: string;
  default_cycle: BillingCycle;
  cycle_labels: CycleLabels;
  comparison_rows: PricingComparisonRow[];
  testimonials: MarketingTestimonial[];
  faqs: MarketingFaqItem[];
  support_email: string;
  support_phone: string;
  support_telegram: string;
}

export interface PlanSubscriptionRequest {
  id: string;
  user_id: string;
  plan_id: string | null;
  plan_name: string;
  billing_cycle: BillingCycle;
  amount: number;
  currency: string;
  payment_method: string;
  sender_number: string;
  transaction_id: string;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_at: string | null;
  user?: { id: string; email?: string; full_name?: string } | null;
}

const LS_PLANS_KEY = 'studymate_pricing_plans_override_v1';
const LS_CONFIG_KEY = 'studymate_marketing_config_override_v1';

export const DEFAULT_PRICING_PLANS: PricingPlan[] = [
  {
    id: 'default-free-starter',
    slug: 'free-starter',
    name: 'Starter Free',
    tagline: 'Try core study roadmaps, sample lessons, and free preview videos.',
    badge_text: 'FREE FOREVER',
    currency: '৳',
    price_monthly: 0,
    price_quarterly: 0,
    price_lifetime: 0,
    original_price_monthly: null,
    original_price_quarterly: null,
    original_price_lifetime: null,
    billing_note: 'No credit card required · upgrade anytime',
    course_id: null,
    cta_label: 'Create Free Account',
    cta_href: '/login?mode=signup',
    features: [
      { text: 'All 21 structured study plan roadmaps', included: true },
      { text: 'Free preview lessons & Study Library overview', included: true },
      { text: 'Daily progress tracking & streak sync', included: true },
      { text: 'Community Forum & Open Job Circulars', included: true },
      { text: 'Unlimited timed mocks & mistake recovery', included: false },
      { text: 'Full video course cohorts & PDF downloads', included: false },
    ],
    is_featured: false,
    is_active: true,
    sort_order: 0,
  },
  {
    id: 'default-pro-exam-sprint',
    slug: 'pro-exam-sprint',
    name: 'Pro Exam Prep',
    tagline: 'Full MCQ & written bank, past papers, weighted mocks, Viva & AD Crash Course.',
    badge_text: 'MOST POPULAR',
    currency: '৳',
    price_monthly: 490,
    price_quarterly: 1190,
    price_lifetime: 2490,
    original_price_monthly: 690,
    original_price_quarterly: 1650,
    original_price_lifetime: 3500,
    billing_note: 'Includes Web + Android APK sync across all devices',
    course_id: null,
    cta_label: 'Upgrade to Pro',
    cta_href: '/pricing',
    features: [
      { text: '20,398+ MCQs with verified keys & explanations', included: true },
      { text: '7,283+ Written prompts with model guides', included: true },
      { text: '358+ Past papers & 39 Live Weighted Mocks', included: true },
      { text: 'AD (ICT) 54-lesson Crash Course + Bilingual notes', included: true },
      { text: '250 Viva flashcards & Maths Speed Drill', included: true },
      { text: 'Offline Android APK access & bookmark sync', included: true },
    ],
    is_featured: true,
    is_active: true,
    sort_order: 1,
  },
  {
    id: 'default-complete-batch',
    slug: 'complete-batch',
    name: 'All-Access Batch',
    tagline: 'Everything in Pro plus handwritten PDFs, written evaluation & mock reviews. Video courses are sold separately.',
    badge_text: 'COMPLETE BUNDLE',
    currency: '৳',
    price_monthly: 790,
    price_quarterly: 1990,
    price_lifetime: 3990,
    original_price_monthly: 1100,
    original_price_quarterly: 2750,
    original_price_lifetime: 5500,
    billing_note: 'Best for AD (ICT), Bank Officer & Govt IT cohorts',
    course_id: null,
    cta_label: 'Get All-Access',
    cta_href: '#checkout',
    features: [
      { text: 'Everything included in Pro Exam Prep', included: true },
      { text: 'Handwritten PDF notes for every subject', included: true },
      { text: 'Downloadable handouts & slides', included: true },
      { text: 'Subject-wise written evaluation & priority support', included: true },
      { text: 'Custom AI study planner & exam simulator', included: true },
      { text: 'Direct instructor Q&A & cohort updates', included: true },
    ],
    is_featured: false,
    is_active: true,
    sort_order: 2,
  },
];

export const DEFAULT_MARKETING_CONFIG: SiteMarketingConfig = {
  id: 'default',
  hero_badge: '2026 IT & Govt Job Preparation · Web + Android',
  hero_title: 'Everything you need to crack Bangladesh IT & Govt exams.',
  hero_subtitle:
    'Structured 120-day daily roadmaps, 20,000+ verified MCQs, written guides, viva cards and offline Android sync in one clean workspace, plus video courses you can enroll in separately.',
  hero_primary_cta_label: 'Start Free Preparation',
  hero_primary_cta_href: '/login?mode=signup',
  hero_secondary_cta_label: 'Explore Features',
  hero_secondary_cta_href: '/features',
  promo_enabled: true,
  promo_badge: 'NEW COHORT',
  promo_text: 'Save 25% on quarterly exam sprint plans & get full AD (ICT) Crash Course access.',
  promo_href: '/pricing',
  currency_symbol: '৳',
  default_cycle: 'quarterly',
  cycle_labels: {
    monthly: 'Monthly',
    quarterly: '3 Months · Sprint',
    lifetime: 'Full Cohort',
    quarterly_badge: 'Save 25%',
    lifetime_badge: 'Best Value',
  },
  comparison_rows: [
    {
      category: 'Curriculum & Plans',
      feature: '21 Official Track Study Plans (Bank, BPSC, Govt, ICT)',
      values: { 'free-starter': true, 'pro-exam-sprint': true, 'complete-batch': true },
    },
    {
      category: 'Curriculum & Plans',
      feature: 'Daily 8-Sitting Workspace & Stage Personalization',
      values: { 'free-starter': true, 'pro-exam-sprint': true, 'complete-batch': true },
    },
    {
      category: 'Question Bank',
      feature: 'Verified MCQ Bank (20,398+ questions)',
      values: { 'free-starter': 'Limited preview', 'pro-exam-sprint': 'Unlimited', 'complete-batch': 'Unlimited' },
    },
    {
      category: 'Question Bank',
      feature: 'Past Papers & Weighted Live Mocks (397 papers)',
      values: { 'free-starter': '2 samples', 'pro-exam-sprint': 'All 397 papers', 'complete-batch': 'All 397 papers' },
    },
    {
      category: 'Question Bank',
      feature: 'Written Practice & Model Guides (7,283 questions)',
      values: { 'free-starter': 'Preview', 'pro-exam-sprint': true, 'complete-batch': true },
    },
    {
      category: 'Library & Viva',
      feature: 'Study Library, AD Crash Course & 250 Viva Cards',
      values: { 'free-starter': 'Sample chapters', 'pro-exam-sprint': true, 'complete-batch': true },
    },
    {
      category: 'Video Courses',
      feature: 'HD Video Courses, Handouts & Timestamped Notes',
      values: { 'free-starter': 'Free preview', 'pro-exam-sprint': 'Sold separately', 'complete-batch': 'Sold separately' },
    },
    {
      category: 'Platform',
      feature: 'Android Native App Offline Video & Lesson Sync',
      values: { 'free-starter': true, 'pro-exam-sprint': true, 'complete-batch': true },
    },
  ],
  testimonials: [
    {
      name: 'Rafiqul Islam',
      role: 'Bangladesh Bank AD (ICT) Candidate',
      badge: '120-Day Plan',
      quote:
        'Having the daily 8-sitting breakdown with lessons, MCQs, and written prompts on one screen stopped me from drowning in scattered PDFs.',
    },
    {
      name: 'Nusrat Jahan',
      role: 'Senior Officer (IT) Aspirant',
      badge: 'Speed Drill + Bank',
      quote:
        'I commute two hours a day, so syncing my progress and explanations between the Android app and my laptop made consistency automatic.',
    },
    {
      name: 'Tanvir Ahmed',
      role: 'BPSC & Asst. Programmer Prep',
      badge: 'Question Bank',
      quote:
        'Past question papers with instant negative-mark simulation and a dedicated Mistakes queue helped raise my mock scores in three weeks.',
    },
  ],
  faqs: [
    {
      category: 'General',
      q: 'What exams does StudyMate cover?',
      a: 'StudyMate includes dedicated roadmaps and question banks for Bangladesh Bank AD (ICT), Bank IT/SO, BPSC Non-Cadre (Assistant Programmer / Maintenance Engineer), BUET-pattern sets, NTRCA ICT, and Govt IT recruitment exams.',
    },
    {
      category: 'Pricing & Payments',
      q: 'How do I pay and activate a plan?',
      a: 'Select your preferred tier or video course, pay via bKash, Nagad, or Bank transfer shown in checkout, and submit your Transaction ID (TrxID). Admins verify requests quickly and unlock full access.',
    },
    {
      category: 'Pricing & Payments',
      q: 'Can pricing or plans change from the admin panel?',
      a: 'Yes. Admins can update tier pricing, billing cycles, discount badges, hero copy, comparison tables, and FAQs in real time from Admin -> Pricing & Landing.',
    },
    {
      category: 'Study Plans & Exams',
      q: 'What happens if I switch my active Study Plan?',
      a: 'All your completed days, completed sittings, MCQ attempts, and bookmarks are preserved safely — switching lets you compare another post or resume seamlessly whenever you switch back.',
    },
    {
      category: 'Android App & Offline',
      q: 'Does my progress sync between the Web app and Android APK?',
      a: 'Yes. Signing in with the same account syncs your active Study Plan, completed sittings, MCQ accuracy, bookmarks, video resume positions, and Viva mastery in real time.',
    },
  ],
  support_email: 'support@armorclub.org',
  support_phone: '',
  support_telegram: '',
};

function isMissingRelationErr(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

function readLocalPlans(): PricingPlan[] | null {
  try {
    const raw = localStorage.getItem(LS_PLANS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function readLocalConfig(): SiteMarketingConfig | null {
  try {
    const raw = localStorage.getItem(LS_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? { ...DEFAULT_MARKETING_CONFIG, ...parsed } : null;
  } catch {
    return null;
  }
}

export function priceForCycle(
  plan: PricingPlan,
  cycle: BillingCycle
): { price: number; originalPrice: number | null; suffix: string } {
  if (cycle === 'monthly') {
    return {
      price: Number(plan.price_monthly || 0),
      originalPrice: plan.original_price_monthly ?? null,
      suffix: '/month',
    };
  }
  if (cycle === 'quarterly') {
    return {
      price: Number(plan.price_quarterly || 0),
      originalPrice: plan.original_price_quarterly ?? null,
      suffix: '/3 months',
    };
  }
  return {
    price: Number(plan.price_lifetime || 0),
    originalPrice: plan.original_price_lifetime ?? null,
    suffix: 'one-time',
  };
}

export function formatMoney(amount: number, currency = '৳'): string {
  if (!amount || amount <= 0) return 'Free';
  return `${currency}${Math.round(amount).toLocaleString('en-US')}`;
}

export const pricingService = {
  async getPublicData(): Promise<{
    plans: PricingPlan[];
    config: SiteMarketingConfig;
    usingFallback: boolean;
  }> {
    if (!supabase) {
      return {
        plans: readLocalPlans() ?? DEFAULT_PRICING_PLANS,
        config: readLocalConfig() ?? DEFAULT_MARKETING_CONFIG,
        usingFallback: true,
      };
    }

    const [plansRes, cfgRes] = await Promise.all([
      supabase
        .from('pricing_plans')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase.from('site_marketing_config').select('*').eq('id', 'default').maybeSingle(),
    ]);

    const missing = isMissingRelationErr(plansRes.error) || isMissingRelationErr(cfgRes.error);
    if (missing) {
      return {
        plans: (readLocalPlans() ?? DEFAULT_PRICING_PLANS).filter((p) => p.is_active),
        config: readLocalConfig() ?? DEFAULT_MARKETING_CONFIG,
        usingFallback: true,
      };
    }

    const plans =
      plansRes.data && plansRes.data.length > 0
        ? (plansRes.data as PricingPlan[])
        : DEFAULT_PRICING_PLANS;

    const config = cfgRes.data
      ? {
          ...DEFAULT_MARKETING_CONFIG,
          ...(cfgRes.data as Partial<SiteMarketingConfig>),
          cycle_labels: {
            ...DEFAULT_MARKETING_CONFIG.cycle_labels,
            ...((cfgRes.data as SiteMarketingConfig).cycle_labels || {}),
          },
        }
      : DEFAULT_MARKETING_CONFIG;

    return { plans, config, usingFallback: false };
  },

  async getAdminData(): Promise<{
    plans: PricingPlan[];
    config: SiteMarketingConfig;
    usingFallback: boolean;
  }> {
    if (!supabase) {
      return {
        plans: readLocalPlans() ?? DEFAULT_PRICING_PLANS,
        config: readLocalConfig() ?? DEFAULT_MARKETING_CONFIG,
        usingFallback: true,
      };
    }

    const [plansRes, cfgRes] = await Promise.all([
      supabase
        .from('pricing_plans')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase.from('site_marketing_config').select('*').eq('id', 'default').maybeSingle(),
    ]);

    const missing = isMissingRelationErr(plansRes.error) || isMissingRelationErr(cfgRes.error);
    if (missing) {
      return {
        plans: readLocalPlans() ?? DEFAULT_PRICING_PLANS,
        config: readLocalConfig() ?? DEFAULT_MARKETING_CONFIG,
        usingFallback: true,
      };
    }

    const plans =
      plansRes.data && plansRes.data.length > 0
        ? (plansRes.data as PricingPlan[])
        : DEFAULT_PRICING_PLANS;

    const config = cfgRes.data
      ? {
          ...DEFAULT_MARKETING_CONFIG,
          ...(cfgRes.data as Partial<SiteMarketingConfig>),
          cycle_labels: {
            ...DEFAULT_MARKETING_CONFIG.cycle_labels,
            ...((cfgRes.data as SiteMarketingConfig).cycle_labels || {}),
          },
        }
      : DEFAULT_MARKETING_CONFIG;

    return { plans, config, usingFallback: false };
  },

  async savePlan(plan: Partial<PricingPlan> & { id?: string }): Promise<{
    data: PricingPlan | null;
    error: string | null;
    usingFallback: boolean;
  }> {
    const cleanSlug = (plan.slug || plan.name || 'plan')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || `plan-${Date.now()}`;

    const payload = {
      slug: cleanSlug,
      name: (plan.name || 'Untitled Plan').trim(),
      tagline: (plan.tagline || '').trim(),
      badge_text: (plan.badge_text || '').trim(),
      currency: (plan.currency || '৳').trim() || '৳',
      price_monthly: Number(plan.price_monthly ?? 0),
      price_quarterly: Number(plan.price_quarterly ?? 0),
      price_lifetime: Number(plan.price_lifetime ?? 0),
      original_price_monthly: plan.original_price_monthly ?? null,
      original_price_quarterly: plan.original_price_quarterly ?? null,
      original_price_lifetime: plan.original_price_lifetime ?? null,
      billing_note: (plan.billing_note || '').trim(),
      course_id: plan.course_id || null,
      cta_label: (plan.cta_label || 'Get Started').trim(),
      cta_href: (plan.cta_href || '/login').trim(),
      features: Array.isArray(plan.features) ? plan.features : [],
      is_featured: Boolean(plan.is_featured),
      is_active: plan.is_active !== false,
      sort_order: Number(plan.sort_order ?? 0),
      ...(plan.access_level !== undefined ? { access_level: plan.access_level } : {}),
      updated_at: new Date().toISOString(),
    };

    const isUuid = Boolean(
      plan.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(plan.id)
    );

    if (supabase) {
      const q = isUuid
        ? supabase.from('pricing_plans').update(payload).eq('id', plan.id!).select().single()
        : supabase.from('pricing_plans').insert(payload).select().single();
      const { data, error } = await q;
      if (!error && data) {
        return { data: data as PricingPlan, error: null, usingFallback: false };
      }
      if (!isMissingRelationErr(error)) {
        return { data: null, error: error?.message || 'Could not save plan', usingFallback: false };
      }
    }

    // Fallback: persist in localStorage when migration table isn't created yet
    const list = [...(readLocalPlans() ?? DEFAULT_PRICING_PLANS)];
    const id = plan.id || `local-${cleanSlug}-${Date.now()}`;
    const saved: PricingPlan = { id, ...payload };
    const idx = list.findIndex((p) => p.id === id || p.slug === cleanSlug);
    if (idx >= 0) list[idx] = saved;
    else list.push(saved);
    list.sort((a, b) => a.sort_order - b.sort_order);
    localStorage.setItem(LS_PLANS_KEY, JSON.stringify(list));
    return { data: saved, error: null, usingFallback: true };
  },

  async deletePlan(id: string): Promise<{ error: string | null; usingFallback: boolean }> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (supabase && isUuid) {
      const { error } = await supabase.from('pricing_plans').delete().eq('id', id);
      if (!error) return { error: null, usingFallback: false };
      if (!isMissingRelationErr(error)) return { error: error.message, usingFallback: false };
    }
    const list = (readLocalPlans() ?? DEFAULT_PRICING_PLANS).filter((p) => p.id !== id);
    localStorage.setItem(LS_PLANS_KEY, JSON.stringify(list));
    return { error: null, usingFallback: true };
  },

  async saveMarketingConfig(config: SiteMarketingConfig): Promise<{
    error: string | null;
    usingFallback: boolean;
  }> {
    const payload = { ...config, id: 'default', updated_at: new Date().toISOString() };
    if (supabase) {
      const { error } = await supabase.from('site_marketing_config').upsert(payload);
      if (!error) return { error: null, usingFallback: false };
      if (!isMissingRelationErr(error)) return { error: error.message, usingFallback: false };
    }
    localStorage.setItem(LS_CONFIG_KEY, JSON.stringify(payload));
    return { error: null, usingFallback: true };
  },

  async submitPlanSubscription(input: {
    plan_id: string | null;
    plan_name: string;
    billing_cycle: BillingCycle;
    amount: number;
    currency: string;
    payment_method: string;
    sender_number: string;
    transaction_id: string;
    notes?: string;
  }): Promise<{ error: string | null }> {
    if (!supabase) return { error: 'Supabase not configured' };
    const { error } = await supabase.from('plan_subscription_requests').insert({
      plan_id:
        input.plan_id &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.plan_id)
          ? input.plan_id
          : null,
      plan_name: input.plan_name,
      billing_cycle: input.billing_cycle,
      amount: input.amount,
      currency: input.currency,
      payment_method: input.payment_method,
      sender_number: input.sender_number.trim(),
      transaction_id: input.transaction_id.trim(),
      notes: (input.notes || '').trim(),
    });
    if (error) {
      if (isMissingRelationErr(error)) {
        return { error: 'Subscription table pending DB migration. Please use Course Enrollment or contact support.' };
      }
      return { error: error.message };
    }
    return { error: null };
  },

  async listSubscriptionRequests(): Promise<PlanSubscriptionRequest[]> {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('plan_subscription_requests')
      .select('*, user:profiles!plan_subscription_requests_user_id_fkey(id, email, full_name)')
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data as PlanSubscriptionRequest[];
  },

  async updateSubscriptionRequestStatus(
    id: string,
    status: 'approved' | 'rejected'
  ): Promise<{ error: string | null }> {
    if (!supabase) return { error: 'Supabase not configured' };
    const { error } = await supabase
      .from('plan_subscription_requests')
      .update({ status, reviewed_at: new Date().toISOString() })
      .eq('id', id);
    return { error: error?.message ?? null };
  },
};
