import { useMemo, useState } from 'react';
import { Calendar, Target } from 'lucide-react';
import { PlanDayCard } from '../PlanDayCard';
import type { PlanDay } from '../../lib/studyPlans';

interface StudyPlanWeekViewProps {
  weeks: Array<[number, PlanDay[]]>;
  nextDay?: PlanDay | null;
  done: Set<string>;
  busyDay: string | null;
  inLibrary: boolean;
  canToggle: boolean;
  onToggle: (day: PlanDay) => void;
}

export function StudyPlanWeekView({
  weeks,
  nextDay,
  done,
  busyDay,
  inLibrary,
  canToggle,
  onToggle,
}: StudyPlanWeekViewProps) {
  const defaultWeek = nextDay?.week ?? weeks[0]?.[0] ?? 1;
  const [selectedWeek, setSelectedWeek] = useState<number | 'all'>(
    weeks.length > 4 ? defaultWeek : 'all'
  );

  const visibleWeeks = useMemo(() => {
    if (selectedWeek === 'all') return weeks;
    return weeks.filter(([w]) => w === selectedWeek);
  }, [weeks, selectedWeek]);

  return (
    <div className="space-y-5">
      {weeks.length > 2 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Calendar size={14} /> Schedule Navigation ({weeks.length} Weeks)
            </span>
            <div className="flex items-center gap-2">
              {nextDay && (
                <button
                  type="button"
                  onClick={() => setSelectedWeek(nextDay.week)}
                  className="btn btn-primary btn-sm inline-flex items-center gap-1"
                >
                  <Target size={13} /> Jump to Next (W{nextDay.week})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedWeek((prev) => (prev === 'all' ? defaultWeek : 'all'))}
                className="btn btn-secondary btn-sm"
              >
                {selectedWeek === 'all' ? `Focus Week ${defaultWeek}` : 'Show All Weeks'}
              </button>
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedWeek('all')}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
                selectedWeek === 'all'
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface-hover)]/45 text-[var(--text-muted)]'
              }`}
            >
              All
            </button>
            {weeks.map(([week, wdays]) => {
              const weekDone = wdays.filter((d) => done.has(d.id)).length;
              const isAllDone = inLibrary && weekDone === wdays.length;
              return (
                <button
                  key={week}
                  type="button"
                  onClick={() => setSelectedWeek(week)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
                    selectedWeek === week
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : isAllDone
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--border)] bg-[var(--surface-hover)]/45 text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  W{week}
                  {inLibrary ? ` (${weekDone}/${wdays.length})` : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {visibleWeeks.map(([week, wdays]) => {
        const weekDone = wdays.filter((d) => done.has(d.id)).length;
        return (
          <section key={week} className="space-y-3">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="text-base font-semibold">
                Week {week}
                {wdays[0]?.phase && (
                  <span className="ml-2 text-sm font-normal text-[var(--text-muted)]">
                    {wdays[0].phase}
                  </span>
                )}
              </h2>
              {inLibrary && (
                <span className="text-xs text-[var(--text-muted)]">
                  {weekDone}/{wdays.length} done
                </span>
              )}
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {wdays.map((d) => (
                <PlanDayCard
                  key={d.id}
                  day={d}
                  done={done.has(d.id)}
                  busy={busyDay === d.id}
                  onToggle={canToggle ? () => onToggle(d) : undefined}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
