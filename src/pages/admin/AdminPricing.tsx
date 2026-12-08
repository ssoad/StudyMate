import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BadgeDollarSign,
  Check,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  Pencil,
  Plus,
  Quote,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Button, buttonClass } from '../../components/Button';
import { Card, CardBody, CardHeader } from '../../components/Card';
import { dataService, type Course } from '../../lib/dataService';
import {
  DEFAULT_MARKETING_CONFIG,
  formatMoney,
  pricingService,
  type BillingCycle,
  type PlanSubscriptionRequest,
  type PricingFeature,
  type PricingPlan,
  type SiteMarketingConfig,
} from '../../lib/pricingService';
import { useToastStore } from '../../store/toastStore';

type AdminTab = 'tiers' | 'matrix' | 'landing' | 'requests';

const EMPTY_PLAN: Partial<PricingPlan> = {
  slug: '',
  name: '',
  tagline: '',
  badge_text: '',
  currency: '৳',
  price_monthly: 0,
  price_quarterly: 0,
  price_lifetime: 0,
  original_price_monthly: null,
  original_price_quarterly: null,
  original_price_lifetime: null,
  billing_note: '',
  course_id: null,
  cta_label: 'Get Started',
  cta_href: '/pricing',
  features: [
    { text: 'All 21 structured study plan roadmaps', included: true },
    { text: 'Full MCQ & written bank access', included: true },
  ],
  is_featured: false,
  is_active: true,
  sort_order: 0,
};

export function AdminPricing() {
  const addToast = useToastStore((s) => s.addToast);

  const [tab, setTab] = useState<AdminTab>('tiers');
  const [loading, setLoading] = useState(true);
  const [usingFallback, setUsingFallback] = useState(false);

  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [config, setConfig] = useState<SiteMarketingConfig>(DEFAULT_MARKETING_CONFIG);
  const [courses, setCourses] = useState<Course[]>([]);
  const [requests, setRequests] = useState<PlanSubscriptionRequest[]>([]);

  const [editingPlan, setEditingPlan] = useState<Partial<PricingPlan> | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [copiedSqlHint, setCopiedSqlHint] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    const [adminData, courseList, reqList] = await Promise.all([
      pricingService.getAdminData(),
      dataService.getCourses(),
      pricingService.listSubscriptionRequests(),
    ]);
    setPlans(adminData.plans);
    setConfig(adminData.config);
    setUsingFallback(adminData.usingFallback);
    setCourses(courseList);
    setRequests(reqList);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan?.name?.trim()) {
      addToast('Plan name is required.', 'error');
      return;
    }
    setSavingPlan(true);
    const { data, error, usingFallback: fb } = await pricingService.savePlan(editingPlan);
    setSavingPlan(false);
    if (error || !data) {
      addToast(error || 'Could not save plan', 'error');
      return;
    }
    setUsingFallback(fb);
    setEditingPlan(null);
    addToast(
      fb ? 'Saved to local preview (apply migration SQL for global DB sync)' : 'Pricing tier saved!',
      'success'
    );
    loadAll();
  };

  const handleDeletePlan = async (plan: PricingPlan) => {
    if (!window.confirm(`Delete pricing tier "${plan.name}"?`)) return;
    const { error } = await pricingService.deletePlan(plan.id);
    if (error) {
      addToast(error, 'error');
      return;
    }
    addToast('Pricing tier deleted', 'success');
    loadAll();
  };

  const handleTogglePlanField = async (plan: PricingPlan, patch: Partial<PricingPlan>) => {
    const { error } = await pricingService.savePlan({ ...plan, ...patch });
    if (error) addToast(error, 'error');
    else loadAll();
  };

  const handleReorderPlan = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= plans.length) return;
    const a = plans[index];
    const b = plans[targetIdx];
    await Promise.all([
      pricingService.savePlan({ ...a, sort_order: targetIdx }),
      pricingService.savePlan({ ...b, sort_order: index }),
    ]);
    loadAll();
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    const { error, usingFallback: fb } = await pricingService.saveMarketingConfig(config);
    setSavingConfig(false);
    if (error) {
      addToast(error, 'error');
      return;
    }
    setUsingFallback(fb);
    addToast(
      fb
        ? 'Landing & matrix saved to local preview (apply SQL migration for all visitors)'
        : 'Landing, comparison matrix & FAQ saved!',
      'success'
    );
  };

  const handleRequestAction = async (req: PlanSubscriptionRequest, status: 'approved' | 'rejected') => {
    const { error } = await pricingService.updateSubscriptionRequestStatus(req.id, status);
    if (error) {
      addToast(error, 'error');
      return;
    }
    addToast(`Request marked as ${status}`, 'success');
    loadAll();
  };

  const pendingReqCount = requests.filter((r) => r.status === 'pending').length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--border)] pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2 text-[var(--text-main)]">
              <BadgeDollarSign size={26} className="text-[var(--primary)]" /> Pricing & Landing Settings
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                usingFallback
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              <Database size={11} />
              {usingFallback ? 'Local Preview Mode' : 'Live Database Synced'}
            </span>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            Configure public tier prices, discounts, feature comparison matrix, hero copy, testimonials, and FAQs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to="/landing" className={buttonClass('secondary', 'sm')}>
            <ExternalLink size={14} /> Preview Landing
          </Link>
          <Link to="/pricing" className={buttonClass('secondary', 'sm')}>
            <ExternalLink size={14} /> View Public Pricing
          </Link>
          {tab === 'tiers' && (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => setEditingPlan({ ...EMPTY_PLAN, sort_order: plans.length })}
            >
              Add Tier
            </Button>
          )}
        </div>
      </header>

      {/* Pending SQL migration banner when tables not yet created in Postgres */}
      {usingFallback && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[var(--text-main)]">
                Database tables `pricing_plans` / `site_marketing_config` are not created on the connected Supabase instance yet.
              </p>
              <p className="text-[var(--text-muted)] mt-0.5">
                Changes currently save to your browser for preview. Apply{' '}
                <code className="font-mono font-semibold text-[var(--text-main)]">
                  supabase/migrations/20261210_pricing_and_marketing.sql
                </code>{' '}
                to Postgres to publish changes globally.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText('supabase/migrations/20261210_pricing_and_marketing.sql');
              setCopiedSqlHint(true);
              setTimeout(() => setCopiedSqlHint(false), 1800);
            }}
            className="btn btn-secondary btn-sm shrink-0"
          >
            {copiedSqlHint ? <Check size={13} /> : <Copy size={13} />}
            {copiedSqlHint ? 'Copied path' : 'Copy migration path'}
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav aria-label="Pricing configuration sections" className="flex flex-wrap gap-2">
        {(
          [
            { id: 'tiers' as AdminTab, label: `Pricing Tiers (${plans.length})`, icon: Tag },
            { id: 'matrix' as AdminTab, label: 'Comparison Matrix', icon: Sparkles },
            { id: 'landing' as AdminTab, label: 'Landing Copy & FAQ', icon: HelpCircle },
            { id: 'requests' as AdminTab, label: 'Upgrade Requests', icon: Users, badge: pendingReqCount },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                active
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Icon size={15} />
              <span>{item.label}</span>
              {'badge' in item && item.badge ? (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
          ))}
        </div>
      ) : (
        <>
          {/* ============================================================
              TAB 1: PRICING TIERS
          ============================================================ */}
          {tab === 'tiers' && (
            <div className="space-y-4">
              {plans.map((p, idx) => (
                <Card
                  key={p.id}
                  className={`overflow-hidden border ${
                    p.is_featured ? 'border-[var(--primary)]/50' : 'border-[var(--border)]'
                  } ${p.is_active ? '' : 'opacity-65'}`}
                >
                  <CardBody className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-[var(--text-main)]">{p.name}</h2>
                        {p.badge_text && <span className="badge badge-primary">{p.badge_text}</span>}
                        {p.is_featured && (
                          <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                            HIGHLIGHTED
                          </span>
                        )}
                        {!p.is_active && (
                          <span className="rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                            HIDDEN
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">#{p.slug}</span>
                      </div>

                      <p className="text-xs text-[var(--text-muted)]">{p.tagline}</p>

                      <div className="flex flex-wrap gap-3 pt-1 text-xs">
                        <span className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1">
                          Monthly: <strong>{formatMoney(p.price_monthly, p.currency)}</strong>
                        </span>
                        <span className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1">
                          Quarterly: <strong>{formatMoney(p.price_quarterly, p.currency)}</strong>
                        </span>
                        <span className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1">
                          Lifetime: <strong>{formatMoney(p.price_lifetime, p.currency)}</strong>
                        </span>
                        <span className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1 text-[var(--text-muted)]">
                          CTA: {p.cta_label} → <span className="font-mono">{p.cta_href}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReorderPlan(idx, -1)}
                        disabled={idx === 0}
                        className="btn btn-ghost btn-sm !p-2"
                        aria-label={`Move ${p.name} up`}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReorderPlan(idx, 1)}
                        disabled={idx === plans.length - 1}
                        className="btn btn-ghost btn-sm !p-2"
                        aria-label={`Move ${p.name} down`}
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePlanField(p, { is_active: !p.is_active })}
                        className="btn btn-secondary btn-sm"
                      >
                        {p.is_active ? <Eye size={14} /> : <EyeOff size={14} />}
                        {p.is_active ? 'Visible' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPlan(p)}
                        className="btn btn-primary btn-sm"
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlan(p)}
                        className="btn btn-ghost btn-sm !p-2 text-[var(--error)]"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>
          )}

          {/* ============================================================
              TAB 2: COMPARISON MATRIX
          ============================================================ */}
          {tab === 'matrix' && (
            <Card className="border border-[var(--border)]">
              <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[var(--text-main)]">Feature Comparison Matrix</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Configure every row rendered on `/pricing`. Use `✓` (Included), `—` (Excluded), or custom text per tier.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus size={14} />}
                    onClick={() =>
                      setConfig((c) => ({
                        ...c,
                        comparison_rows: [
                          ...c.comparison_rows,
                          {
                            category: 'General',
                            feature: 'New Feature Row',
                            values: Object.fromEntries(plans.map((p) => [p.slug, true])),
                          },
                        ],
                      }))
                    }
                  >
                    Add Row
                  </Button>
                  <Button variant="primary" size="sm" icon={<Save size={14} />} disabled={savingConfig} onClick={handleSaveConfig}>
                    {savingConfig ? 'Saving...' : 'Save Matrix'}
                  </Button>
                </div>
              </CardHeader>

              <CardBody className="space-y-3">
                {config.comparison_rows.map((row, idx) => (
                  <div
                    key={`edit-row-${idx}`}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 space-y-3"
                  >
                    <div className="grid gap-3 sm:grid-cols-12 items-end">
                      <label className="sm:col-span-3 space-y-1 text-xs">
                        <span className="font-semibold text-[var(--text-muted)]">Category</span>
                        <input
                          className="input text-xs py-1.5"
                          value={row.category}
                          onChange={(e) => {
                            const next = [...config.comparison_rows];
                            next[idx] = { ...row, category: e.target.value };
                            setConfig({ ...config, comparison_rows: next });
                          }}
                        />
                      </label>
                      <label className="sm:col-span-8 space-y-1 text-xs">
                        <span className="font-semibold text-[var(--text-muted)]">Feature Label</span>
                        <input
                          className="input text-xs py-1.5"
                          value={row.feature}
                          onChange={(e) => {
                            const next = [...config.comparison_rows];
                            next[idx] = { ...row, feature: e.target.value };
                            setConfig({ ...config, comparison_rows: next });
                          }}
                        />
                      </label>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setConfig({
                              ...config,
                              comparison_rows: config.comparison_rows.filter((_, i) => i !== idx),
                            })
                          }
                          className="btn btn-ghost btn-sm !p-2 text-[var(--error)]"
                          aria-label="Remove row"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      {plans.map((p) => {
                        const rawVal = row.values?.[p.slug] ?? row.values?.[p.id] ?? false;
                        const strVal = rawVal === true ? 'yes' : rawVal === false ? 'no' : String(rawVal);
                        return (
                          <div key={p.id} className="space-y-1 text-xs">
                            <span className="font-semibold text-[var(--text-muted)]">{p.name}</span>
                            <div className="flex gap-1.5">
                              <input
                                className="input text-xs py-1.5 flex-1"
                                placeholder="true / false / custom text"
                                value={rawVal === true ? '✓ Included' : rawVal === false ? '— Excluded' : strVal}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  const parsed: string | boolean =
                                    v === 'true' || v === '✓ Included'
                                      ? true
                                      : v === 'false' || v === '— Excluded'
                                      ? false
                                      : v;
                                  const next = [...config.comparison_rows];
                                  next[idx] = {
                                    ...row,
                                    values: { ...(row.values || {}), [p.slug]: parsed },
                                  };
                                  setConfig({ ...config, comparison_rows: next });
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...config.comparison_rows];
                                  next[idx] = {
                                    ...row,
                                    values: { ...(row.values || {}), [p.slug]: rawVal !== true },
                                  };
                                  setConfig({ ...config, comparison_rows: next });
                                }}
                                className="btn btn-secondary btn-sm !px-2 text-[11px]"
                                title="Toggle Yes/No"
                              >
                                {rawVal === true ? '✓' : '—'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}

          {/* ============================================================
              TAB 3: LANDING COPY, PROMO, TESTIMONIALS & FAQ
          ============================================================ */}
          {tab === 'landing' && (
            <div className="space-y-6">
              {/* Hero & Promo */}
              <Card className="border border-[var(--border)]">
                <CardHeader className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[var(--text-main)]">Hero, Promo Banner & Billing Labels</h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Displayed across `/`, `/landing`, `/features`, and `/pricing`.
                    </p>
                  </div>
                  <Button variant="primary" size="sm" icon={<Save size={14} />} disabled={savingConfig} onClick={handleSaveConfig}>
                    {savingConfig ? 'Saving...' : 'Save Changes'}
                  </Button>
                </CardHeader>

                <CardBody className="space-y-5">
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 space-y-3">
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={config.promo_enabled}
                        onChange={(e) => setConfig({ ...config, promo_enabled: e.target.checked })}
                      />
                      Show top announcement promo strip
                    </label>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="space-y-1 text-xs">
                        <span className="font-semibold text-[var(--text-muted)]">Promo Badge</span>
                        <input
                          className="input text-xs"
                          value={config.promo_badge}
                          onChange={(e) => setConfig({ ...config, promo_badge: e.target.value })}
                        />
                      </label>
                      <label className="space-y-1 text-xs sm:col-span-2">
                        <span className="font-semibold text-[var(--text-muted)]">Promo Text</span>
                        <input
                          className="input text-xs"
                          value={config.promo_text}
                          onChange={(e) => setConfig({ ...config, promo_text: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--text-muted)]">Hero Announcement Pill</span>
                      <input
                        className="input text-sm"
                        value={config.hero_badge}
                        onChange={(e) => setConfig({ ...config, hero_badge: e.target.value })}
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--text-muted)]">Default Pricing Cycle</span>
                      <select
                        className="input text-sm"
                        value={config.default_cycle}
                        onChange={(e) => setConfig({ ...config, default_cycle: e.target.value as BillingCycle })}
                      >
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly / Sprint</option>
                        <option value="lifetime">Full Cohort / Lifetime</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs">
                    <span className="font-semibold text-[var(--text-muted)]">Hero Headline</span>
                    <input
                      className="input text-sm font-semibold"
                      value={config.hero_title}
                      onChange={(e) => setConfig({ ...config, hero_title: e.target.value })}
                    />
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="font-semibold text-[var(--text-muted)]">Hero Subtitle</span>
                    <textarea
                      className="input text-sm min-h-[80px]"
                      value={config.hero_subtitle}
                      onChange={(e) => setConfig({ ...config, hero_subtitle: e.target.value })}
                    />
                  </label>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--text-muted)]">Quarterly Toggle Label</span>
                      <input
                        className="input text-xs"
                        value={config.cycle_labels.quarterly}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            cycle_labels: { ...config.cycle_labels, quarterly: e.target.value },
                          })
                        }
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--text-muted)]">Quarterly Discount Badge</span>
                      <input
                        className="input text-xs"
                        value={config.cycle_labels.quarterly_badge}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            cycle_labels: { ...config.cycle_labels, quarterly_badge: e.target.value },
                          })
                        }
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--text-muted)]">Cohort / Lifetime Label</span>
                      <input
                        className="input text-xs"
                        value={config.cycle_labels.lifetime}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            cycle_labels: { ...config.cycle_labels, lifetime: e.target.value },
                          })
                        }
                      />
                    </label>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--text-muted)]">Support Email</span>
                      <input
                        className="input text-xs"
                        value={config.support_email}
                        onChange={(e) => setConfig({ ...config, support_email: e.target.value })}
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--text-muted)]">Support Phone / WhatsApp</span>
                      <input
                        className="input text-xs"
                        placeholder="+880..."
                        value={config.support_phone}
                        onChange={(e) => setConfig({ ...config, support_phone: e.target.value })}
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--text-muted)]">Community / Telegram</span>
                      <input
                        className="input text-xs"
                        placeholder="t.me/..."
                        value={config.support_telegram}
                        onChange={(e) => setConfig({ ...config, support_telegram: e.target.value })}
                      />
                    </label>
                  </div>
                </CardBody>
              </Card>

              {/* Testimonials Editor */}
              <Card className="border border-[var(--border)]">
                <CardHeader className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
                    <Quote size={17} className="text-[var(--primary)]" /> Testimonials ({config.testimonials.length})
                  </h2>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus size={14} />}
                    onClick={() =>
                      setConfig({
                        ...config,
                        testimonials: [
                          ...config.testimonials,
                          { name: 'Student Name', role: 'Exam Track', badge: 'AD ICT', quote: '' },
                        ],
                      })
                    }
                  >
                    Add Quote
                  </Button>
                </CardHeader>
                <CardBody className="space-y-3">
                  {config.testimonials.map((t, idx) => (
                    <div key={`test-${idx}`} className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 space-y-2.5">
                      <div className="grid gap-2 sm:grid-cols-4">
                        <input
                          className="input text-xs py-1.5"
                          placeholder="Name"
                          value={t.name}
                          onChange={(e) => {
                            const next = [...config.testimonials];
                            next[idx] = { ...t, name: e.target.value };
                            setConfig({ ...config, testimonials: next });
                          }}
                        />
                        <input
                          className="input text-xs py-1.5"
                          placeholder="Role"
                          value={t.role}
                          onChange={(e) => {
                            const next = [...config.testimonials];
                            next[idx] = { ...t, role: e.target.value };
                            setConfig({ ...config, testimonials: next });
                          }}
                        />
                        <input
                          className="input text-xs py-1.5"
                          placeholder="Badge"
                          value={t.badge}
                          onChange={(e) => {
                            const next = [...config.testimonials];
                            next[idx] = { ...t, badge: e.target.value };
                            setConfig({ ...config, testimonials: next });
                          }}
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setConfig({
                                ...config,
                                testimonials: config.testimonials.filter((_, i) => i !== idx),
                              })
                            }
                            className="btn btn-ghost btn-sm !p-2 text-[var(--error)]"
                            aria-label="Delete testimonial"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                      <textarea
                        className="input text-xs min-h-[60px]"
                        placeholder="Quote text..."
                        value={t.quote}
                        onChange={(e) => {
                          const next = [...config.testimonials];
                          next[idx] = { ...t, quote: e.target.value };
                          setConfig({ ...config, testimonials: next });
                        }}
                      />
                    </div>
                  ))}
                </CardBody>
              </Card>

              {/* FAQs Editor */}
              <Card className="border border-[var(--border)]">
                <CardHeader className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
                    <HelpCircle size={17} className="text-[var(--primary)]" /> Public FAQ Items ({config.faqs.length})
                  </h2>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus size={14} />}
                      onClick={() =>
                        setConfig({
                          ...config,
                          faqs: [
                            ...config.faqs,
                            { category: 'General', q: 'New question?', a: 'Answer details...' },
                          ],
                        })
                      }
                    >
                      Add FAQ
                    </Button>
                    <Button variant="primary" size="sm" icon={<Save size={14} />} disabled={savingConfig} onClick={handleSaveConfig}>
                      {savingConfig ? 'Saving...' : 'Save All'}
                    </Button>
                  </div>
                </CardHeader>
                <CardBody className="space-y-3">
                  {config.faqs.map((f, idx) => (
                    <div key={`faq-ed-${idx}`} className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 space-y-2.5">
                      <div className="grid gap-2 sm:grid-cols-12">
                        <input
                          className="input text-xs py-1.5 sm:col-span-3"
                          placeholder="Category"
                          value={f.category}
                          onChange={(e) => {
                            const next = [...config.faqs];
                            next[idx] = { ...f, category: e.target.value };
                            setConfig({ ...config, faqs: next });
                          }}
                        />
                        <input
                          className="input text-xs py-1.5 sm:col-span-8 font-semibold"
                          placeholder="Question"
                          value={f.q}
                          onChange={(e) => {
                            const next = [...config.faqs];
                            next[idx] = { ...f, q: e.target.value };
                            setConfig({ ...config, faqs: next });
                          }}
                        />
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setConfig({
                                ...config,
                                faqs: config.faqs.filter((_, i) => i !== idx),
                              })
                            }
                            className="btn btn-ghost btn-sm !p-2 text-[var(--error)]"
                            aria-label="Delete FAQ"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                      <textarea
                        className="input text-xs min-h-[60px]"
                        placeholder="Answer"
                        value={f.a}
                        onChange={(e) => {
                          const next = [...config.faqs];
                          next[idx] = { ...f, a: e.target.value };
                          setConfig({ ...config, faqs: next });
                        }}
                      />
                    </div>
                  ))}
                </CardBody>
              </Card>
            </div>
          )}

          {/* ============================================================
              TAB 4: SUBSCRIPTION REQUESTS
          ============================================================ */}
          {tab === 'requests' && (
            <Card className="border border-[var(--border)]">
              <CardHeader>
                <h2 className="text-lg font-bold text-[var(--text-main)]">Student Upgrade & Subscription Requests</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Payments submitted from the Pricing page. Approving one starts the plan for the student right away. Course purchases stay in Admin → Course Enrollments.
                </p>
              </CardHeader>
              <CardBody>
                {requests.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)] py-8 text-center">
                    No subscription requests yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {requests.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[var(--text-main)]">{r.plan_name}</span>
                            <span className="badge">{r.billing_cycle}</span>
                            <span className="font-bold text-[var(--primary)]">{formatMoney(r.amount, r.currency)}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                r.status === 'approved'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : r.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {r.status}
                            </span>
                          </div>
                          <div className="text-[var(--text-muted)]">
                            Student: <strong className="text-[var(--text-main)]">{r.user?.full_name || r.user?.email || r.user_id}</strong> ·{' '}
                            {r.payment_method} · Sender: <span className="font-mono">{r.sender_number}</span> · TrxID:{' '}
                            <span className="font-mono text-[var(--text-main)]">{r.transaction_id}</span>
                          </div>
                          {r.notes && <div className="text-[var(--text-muted)]">Note: {r.notes}</div>}
                        </div>

                        {r.status === 'pending' && (
                          <div className="flex gap-2 shrink-0">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleRequestAction(r, 'approved')}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleRequestAction(r, 'rejected')}
                            >
                              Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </>
      )}

      {/* ================================================================
          EDIT / ADD PRICING TIER MODAL
      ================================================================ */}
      {editingPlan && (
        <PlanEditorDialog
          plan={editingPlan}
          courses={courses}
          saving={savingPlan}
          onChange={setEditingPlan}
          onClose={() => setEditingPlan(null)}
          onSubmit={handleSavePlan}
        />
      )}
    </div>
  );
}

function PlanEditorDialog({
  plan,
  courses,
  saving,
  onChange,
  onClose,
  onSubmit,
}: {
  plan: Partial<PricingPlan>;
  courses: Course[];
  saving: boolean;
  onChange: (next: Partial<PricingPlan>) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const feats: PricingFeature[] = Array.isArray(plan.features) ? plan.features : [];

  return (
    <div className="menu-sheet-backdrop" onClick={onClose}>
      <div
        className="menu-sheet !max-w-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={plan.id ? `Edit ${plan.name}` : 'New Pricing Tier'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <h3 className="text-lg font-bold text-[var(--text-main)]">
            {plan.id ? `Edit Tier · ${plan.name}` : 'Create Pricing Tier'}
          </h3>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm !p-2" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={onSubmit} className="menu-sheet-body space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-semibold text-[var(--text-muted)]">Tier Name</span>
              <input
                className="input text-sm"
                value={plan.name || ''}
                onChange={(e) => onChange({ ...plan, name: e.target.value })}
                placeholder="e.g. Pro Exam Prep"
                required
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Badge Text</span>
              <input
                className="input text-sm"
                value={plan.badge_text || ''}
                onChange={(e) => onChange({ ...plan, badge_text: e.target.value })}
                placeholder="MOST POPULAR"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-semibold text-[var(--text-muted)]">Tagline</span>
              <input
                className="input text-sm"
                value={plan.tagline || ''}
                onChange={(e) => onChange({ ...plan, tagline: e.target.value })}
                placeholder="Short pitch shown beneath the title"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Slug</span>
              <input
                className="input font-mono text-xs"
                value={plan.slug || ''}
                onChange={(e) => onChange({ ...plan, slug: e.target.value })}
                placeholder="pro-exam-sprint"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Currency</span>
              <input
                className="input text-sm"
                value={plan.currency || '৳'}
                onChange={(e) => onChange({ ...plan, currency: e.target.value })}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Monthly Price</span>
              <input
                type="number"
                min={0}
                className="input text-sm"
                value={plan.price_monthly ?? 0}
                onChange={(e) => onChange({ ...plan, price_monthly: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Quarterly Price</span>
              <input
                type="number"
                min={0}
                className="input text-sm"
                value={plan.price_quarterly ?? 0}
                onChange={(e) => onChange({ ...plan, price_quarterly: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Lifetime / Cohort</span>
              <input
                type="number"
                min={0}
                className="input text-sm"
                value={plan.price_lifetime ?? 0}
                onChange={(e) => onChange({ ...plan, price_lifetime: Number(e.target.value) || 0 })}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Strike-through Monthly (opt)</span>
              <input
                type="number"
                min={0}
                className="input text-sm"
                value={plan.original_price_monthly ?? ''}
                onChange={(e) =>
                  onChange({ ...plan, original_price_monthly: e.target.value ? Number(e.target.value) : null })
                }
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Strike-through Quarterly (opt)</span>
              <input
                type="number"
                min={0}
                className="input text-sm"
                value={plan.original_price_quarterly ?? ''}
                onChange={(e) =>
                  onChange({ ...plan, original_price_quarterly: e.target.value ? Number(e.target.value) : null })
                }
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Strike-through Lifetime (opt)</span>
              <input
                type="number"
                min={0}
                className="input text-sm"
                value={plan.original_price_lifetime ?? ''}
                onChange={(e) =>
                  onChange({ ...plan, original_price_lifetime: e.target.value ? Number(e.target.value) : null })
                }
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">CTA Button Label</span>
              <input
                className="input text-sm"
                value={plan.cta_label || ''}
                onChange={(e) => onChange({ ...plan, cta_label: e.target.value })}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">CTA Route (`/` or `/pricing` for checkout)</span>
              <input
                className="input font-mono text-xs"
                value={plan.cta_href || ''}
                onChange={(e) => onChange({ ...plan, cta_href: e.target.value })}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Linked Video Course (optional)</span>
              <select
                className="input text-xs"
                value={plan.course_id ?? ''}
                onChange={(e) => onChange({ ...plan, course_id: e.target.value || null })}
              >
                <option value="">None (Platform Tier)</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Billing Sub-note</span>
            <input
              className="input text-sm"
              value={plan.billing_note || ''}
              onChange={(e) => onChange({ ...plan, billing_note: e.target.value })}
              placeholder="Includes Web + Android APK sync across all devices"
            />
          </label>

          {/* Feature Checklist */}
          <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Included Feature Bullets ({feats.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  onChange({ ...plan, features: [...feats, { text: 'New benefit item', included: true }] })
                }
                className="btn btn-secondary btn-sm !py-1 text-xs"
              >
                <Plus size={12} /> Add Bullet
              </button>
            </div>
            {feats.map((f, fIdx) => (
              <div key={fIdx} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = [...feats];
                    next[fIdx] = { ...f, included: !f.included };
                    onChange({ ...plan, features: next });
                  }}
                  className={`h-7 w-7 shrink-0 rounded-lg border text-xs font-bold ${
                    f.included
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                  }`}
                  title={f.included ? 'Included (click to toggle excluded)' : 'Excluded'}
                >
                  {f.included ? '✓' : '✕'}
                </button>
                <input
                  className="input text-xs py-1.5 flex-1"
                  value={f.text}
                  onChange={(e) => {
                    const next = [...feats];
                    next[fIdx] = { ...f, text: e.target.value };
                    onChange({ ...plan, features: next });
                  }}
                />
                <button
                  type="button"
                  onClick={() => onChange({ ...plan, features: feats.filter((_, i) => i !== fIdx) })}
                  className="btn btn-ghost btn-sm !p-1.5 text-[var(--error)]"
                  aria-label="Remove feature"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Access this plan unlocks</span>
            <select
              className="input"
              value={plan.access_level ?? 1}
              onChange={(e) => onChange({ ...plan, access_level: Number(e.target.value) as 0 | 1 | 2 })}
            >
              <option value={0}>Free (no premium)</option>
              <option value={1}>Pro: question bank, mocks, written, library, viva, digests</option>
              <option value={2}>All-Access: everything in Pro plus any section set to All-Access</option>
            </select>
            <span className="block text-[var(--text-muted)]">What each level includes is set in Admin → Subscriptions → Access rules.</span>
          </label>

          <div className="flex flex-wrap items-center gap-5 text-sm pt-1">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(plan.is_featured)}
                onChange={(e) => onChange({ ...plan, is_featured: e.target.checked })}
              />
              Highlight card (Recommended)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={plan.is_active !== false}
                onChange={(e) => onChange({ ...plan, is_active: e.target.checked })}
              />
              Visible to students
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Tier'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
