import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Briefcase,
  ChevronRight,
  FileText,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  PlayCircle,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { useAppModalStore } from '../store/appModalStore';
import { prepService } from '../lib/prepService';
import { useCanSeeVideoCourses } from '../lib/access';
import { usePrepCatalogStore } from '../store/prepCatalogStore';
import type { PrepGlobalSearchResults } from '../types/prep';

interface QuickSearchModalProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function QuickSearchModal({ isOpen: isOpenProp, onClose: onCloseProp }: QuickSearchModalProps = {}) {
  const store = useAppModalStore();
  const canSeeVideoCourses = useCanSeeVideoCourses();
  const { courses, summary, loadCatalog } = usePrepCatalogStore();
  const isSearchOpen = isOpenProp ?? store.isSearchOpen;
  const closeSearch = onCloseProp ?? store.closeSearch;
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<PrepGlobalSearchResults>({
    lessons: [],
    papers: [],
    circulars: [],
    viva: [],
  });

  useEffect(() => {
    if (isSearchOpen) {
      loadCatalog();
      setQuery('');
      setResults({ lessons: [], papers: [], circulars: [], viva: [] });
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isSearchOpen, loadCatalog]);

  useEffect(() => {
    if (!isSearchOpen) return;
    const term = query.trim();
    if (term.length < 2) {
      setResults({ lessons: [], papers: [], circulars: [], viva: [] });
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const data = await prepService.globalSearch(term, 6);
      if (!cancelled) {
        setResults(data);
        setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, isSearchOpen]);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.key, c])), [courses]);

  const quickRoutes = useMemo(() => {
    const libraryTracks = courses.length > 0
      ? courses.map((c) => ({
          title: c.title,
          subtitle: c.is_crash
            ? `${c.lesson_count} lessons · ${c.linked_question_count.toLocaleString()} linked Qs`
            : `${c.lesson_count} lessons · ${c.subject_count} subjects`,
          path: `/library?course=${encodeURIComponent(c.key)}`,
          icon: c.is_crash ? <Sparkles size={16} /> : <BookOpen size={16} />,
        }))
      : [{ title: 'Prep Library', subtitle: 'Study contents & concept guides', path: '/library?course=learn', icon: <BookOpen size={16} /> }];

    const mcqsLabel = summary?.mcqsTotal ? `${summary.mcqsTotal.toLocaleString()} MCQs · ` : '';
    const papersLabel = summary?.pastPapersTotal ?? summary?.papersTotal;
    const circularsLabel = summary?.circularsTotal ?? summary?.openCircularsCount;

    return [
      ...libraryTracks,
      {
        title: 'Practice Hub & MCQ Bank',
        subtitle: `${mcqsLabel}Timed mocks · Written`,
        path: '/exams',
        icon: <GraduationCap size={16} />,
      },
      {
        title: 'Past Exam Papers',
        subtitle: papersLabel ? `${papersLabel.toLocaleString()} organization papers` : 'Organization papers',
        path: '/exams?tab=past',
        icon: <FileText size={16} />,
      },
      {
        title: 'Daily News Digests',
        subtitle: summary?.digestsTotal ? `${summary.digestsTotal} curated PDF issues` : 'Curated PDF issues',
        path: '/resources?tab=digests',
        icon: <FileText size={16} />,
      },
      {
        title: 'Job Circulars',
        subtitle: circularsLabel ? `${circularsLabel} active & archive circulars` : 'Active & archive circulars',
        path: '/resources?tab=circulars',
        icon: <Briefcase size={16} />,
      },
      {
        title: 'Viva Flashcards',
        subtitle: summary?.vivaTotal ? `${summary.vivaTotal} bilingual interview cards` : 'Bilingual interview cards',
        path: '/resources?tab=viva',
        icon: <Award size={16} />,
      },
      ...(canSeeVideoCourses
        ? [{ title: 'Video Courses', subtitle: 'Structured course playlists', path: '/courses', icon: <PlayCircle size={16} /> }]
        : []),
      {
        title: 'Study Plans',
        subtitle: summary?.officialPlansCount ? `${summary.officialPlansCount} official roadmaps & personal plans` : 'Official roadmaps & personal plans',
        path: '/study-plan',
        icon: <LayoutDashboard size={16} />,
      },
      { title: 'Leaderboard & Ranks', subtitle: 'Student points & streaks', path: '/leaderboard', icon: <Trophy size={16} /> },
      { title: 'Discussion Forum', subtitle: 'Q&A community board', path: '/discussion', icon: <MessageSquare size={16} /> },
    ];
  }, [courses, summary, canSeeVideoCourses]);

  const filteredRoutes = useMemo(() => {
    const t = query.trim().toLowerCase();
    if (!t) return quickRoutes;
    return quickRoutes.filter(
      (r) => r.title.toLowerCase().includes(t) || r.subtitle.toLowerCase().includes(t)
    );
  }, [query, quickRoutes]);

  if (!isSearchOpen) return null;

  const go = (path: string) => {
    closeSearch();
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-3 sm:px-4"
      onClick={closeSearch}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center gap-3">
          <Search size={18} className="text-[var(--primary)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') closeSearch();
            }}
            placeholder="Search lessons, exam papers, job circulars, viva cards, or pages..."
            className="flex-1 bg-transparent text-sm sm:text-base text-[var(--text)] focus:outline-none"
          />
          <button
            type="button"
            onClick={closeSearch}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
            aria-label="Close search"
          >
            <X size={17} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
          {searching && (
            <div className="text-xs text-[var(--text-muted)] px-2">Searching StudyMate database...</div>
          )}

          {query.trim().length >= 2 && (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Search In Question Banks
              </div>
              {[
                { label: `MCQs matching “${query.trim()}”`, path: `/exams?tab=bank&q=${encodeURIComponent(query.trim())}` },
                { label: `Written answers matching “${query.trim()}”`, path: `/exams?tab=written&q=${encodeURIComponent(query.trim())}` },
                { label: `Question Bank papers matching “${query.trim()}”`, path: `/exams?tab=past&q=${encodeURIComponent(query.trim())}` },
              ].map((s) => (
                <button
                  key={s.path}
                  type="button"
                  onClick={() => go(s.path)}
                  className="w-full text-left px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/45 hover:border-[var(--primary)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Search size={14} className="text-[var(--primary)] shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold text-[var(--text)] truncate">{s.label}</span>
                  </div>
                  <ChevronRight size={15} className="text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {results.lessons.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Lessons
              </div>
              {results.lessons.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => go(`/library?course=${l.course_key}&subject=${l.subject_id}&lesson=${l.id}`)}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BookOpen size={15} className="text-[var(--primary)] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">{l.title_en}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {courseMap.get(l.course_key)?.title || 'Study Library'} · {l.minutes}m
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {results.papers.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Exam Papers
              </div>
              {results.papers.map((p) => (
                <button
                  key={p.paper_key}
                  type="button"
                  onClick={() => go(`/exams?tab=${p.source_kind === 'live_mock' ? 'models' : 'past'}`)}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GraduationCap size={15} className="text-purple-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">{p.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {p.organization} {p.year ? `(${p.year})` : ''} · {p.mcq_count} MCQs
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {results.circulars.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Job Circulars
              </div>
              {results.circulars.map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => go('/resources?tab=circulars')}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Briefcase size={15} className="text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">{c.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {c.org_name} · {c.status_title}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {results.viva.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Viva Questions
              </div>
              {results.viva.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => go('/resources?tab=viva')}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Award size={15} className="text-amber-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">{v.q_en}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {v.category_key} · {v.difficulty}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {filteredRoutes.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Quick Destinations
              </div>
              {filteredRoutes.map((r) => (
                <button
                  key={r.path}
                  type="button"
                  onClick={() => go(r.path)}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[var(--primary)] shrink-0">{r.icon}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">{r.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">{r.subtitle}</div>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
