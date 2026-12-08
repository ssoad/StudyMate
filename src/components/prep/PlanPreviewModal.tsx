import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, CheckCircle2, Clock, Layers, Sparkles, X } from 'lucide-react';
import { Button } from '../Button';
import {
  sectionColorClass,
  studyPlanService,
  type PlanDay,
  type PublicPlanSummary,
} from '../../lib/studyPlans';

interface PlanPreviewModalProps {
  plan: PublicPlanSummary | null;
  isActive?: boolean;
  onClose: () => void;
  onStartPlan: (plan: PublicPlanSummary) => Promise<void> | void;
}

export function PlanPreviewModal({
  plan,
  isActive = false,
  onClose,
  onStartPlan,
}: PlanPreviewModalProps) {
  const [firstWeek, setFirstWeek] = useState<PlanDay[]>([]);
  const [loadingDays, setLoadingDays] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!plan) {
      setFirstWeek([]);
      return;
    }
    let cancelled = false;
    setLoadingDays(true);
    studyPlanService
      .get(plan.id)
      .then(({ days }) => {
        if (!cancelled) setFirstWeek(days.slice(0, 7));
      })
      .finally(() => {
        if (!cancelled) setLoadingDays(false);
      });
    return () => {
      cancelled = true;
    };
  }, [plan?.id]);

  if (!plan) return null;

  const meta = plan.metadata || {};
  const totalDays = meta.total_days || plan.day_count;
  const sittingsPerDay = meta.sittings_per_day || 8;
  const sittingMinutes = meta.sitting_minutes || 60;
  const sectionMix = meta.section_mix || [];
  const totalMix = sectionMix.reduce((acc, item) => acc + (item.pct || 0), 0) || 100;
  const phases = meta.phases || [];

  const handleStart = async () => {
    setStarting(true);
    try {
      await onStartPlan(plan);
    } finally {
      setStarting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-3 sm:p-5 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Schedule preview: ${plan.title}`}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {meta.lane && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                  {meta.lane} Track
                </span>
              )}
              {meta.mock?.format && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Sparkles size={11} /> Weekly Timed Mocks
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-main)] leading-snug">{plan.title}</h2>
            {meta.title_bn && <p className="text-xs text-[var(--text-muted)]">{meta.title_bn}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-main)]"
            aria-label="Close preview"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Quick KPI strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-3 text-center">
              <div className="text-lg font-extrabold text-[var(--text-main)] tabular-nums">{totalDays}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Total Days</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-3 text-center">
              <div className="text-lg font-extrabold text-[var(--primary)] tabular-nums">{sittingsPerDay}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Sessions / Day</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-3 text-center">
              <div className="text-lg font-extrabold text-[var(--text-main)] tabular-nums">~{sittingMinutes}m</div>
              <div className="text-[11px] text-[var(--text-muted)]">Per Session</div>
            </div>
          </div>

          {/* Syllabus Weightage Stacked Distribution */}
          {sectionMix.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Subject Distribution
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                {sectionMix.map((item) => (
                  <div
                    key={item.name}
                    className={`h-full ${sectionColorClass(item.name)}`}
                    style={{ width: `${Math.max(4, (item.pct / totalMix) * 100)}%` }}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                {sectionMix.map((item) => (
                  <span key={item.name} className="inline-flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${sectionColorClass(item.name)}`} />
                    <span className="font-medium text-[var(--text-main)]">{item.name}</span>
                    <span className="font-bold text-[var(--text-muted)]">{Math.round(item.pct)}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Phase Timeline */}
          {phases.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-3">
              {phases.map((ph) => (
                <div
                  key={ph.key}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-hover)]/45 p-3 text-xs"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary)]">
                    Phase {ph.phase}
                  </div>
                  <div className="mt-0.5 font-bold text-[var(--text-main)]">{ph.title_en}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Days {ph.fromDay}–{ph.toDay} ({ph.days}d)
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sample Schedule Preview (Days 1–7) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <CalendarDays size={13} /> Sample Week 1 Schedule
              </span>
              <span className="text-[var(--text-muted)] inline-flex items-center gap-1">
                <Clock size={12} /> Self-paced anytime
              </span>
            </div>

            {loadingDays ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-12 animate-pulse rounded-xl bg-[var(--surface-hover)]" />
                ))}
              </div>
            ) : firstWeek.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
                No scheduled days added yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--background)]">
                {firstWeek.map((d) => {
                  const sittings = d.sittings || [];
                  const hasMock = sittings.some((s) => s.kind === 'mock');
                  const topics = Array.from(
                    new Set(
                      sittings
                        .filter((s) => s.kind !== 'mock')
                        .map((s) => s.title_en)
                        .filter(Boolean)
                    )
                  );
                  const primary = topics[0] || d.module || d.subject || 'Study Day';
                  const secondary = topics[1] || '';
                  return (
                    <div key={d.id} className="flex items-center gap-3 px-4 py-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-xs font-bold text-[var(--primary)]">
                        {d.day}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs sm:text-sm font-semibold text-[var(--text-main)]">
                          {primary}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {[secondary, hasMock ? 'Weekly full mock' : '']
                            .filter(Boolean)
                            .join(' · ') || d.detailed_topics.split('\n')[0]}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                        {sittings.length > 0 ? `${sittings.length} sessions` : `${d.hours}h`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 border-t border-[var(--border)] px-6 py-4 bg-[var(--surface)]">
          <Link
            to={`/study-plan/${plan.id}`}
            onClick={onClose}
            className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center justify-center sm:justify-start gap-1"
          >
            <Layers size={13} /> Inspect Full Roadmap <ArrowRight size={12} />
          </Link>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={starting}
              icon={isActive ? <CheckCircle2 size={14} /> : undefined}
              onClick={handleStart}
            >
              {isActive ? 'Open Active Hub' : 'Activate This Track'}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
