import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Bookmark,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  GraduationCap,
  Keyboard,
  LayoutGrid,
  List,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Radio,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Target,
  Timer,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { dataService } from '../lib/dataService';
import { prepService } from '../lib/prepService';
import { RichLessonContent } from '../components/RichLessonContent';
import { QuizRunnerModal, type NormalizedQuizQuestion } from '../components/QuizRunnerModal';
import { UpgradeBanner } from '../components/PremiumGate';
import type { FeatureKey } from '../lib/access';
import type {
  PrepExamAttempt,
  PrepExamPaperSummary,
  PrepExamPaperWritten,
  PrepMcq,
  PrepMcqAttempt,
  PrepSyllabusChapter,
  PrepWrittenProgress,
  PrepWrittenQuestion,
} from '../types/prep';

type ExamTab = 'bank' | 'written' | 'past' | 'models' | 'live' | 'speed' | 'mistakes';

// Which premium feature (and free-preview rule) each tab's content comes from.
const EXAM_TAB_FEATURE: Record<ExamTab, FeatureKey> = {
  bank: 'mcq_bank',
  written: 'written_bank',
  past: 'past_papers',
  models: 'mcq_bank',
  live: 'live_mocks',
  speed: 'mcq_bank',
  mistakes: 'mcq_bank',
};
type PastSubView = 'all' | 'org' | 'year';

interface LegacyExam {
  id: string;
  title: string;
  duration_minutes?: number;
}

function mapMcqToQuizQuestion(m: PrepMcq): NormalizedQuizQuestion {
  return {
    id: m.id,
    question: m.question,
    options: m.options || {},
    correctOption: m.correct_option ?? null,
    explanation: m.explanation || '',
    subject: m.subject,
  };
}

export function Exams() {
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);
  const [searchParams, setSearchParams] = useSearchParams();

  const validTabs: ExamTab[] = ['bank', 'written', 'past', 'models', 'live', 'speed', 'mistakes'];
  const rawTab = searchParams.get('tab') as ExamTab | null;
  const [activeTab, setActiveTab] = useState<ExamTab>(
    rawTab && validTabs.includes(rawTab) ? rawTab : 'bank'
  );

  // Shared lookup lists
  const [mcqSubjects, setMcqSubjects] = useState<string[]>([]);
  const [allChapters, setAllChapters] = useState<PrepSyllabusChapter[]>([]);
  const [legacyExams, setLegacyExams] = useState<LegacyExam[]>([]);
  const [myAttempts, setMyAttempts] = useState<PrepExamAttempt[]>([]);
  const [showSidePanel, setShowSidePanel] = useState(true);

  // MCQ Bank filters + Browse vs Focus mode
  const [bankSubject, setBankSubject] = useState(searchParams.get('subject') || 'All');
  const [bankChapter, setBankChapter] = useState(searchParams.get('chapter') || 'All');
  const [bankOrigin, setBankOrigin] = useState<'all' | 'exam' | 'exercise'>('all');
  const [bankOnlyVerified, setBankOnlyVerified] = useState(false);
  const [bankSearch, setBankSearch] = useState(searchParams.get('q') || '');
  const [bankPage, setBankPage] = useState(0);
  const [bankViewMode, setBankViewMode] = useState<'browse' | 'focus'>('browse');
  const [bankFocusIdx, setBankFocusIdx] = useState(0);
  const [mcqs, setMcqs] = useState<PrepMcq[]>([]);
  const [mcqTotal, setMcqTotal] = useState(0);
  const [mcqAttempts, setMcqAttempts] = useState<Record<string, PrepMcqAttempt>>({});
  const [bankLoading, setBankLoading] = useState(true);

  // Mock Test Builder
  const [liveMocks, setLiveMocks] = useState<PrepExamPaperSummary[]>([]);
  const [genSubject, setGenSubject] = useState('All');
  const [genCount, setGenCount] = useState(20);
  const [genDuration, setGenDuration] = useState(20);
  const [genNegMark, setGenNegMark] = useState(0.25);
  const [genOrigin, setGenOrigin] = useState<'all' | 'exam' | 'exercise'>('all');
  const [launchingQuiz, setLaunchingQuiz] = useState(false);

  // Maths Speed Drill
  const [speedCount, setSpeedCount] = useState<10 | 20>(20);
  const [speedNegMark, setSpeedNegMark] = useState(true);
  const [speedSubject, setSpeedSubject] = useState('Mathematics');

  // Past Exam Papers (All / By Organization / By Year)
  const [pastSubView, setPastSubView] = useState<PastSubView>('all');
  const [pastSearch, setPastSearch] = useState('');
  const [pastOrgFilter, setPastOrgFilter] = useState<string>('');
  const [pastYearFilter, setPastYearFilter] = useState<number | null>(null);
  const [pastPage, setPastPage] = useState(0);
  const [allPastPapers, setAllPastPapers] = useState<PrepExamPaperSummary[]>([]);
  const [pastLoading, setPastLoading] = useState(true);
  const [pastError, setPastError] = useState<string | null>(null);

  // Written Practice (Browse vs Focus + Insights)
  const [writtenSubject, setWrittenSubject] = useState('All');
  const [writtenHasAnswerOnly, setWrittenHasAnswerOnly] = useState(false);
  const [writtenSearch, setWrittenSearch] = useState('');
  const [writtenPage, setWrittenPage] = useState(0);
  const [writtenViewMode, setWrittenViewMode] = useState<'browse' | 'focus'>('browse');
  const [writtenFocusIdx, setWrittenFocusIdx] = useState(0);
  const [writtenItems, setWrittenItems] = useState<PrepWrittenQuestion[]>([]);
  const [writtenTotal, setWrittenTotal] = useState(0);
  const [writtenProgress, setWrittenProgress] = useState<Record<string, PrepWrittenProgress>>({});
  const [writtenExpanded, setWrittenExpanded] = useState<Record<string, boolean>>({});
  const [writtenNoteDrafts, setWrittenNoteDrafts] = useState<Record<string, string>>({});
  const [writtenLoading, setWrittenLoading] = useState(false);

  // Mistakes & Bookmarks
  const [reviewFilter, setReviewFilter] = useState<'mistakes' | 'bookmarked'>('mistakes');
  const [reviewMcqs, setReviewMcqs] = useState<PrepMcq[]>([]);
  const [reviewAttempts, setReviewAttempts] = useState<Record<string, PrepMcqAttempt>>({});
  const [reviewLoading, setReviewLoading] = useState(false);

  // Quiz Runner Modal
  const [runnerOpen, setRunnerOpen] = useState(false);
  const [runnerTitle, setRunnerTitle] = useState('');
  const [runnerKind, setRunnerKind] = useState<'past_paper' | 'live_mock' | 'custom_quiz'>('custom_quiz');
  const [runnerKey, setRunnerKey] = useState('custom');
  const [runnerDuration, setRunnerDuration] = useState(20);
  const [runnerNegMark, setRunnerNegMark] = useState(0.25);
  const [runnerQuestions, setRunnerQuestions] = useState<NormalizedQuizQuestion[]>([]);
  const [runnerWritten, setRunnerWritten] = useState<PrepExamPaperWritten[]>([]);

  // Sync URL params
  useEffect(() => {
    const t = searchParams.get('tab') as ExamTab | null;
    const s = searchParams.get('subject');
    const c = searchParams.get('chapter');
    const q = searchParams.get('q');
    const targetTab: ExamTab = t && validTabs.includes(t) ? t : 'bank';
    setActiveTab(targetTab);
    if (s) {
      if (targetTab === 'written') {
        setWrittenSubject(s);
        setWrittenPage(0);
      } else {
        setBankSubject(s);
        setBankPage(0);
      }
    }
    if (c) {
      setBankChapter(c);
      setBankPage(0);
    }
    if (q !== null) {
      if (targetTab === 'written') {
        setWrittenSearch(q);
        setWrittenPage(0);
      } else if (targetTab === 'past') {
        setPastSearch(q);
        setPastPage(0);
      } else {
        setBankSearch(q);
        setBankPage(0);
      }
    }
  }, [searchParams]);

  const reloadPastPapers = async () => {
    setPastLoading(true);
    setPastError(null);
    try {
      const res = await prepService.getExamPapers({ sourceKind: 'past_paper', pageSize: 500 });
      setAllPastPapers(res.items);
      if (res.error) setPastError(res.error);
    } catch (err) {
      setPastError(err instanceof Error ? err.message : 'Could not load Question Bank papers.');
    } finally {
      setPastLoading(false);
    }
  };

  // Initial lookup load (runs once on mount so user object refreshes don't race/re-fetch papers)
  useEffect(() => {
    let cancelled = false;
    async function init() {
      setPastLoading(true);
      setPastError(null);
      try {
        const [subjectsRes, chaptersRes, mocksRes, pastRes, adminExamsRes] = await Promise.allSettled([
          prepService.getMcqSubjects(),
          prepService.getSyllabusChapters(),
          prepService.getExamPapers({ sourceKind: 'live_mock', pageSize: 50 }),
          prepService.getExamPapers({ sourceKind: 'past_paper', pageSize: 500 }),
          dataService.getExams().then((res) => (res?.data as LegacyExam[]) || []).catch(() => [] as LegacyExam[]),
        ]);
        if (cancelled) return;
        if (subjectsRes.status === 'fulfilled') {
          const subjects = subjectsRes.value;
          setMcqSubjects(subjects);
          if (subjects.length > 0 && !subjects.includes('Mathematics')) {
            const mathLike = subjects.find((s) => s.toLowerCase().includes('math'));
            setSpeedSubject(mathLike || 'All');
          }
        }
        if (chaptersRes.status === 'fulfilled') setAllChapters(chaptersRes.value);
        if (mocksRes.status === 'fulfilled') setLiveMocks(mocksRes.value.items);
        if (pastRes.status === 'fulfilled') {
          setAllPastPapers(pastRes.value.items);
          if (pastRes.value.error) setPastError(pastRes.value.error);
        } else {
          setPastError('Could not load Question Bank papers. Please retry.');
        }
        if (adminExamsRes.status === 'fulfilled') setLegacyExams(adminExamsRes.value);
      } finally {
        if (!cancelled) setPastLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load user's exam history when signed-in user id changes
  useEffect(() => {
    if (!user?.id) {
      setMyAttempts([]);
      return;
    }
    let cancelled = false;
    prepService.getMyExamAttempts(user.id).then((attempts) => {
      if (!cancelled) setMyAttempts(attempts);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const chaptersForSelectedSubject = useMemo(() => {
    if (bankSubject === 'All') return allChapters;
    return allChapters.filter((c) => c.subject_name === bankSubject);
  }, [allChapters, bankSubject]);

  // Load MCQ Bank
  useEffect(() => {
    if (activeTab !== 'bank') return;
    let cancelled = false;
    async function loadBank() {
      setBankLoading(true);
      setBankFocusIdx(0);
      try {
        const res = await prepService.getMcqsPage({
          subject: bankSubject,
          chapter: bankChapter,
          origin: bankOrigin,
          onlyVerified: bankOnlyVerified,
          search: bankSearch,
          page: bankPage,
          pageSize: 20,
        });
        if (cancelled) return;
        setMcqs(res.items);
        setMcqTotal(res.total);
        if (user && res.items.length > 0) {
          const att = await prepService.getMcqAttempts(
            user.id,
            res.items.map((m) => m.id)
          );
          if (!cancelled) setMcqAttempts((prev) => ({ ...prev, ...att }));
        }
      } finally {
        if (!cancelled) setBankLoading(false);
      }
    }
    loadBank();
    return () => {
      cancelled = true;
    };
  }, [activeTab, bankSubject, bankChapter, bankOrigin, bankOnlyVerified, bankSearch, bankPage, user?.id]);

  // Organizations & Years aggregations (matching ARBS Question Bank UX)
  const pastOrgBuckets = useMemo(() => {
    const map = new Map<
      string,
      { org: string; papers: number; mcq: number; written: number; minYear: number; maxYear: number }
    >();
    for (const p of allPastPapers) {
      const org = (p.organization || 'Other Recruitment').trim();
      const cur = map.get(org) || {
        org,
        papers: 0,
        mcq: 0,
        written: 0,
        minYear: 9999,
        maxYear: 0,
      };
      cur.papers += 1;
      cur.mcq += p.mcq_count || 0;
      cur.written += p.written_count || 0;
      if (p.year) {
        cur.minYear = Math.min(cur.minYear, p.year);
        cur.maxYear = Math.max(cur.maxYear, p.year);
      }
      map.set(org, cur);
    }
    const q = pastSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((b) => !q || b.org.toLowerCase().includes(q))
      .sort((a, b) => b.papers - a.papers);
  }, [allPastPapers, pastSearch]);

  const pastYearBuckets = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of allPastPapers) {
      if (p.year) map.set(p.year, (map.get(p.year) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [allPastPapers]);

  const filteredPastPapers = useMemo(() => {
    const term = pastSearch.trim().toLowerCase();
    return allPastPapers.filter((p) => {
      if (pastOrgFilter && (p.organization || 'Other Recruitment').trim() !== pastOrgFilter) return false;
      if (pastYearFilter !== null && p.year !== pastYearFilter) return false;
      if (term) {
        return (
          p.title.toLowerCase().includes(term) ||
          (p.organization || '').toLowerCase().includes(term) ||
          String(p.year || '').includes(term)
        );
      }
      return true;
    });
  }, [allPastPapers, pastSearch, pastOrgFilter, pastYearFilter]);

  const pagedPastPapers = useMemo(() => {
    const start = pastPage * 24;
    return filteredPastPapers.slice(start, start + 24);
  }, [filteredPastPapers, pastPage]);

  // Load Written Bank
  useEffect(() => {
    if (activeTab !== 'written') return;
    let cancelled = false;
    async function loadWritten() {
      setWrittenLoading(true);
      setWrittenFocusIdx(0);
      try {
        const res = await prepService.getWrittenPage({
          subject: writtenSubject,
          hasAnswerOnly: writtenHasAnswerOnly,
          search: writtenSearch,
          page: writtenPage,
          pageSize: 15,
        });
        if (cancelled) return;
        setWrittenItems(res.items);
        setWrittenTotal(res.total);
        if (user && res.items.length > 0) {
          const prog = await prepService.getWrittenProgress(
            user.id,
            res.items.map((w) => w.id)
          );
          if (!cancelled) {
            setWrittenProgress(prog);
            const drafts: Record<string, string> = {};
            for (const [k, v] of Object.entries(prog)) drafts[k] = v.user_notes || '';
            setWrittenNoteDrafts((prev) => ({ ...prev, ...drafts }));
          }
        }
      } finally {
        if (!cancelled) setWrittenLoading(false);
      }
    }
    loadWritten();
    return () => {
      cancelled = true;
    };
  }, [activeTab, writtenSubject, writtenHasAnswerOnly, writtenSearch, writtenPage, user?.id]);

  // Load Mistakes / Bookmarks
  const loadReviewList = async (filter = reviewFilter) => {
    if (!user) return;
    setReviewLoading(true);
    try {
      const res = await prepService.getFilteredReviewMcqs(user.id, filter);
      setReviewMcqs(res.items);
      setReviewAttempts(res.attempts);
    } finally {
      setReviewLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'mistakes') {
      loadReviewList(reviewFilter);
    }
  }, [activeTab, reviewFilter, user]);

  const changeTab = (tab: ExamTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleBankAnswer = async (mcq: PrepMcq, chosenKey: string) => {
    if (!user) return;
    const upper = chosenKey.toUpperCase();
    const truth = (mcq.correct_option || '').trim().toUpperCase();
    const isCorrect = truth ? upper === truth : null;
    const prev = mcqAttempts[mcq.id] || reviewAttempts[mcq.id];
    const saved = await prepService.recordMcqAttempt(user.id, mcq.id, upper, isCorrect, prev);
    if (saved) {
      setMcqAttempts((m) => ({ ...m, [mcq.id]: saved }));
      setReviewAttempts((m) => ({ ...m, [mcq.id]: saved }));
    }
  };

  const handleToggleBookmark = async (mcq: PrepMcq) => {
    if (!user) return;
    const prev = mcqAttempts[mcq.id] || reviewAttempts[mcq.id];
    const next = !prev?.is_bookmarked;
    const saved = await prepService.toggleMcqBookmark(user.id, mcq.id, next, prev);
    if (saved) {
      setMcqAttempts((m) => ({ ...m, [mcq.id]: saved }));
      setReviewAttempts((m) => ({ ...m, [mcq.id]: saved }));
      addToast(next ? 'Added to bookmarks' : 'Removed bookmark', 'info');
    }
  };

  // Focus Mode Keyboard Shortcuts (ARBS Pattern: 1-4/A-D answer, E reveal, ArrowLeft/Right move)
  useEffect(() => {
    if (runnerOpen) return;
    const isMcqFocus = activeTab === 'bank' && bankViewMode === 'focus' && mcqs.length > 0;
    const isWrittenFocus = activeTab === 'written' && writtenViewMode === 'focus' && writtenItems.length > 0;
    if (!isMcqFocus && !isWrittenFocus) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isMcqFocus) setBankFocusIdx((i) => Math.min(mcqs.length - 1, i + 1));
        if (isWrittenFocus) setWrittenFocusIdx((i) => Math.min(writtenItems.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (isMcqFocus) setBankFocusIdx((i) => Math.max(0, i - 1));
        if (isWrittenFocus) setWrittenFocusIdx((i) => Math.max(0, i - 1));
      } else if (isMcqFocus) {
        const keyMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
        const idx = keyMap[e.key.toLowerCase()];
        if (idx !== undefined) {
          const curMcq = mcqs[Math.min(bankFocusIdx, mcqs.length - 1)];
          const optEntries = Object.keys(curMcq?.options || {});
          if (optEntries[idx]) {
            e.preventDefault();
            handleBankAnswer(curMcq, optEntries[idx]);
          }
        }
      } else if (isWrittenFocus && e.key.toLowerCase() === 'e') {
        const curWritten = writtenItems[Math.min(writtenFocusIdx, writtenItems.length - 1)];
        if (curWritten) {
          e.preventDefault();
          setWrittenExpanded((prev) => ({ ...prev, [curWritten.id]: !prev[curWritten.id] }));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runnerOpen, activeTab, bankViewMode, bankFocusIdx, mcqs, writtenViewMode, writtenFocusIdx, writtenItems]);

  const launchCustomQuiz = async (opts?: {
    subject?: string;
    chapter?: string;
    origin?: string;
    count?: number;
    duration?: number;
    neg?: number;
    title?: string;
  }) => {
    setLaunchingQuiz(true);
    try {
      const s = opts?.subject ?? genSubject;
      const c = opts?.chapter ?? 'All';
      const orig = opts?.origin ?? genOrigin;
      const limit = opts?.count ?? genCount;
      const qs = await prepService.generateCustomQuiz({
        subject: s,
        chapter: c,
        origin: orig,
        onlyVerified: true,
        limit,
      });
      if (qs.length === 0) {
        addToast('No verified MCQs found for that filter. Try Broadening filters.', 'info');
        return;
      }
      setRunnerTitle(opts?.title || `Mock Test · ${s === 'All' ? 'Mixed Subjects' : s} (${qs.length} Qs)`);
      setRunnerKind('custom_quiz');
      setRunnerKey(`custom:${s}:${limit}:${Date.now()}`);
      setRunnerDuration(opts?.duration ?? genDuration);
      setRunnerNegMark(opts?.neg ?? genNegMark);
      setRunnerQuestions(qs.map(mapMcqToQuizQuestion));
      setRunnerWritten([]);
      setRunnerOpen(true);
    } finally {
      setLaunchingQuiz(false);
    }
  };

  const launchPaper = async (summary: PrepExamPaperSummary) => {
    setLaunchingQuiz(true);
    try {
      const full = await prepService.getExamPaper(summary.paper_key);
      if (!full) {
        addToast('Failed to load exam paper', 'error');
        return;
      }
      setRunnerTitle(full.title);
      setRunnerKind(full.source_kind);
      setRunnerKey(full.paper_key);
      setRunnerDuration(full.duration_minutes || 60);
      setRunnerNegMark(Number(full.negative_mark ?? 0.25));
      setRunnerQuestions(
        (full.mcqs || []).map((m, idx) => ({
          id: m.id || `${full.paper_key}-${idx}`,
          question: m.q,
          options: m.opts || {},
          correctOption: m.ans ?? null,
          explanation: m.explanation || '',
          subject: m.subject,
        }))
      );
      setRunnerWritten(full.written || []);
      setRunnerOpen(true);
    } finally {
      setLaunchingQuiz(false);
    }
  };

  const launchMistakeDrill = () => {
    const gradable = reviewMcqs.filter((m) => m.has_verified_answer && m.correct_option);
    if (gradable.length === 0) {
      addToast('No verified questions available in this queue yet.', 'info');
      return;
    }
    setRunnerTitle(reviewFilter === 'mistakes' ? 'Mistake Recovery Drill' : 'Bookmarked MCQs Quiz');
    setRunnerKind('custom_quiz');
    setRunnerKey(`review:${reviewFilter}:${Date.now()}`);
    setRunnerDuration(Math.max(10, Math.min(60, gradable.length)));
    setRunnerNegMark(0);
    setRunnerQuestions(gradable.slice(0, 50).map(mapMcqToQuizQuestion));
    setRunnerWritten([]);
    setRunnerOpen(true);
  };

  const handleSaveWrittenNote = async (wq: PrepWrittenQuestion, markDone?: boolean, toggleBm?: boolean) => {
    if (!user) return;
    const prev = writtenProgress[wq.id];
    const nextDone = markDone !== undefined ? markDone : Boolean(prev?.is_done);
    const nextBm = toggleBm !== undefined ? toggleBm : Boolean(prev?.is_bookmarked);
    const notes = writtenNoteDrafts[wq.id] ?? prev?.user_notes ?? '';
    await prepService.saveWrittenProgress(user.id, wq.id, {
      is_done: nextDone,
      is_bookmarked: nextBm,
      user_notes: notes,
    });
    setWrittenProgress((p) => ({
      ...p,
      [wq.id]: {
        user_id: user.id,
        question_id: wq.id,
        is_done: nextDone,
        is_bookmarked: nextBm,
        user_notes: notes,
      },
    }));
    addToast('Saved written progress', 'success');
  };

  const renderMcqCard = (mcq: PrepMcq, attemptMap: Record<string, PrepMcqAttempt>) => {
    const attempt = attemptMap[mcq.id];
    const selected = attempt?.selected_option?.toUpperCase() || '';
    const truth = (mcq.correct_option || '').trim().toUpperCase();
    const isBookmarked = Boolean(attempt?.is_bookmarked);
    const opts = Object.entries(mcq.options || {});

    return (
      <div key={mcq.id} className="card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="badge badge-primary">{mcq.subject}</span>
            {mcq.chapter && (
              <span className="rounded-md bg-[var(--surface-hover)] px-2 py-0.5 text-[var(--text-muted)]">
                {mcq.chapter}
              </span>
            )}
            <span className="rounded-md border border-[var(--border)] px-2 py-0.5 text-[11px] uppercase text-[var(--text-muted)]">
              {mcq.origin}
            </span>
            {mcq.has_verified_answer && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[11px] font-semibold">
                <CheckCircle2 size={12} /> Verified Key
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleToggleBookmark(mcq)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              isBookmarked
                ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Bookmark size={13} fill={isBookmarked ? 'currentColor' : 'none'} />
            {isBookmarked ? 'Saved' : 'Save'}
          </button>
        </div>

        <div className="text-sm sm:text-base font-medium text-[var(--text)] leading-relaxed break-words">
          {mcq.question}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {opts.map(([k, val], optIdx) => {
            const keyUpper = k.toUpperCase();
            const isPicked = selected === keyUpper;
            const isRight = truth !== '' && keyUpper === truth;

            let cls =
              'border-[var(--border)] bg-[var(--surface-hover)]/35 hover:border-[var(--primary)]';
            if (selected) {
              if (isRight) {
                cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
              } else if (isPicked && truth !== '') {
                cls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
              } else if (isPicked) {
                cls = 'border-[var(--primary)] bg-[var(--primary)]/14';
              }
            }

            return (
              <button
                key={k}
                type="button"
                onClick={() => handleBankAnswer(mcq, keyUpper)}
                className={`text-left rounded-xl border px-3.5 py-2.5 text-sm flex items-start gap-2.5 transition-colors ${cls}`}
              >
                <span className="font-bold shrink-0">
                  {keyUpper}.
                  <span className="sr-only"> ({optIdx + 1})</span>
                </span>
                <span className="min-w-0 break-words">{val}</span>
              </button>
            );
          })}
        </div>

        {selected && (truth || mcq.explanation) && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/45 p-3 text-xs sm:text-sm space-y-1.5">
            {truth && (
              <div className="font-semibold flex items-center gap-1.5">
                {selected === truth ? (
                  <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 size={15} /> Correct! Option {truth}
                  </span>
                ) : (
                  <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                    <XCircle size={15} /> Correct Answer: Option {truth}
                  </span>
                )}
              </div>
            )}
            {mcq.explanation && <RichLessonContent markdown={mcq.explanation} />}
          </div>
        )}
      </div>
    );
  };

  const renderWrittenCard = (wq: PrepWrittenQuestion) => {
    const prog = writtenProgress[wq.id];
    const isExpanded = Boolean(writtenExpanded[wq.id]);
    const hasDetails = Boolean(wq.body?.trim() || wq.model_answer?.trim());

    return (
      <div key={wq.id} className="card p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="badge badge-primary">{wq.subject}</span>
            {wq.chapter && (
              <span className="rounded-md bg-[var(--surface-hover)] px-2 py-0.5 text-[var(--text-muted)]">
                {wq.chapter}
              </span>
            )}
            {wq.topic && <span className="text-[var(--text-muted)]">· {wq.topic}</span>}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSaveWrittenNote(wq, !prog?.is_done)}
              className={`btn btn-sm inline-flex items-center gap-1 ${
                prog?.is_done ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              <CheckCircle2 size={14} /> {prog?.is_done ? 'Solved' : 'Mark Done'}
            </button>
            <button
              type="button"
              onClick={() => handleSaveWrittenNote(wq, undefined, !prog?.is_bookmarked)}
              className={`p-1.5 rounded-lg border ${
                prog?.is_bookmarked
                  ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'border-[var(--border)] text-[var(--text-muted)]'
              }`}
              title="Bookmark written question"
            >
              <Bookmark size={14} fill={prog?.is_bookmarked ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        <div className="text-sm sm:text-base font-medium text-[var(--text)]">
          <RichLessonContent markdown={wq.question} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasDetails && (
            <button
              type="button"
              onClick={() => setWrittenExpanded((prev) => ({ ...prev, [wq.id]: !prev[wq.id] }))}
              className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
            >
              <Eye size={14} /> {isExpanded ? 'Hide Model Answer' : 'Show Model Answer'}
            </button>
          )}
        </div>

        {isExpanded && hasDetails && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4 space-y-2 text-sm">
            {wq.body && <RichLessonContent markdown={wq.body} />}
            {wq.model_answer && wq.model_answer !== wq.body && (
              <RichLessonContent markdown={wq.model_answer} />
            )}
          </div>
        )}

        <div className="pt-2 border-t border-[var(--border)] flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={writtenNoteDrafts[wq.id] ?? prog?.user_notes ?? ''}
            onChange={(e) => setWrittenNoteDrafts((d) => ({ ...d, [wq.id]: e.target.value }))}
            placeholder="Add personal solution key points or formula reminder..."
            className="input text-xs flex-1"
          />
          <button
            type="button"
            onClick={() => handleSaveWrittenNote(wq)}
            className="btn btn-secondary btn-sm inline-flex items-center gap-1 shrink-0"
          >
            <Save size={13} /> Save Note
          </button>
        </div>
      </div>
    );
  };

  const bankTotalPages = Math.max(1, Math.ceil(mcqTotal / 20));
  const pastTotalPages = Math.max(1, Math.ceil(filteredPastPapers.length / 24));
  const writtenTotalPages = Math.max(1, Math.ceil(writtenTotal / 15));

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="card p-5 sm:p-7 bg-gradient-to-br from-[var(--primary)]/10 via-[var(--surface)] to-indigo-500/8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)]/12 px-3 py-1 text-xs font-semibold text-[var(--primary)]">
              <GraduationCap size={14} /> Practice & Exam Workspace
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text)] tracking-tight">
              Practice, Bank & Mock Exams
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              20,398 MCQs & 7,283 written Qs with Focus mode, 358 past papers by organization & year, 39 live mocks, speed drills & mistake recovery.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              disabled={launchingQuiz}
              onClick={() => changeTab('speed')}
              className="btn btn-secondary inline-flex items-center gap-2"
            >
              <Zap size={16} /> Speed Drill
            </button>
            <button
              type="button"
              disabled={launchingQuiz}
              onClick={() => launchCustomQuiz({ subject: 'All', count: 15, duration: 15, neg: 0.25, title: 'Quick 15-MCQ Sprint' })}
              className="btn btn-primary inline-flex items-center gap-2"
            >
              <Play size={16} /> Quick 15-Q Sprint
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-5 pt-4 border-t border-[var(--border)] flex flex-wrap gap-2">
          {(
            [
              { id: 'bank', label: 'MCQ Practice', icon: <Target size={15} /> },
              { id: 'written', label: 'Written', icon: <BookOpen size={15} /> },
              { id: 'past', label: allPastPapers.length > 0 ? `Question Bank (${allPastPapers.length})` : pastLoading ? 'Question Bank' : 'Question Bank (0)', icon: <FileText size={15} /> },
              { id: 'models', label: 'Mock Test', icon: <Timer size={15} /> },
              { id: 'live', label: `Live Exams (${liveMocks.length})`, icon: <Radio size={15} /> },
              { id: 'speed', label: 'Speed Drill', icon: <Zap size={15} /> },
              { id: 'mistakes', label: 'My Mistakes', icon: <AlertTriangle size={15} /> },
            ] as Array<{ id: ExamTab; label: string; icon: React.ReactNode }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => changeTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === t.id
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Free users: explain the preview limit for the active tab and offer an upgrade. */}
      <UpgradeBanner feature={EXAM_TAB_FEATURE[activeTab]} />

      {/* TAB 1: MCQ PRACTICE (Browse vs Focus + Collapsible Insights Panel) */}
      {activeTab === 'bank' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className={`${showSidePanel ? 'lg:col-span-8 xl:col-span-9' : 'lg:col-span-12'} space-y-4`}>
            <div className="card p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                  />
                  <input
                    type="search"
                    value={bankSearch}
                    onChange={(e) => {
                      setBankSearch(e.target.value);
                      setBankPage(0);
                    }}
                    placeholder="Search question text..."
                    className="input pl-9 w-full"
                  />
                </div>

                <select
                  value={bankSubject}
                  onChange={(e) => {
                    setBankSubject(e.target.value);
                    setBankChapter('All');
                    setBankPage(0);
                  }}
                  className="input w-full"
                >
                  <option value="All">All Subjects</option>
                  {mcqSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  value={bankChapter}
                  onChange={(e) => {
                    setBankChapter(e.target.value);
                    setBankPage(0);
                  }}
                  className="input w-full"
                >
                  <option value="All">All Chapters</option>
                  {chaptersForSelectedSubject.map((c) => (
                    <option key={c.id} value={c.chapter_name}>
                      {c.chapter_name} ({c.mcq_count})
                    </option>
                  ))}
                </select>

                <select
                  value={bankOrigin}
                  onChange={(e) => {
                    setBankOrigin(e.target.value as 'all' | 'exam' | 'exercise');
                    setBankPage(0);
                  }}
                  className="input w-full"
                >
                  <option value="all">Origin: All Sources</option>
                  <option value="exam">Past Exam Questions</option>
                  <option value="exercise">Practice Exercises</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3 flex-wrap">
                  <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bankOnlyVerified}
                      onChange={(e) => {
                        setBankOnlyVerified(e.target.checked);
                        setBankPage(0);
                      }}
                      className="rounded border-[var(--border)]"
                    />
                    Verified keys only
                  </label>
                  <span className="text-xs text-[var(--text-muted)]">
                    {mcqTotal.toLocaleString()} MCQs
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setBankViewMode('browse')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        bankViewMode === 'browse' ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <List size={13} /> Browse
                    </button>
                    <button
                      type="button"
                      onClick={() => setBankViewMode('focus')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        bankViewMode === 'focus' ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <LayoutGrid size={13} /> Focus
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowSidePanel((v) => !v)}
                    className="hidden lg:inline-flex btn btn-secondary btn-sm items-center gap-1.5"
                    title={showSidePanel ? 'Hide side panel' : 'Show side panel'}
                  >
                    {showSidePanel ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
                  </button>
                </div>
              </div>
            </div>

            {bankLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="card p-6 h-36 animate-pulse bg-[var(--surface-hover)]/40" />
                ))}
              </div>
            ) : mcqs.length === 0 ? (
              <div className="card p-10 text-center text-sm text-[var(--text-muted)]">
                No MCQs match those filters.
              </div>
            ) : bankViewMode === 'focus' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] px-1">
                  <span>
                    Question {Math.min(bankFocusIdx + 1, mcqs.length)} of {mcqs.length} (Page {bankPage + 1})
                  </span>
                  <span>Keys: 1-4 / A-D answer · ← / → move</span>
                </div>
                {renderMcqCard(mcqs[Math.min(bankFocusIdx, mcqs.length - 1)], mcqAttempts)}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={bankFocusIdx === 0}
                    onClick={() => setBankFocusIdx((i) => Math.max(0, i - 1))}
                    className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <ChevronLeft size={15} /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={bankFocusIdx >= mcqs.length - 1}
                    onClick={() => setBankFocusIdx((i) => Math.min(mcqs.length - 1, i + 1))}
                    className="btn btn-primary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    Next <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">{mcqs.map((m) => renderMcqCard(m, mcqAttempts))}</div>
            )}

            {bankTotalPages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={bankPage === 0}
                  onClick={() => setBankPage((p) => Math.max(0, p - 1))}
                  className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft size={15} /> Previous
                </button>
                <span className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Page {bankPage + 1} of {bankTotalPages}
                </span>
                <button
                  type="button"
                  disabled={bankPage >= bankTotalPages - 1}
                  onClick={() => setBankPage((p) => p + 1)}
                  className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                >
                  Next <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>

          {showSidePanel && (
            <aside className="lg:col-span-4 xl:col-span-3 space-y-4">
              <div className="card p-5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                  Test Yourself
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Launch a 20-question timed quiz using your active subject & chapter filters.
                </p>
                <button
                  type="button"
                  disabled={launchingQuiz}
                  onClick={() =>
                    launchCustomQuiz({
                      subject: bankSubject,
                      chapter: bankChapter,
                      origin: bankOrigin,
                      count: 20,
                      duration: 20,
                      neg: 0.25,
                      title: `${bankSubject === 'All' ? 'Mixed' : bankSubject} 20-MCQ Quiz`,
                    })
                  }
                  className="btn btn-primary btn-sm w-full inline-flex items-center justify-center gap-1.5"
                >
                  <Play size={14} /> Start 20-Q Timed Quiz
                </button>
              </div>

              <div className="card p-5 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <Keyboard size={14} /> Keyboard Shortcuts
                </div>
                <div className="text-xs space-y-1.5 text-[var(--text-muted)]">
                  <div className="flex justify-between"><span>Answer option</span><kbd className="font-mono font-semibold text-[var(--text)]">1–4 / A–D</kbd></div>
                  <div className="flex justify-between"><span>Previous question</span><kbd className="font-mono font-semibold text-[var(--text)]">←</kbd></div>
                  <div className="flex justify-between"><span>Next question</span><kbd className="font-mono font-semibold text-[var(--text)]">→</kbd></div>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] pt-1">
                  Active when <span className="font-semibold text-[var(--text)]">Focus</span> mode is enabled.
                </p>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* TAB 2: WRITTEN PRACTICE (Browse vs Focus + Insights) */}
      {activeTab === 'written' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className={`${showSidePanel ? 'lg:col-span-8 xl:col-span-9' : 'lg:col-span-12'} space-y-4`}>
            <div className="card p-4 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                  />
                  <input
                    type="search"
                    value={writtenSearch}
                    onChange={(e) => {
                      setWrittenSearch(e.target.value);
                      setWrittenPage(0);
                    }}
                    placeholder="Search written question, topic, or chapter..."
                    className="input pl-9 w-full"
                  />
                </div>
                <select
                  value={writtenSubject}
                  onChange={(e) => {
                    setWrittenSubject(e.target.value);
                    setWrittenPage(0);
                  }}
                  className="input md:w-56"
                >
                  <option value="All">All Subjects</option>
                  {mcqSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 flex-wrap">
                  <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={writtenHasAnswerOnly}
                      onChange={(e) => {
                        setWrittenHasAnswerOnly(e.target.checked);
                        setWrittenPage(0);
                      }}
                      className="rounded border-[var(--border)]"
                    />
                    Model guide available
                  </label>
                  <span className="text-xs text-[var(--text-muted)]">
                    {writtenTotal.toLocaleString()} Written Qs
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setWrittenViewMode('browse')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        writtenViewMode === 'browse' ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <List size={13} /> Browse
                    </button>
                    <button
                      type="button"
                      onClick={() => setWrittenViewMode('focus')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        writtenViewMode === 'focus' ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <LayoutGrid size={13} /> Focus
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSidePanel((v) => !v)}
                    className="hidden lg:inline-flex btn btn-secondary btn-sm"
                  >
                    {showSidePanel ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
                  </button>
                </div>
              </div>
            </div>

            {writtenLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="card p-5 h-32 animate-pulse bg-[var(--surface-hover)]/40" />
                ))}
              </div>
            ) : writtenItems.length === 0 ? (
              <div className="card p-10 text-center text-sm text-[var(--text-muted)]">
                No written questions match those filters.
              </div>
            ) : writtenViewMode === 'focus' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] px-1">
                  <span>
                    Question {Math.min(writtenFocusIdx + 1, writtenItems.length)} of {writtenItems.length}
                  </span>
                  <span>Keys: E model answer · ← / → move</span>
                </div>
                {renderWrittenCard(writtenItems[Math.min(writtenFocusIdx, writtenItems.length - 1)])}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={writtenFocusIdx === 0}
                    onClick={() => setWrittenFocusIdx((i) => Math.max(0, i - 1))}
                    className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <ChevronLeft size={15} /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={writtenFocusIdx >= writtenItems.length - 1}
                    onClick={() => setWrittenFocusIdx((i) => Math.min(writtenItems.length - 1, i + 1))}
                    className="btn btn-primary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    Next <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">{writtenItems.map(renderWrittenCard)}</div>
            )}

            {writtenTotalPages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={writtenPage === 0}
                  onClick={() => setWrittenPage((p) => Math.max(0, p - 1))}
                  className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft size={15} /> Previous
                </button>
                <span className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Page {writtenPage + 1} of {writtenTotalPages}
                </span>
                <button
                  type="button"
                  disabled={writtenPage >= writtenTotalPages - 1}
                  onClick={() => setWrittenPage((p) => p + 1)}
                  className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                >
                  Next <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>

          {showSidePanel && (
            <aside className="lg:col-span-4 xl:col-span-3 space-y-4">
              <div className="card p-5 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                  Written Insights
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Mark questions <span className="font-semibold text-[var(--text)]">Solved</span> as you revise and save key formula notes directly on each card.
                </p>
                <div className="pt-2 border-t border-[var(--border)] text-xs space-y-1 text-[var(--text-muted)]">
                  <div className="flex justify-between"><span>Expand answer</span><kbd className="font-mono font-semibold text-[var(--text)]">E</kbd></div>
                  <div className="flex justify-between"><span>Navigate Qs</span><kbd className="font-mono font-semibold text-[var(--text)]">← / →</kbd></div>
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* TAB 3: QUESTION BANK (All / By Organization / By Year) */}
      {activeTab === 'past' && (
        <div className="space-y-4">
          <div className="card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: `All Papers (${allPastPapers.length})` },
                    { id: 'org', label: `By Organization (${pastOrgBuckets.length})` },
                    { id: 'year', label: `By Year (${pastYearBuckets.length})` },
                  ] as Array<{ id: PastSubView; label: string }>
                ).map((sv) => (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => {
                      setPastSubView(sv.id);
                      setPastOrgFilter('');
                      setPastYearFilter(null);
                      setPastPage(0);
                    }}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                      pastSubView === sv.id
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {sv.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-80">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                />
                <input
                  type="search"
                  value={pastSearch}
                  onChange={(e) => {
                    setPastSearch(e.target.value);
                    setPastPage(0);
                  }}
                  placeholder="Search paper title, organization, or year..."
                  className="input pl-9 w-full"
                />
              </div>
            </div>

            {pastSubView === 'year' && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPastYearFilter(null);
                    setPastPage(0);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                    pastYearFilter === null
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  All Years
                </button>
                {pastYearBuckets.map(([yr, cnt]) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => {
                      setPastYearFilter(yr);
                      setPastPage(0);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                      pastYearFilter === yr
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                  >
                    {yr} ({cnt})
                  </button>
                ))}
              </div>
            )}

            {pastOrgFilter && (
              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => setPastOrgFilter('')}
                  className="text-[var(--primary)] font-semibold hover:underline"
                >
                  ← Back to all organizations
                </button>
                <span className="font-semibold text-[var(--text)]">
                  {pastOrgFilter} · {filteredPastPapers.length} papers
                </span>
              </div>
            )}
          </div>

          {pastLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="card p-5 h-36 animate-pulse bg-[var(--surface-hover)]/40" />
              ))}
            </div>
          ) : pastError && allPastPapers.length === 0 ? (
            <div className="card p-10 text-center space-y-3">
              <div className="text-base font-semibold text-[var(--text-main)]">
                Could not load Question Bank papers
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">{pastError}</p>
              <button type="button" onClick={reloadPastPapers} className="btn btn-primary btn-sm">
                Retry loading papers
              </button>
            </div>
          ) : pastSubView === 'org' && !pastOrgFilter ? (
            pastOrgBuckets.length === 0 ? (
              <div className="card p-10 text-center space-y-2.5">
                <div className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
                  No organizations match your search
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Clear the search filter to browse all recruitment organizations.
                </p>
                {pastSearch && (
                  <button type="button" onClick={() => setPastSearch('')} className="btn btn-secondary btn-sm">
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pastOrgBuckets.map((org) => (
                  <button
                    key={org.org}
                    type="button"
                    onClick={() => {
                      setPastOrgFilter(org.org);
                      setPastPage(0);
                    }}
                    className="text-left card p-5 space-y-2 hover:border-[var(--primary)] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-9 h-9 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center shrink-0">
                        <Building2 size={17} />
                      </span>
                      <span className="badge badge-primary">{org.papers} papers</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-[var(--text)] line-clamp-2">
                      {org.org}
                    </h3>
                    <div className="text-xs text-[var(--text-muted)]">
                      {org.minYear <= org.maxYear ? `${org.minYear}–${org.maxYear} · ` : ''}
                      {org.mcq} MCQs · {org.written} Written
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : pagedPastPapers.length === 0 ? (
            <div className="card p-10 text-center space-y-2.5">
              <div className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
                No past papers match these filters
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Try clearing the search query, organization, or year filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPastSearch('');
                  setPastOrgFilter('');
                  setPastYearFilter(null);
                  setPastPage(0);
                }}
                className="btn btn-secondary btn-sm"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {pagedPastPapers.map((p) => (
                  <div key={p.paper_key} className="card p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--primary)] truncate">
                          {p.organization || 'Recruitment Exam'}
                        </span>
                        {p.year && <span className="badge badge-secondary shrink-0">{p.year}</span>}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-[var(--text)] leading-snug line-clamp-2">
                        {p.title}
                      </h3>
                      <div className="flex flex-wrap gap-2 text-xs text-[var(--text-muted)]">
                        <span>{p.mcq_count} MCQs</span>
                        {p.written_count > 0 && <span>· {p.written_count} Written</span>}
                        <span>· {p.duration_minutes} min</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={launchingQuiz}
                      onClick={() => launchPaper(p)}
                      className="btn btn-secondary btn-sm w-full inline-flex items-center justify-center gap-1.5"
                    >
                      <Play size={14} /> Start Timed / Review Paper
                    </button>
                  </div>
                ))}
              </div>

              {pastTotalPages > 1 && (
                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    disabled={pastPage === 0}
                    onClick={() => setPastPage((p) => Math.max(0, p - 1))}
                    className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <ChevronLeft size={15} /> Previous
                  </button>
                  <span className="text-xs sm:text-sm text-[var(--text-muted)]">
                    Page {pastPage + 1} of {pastTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pastPage >= pastTotalPages - 1}
                    onClick={() => setPastPage((p) => p + 1)}
                    className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    Next <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: MOCK TEST BUILDER & HISTORY */}
      {activeTab === 'models' && (
        <div className="space-y-6">
          <div className="card p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
              <Sparkles size={18} className="text-[var(--primary)]" /> Custom MCQ Mock Test Builder
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="text-xs font-medium text-[var(--text-muted)] block mb-1">Subject</label>
                <select value={genSubject} onChange={(e) => setGenSubject(e.target.value)} className="input w-full">
                  <option value="All">All Subjects (Mixed)</option>
                  {mcqSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--text-muted)] block mb-1">Questions</label>
                <select
                  value={genCount}
                  onChange={(e) => setGenCount(Number(e.target.value))}
                  className="input w-full"
                >
                  {[10, 20, 30, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n} MCQs
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--text-muted)] block mb-1">Duration</label>
                <select
                  value={genDuration}
                  onChange={(e) => setGenDuration(Number(e.target.value))}
                  className="input w-full"
                >
                  {[10, 15, 20, 30, 45, 60].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--text-muted)] block mb-1">Negative Marking</label>
                <select
                  value={genNegMark}
                  onChange={(e) => setGenNegMark(Number(e.target.value))}
                  className="input w-full"
                >
                  <option value={0}>No negative mark</option>
                  <option value={0.25}>-0.25 per wrong (BB Std)</option>
                  <option value={0.5}>-0.50 per wrong (BCS)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--text-muted)] block mb-1">Source</label>
                <select
                  value={genOrigin}
                  onChange={(e) => setGenOrigin(e.target.value as 'all' | 'exam' | 'exercise')}
                  className="input w-full"
                >
                  <option value="all">Mixed (Exam + Exercise)</option>
                  <option value="exam">Past Exams Only</option>
                  <option value="exercise">Exercises Only</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              disabled={launchingQuiz}
              onClick={() => launchCustomQuiz()}
              className="btn btn-primary inline-flex items-center gap-2"
            >
              <Play size={16} /> Start Timed Mock Test
            </button>
          </div>

          {legacyExams.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--text)]">Course & Instructor Exams</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {legacyExams.map((ex) => (
                  <div key={ex.id} className="card p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[var(--text)] truncate">{ex.title}</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {ex.duration_minutes} minutes · Instructor Exam
                      </div>
                    </div>
                    <Link to={`/exams/${ex.id}`} className="btn btn-primary btn-sm shrink-0">
                      Take Exam
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {myAttempts.length > 0 && (
            <div className="card p-5 space-y-3">
              <h2 className="text-base font-bold text-[var(--text)] flex items-center gap-2">
                <Award size={17} className="text-[var(--primary)]" /> Recent Score History
              </h2>
              <div className="divide-y divide-[var(--border)]">
                {myAttempts.slice(0, 10).map((att) => (
                  <div key={att.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text)] truncate">{att.title}</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {att.correct_count} correct · {att.wrong_count} wrong ·{' '}
                        {new Date(att.completed_at).toLocaleDateString()}
                      </div>
                    </div>
                    <span className="badge badge-primary shrink-0">
                      {att.score} / {att.max_marks}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: LIVE EXAMS (39 ARBS Live Mocks) */}
      {activeTab === 'live' && (
        <div className="space-y-4">
          <div className="card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--text)]">
                ARBS Live Model Exams ({liveMocks.length})
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                One paper, full negative marking, timed clock, and answer explanations.
              </p>
            </div>
            <span className="badge badge-primary shrink-0">{liveMocks.length} Papers</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {liveMocks.map((paper) => (
              <div key={paper.paper_key} className="card p-4 sm:p-5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 px-2.5 py-0.5 font-semibold">
                      ● Live Mock
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {paper.duration_minutes}m · -{paper.negative_mark}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[var(--text)] leading-snug">{paper.title}</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {paper.mcq_count} MCQs · {paper.written_count} Written · Max {paper.max_marks}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={launchingQuiz}
                  onClick={() => launchPaper(paper)}
                  className="btn btn-primary btn-sm w-full inline-flex items-center justify-center gap-1.5"
                >
                  <Play size={14} /> Start Live Exam
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: MATHS SPEED DRILL */}
      {activeTab === 'speed' && (
        <div className="max-w-2xl mx-auto">
          <div className="card p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center shrink-0">
                <Zap size={22} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[var(--text)]">Maths & Rapid Speed Drill</h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Train against a 60-second-per-question pace with instant grading.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
                  Drill Preset
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {([20, 10] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setSpeedCount(cnt)}
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        speedCount === cnt
                          ? 'border-[var(--primary)] bg-[var(--primary)]/12'
                          : 'border-[var(--border)] bg-[var(--surface-hover)]/35'
                      }`}
                    >
                      <div className="text-sm font-bold text-[var(--text)]">{cnt} Questions</div>
                      <div className="text-xs text-[var(--text-muted)]">{cnt} minutes · 60s/Q</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
                  Subject Focus
                </label>
                <select
                  value={speedSubject}
                  onChange={(e) => setSpeedSubject(e.target.value)}
                  className="input w-full"
                >
                  <option value="All">All Subjects (Mixed Sprint)</option>
                  {mcqSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <label className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text)] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={speedNegMark}
                  onChange={(e) => setSpeedNegMark(e.target.checked)}
                  className="rounded border-[var(--border)]"
                />
                Take 0.25 off a wrong answer
              </label>
            </div>

            <button
              type="button"
              disabled={launchingQuiz}
              onClick={() =>
                launchCustomQuiz({
                  subject: speedSubject,
                  origin: 'all',
                  count: speedCount,
                  duration: speedCount,
                  neg: speedNegMark ? 0.25 : 0,
                  title: `Speed Drill · ${speedSubject} (${speedCount} Qs / ${speedCount} min)`,
                })
              }
              className="btn btn-primary w-full inline-flex items-center justify-center gap-2"
            >
              <Play size={16} /> Start the Drill
            </button>
          </div>
        </div>
      )}

      {/* TAB 7: MY MISTAKES & BOOKMARKS */}
      {activeTab === 'mistakes' && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReviewFilter('mistakes')}
                className={`btn btn-sm inline-flex items-center gap-1.5 ${
                  reviewFilter === 'mistakes' ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                <AlertTriangle size={14} /> Mistake Queue
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter('bookmarked')}
                className={`btn btn-sm inline-flex items-center gap-1.5 ${
                  reviewFilter === 'bookmarked' ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                <Bookmark size={14} /> Bookmarked MCQs
              </button>
            </div>

            {reviewMcqs.length > 0 && (
              <button
                type="button"
                onClick={launchMistakeDrill}
                className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
              >
                <RotateCcw size={14} /> Drill Queue as Quiz
              </button>
            )}
          </div>

          {reviewLoading ? (
            <div className="card p-8 text-center text-sm text-[var(--text-muted)]">
              Loading your review queue...
            </div>
          ) : reviewMcqs.length === 0 ? (
            <div className="card p-10 text-center space-y-2">
              <CheckCircle2 size={30} className="mx-auto text-emerald-500" />
              <div className="text-base font-semibold text-[var(--text)]">
                {reviewFilter === 'mistakes' ? 'No unresolved mistakes!' : 'No bookmarked MCQs yet.'}
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Practice in the MCQ Bank or take mock tests; wrong or saved questions appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">{reviewMcqs.map((m) => renderMcqCard(m, reviewAttempts))}</div>
          )}
        </div>
      )}

      <QuizRunnerModal
        isOpen={runnerOpen}
        onClose={() => setRunnerOpen(false)}
        title={runnerTitle}
        sourceKind={runnerKind}
        paperKey={runnerKey}
        durationMinutes={runnerDuration}
        negativeMark={runnerNegMark}
        questions={runnerQuestions}
        writtenQuestions={runnerWritten}
        onCompleted={async () => {
          if (user) {
            const latest = await prepService.getMyExamAttempts(user.id);
            setMyAttempts(latest);
          }
        }}
      />
    </div>
  );
}
