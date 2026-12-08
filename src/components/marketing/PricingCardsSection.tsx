import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { cleanAccountNumber, paymentService, paymentSteps, type PaymentMethod } from '../../lib/paymentAccounts';
import {
  formatMoney,
  priceForCycle,
  pricingService,
  type BillingCycle,
  type PricingPlan,
  type SiteMarketingConfig,
} from '../../lib/pricingService';
import { useAuthStore } from '../../store/authStore';
import { useToastStore } from '../../store/toastStore';
import { Button } from '../Button';
import { useAccessStore } from '../../lib/access';

interface PricingCardsSectionProps {
  plans: PricingPlan[];
  config: SiteMarketingConfig;
  cycle: BillingCycle;
  onCycleChange: (next: BillingCycle) => void;
  compact?: boolean;
}

export function PricingCardsSection({
  plans,
  config,
  cycle,
  onCycleChange,
  compact = false,
}: PricingCardsSectionProps) {
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);
  const navigate = useNavigate();
  const accessLevel = useAccessStore((st) => st.level);

  const [checkoutPlan, setCheckoutPlan] = useState<PricingPlan | null>(null);

  const visiblePlans = plans.filter((p) => p.is_active);
  const labels = config.cycle_labels;

  const handlePlanCta = (plan: PricingPlan) => {
    const { price } = priceForCycle(plan, cycle);
    if (plan.course_id) {
      navigate(`/courses/${plan.course_id}`);
      return;
    }
    if (price <= 0) {
      navigate(plan.cta_href || '/login?mode=signup');
      return;
    }
    // Premium tiers always go to checkout; only non-premium paid cards follow a custom link.
    const isPremiumTier = (plan.access_level ?? 1) > 0;
    if (!isPremiumTier && plan.cta_href && plan.cta_href !== '/pricing' && plan.cta_href !== '#checkout') {
      navigate(plan.cta_href);
      return;
    }
    if (!user) {
      addToast('Sign in or create an account to activate your plan.', 'info');
      navigate(`/login?redirect=${encodeURIComponent('/pricing')}`);
      return;
    }
    setCheckoutPlan(plan);
  };

  return (
    <div className="space-y-8">
      {/* Billing Cycle Switch */}
      <div className="flex justify-center">
        <div
          role="group"
          aria-label="Billing interval"
          className="inline-flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-sm"
        >
          {(
            [
              { key: 'monthly' as BillingCycle, label: labels.monthly || 'Monthly', badge: '' },
              {
                key: 'quarterly' as BillingCycle,
                label: labels.quarterly || '3 Months · Sprint',
                badge: labels.quarterly_badge || '',
              },
              {
                key: 'lifetime' as BillingCycle,
                label: labels.lifetime || 'Full Cohort',
                badge: labels.lifetime_badge || '',
              },
            ] as const
          ).map((opt) => {
            const active = cycle === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => onCycleChange(opt.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span>{opt.label}</span>
                {opt.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-[var(--on-primary)]'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {opt.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pricing Cards Grid */}
      <div
        className={`grid gap-6 ${
          visiblePlans.length === 1
            ? 'max-w-md mx-auto grid-cols-1'
            : visiblePlans.length === 2
            ? 'max-w-4xl mx-auto grid-cols-1 md:grid-cols-2'
            : 'grid-cols-1 lg:grid-cols-3'
        } items-stretch`}
      >
        {visiblePlans.map((plan) => {
          const { price, originalPrice, suffix } = priceForCycle(plan, cycle);
          const currency = plan.currency || config.currency_symbol || '৳';
          const isFree = price <= 0;
          const discountPct =
            originalPrice && originalPrice > price && price > 0
              ? Math.round(((originalPrice - price) / originalPrice) * 100)
              : 0;

          return (
            <article
              key={plan.id}
              className={`relative flex flex-col rounded-3xl border p-6 sm:p-7 transition-all ${
                plan.is_featured
                  ? 'border-[var(--primary)] bg-gradient-to-b from-[var(--primary)]/10 via-[var(--surface)] to-[var(--surface)] shadow-xl ring-1 ring-[var(--primary)]/30'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text-muted)]/60 shadow-sm'
              }`}
            >
              <div className="flex items-start justify-between gap-2 min-h-[26px]">
                <h3 className="text-lg font-bold text-[var(--text-main)]">{plan.name}</h3>
                {plan.badge_text && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                      plan.is_featured
                        ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'bg-[var(--surface-hover)] text-[var(--text-muted)]'
                    }`}
                  >
                    {plan.is_featured && <Sparkles size={10} />}
                    {plan.badge_text}
                  </span>
                )}
              </div>

              {plan.tagline && (
                <p className="mt-2 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed min-h-[40px]">
                  {plan.tagline}
                </p>
              )}

              <div className="mt-5 pb-5 border-b border-[var(--border)]">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-[var(--text-main)]">
                    {formatMoney(price, currency)}
                  </span>
                  {!isFree && (
                    <span className="text-xs font-medium text-[var(--text-muted)]">{suffix}</span>
                  )}
                  {originalPrice && originalPrice > price && (
                    <span className="text-sm text-[var(--text-muted)] line-through tabular-nums">
                      {formatMoney(originalPrice, currency)}
                    </span>
                  )}
                  {discountPct > 0 && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      -{discountPct}%
                    </span>
                  )}
                </div>
                {plan.billing_note && (
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{plan.billing_note}</p>
                )}
              </div>

              <ul className="mt-5 flex-1 space-y-3 text-xs sm:text-sm">
                {(plan.features || []).slice(0, compact ? 5 : 12).map((feat, idx) => (
                  <li
                    key={`${plan.id}-f-${idx}`}
                    className={`flex items-start gap-2.5 ${
                      feat.included ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)] opacity-65'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                        feat.included
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-[var(--surface-hover)] text-[var(--text-muted)]'
                      }`}
                    >
                      {feat.included ? <Check size={11} /> : <X size={10} />}
                    </span>
                    <span className={feat.included ? '' : 'line-through'}>{feat.text}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 pt-2">
                {user && (plan.access_level ?? 1) > 0 && accessLevel >= (plan.access_level ?? 1) ? (
                  <Button variant="secondary" size="lg" className="w-full justify-center rounded-2xl" disabled>
                    {accessLevel === (plan.access_level ?? 1) ? 'Your plan' : 'Included in your plan'}
                  </Button>
                ) : (
                  <Button
                    variant={plan.is_featured ? 'primary' : 'secondary'}
                    size="lg"
                    className="w-full justify-center rounded-2xl"
                    onClick={() => handlePlanCta(plan)}
                  >
                    {plan.cta_label || 'Get Started'} <ArrowRight size={16} />
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {checkoutPlan && (
        <PlanCheckoutModal
          plan={checkoutPlan}
          cycle={cycle}
          currency={checkoutPlan.currency || config.currency_symbol || '৳'}
          onClose={() => setCheckoutPlan(null)}
        />
      )}
    </div>
  );
}

function PlanCheckoutModal({
  plan,
  cycle,
  currency,
  onClose,
}: {
  plan: PricingPlan;
  cycle: BillingCycle;
  currency: string;
  onClose: () => void;
}) {
  const addToast = useToastStore((s) => s.addToast);
  const { price } = priceForCycle(plan, cycle);

  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [loadingMethods, setLoadingMethods] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [notes, setNotes] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    paymentService.listAll().then(({ data }) => {
      if (cancelled) return;
      const globalActive = data.filter((m) => m.is_active && m.course_id === null);
      const list = globalActive.length > 0 ? globalActive : data.filter((m) => m.is_active);
      setMethods(list);
      setSelectedId(list[0]?.id ?? null);
      setLoadingMethods(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = methods.find((m) => m.id === selectedId) ?? null;

  const copyNum = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senderNumber.trim().length < 5 || trxId.trim().length < 3) {
      addToast('Please enter valid sender number and Transaction ID.', 'error');
      return;
    }
    setSubmitting(true);
    const { error } = await pricingService.submitPlanSubscription({
      plan_id: plan.id,
      plan_name: plan.name,
      billing_cycle: cycle,
      amount: price,
      currency,
      payment_method: selected?.label || 'Direct Transfer',
      sender_number: senderNumber,
      transaction_id: trxId,
      notes,
    });
    setSubmitting(false);
    if (error) {
      addToast(error, 'error');
      return;
    }
    setSubmitted(true);
    addToast('Payment request submitted! Admin will activate shortly.', 'success');
  };

  return (
    <div className="menu-sheet-backdrop" onClick={onClose}>
      <div
        className="menu-sheet !max-w-lg"
        role="dialog"
        aria-modal="true"
        aria-label={`Activate ${plan.name}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-[var(--text-main)] flex items-center gap-2">
              <CreditCard size={17} className="text-[var(--primary)]" /> Activate {plan.name}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Amount due: <strong className="text-[var(--text-main)]">{formatMoney(price, currency)}</strong> · {cycle}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm !p-2" aria-label="Close checkout">
            <X size={18} />
          </button>
        </div>

        <div className="menu-sheet-body space-y-4">
          {submitted ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center space-y-3">
              <CheckCircle2 size={36} className="mx-auto text-emerald-500" />
              <h4 className="text-base font-bold text-[var(--text-main)]">Request Submitted!</h4>
              <p className="text-xs text-[var(--text-muted)]">
                Your TrxID <span className="font-mono font-semibold text-[var(--text-main)]">{trxId}</span> is queued for Admin verification. Access activates automatically once approved.
              </p>
              <Button variant="primary" size="sm" onClick={onClose}>
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">
                  Select Payment Account
                </p>
                {loadingMethods ? (
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-3">
                    <Loader2 size={14} className="animate-spin" /> Loading payment numbers...
                  </div>
                ) : methods.length === 0 ? (
                  <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)] p-3 text-xs text-[var(--text-muted)]">
                    No active payment accounts configured in Admin → Payments yet. Enter your reference below or contact support.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-2">
                      {methods.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedId(m.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            selectedId === m.id
                              ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-main)]'
                          }`}
                        >
                          {m.kind === 'bank' ? <Building2 size={13} /> : <Smartphone size={13} />}
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {selected && (
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)] p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold font-mono text-sm text-[var(--text-main)]">
                              {selected.account_number}
                            </div>
                            {selected.account_type && (
                              <div className="text-[11px] text-[var(--text-muted)]">{selected.account_type}</div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => copyNum(cleanAccountNumber(selected.account_number), selected.id)}
                            className="btn btn-secondary btn-sm !py-1 !px-2.5 text-xs"
                          >
                            {copiedKey === selected.id ? <Check size={12} /> : <Copy size={12} />}
                            {copiedKey === selected.id ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-[var(--text-muted)]">
                          {paymentSteps(selected, price).map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">Sender Number / Account</span>
                  <input
                    className="input text-sm"
                    placeholder="01XXXXXXXXX"
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    required
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">Transaction ID (TrxID)</span>
                  <input
                    className="input font-mono text-sm"
                    placeholder="e.g. BL78A90XYZ"
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    required
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Note (optional)</span>
                <input
                  className="input text-sm"
                  placeholder="Preferred batch, exam target, or email..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" type="button" onClick={onClose}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Payment Verification'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
