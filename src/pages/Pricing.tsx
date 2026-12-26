import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  CreditCard,
  Minus,
  PlayCircle,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { MarketingShell } from '../components/marketing/MarketingShell';
import { PricingCardsSection } from '../components/marketing/PricingCardsSection';
import { buttonClass } from '../components/Button';
import { dataService, type Course } from '../lib/dataService';
import { formatTaka, paymentService, type PaymentMethod } from '../lib/paymentAccounts';
import { DEFAULT_MARKETING_CONFIG, DEFAULT_PRICING_PLANS, pricingService, type BillingCycle, type PricingPlan, type SiteMarketingConfig } from '../lib/pricingService';
import { useCanSeeVideoCourses } from '../lib/access';
import { useAuthStore } from '../store/authStore';

function renderMatrixCell(val: string | boolean | undefined) {
  if (val === true) {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" aria-label="Included">
        <Check size={12} />
      </span>
    );
  }
  if (val === false || val === undefined || val === '') {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--surface-hover)] text-[var(--text-muted)]" aria-label="Not included">
        <Minus size={12} />
      </span>
    );
  }
  return <span className="text-xs font-semibold text-[var(--text-main)]">{val}</span>;
}

export function Pricing() {
  const { user, role } = useAuthStore();
  const canSeeVideoCourses = useCanSeeVideoCourses();
  const [plans, setPlans] = useState<PricingPlan[]>(DEFAULT_PRICING_PLANS);
  const [config, setConfig] = useState<SiteMarketingConfig>(DEFAULT_MARKETING_CONFIG);
  const [cycle, setCycle] = useState<BillingCycle>(DEFAULT_MARKETING_CONFIG.default_cycle);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Pricing & Plans | StudyMate';
    Promise.all([
      pricingService.getPublicData(),
      paymentService.listAll(),
      canSeeVideoCourses ? dataService.getCourses() : Promise.resolve([]),
    ]).then(([pub, pay, courseList]) => {
      setPlans(pub.plans);
      setConfig(pub.config);
      setCycle(pub.config.default_cycle || 'quarterly');
      setMethods(pay.data.filter((m) => m.is_active));
      setCourses(courseList.slice(0, 6));
      setLoading(false);
    });
  }, [canSeeVideoCourses]);

  const activePlans = plans.filter((p) => p.is_active);
  const uniqueMethods = Array.from(new Map(methods.map((m) => [m.label, m])).values());

  const content = (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-16">
      {/* Header */}
      <header className="text-center max-w-3xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="badge badge-primary">Transparent Pricing</span>
          {role === 'admin' && (
            <Link
              to="/admin/pricing"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--primary)]/40 bg-[var(--primary-soft)] px-3 py-0.5 text-xs font-semibold text-[var(--primary)] hover:underline"
            >
              Edit plans in Admin Panel →
            </Link>
          )}
        </div>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--text-main)]">
          Simple plans built for serious exam prep.
        </h1>
        <p className="text-base sm:text-lg text-[var(--text-muted)]">
          Start free with 21 roadmaps, or unlock all 20,398+ MCQs, past papers, weighted mocks and Viva flashcards.
        </p>
      </header>

      {/* Main Pricing Cards */}
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[460px] animate-pulse rounded-3xl bg-[var(--surface-hover)]" />
          ))}
        </div>
      ) : (
        <PricingCardsSection
          plans={plans}
          config={config}
          cycle={cycle}
          onCycleChange={setCycle}
        />
      )}

      {/* Accepted Payment Channels Strip (live from Admin -> Payments) */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[var(--text-main)] flex items-center gap-2">
            <ShieldCheck size={18} className="text-emerald-500" /> Verified Local Checkout & Instant Activation
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Submit your Transaction ID (TrxID) after transfer via any active channel configured by Admin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {uniqueMethods.length > 0 ? (
            uniqueMethods.map((m) => (
              <span
                key={m.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-main)]"
              >
                {m.kind === 'bank' ? <Building2 size={13} /> : <Smartphone size={13} />}
                {m.label}
              </span>
            ))
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-main)]">
              <CreditCard size={13} /> bKash · Nagad · Bank Transfer
            </span>
          )}
        </div>
      </section>

      {/* Full Semantic Comparison Table */}
      {config.comparison_rows.length > 0 && activePlans.length > 0 && (
        <section className="space-y-6">
          <div className="text-center space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-main)]">
              Compare Plans Feature by Feature
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Every comparison row and value is editable in Admin → Pricing & Landing.
            </p>
          </div>

          <div className="overflow-x-auto rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <caption className="visually-hidden">Plan feature comparison matrix</caption>
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-hover)]/60">
                  <th scope="col" className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Capability
                  </th>
                  {activePlans.map((p) => (
                    <th
                      key={p.id}
                      scope="col"
                      className={`py-4 px-5 text-center font-bold ${
                        p.is_featured ? 'text-[var(--primary)]' : 'text-[var(--text-main)]'
                      }`}
                    >
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {config.comparison_rows.map((row, idx) => (
                  <tr key={`cmp-${idx}`} className="hover:bg-[var(--surface-hover)]/40 transition-colors">
                    <th scope="row" className="py-3.5 px-5 font-medium text-[var(--text-main)]">
                      {row.category && (
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                          {row.category}
                        </div>
                      )}
                      <div>{row.feature}</div>
                    </th>
                    {activePlans.map((p) => (
                      <td key={`${idx}-${p.id}`} className="py-3.5 px-5 text-center">
                        {renderMatrixCell(row.values?.[p.slug] ?? row.values?.[p.id])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Individual Video Courses Pricing (Assigned / Admin only) */}
      {canSeeVideoCourses && courses.length > 0 && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-[var(--text-main)]">Individual Video Cohorts</h2>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Prefer enrolling course-by-course? Each cohort has its own price and payment instructions configured in Admin → Courses.
              </p>
            </div>
            <Link to="/courses" className={buttonClass('secondary', 'sm')}>
              All Courses <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => (
              <Link
                key={c.id}
                to={`/courses/${c.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 hover:border-[var(--primary)] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                    <PlayCircle size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[var(--text-main)]">{c.title}</div>
                    <div className="text-xs text-[var(--text-muted)]">{c.category || 'Cohort'}</div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-sm font-extrabold text-[var(--primary)]">
                    {(c.price ?? 0) > 0 ? formatTaka(c.price ?? 0) : 'Free'}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">Enroll →</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Pricing FAQs */}
      {config.faqs.length > 0 && (
        <section className="max-w-3xl mx-auto space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-[var(--text-main)]">Billing & Access FAQ</h2>
            <Link to="/faq" className="text-sm font-semibold text-[var(--primary)] hover:underline">
              All FAQs →
            </Link>
          </div>
          <div className="mwg-accordion space-y-3">
            {config.faqs.slice(0, 5).map((f, idx) => (
              <details key={`pfaq-${idx}`}>
                <summary>{f.q}</summary>
                <div className="px-5 pb-4 pt-1 text-sm text-[var(--text-muted)] leading-relaxed">
                  {f.a}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );

  return user ? <>{content}</> : <MarketingShell config={config}>{content}</MarketingShell>;
}
