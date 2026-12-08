import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  HelpCircle,
  Layers,
  Lightbulb,
  Search,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { prepService } from '../../lib/prepService';
import { RichLessonContent } from '../RichLessonContent';
import type { PrepVivaCard, PrepVivaCategory, PrepVivaProgress } from '../../types/prep';

export function PrepVivaTab() {
  const { user } = useAuthStore();
  const [categories, setCategories] = useState<PrepVivaCategory[]>([]);
  const [cards, setCards] = useState<PrepVivaCard[]>([]);
  const [progress, setProgress] = useState<Record<string, PrepVivaProgress>>({});
  const [loading, setLoading] = useState(true);

  const [categoryKey, setCategoryKey] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'learning' | 'mastered'>('all');
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [search, setSearch] = useState('');
  const [flashMode, setFlashMode] = useState(false);
  const [flashIdx, setFlashIdx] = useState(0);
  const [mockVivaActive, setMockVivaActive] = useState(false);
  const [mockVivaIds, setMockVivaIds] = useState<string[]>([]);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [cats, allCards, prog] = await Promise.all([
        prepService.getVivaCategories(),
        prepService.getVivaCards(),
        user ? prepService.getVivaProgress(user.id) : Promise.resolve({}),
      ]);
      if (cancelled) return;
      setCategories(cats);
      setCards(allCards);
      setProgress(prog);
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (categoryKey !== 'all' && c.category_key !== categoryKey) return false;
      if (difficulty !== 'all' && c.difficulty !== difficulty) return false;
      const st = progress[c.id]?.status || 'learning';
      if (statusFilter === 'mastered' && st !== 'mastered') return false;
      if (statusFilter === 'learning' && st === 'mastered') return false;
      if (term) {
        return (
          c.q_en.toLowerCase().includes(term) ||
          c.q_bn.toLowerCase().includes(term) ||
          c.a_en.toLowerCase().includes(term) ||
          c.posts.some((p) => p.toLowerCase().includes(term))
        );
      }
      return true;
    });
  }, [cards, categoryKey, difficulty, statusFilter, search, progress]);

  const masteredCount = useMemo(
    () => cards.filter((c) => progress[c.id]?.status === 'mastered').length,
    [cards, progress]
  );

  const handleToggleMastered = async (card: PrepVivaCard) => {
    if (!user) return;
    const prev = progress[card.id];
    const nextStatus = prev?.status === 'mastered' ? 'learning' : 'mastered';
    await prepService.setVivaCardStatus(user.id, card.id, nextStatus, Boolean(prev?.is_bookmarked));
    setProgress((p) => ({
      ...p,
      [card.id]: {
        user_id: user.id,
        card_id: card.id,
        status: nextStatus,
        is_bookmarked: Boolean(prev?.is_bookmarked),
      },
    }));
  };

  const handleToggleBookmark = async (card: PrepVivaCard) => {
    if (!user) return;
    const prev = progress[card.id];
    const nextBm = !prev?.is_bookmarked;
    const status = prev?.status || 'learning';
    await prepService.setVivaCardStatus(user.id, card.id, status, nextBm);
    setProgress((p) => ({
      ...p,
      [card.id]: {
        user_id: user.id,
        card_id: card.id,
        status,
        is_bookmarked: nextBm,
      },
    }));
  };

  const renderCard = (card: PrepVivaCard) => {
    const prog = progress[card.id];
    const mastered = prog?.status === 'mastered';
    const bookmarked = Boolean(prog?.is_bookmarked);
    const revealed = Boolean(revealedIds[card.id]);
    const qText = lang === 'bn' && card.q_bn ? card.q_bn : card.q_en;
    const aText = lang === 'bn' && card.a_bn ? card.a_bn : card.a_en;
    const tipText = lang === 'bn' && card.tip_bn ? card.tip_bn : card.tip_en;

    return (
      <div key={card.id} className="card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="badge badge-primary capitalize">{card.category_key}</span>
            <span
              className={`rounded-full px-2 py-0.5 font-semibold capitalize ${
                card.difficulty === 'hard'
                  ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                  : card.difficulty === 'medium'
                  ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                  : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {card.difficulty}
            </span>
            {card.posts.slice(0, 3).map((p) => (
              <span
                key={p}
                className="rounded-md bg-[var(--surface-hover)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]"
              >
                {p}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleMastered(card)}
              className={`btn btn-sm inline-flex items-center gap-1 ${
                mastered ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              <CheckCircle2 size={14} /> {mastered ? 'Mastered' : 'Master'}
            </button>
            <button
              type="button"
              onClick={() => handleToggleBookmark(card)}
              className={`p-1.5 rounded-lg border ${
                bookmarked
                  ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'border-[var(--border)] text-[var(--text-muted)]'
              }`}
            >
              <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <HelpCircle size={13} className="text-[var(--primary)]" /> Viva Question
          </div>
          <h3 className="text-base font-bold text-[var(--text)] leading-snug">{qText}</h3>
        </div>

        <button
          type="button"
          onClick={() => setRevealedIds((r) => ({ ...r, [card.id]: !r[card.id] }))}
          className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
        >
          <Eye size={14} /> {revealed ? 'Hide Model Answer' : 'Reveal Model Answer & Examiner Tip'}
        </button>

        {revealed && (
          <div className="space-y-3 pt-1">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4 text-sm">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1.5">
                Model Answer
              </div>
              <RichLessonContent markdown={aText} />
            </div>

            {tipText && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs sm:text-sm space-y-1">
                <div className="font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 text-[11px] flex items-center gap-1">
                  <Lightbulb size={13} /> Board Examiner Tip
                </div>
                <p className="text-[var(--text)] leading-relaxed">{tipText}</p>
              </div>
            )}

            {Array.isArray(card.followups) && card.followups.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/45 p-3.5 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Likely Follow-up Questions
                </div>
                <ul className="list-disc pl-5 text-xs sm:text-sm text-[var(--text)] space-y-1">
                  {card.followups.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const displayCards = useMemo(() => {
    if (mockVivaActive && mockVivaIds.length > 0) {
      const idSet = new Set(mockVivaIds);
      return cards.filter((c) => idSet.has(c.id));
    }
    return filtered;
  }, [filtered, mockVivaActive, mockVivaIds, cards]);

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="card h-36 animate-pulse bg-[var(--surface-hover)]/40" />
        ))}
      </div>
    );
  }

  const safeIdx = Math.min(Math.max(0, flashIdx), Math.max(0, displayCards.length - 1));

  const startMockViva = () => {
    const pool = filtered.length > 0 ? filtered : cards;
    const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, 10).map((c) => c.id);
    setMockVivaIds(picked);
    setMockVivaActive(true);
    setFlashMode(true);
    setFlashIdx(0);
  };

  return (
    <div className="space-y-4">
      {/* Summary + Progress + Controls */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[var(--text)]">
              Viva Mastery: {masteredCount} / {cards.length} Cards Mastered
            </div>
            <div className="h-2 w-56 max-w-full rounded-full bg-[var(--surface-hover)] overflow-hidden mt-1.5">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${cards.length ? Math.round((masteredCount / cards.length) * 100) : 0}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  lang === 'en' ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('bn')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  lang === 'bn' ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                }`}
              >
                বাংলা
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (mockVivaActive) {
                  setMockVivaActive(false);
                } else {
                  startMockViva();
                }
              }}
              className={`btn btn-sm inline-flex items-center gap-1.5 ${
                mockVivaActive ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {mockVivaActive ? 'Exit Mock Viva' : 'Start Mock Viva (10 Qs)'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMockVivaActive(false);
                setFlashMode((v) => !v);
                setFlashIdx(0);
              }}
              className={`btn btn-sm inline-flex items-center gap-1.5 ${
                flashMode && !mockVivaActive ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              <Layers size={14} /> {flashMode ? 'List View' : 'Flashcard Mode'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setFlashIdx(0);
              }}
              placeholder="Search viva topics..."
              className="input pl-9 w-full"
            />
          </div>

          <select
            value={categoryKey}
            onChange={(e) => {
              setCategoryKey(e.target.value);
              setFlashIdx(0);
            }}
            className="input w-full"
          >
            <option value="all">All Categories ({cards.length})</option>
            {categories.map((c) => (
              <option key={c.key} value={c.key}>
                {lang === 'bn' && c.name_bn ? c.name_bn : c.name_en} ({c.total_count})
              </option>
            ))}
          </select>

          <select
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value);
              setFlashIdx(0);
            }}
            className="input w-full"
          >
            <option value="all">All Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'learning' | 'mastered');
              setFlashIdx(0);
            }}
            className="input w-full"
          >
            <option value="all">All Statuses</option>
            <option value="learning">Needs Review</option>
            <option value="mastered">Mastered Only</option>
          </select>
        </div>
      </div>

      {displayCards.length === 0 ? (
        <div className="card p-10 text-center text-sm text-[var(--text-muted)]">
          No viva cards match your current filters.
        </div>
      ) : flashMode ? (
        <div className="space-y-4">
          {mockVivaActive && (
            <div className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/10 px-4 py-2 text-xs font-semibold text-[var(--primary)]">
              Mock Viva Session · Card {safeIdx + 1} of {displayCards.length}
            </div>
          )}
          {renderCard(displayCards[safeIdx])}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setFlashIdx((i) => Math.max(0, i - 1))}
              className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
            >
              <ChevronLeft size={15} /> Previous Card
            </button>
            <span className="text-xs sm:text-sm font-medium text-[var(--text-muted)]">
              Card {safeIdx + 1} of {displayCards.length}
            </span>
            <button
              type="button"
              disabled={safeIdx >= displayCards.length - 1}
              onClick={() => setFlashIdx((i) => Math.min(displayCards.length - 1, i + 1))}
              className="btn btn-primary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
            >
              Next Card <ChevronRight size={15} />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">{displayCards.map(renderCard)}</div>
      )}
    </div>
  );
}
