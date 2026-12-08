import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, HelpCircle, Mail, MessageSquare, Search } from 'lucide-react';
import { MarketingShell } from '../components/marketing/MarketingShell';
import { buttonClass } from '../components/Button';
import {
  DEFAULT_MARKETING_CONFIG,
  pricingService,
  type SiteMarketingConfig,
} from '../lib/pricingService';
import { useAuthStore } from '../store/authStore';

export function Faq() {
  const { user } = useAuthStore();
  const [config, setConfig] = useState<SiteMarketingConfig>(DEFAULT_MARKETING_CONFIG);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [allExpanded, setAllExpanded] = useState(false);
  const accordionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.title = 'FAQ & Support | StudyMate';
    pricingService.getPublicData().then(({ config: cfg }) => setConfig(cfg));
  }, []);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(config.faqs.map((f) => f.category || 'General')))],
    [config.faqs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return config.faqs.filter((f) => {
      const catOk = category === 'All' || (f.category || 'General') === category;
      const qOk = !q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [config.faqs, category, search]);

  const toggleAll = () => {
    const next = !allExpanded;
    setAllExpanded(next);
    const root = accordionRef.current;
    if (!root) return;
    root.querySelectorAll('details').forEach((d) => {
      d.open = next;
    });
  };

  const body = (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 sm:py-16 space-y-10">
      <header className="text-center space-y-3">
        <span className="badge badge-primary">Help & Answers</span>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-main)]">
          Frequently Asked Questions
        </h1>
        <p className="text-sm sm:text-base text-[var(--text-muted)] max-w-xl mx-auto">
          Answers about study tracks, bKash/Nagad/Bank checkout, course cohorts, and Android app sync.
        </p>
      </header>

      {/* Search & Category Controls */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              aria-label="Search questions"
              className="input pl-10"
              placeholder="Search questions (e.g. payment, Android, plan)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button
            type="button"
            onClick={toggleAll}
            aria-expanded={allExpanded}
            className={buttonClass('secondary', 'md', 'shrink-0')}
          >
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                category === cat
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Semantic Native Details Accordion */}
      <section aria-label="FAQ list" ref={accordionRef} className="mwg-accordion space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--border)] p-10 text-center space-y-2">
            <HelpCircle size={28} className="mx-auto text-[var(--text-muted)]" />
            <p className="text-sm font-medium text-[var(--text-main)]">No matching FAQ found.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategory('All');
              }}
              className="text-xs font-semibold text-[var(--primary)] hover:underline"
            >
              Reset filter
            </button>
          </div>
        ) : (
          filtered.map((item, idx) => (
            <details key={`${item.q}-${idx}`}>
              <summary>
                <span className="flex-1 pr-3 text-left">{item.q}</span>
                {item.category && (
                  <span className="hidden sm:inline rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] shrink-0">
                    {item.category}
                  </span>
                )}
              </summary>
              <div className="px-5 pb-4 pt-1 text-sm leading-relaxed text-[var(--text-muted)]">
                {item.a}
              </div>
            </details>
          ))
        )}
      </section>

      {/* Contact / Support Card */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
            <MessageSquare size={18} className="text-[var(--primary)]" /> Still need help?
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Mail size={13} /> {config.support_email || 'support@armorclub.org'}
            </span>
            {config.support_phone && <span>WhatsApp / Phone: {config.support_phone}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/pricing" className={buttonClass('primary', 'sm')}>
            View Pricing <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );

  return user ? <>{body}</> : <MarketingShell config={config}>{body}</MarketingShell>;
}
