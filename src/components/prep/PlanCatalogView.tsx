import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Compass,
  Eye,
  Link2,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { Button } from '../Button';
import { usePrepCatalogStore } from '../../store/prepCatalogStore';
import {
  extractPlanLane,
  sectionColorClass,
  type LibraryPlan,
  type PublicPlanSummary,
} from '../../lib/studyPlans';

interface PlanCatalogViewProps {
  plans: PublicPlanSummary[] | null;
  library: LibraryPlan[] | null;
  activePlanId?: string;
  onPreview: (plan: PublicPlanSummary) => void;
  onSelectPlan: (plan: PublicPlanSummary) => Promise<void> | void;
  onBackToActive?: () => void;
}

const LANE_FILTERS = [
  'All',
  'For Everyone',
  'Bank',
  'BPSC',
  'BUET-set',
  'Govt',
  'NTRCA',
  'Custom & Community',
];

const LANE_DISPLAY: Record<string, string> = {
  All: 'All Tracks',
  'For Everyone': 'Universal Prep',
  Bank: 'Bank IT & Officer',
  BPSC: 'BPSC Non-Cadre',
  'BUET-set': 'BUET Pattern',
  Govt: 'Govt ICT',
  NTRCA: 'NTRCA Lecturer',
  'Custom & Community': 'Community',
};

function extractCode(input: string): string {
  const t = input.trim();
  const m = t.match(/join\/([A-Za-z0-9]+)/);
  return (m ? m[1] : t).replace(/[^A-Za-z0-9]/g, '');
}

export function PlanCatalogView({
  plans,
  library,
  activePlanId,
  onPreview,
  onSelectPlan,
  onBackToActive,
}: PlanCatalogViewProps) {
  const navigate = useNavigate();
  const prepSummary = usePrepCatalogStore((s) => s.summary);
  const [query, setQuery] = useState('');
  const [laneFilter, setLaneFilter] = useState('All');
  const [code, setCode] = useState('');

  const followedMap = useMemo(() => {
    const map = new Map<string, LibraryPlan>();
    for (const lp of library || []) map.set(lp.id, lp);
    return map;
  }, [library]);

  const featuredOverall = useMemo(
    () =>
      (plans || []).find(
        (p) => p.metadata?.common || p.metadata?.plan_key === 'all' || p.title.startsWith('Overall:')
      ),
    [plans]
  );

  const groupedPlans = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (plans || []).filter((p) => {
      if (featuredOverall && p.id === featuredOverall.id && !q && laneFilter === 'All') {
        return false;
      }
      const lane = extractPlanLane(p);
      if (laneFilter !== 'All' && lane !== laneFilter) return false;
      if (!q) return true;
      return `${p.title} ${p.description} ${p.owner_name} ${lane}`.toLowerCase().includes(q);
    });

    const groups = new Map<string, PublicPlanSummary[]>();
    const laneOrder = ['Bank', 'BPSC', 'BUET-set', 'Govt', 'NTRCA', 'For Everyone', 'Custom & Community'];
    for (const p of list) {
      const lane = extractPlanLane(p);
      groups.set(lane, [...(groups.get(lane) ?? []), p]);
    }
    return [...groups.entries()].sort((a, b) => {
      const ia = laneOrder.indexOf(a[0]);
      const ib = laneOrder.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [plans, featuredOverall, query, laneFilter]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
            <Compass size={13} /> Exam Roadmaps & Tracks
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-main)]">
            Select Your Preparation Track
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-2xl">
            Every track maps readings, verified MCQs, written prompts, and mock tests day by day. Switch tracks anytime without losing completed sessions.
          </p>
        </div>
        {onBackToActive && (
          <Button variant="secondary" size="sm" onClick={onBackToActive} className="self-start sm:self-auto shrink-0">
            Back to Workspace
          </Button>
        )}
      </header>

      {/* Search + Share Code */}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <label className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            className="input !pl-10 w-full rounded-xl"
            placeholder="Search post, organization, or exam track..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <form
          className="flex gap-2 sm:w-80"
          onSubmit={(e) => {
            e.preventDefault();
            const c = extractCode(code);
            if (c) navigate(`/study-plan/join/${c}`);
          }}
        >
          <label className="relative flex-1">
            <Link2 size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              className="input !pl-9 w-full rounded-xl"
              placeholder="Invite code or link..."
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <Button type="submit" variant="secondary" className="rounded-xl" disabled={!extractCode(code)}>
            Join
          </Button>
        </form>
      </div>

      {/* Category Filter Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {LANE_FILTERS.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setLaneFilter(cat)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
              laneFilter === cat
                ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            {LANE_DISPLAY[cat] || cat}
          </button>
        ))}
      </div>

      {/* Highlighted Universal Track Banner */}
      {plans !== null && featuredOverall && !query.trim() && (laneFilter === 'All' || laneFilter === 'For Everyone') && (
        <section className="rounded-3xl border border-[var(--primary)]/35 bg-gradient-to-br from-[var(--primary)]/12 via-[var(--surface)] to-emerald-500/8 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-sm">
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--on-primary)]">
                <Sparkles size={11} /> Universal Master Track
              </span>
              {activePlanId === featuredOverall.id && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={12} /> Active Track
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-main)]">
              {featuredOverall.title.replace(/^Overall:\s*/i, '')}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-2xl">
              {featuredOverall.metadata?.total_days || featuredOverall.day_count}-day structured master track covering{' '}
              <strong className="text-[var(--text-main)]">{(featuredOverall.metadata?.totals?.lessons || prepSummary?.lessonsTotal || 0).toLocaleString()} lessons</strong>,{' '}
              <strong className="text-[var(--text-main)]">{(featuredOverall.metadata?.totals?.mcq || prepSummary?.mcqsTotal || 0).toLocaleString()} MCQs</strong>, question papers & written models.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Button variant="secondary" size="md" icon={<Eye size={15} />} onClick={() => onPreview(featuredOverall)}>
              Preview Schedule
            </Button>
            <Button variant="primary" size="md" icon={<ArrowRight size={15} />} onClick={() => onSelectPlan(featuredOverall)}>
              {activePlanId === featuredOverall.id ? 'Open Hub' : 'Activate Track'}
            </Button>
          </div>
        </section>
      )}

      {/* Track Bento Cards Grouped by Lane */}
      {plans === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl bg-[var(--surface-hover)]" />
          ))}
        </div>
      ) : groupedPlans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-main)]">No study tracks match this filter.</p>
          <p className="text-xs text-[var(--text-muted)]">Try clearing your search or choosing All Tracks.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedPlans.map(([lane, items]) => (
            <section key={lane} className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {LANE_DISPLAY[lane] || lane} · {items.length} {items.length === 1 ? 'track' : 'tracks'}
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((p) => {
                  const isActive = activePlanId === p.id;
                  const mem = followedMap.get(p.id);
                  const mix = p.metadata?.section_mix || [];
                  const totalDays = p.metadata?.total_days || p.day_count;
                  const sittingsPerDay = p.metadata?.sittings_per_day || 8;
                  const totalMixPct = mix.reduce((acc, m) => acc + (m.pct || 0), 0) || 100;

                  return (
                    <article
                      key={p.id}
                      className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-all ${
                        isActive
                          ? 'border-[var(--primary)] bg-[var(--surface)] ring-1 ring-[var(--primary)]/35 shadow-sm'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/50'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-sm sm:text-base text-[var(--text-main)] leading-snug line-clamp-2">
                            {p.title}
                          </h3>
                          {isActive ? (
                            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              Active
                            </span>
                          ) : p.is_official ? (
                            <BadgeCheck size={16} className="shrink-0 text-[var(--primary)]" aria-label="Official roadmap" />
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span className="rounded-md bg-[var(--background)] border border-[var(--border)] px-2 py-0.5 font-medium text-[var(--text-main)]">
                            {totalDays} days
                          </span>
                          <span>{p.is_official ? `${sittingsPerDay} sessions/day` : `by ${p.owner_name}`}</span>
                          {mem && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              · {mem.done_count}/{mem.day_count} done
                            </span>
                          )}
                        </div>

                        {/* Single crisp stacked distribution bar instead of noisy multi-bars */}
                        {mix.length > 0 ? (
                          <div className="space-y-2 pt-1">
                            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                              {mix.map((m) => (
                                <div
                                  key={m.name}
                                  title={`${m.name}: ${Math.round(m.pct)}%`}
                                  className={`h-full ${sectionColorClass(m.name)}`}
                                  style={{ width: `${Math.max(4, (m.pct / totalMixPct) * 100)}%` }}
                                />
                              ))}
                            </div>
                            <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-[var(--text-muted)]">
                              {mix.slice(0, 4).map((m) => (
                                <span key={m.name} className="inline-flex items-center gap-1">
                                  <span className={`h-2 w-2 rounded-full ${sectionColorClass(m.name)}`} />
                                  <span className="truncate max-w-[90px]">{m.name}</span>
                                  <strong className="text-[var(--text-main)]">{Math.round(m.pct)}%</strong>
                                </span>
                              ))}
                            </div>
                          </div>
                        ) : (
                          p.description && (
                            <p className="line-clamp-2 text-xs text-[var(--text-muted)] leading-relaxed">
                              {p.description}
                            </p>
                          )
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
                        {!mem ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                            <Users size={12} /> {p.follower_count} learners
                          </span>
                        ) : (
                          <Link
                            to={`/study-plan/${p.id}`}
                            className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)]"
                          >
                            View details
                          </Link>
                        )}
                        <div className="flex items-center gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => onPreview(p)}>
                            Preview
                          </Button>
                          <Button
                            variant={isActive ? 'secondary' : 'primary'}
                            size="sm"
                            onClick={() => onSelectPlan(p)}
                          >
                            {isActive ? 'Open' : 'Start'}
                          </Button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
