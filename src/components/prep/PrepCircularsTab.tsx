import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  Search,
  X,
} from 'lucide-react';
import { prepService } from '../../lib/prepService';
import type { PrepJobCircular } from '../../types/prep';

interface PrepCircularsTabProps {
  onOpenPdf: (title: string, url: string) => void;
}

export function PrepCircularsTab({ onOpenPdf }: PrepCircularsTabProps) {
  const [circulars, setCirculars] = useState<PrepJobCircular[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [stageFilter, setStageFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [sector, setSector] = useState('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<PrepJobCircular | null>(null);

  useEffect(() => {
    let cancelled = false;
    prepService.getCirculars(false).then((rows) => {
      if (cancelled) return;
      setCirculars(rows);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const sectors = useMemo(() => {
    const s = new Set(circulars.map((c) => c.org_sector).filter(Boolean));
    return ['All', ...Array.from(s)];
  }, [circulars]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return circulars.filter((c) => {
      if ((onlyOpen || stageFilter === 'open') && !c.is_open) return false;
      if (stageFilter === 'closed' && c.is_open) return false;
      if (sector !== 'All' && c.org_sector !== sector) return false;
      if (term) {
        return (
          c.title.toLowerCase().includes(term) ||
          c.org_name.toLowerCase().includes(term) ||
          c.org_full_name.toLowerCase().includes(term) ||
          (c.summary || '').toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [circulars, onlyOpen, stageFilter, sector, search]);

  const openCount = useMemo(() => circulars.filter((c) => c.is_open).length, [circulars]);

  return (
    <div className="space-y-4">
      <div className="card p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search circular title, ministry, bank, or position..."
            className="input pl-9 w-full"
          />
        </div>

        <select value={sector} onChange={(e) => setSector(e.target.value)} className="input md:w-48">
          {sectors.map((s) => (
            <option key={s} value={s}>
              {s === 'All' ? 'All Sectors' : s}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--text)] cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => {
              setOnlyOpen(e.target.checked);
              setStageFilter(e.target.checked ? 'open' : 'all');
            }}
            className="rounded border-[var(--border)]"
          />
          Apply now ({openCount})
        </label>
      </div>

      {/* Stage Filter Strip matching ARBS Circulars workflow */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `All Circulars (${circulars.length})` },
            { id: 'open', label: `Apply Now / Open (${openCount})` },
            { id: 'closed', label: `Archived / Completed (${circulars.length - openCount})` },
          ] as const
        ).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setStageFilter(s.id);
              setOnlyOpen(s.id === 'open');
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
              stageFilter === s.id
                ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="card h-44 animate-pulse bg-[var(--surface-hover)]/40" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-10 text-center text-sm text-[var(--text-muted)]">
          No job circulars match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => setSelected(c)}
              className="text-left card p-5 flex flex-col justify-between gap-3 hover:border-[var(--primary)] transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="h-10 w-10 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] font-bold text-xs flex items-center justify-center shrink-0">
                    {c.org_initials || 'JOB'}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      c.is_open
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--surface-hover)] text-[var(--text-muted)]'
                    }`}
                  >
                    {c.status_title || (c.is_open ? 'Open' : 'Closed')}
                  </span>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-[var(--primary)] uppercase tracking-wider truncate">
                    {c.org_full_name || c.org_name}
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text)] line-clamp-2 mt-0.5">
                    {c.title}
                  </h3>
                </div>

                {c.summary && (
                  <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                    {c.summary}
                  </p>
                )}
              </div>

              <div className="pt-2.5 border-t border-[var(--border)] flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span className="truncate">
                  {c.grade ? `${c.grade} · ` : ''}
                  {c.vacancies ? `${c.vacancies} posts` : c.org_sector}
                </span>
                {c.deadline_at && (
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <Calendar size={12} /> {c.deadline_at.slice(0, 10)}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5">
          <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="badge badge-primary">{selected.org_sector}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                      selected.is_open
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--surface-hover)] text-[var(--text-muted)]'
                    }`}
                  >
                    {selected.status_title}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-[var(--text)]">{selected.title}</h2>
                <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                  <Building2 size={13} /> {selected.org_full_name || selected.org_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {selected.summary && (
                <p className="text-sm text-[var(--text)] leading-relaxed">{selected.summary}</p>
              )}

              {Array.isArray(selected.facts) && selected.facts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selected.facts.map((f, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/45 px-3.5 py-2.5"
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {f.label}
                      </div>
                      <div className="text-sm font-semibold text-[var(--text)] mt-0.5">{f.value}</div>
                    </div>
                  ))}
                </div>
              )}

              {selected.apply_info && (selected.apply_info.where || selected.apply_info.fee) && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-hover)]/35 p-4 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--primary)] flex items-center gap-1.5">
                    <Briefcase size={14} /> Application Details
                  </div>
                  {selected.apply_info.where && (
                    <p className="text-sm text-[var(--text)]">Portal: {selected.apply_info.where}</p>
                  )}
                  {selected.apply_info.fee && (
                    <p className="text-xs text-[var(--text-muted)]">Fee: {selected.apply_info.fee}</p>
                  )}
                  {selected.apply_info.url && (
                    <a
                      href={selected.apply_info.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-primary btn-sm inline-flex items-center gap-1.5 mt-1"
                    >
                      Official Portal <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              )}

              {Array.isArray(selected.pdf_files) && selected.pdf_files.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Official Notice Documents
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selected.pdf_files.map((pf, idx) =>
                      pf.is_local ? (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onOpenPdf(`${selected.org_name} · ${pf.label}`, pf.url)}
                          className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                        >
                          <Eye size={14} /> {pf.label || 'View Notice PDF'}
                        </button>
                      ) : (
                        <a
                          key={idx}
                          href={pf.url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                        >
                          <FileText size={14} /> {pf.label || 'Open Notice'} <ExternalLink size={12} />
                        </a>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Prepare for this exam cross-links */}
              <div className="rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary)]/8 p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--primary)] flex items-center gap-1.5">
                  <GraduationCap size={14} /> Prepare for this exam
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/exams?tab=past&q=${encodeURIComponent(selected.org_name)}`}
                    className="btn btn-secondary btn-sm inline-flex items-center gap-1"
                  >
                    Past Papers <ArrowRight size={12} />
                  </Link>
                  <Link
                    to="/exams?tab=bank"
                    className="btn btn-secondary btn-sm inline-flex items-center gap-1"
                  >
                    Practice MCQs <ArrowRight size={12} />
                  </Link>
                  <Link
                    to="/exams?tab=models"
                    className="btn btn-primary btn-sm inline-flex items-center gap-1"
                  >
                    Take a Mock Test <ArrowRight size={12} />
                  </Link>
                </div>
              </div>

              {Array.isArray(selected.timeline) && selected.timeline.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Recruitment Timeline
                  </div>
                  <div className="space-y-2 border-l-2 border-[var(--border)] pl-4">
                    {selected.timeline.map((item, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="text-xs font-bold text-[var(--text)]">
                          {item.title}{' '}
                          <span className="font-normal text-[var(--text-muted)]">({item.state})</span>
                        </div>
                        {(item.start || item.end) && (
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {item.start ? `Start: ${item.start}` : ''}{' '}
                            {item.end ? `· End: ${item.end}` : ''}
                          </div>
                        )}
                        {item.note && <p className="text-xs text-[var(--text-muted)]">{item.note}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
