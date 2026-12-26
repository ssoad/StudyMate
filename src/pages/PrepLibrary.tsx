import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  Eye,
  FileQuestion,
  Flame,
  Layers,
  List,
  ListChecks,
  Maximize2,
  Minimize2,
  PenLine,
  Play,
  Search,
  X,
  Zap,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { useSidebarStore } from '../store/sidebarStore';
import { usePrepCatalogStore } from '../store/prepCatalogStore';
import { prepService } from '../lib/prepService';
import { Button, buttonClass } from '../components/Button';
import {
  extractLessonHeadings,
  renderInline,
  RichLessonContent,
  type LessonHeading,
} from '../components/RichLessonContent';
import type {
  PrepCourseKey,
  PrepCourseMeta,
  PrepLesson,
  PrepLessonMeta,
  PrepLinkedQuestion,
  PrepSubject,
  PrepSyllabusChapter,
} from '../types/prep';
import { UpgradeBanner } from '../components/PremiumGate';

type LibraryTab = PrepCourseKey | 'syllabus';
type ReaderMode = 'in-depth' | 'core' | 'revision' | 'questions';
type ProseScale = 'sm' | 'md' | 'lg';
type SyllabusView = 'grouped' | 'priority';
type SubjectStatusFilter = 'all' | 'in_progress' | 'unread' | 'completed';

const PROSE_SCALE_STYLES: Record<
  ProseScale,
  { label: string; badge: string; vars: React.CSSProperties }
> = {
  sm: {
    label: 'Compact',
    badge: 'A-',
    vars: { '--prose-text': '0.90625rem', '--prose-leading': '1.65' } as React.CSSProperties,
  },
  md: {
    label: 'Balanced',
    badge: 'A',
    vars: { '--prose-text': '1rem', '--prose-leading': '1.75' } as React.CSSProperties,
  },
  lg: {
    label: 'Large',
    badge: 'A+',
    vars: { '--prose-text': '1.125rem', '--prose-leading': '1.8' } as React.CSSProperties,
  },
};

function cleanInlineBangla(titleEn: string, titleBn: string) {
  return titleBn && titleBn.trim() && titleBn.trim() !== titleEn.trim() ? titleBn : '';
}

const SYLLABUS_TO_PREP_SUBJECT_ID: Record<string, string> = {
  'ai & trending tech': 'ai',
  algorithms: 'algo',
  bangla: 'bnl',
  'cloud & emerging tech': 'ict',
  'computer architecture': 'ca',
  'cyber security': 'sec',
  'data structures': 'ds',
  database: 'db',
  'digital logic': 'dl',
  'electrical & general engineering': 'eee',
  english: 'enl',
  'general ict': 'ict',
  'general knowledge': 'gk',
  mathematics: 'math',
  microprocessor: 'ca',
  networking: 'net',
  'operating systems': 'os',
  programming: 'prog',
  'software engineering': 'se',
  'web technology': 'web',
};

const PREP_SUBJECT_TO_BANK_NAME: Record<string, string> = {
  db: 'Database',
  net: 'Networking',
  prog: 'Programming',
  web: 'Web Technology',
  dl: 'Digital Logic',
  bnl: 'Bangla',
  enl: 'English',
  ict: 'General ICT',
  dm: 'Mathematics',
  cf: 'General ICT',
  ds: 'Data Structures',
  algo: 'Algorithms',
  ca: 'Computer Architecture',
  os: 'Operating Systems',
  se: 'Software Engineering',
  sec: 'Cyber Security',
  eee: 'Electrical & General Engineering',
  gk: 'General Knowledge',
  math: 'Mathematics',
  ai: 'AI & Trending Tech',
  'crash:db': 'Database',
  'crash:net': 'Networking',
  'crash:prog': 'Programming',
  'crash:se-web': 'Web Technology',
  'crash:dl': 'Digital Logic',
  'crash:dsa': 'Data Structures',
  'crash:os': 'Operating Systems',
  'crash:sec': 'Cyber Security',
  'crash:ict': 'General ICT',
  'crash:ee': 'Electrical & General Engineering',
  'crash:math': 'Mathematics',
  'crash:gk': 'General Knowledge',
  'crash:hw': 'Computer Architecture',
  'petro:net': 'Networking',
  'petro:prog': 'Programming',
  'petro:os': 'Operating Systems',
  'petro:algo': 'Algorithms',
  'petro:db': 'Database',
  'petro:dl': 'Digital Logic',
  'petro:ds': 'Data Structures',
  'petro:se': 'Software Engineering',
  'petro:sec': 'Cyber Security',
  'petro:cloud': 'Cloud & Emerging Tech',
  'petro:arch': 'Computer Architecture',
  'petro:web': 'Web Technology',
  'petro:nontech': 'General Knowledge',
  'petro:final': 'General ICT',
};

function resolvePrepSubjectIdForSyllabus(
  subjectName: string,
  chapterSubjectId: string,
  subjects: PrepSubject[]
): string | null {
  if (subjects.some((s) => s.id === chapterSubjectId)) return chapterSubjectId;
  const mapped = SYLLABUS_TO_PREP_SUBJECT_ID[subjectName.trim().toLowerCase()];
  if (mapped && subjects.some((s) => s.id === mapped)) return mapped;
  const byTitle = subjects.find(
    (s) => s.course_key === 'learn' && s.title_en.toLowerCase() === subjectName.trim().toLowerCase()
  );
  return byTitle?.id ?? null;
}

function resolveBankSubjectName(subject: Pick<PrepSubject, 'id' | 'title_en' | 'bank_name'>): string {
  const fromDb = subject.bank_name?.trim();
  if (fromDb) return fromDb;
  return PREP_SUBJECT_TO_BANK_NAME[subject.id] || subject.title_en;
}

function findMatchingLessonForChapter(
  chapter: PrepSyllabusChapter,
  lessonsMeta: PrepLessonMeta[],
  subjects: PrepSubject[]
): PrepLessonMeta | null {
  const prepSubjId = resolvePrepSubjectIdForSyllabus(chapter.subject_name, chapter.subject_id, subjects);
  if (!prepSubjId) return null;
  const bySubject = lessonsMeta.filter((l) => l.subject_id === prepSubjId);
  if (bySubject.length === 0) return null;

  const chapWords = chapter.chapter_name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (chapWords.length > 0) {
    let best: PrepLessonMeta | null = null;
    let bestScore = 0;
    for (const l of bySubject) {
      const hay = l.title_en.toLowerCase();
      let score = 0;
      for (const w of chapWords) {
        if (hay.includes(w)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = l;
      }
    }
    if (best && bestScore > 0) return best;
  }
  return bySubject[0] ?? null;
}

function LinkedQuestionsPanel({
  lesson,
  subjectTitle,
}: {
  lesson: PrepLesson;
  subjectTitle: string;
}) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [revealedWritten, setRevealedWritten] = useState<Record<string, boolean>>({});

  const questions: PrepLinkedQuestion[] = Array.isArray(lesson.linked_questions)
    ? lesson.linked_questions
    : [];
  const chapters = Object.entries(lesson.linked_chapters || {});

  const mcqItems = questions.filter((q) => q.kind !== 'written' && q.opts && Object.keys(q.opts).length > 0);
  const answeredMcqs = mcqItems.filter((q) => Boolean(selectedAnswers[q.id])).length;
  const correctMcqs = mcqItems.filter((q) => {
    const pick = selectedAnswers[q.id];
    const truth = (q.ans || '').trim().toUpperCase();
    return Boolean(pick && truth && pick === truth);
  }).length;

  return (
    <div className="space-y-6 min-w-0">
      {chapters.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-hover)]/45 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Linked Practice Chapters
            </h3>
            <Link
              to={`/exams?tab=bank&subject=${encodeURIComponent(subjectTitle)}`}
              className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1"
            >
              Open Full Subject Bank <ArrowRight size={13} />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {chapters.map(([key, ch]) => (
              <Link
                key={key}
                to={`/exams?tab=bank&chapter=${encodeURIComponent(ch?.name || key)}`}
                className="min-w-0 flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 hover:border-[var(--primary)] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text)] truncate">
                    {ch?.name || key}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {ch?.mcq ?? 0} MCQs · {ch?.written ?? 0} Written
                  </div>
                </div>
                <ChevronRight size={16} className="text-[var(--text-muted)] shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center space-y-3">
          <FileQuestion size={28} className="mx-auto text-[var(--text-muted)]" />
          <p className="text-sm text-[var(--text-muted)]">
            No inline questions attached to this lesson. Jump into the MCQ Practice Bank to drill questions for{' '}
            <span className="font-semibold text-[var(--text)]">{subjectTitle}</span>.
          </p>
          <Link
            to={`/exams?tab=bank&subject=${encodeURIComponent(subjectTitle)}`}
            className={buttonClass('primary', 'sm')}
          >
            <Zap size={15} /> Practice Subject MCQs
          </Link>
        </div>
      ) : (
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--background)] px-4 py-2.5 text-xs">
            <span className="font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {questions.length} Linked Practice Questions
            </span>
            {mcqItems.length > 0 && (
              <span className="font-semibold tabular-nums text-[var(--text-main)]">
                {answeredMcqs}/{mcqItems.length} MCQs solved
                {answeredMcqs > 0 && ` · ${Math.round((correctMcqs / answeredMcqs) * 100)}% accuracy`}
              </span>
            )}
          </div>

          {questions.map((item, idx) => {
            const opts = item.opts && typeof item.opts === 'object' ? Object.entries(item.opts) : [];
            const isMcq = item.kind !== 'written' && opts.length > 0;
            const chosen = selectedAnswers[item.id];
            const ansUpper = (item.ans || '').trim().toUpperCase();

            if (!isMcq) {
              const shown = !!revealedWritten[item.id];
              return (
                <div
                  key={item.id || idx}
                  className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="badge badge-primary">Written Q{idx + 1}</span>
                    {item.paper?.name && (
                      <span className="text-xs text-[var(--text-muted)]">
                        {item.paper.name}
                        {item.paper.year ? ` (${item.paper.year})` : ''}
                      </span>
                    )}
                  </div>
                  <RichLessonContent markdown={item.q} className="text-sm sm:text-[15px]" />
                  {(item.ans || item.explanation) && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedWritten((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                      >
                        <Eye size={14} /> {shown ? 'Hide Guidance' : 'Show Answer / Guidance'}
                      </button>
                      {shown && (
                        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm">
                          <RichLessonContent markdown={item.ans || item.explanation || ''} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div
                key={item.id || idx}
                className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                    MCQ {idx + 1}
                  </span>
                  {item.paper?.name && (
                    <span className="text-xs text-[var(--text-muted)]">
                      {item.paper.name}
                      {item.paper.year ? ` (${item.paper.year})` : ''}
                    </span>
                  )}
                </div>
                <RichLessonContent markdown={item.q} className="text-sm sm:text-[15px] font-medium text-[var(--text)]" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {opts.map(([k, val]) => {
                    const keyUpper = k.toUpperCase();
                    const isPicked = chosen === keyUpper;
                    const isCorrectOpt = ansUpper !== '' && keyUpper === ansUpper;
                    let cls =
                      'border-[var(--border)] bg-[var(--surface-hover)]/35 hover:border-[var(--primary)]';
                    if (chosen) {
                      if (isCorrectOpt) {
                        cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                      } else if (isPicked && ansUpper !== '') {
                        cls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                      } else if (isPicked) {
                        cls = 'border-[var(--primary)] bg-[var(--primary)]/15';
                      }
                    }
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setSelectedAnswers((prev) => ({ ...prev, [item.id]: keyUpper }))}
                        className={`w-full min-w-0 text-left rounded-xl border px-3.5 py-2.5 text-sm flex items-start gap-2.5 transition-colors ${cls}`}
                      >
                        <span className="font-bold shrink-0">{keyUpper}.</span>
                        <span className="min-w-0 break-words">{renderInline(val)}</span>
                      </button>
                    );
                  })}
                </div>
                {chosen && (item.explanation || ansUpper) && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/50 p-3 text-xs sm:text-sm space-y-1">
                    {ansUpper && (
                      <div className="font-semibold text-[var(--text)]">
                        Answer: <span className="text-emerald-600 dark:text-emerald-400">{ansUpper}</span>
                      </div>
                    )}
                    {item.explanation && <RichLessonContent markdown={item.explanation} />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PrepLibrary() {
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);
  const { isReadingFocus, toggleReadingFocus, setReadingFocus } = useSidebarStore();
  const { courses: catalogCourses, loadCatalog } = usePrepCatalogStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const lessonDrawerRef = useRef<HTMLDialogElement | null>(null);

  const initialCourse =
    location.pathname === '/syllabus'
      ? 'syllabus'
      : searchParams.get('course') || searchParams.get('tab') || 'learn';
  const [activeTab, setActiveTab] = useState<LibraryTab>(initialCourse || 'learn');
  const [subjects, setSubjects] = useState<PrepSubject[]>([]);
  const [lessonsMeta, setLessonsMeta] = useState<PrepLessonMeta[]>([]);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [chapters, setChapters] = useState<PrepSyllabusChapter[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(searchParams.get('subject') || '');
  const [selectedLessonId, setSelectedLessonId] = useState<string>(searchParams.get('lesson') || '');
  const [activeLesson, setActiveLesson] = useState<PrepLesson | null>(null);
  const [lessonLoading, setLessonLoading] = useState(false);

  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [readerMode, setReaderMode] = useState<ReaderMode>('in-depth');
  const [proseScale, setProseScale] = useState<ProseScale>('md');
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState('');
  const [subjectStatus, setSubjectStatus] = useState<SubjectStatusFilter>('all');
  const [lessonFilter, setLessonFilter] = useState<'all' | 'unread' | 'completed'>('all');
  const [syllabusSubject, setSyllabusSubject] = useState<string>('All');
  const [syllabusView, setSyllabusView] = useState<SyllabusView>('grouped');
  const [expandedSyllabusSubjects, setExpandedSyllabusSubjects] = useState<Record<string, boolean>>({});

  // Load initial library catalog, structure, and completion state
  useEffect(() => {
    let cancelled = false;
    async function loadBase() {
      setLoading(true);
      try {
        await loadCatalog();
        const [subjList, metaList, doneSet, syllabusList] = await Promise.all([
          prepService.getSubjects(),
          prepService.getLessonsMeta(),
          user ? prepService.getCompletedLessonIds(user.id) : Promise.resolve(new Set<string>()),
          prepService.getSyllabusChapters(),
        ]);
        if (cancelled) return;
        setSubjects(subjList);
        setLessonsMeta(metaList);
        setCompletedIds(doneSet);
        setChapters(syllabusList);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadBase();
    return () => {
      cancelled = true;
    };
  }, [user, loadCatalog]);

  // Keep URL query synchronized cleanly (including clearing lesson/subject on sidebar route clicks)
  useEffect(() => {
    const paramLesson = searchParams.get('lesson') || '';
    const paramSubject = searchParams.get('subject') || '';
    const paramCourse =
      location.pathname === '/syllabus' ? 'syllabus' : searchParams.get('course') || searchParams.get('tab');
    if (paramCourse) {
      setActiveTab(paramCourse);
    } else if (location.pathname === '/library' && !paramLesson && !paramSubject) {
      setActiveTab('learn');
    }
    if (paramSubject !== selectedSubjectId) {
      setSelectedSubjectId(paramSubject);
    }
    if (paramLesson !== selectedLessonId) {
      setSelectedLessonId(paramLesson);
    }
  }, [searchParams, location.pathname]);

  // Automatically restore navigation bar when exiting reader view or unmounting
  useEffect(() => {
    if (!selectedLessonId && isReadingFocus) {
      setReadingFocus(false);
    }
  }, [selectedLessonId, isReadingFocus, setReadingFocus]);

  useEffect(() => {
    return () => {
      setReadingFocus(false);
    };
  }, [setReadingFocus]);

  // Reader keyboard shortcuts: F toggles Focus Reading Mode; Esc exits Focus Mode
  useEffect(() => {
    if (!selectedLessonId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleReadingFocus();
      } else if (e.key === 'Escape' && isReadingFocus && !lessonDrawerRef.current?.open) {
        setReadingFocus(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLessonId, isReadingFocus, toggleReadingFocus, setReadingFocus]);

  // Load full lesson payload on demand
  useEffect(() => {
    if (!selectedLessonId) {
      setActiveLesson(null);
      return;
    }
    let cancelled = false;
    setLessonLoading(true);
    prepService.getLesson(selectedLessonId).then((lesson) => {
      if (cancelled) return;
      setActiveLesson(lesson);
      setLessonLoading(false);
      if (lesson) {
        setSelectedSubjectId(lesson.subject_id);
        if (lesson.course_key) {
          setActiveTab(lesson.course_key);
        }
        setReaderMode('in-depth');
        if (lang === 'bn' && !lesson.has_bn) {
          setLang('en');
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedLessonId]);

  const coursesList: PrepCourseMeta[] = useMemo(() => {
    if (catalogCourses.length > 0) return catalogCourses;
    const keys = new Set<string>(['learn']);
    for (const s of subjects) {
      if (s.course_key) keys.add(s.course_key);
    }
    return Array.from(keys).map((k, idx) => ({
      key: k,
      title: k === 'learn' ? 'Study Contents' : k,
      short_title: k === 'learn' ? 'Study Contents' : k,
      hero_title: k === 'learn' ? 'Study Contents & Concept Guides' : k,
      description: 'Bilingual EN & বাংলা study guides and linked PYQs.',
      icon_name: k === 'learn' ? 'book' : 'flame',
      badge_tone: k === 'learn' ? 'primary' : 'warning',
      is_crash: k !== 'learn',
      show_in_nav: true,
      is_active: true,
      order_index: idx,
      subject_count: subjects.filter((s) => s.course_key === k).length,
      lesson_count: lessonsMeta.filter((l) => l.course_key === k).length,
      linked_question_count: 0,
    }));
  }, [catalogCourses, subjects, lessonsMeta]);

  const courseMap = useMemo(
    () => new Map(coursesList.map((c) => [c.key, c])),
    [coursesList]
  );

  const trackKey: PrepCourseKey =
    activeTab === 'syllabus'
      ? 'learn'
      : courseMap.has(activeTab)
      ? activeTab
      : coursesList[0]?.key || 'learn';
  const currentCourseMeta = courseMap.get(trackKey) || coursesList[0];
  const isCrashTrack = Boolean(currentCourseMeta?.is_crash);

  const trackSubjects = useMemo(
    () => subjects.filter((s) => s.course_key === trackKey),
    [subjects, trackKey]
  );

  const trackLessons = useMemo(
    () => lessonsMeta.filter((l) => l.course_key === trackKey),
    [lessonsMeta, trackKey]
  );

  const completedCountInTrack = useMemo(
    () => trackLessons.filter((l) => completedIds.has(l.id)).length,
    [trackLessons, completedIds]
  );

  const nextUnreadInTrack = useMemo(
    () => trackLessons.find((l) => !completedIds.has(l.id)) || trackLessons[0] || null,
    [trackLessons, completedIds]
  );

  const syllabusBankTotalsMap = useMemo(() => {
    const map = new Map<string, { mcq: number; written: number }>();
    for (const ch of chapters) {
      const key = ch.subject_name.trim().toLowerCase();
      const cur = map.get(key) || { mcq: 0, written: 0 };
      cur.mcq += ch.mcq_count;
      cur.written += ch.written_count;
      map.set(key, cur);
    }
    return map;
  }, [chapters]);

  const getSubjectBankCounts = (subj: PrepSubject) => {
    const bankName = resolveBankSubjectName(subj);
    if (subj.mcq_count > 0 || subj.written_count > 0) {
      return { mcq: subj.mcq_count, written: subj.written_count, bankName };
    }
    const fromSyllabus = syllabusBankTotalsMap.get(bankName.trim().toLowerCase());
    return {
      mcq: fromSyllabus?.mcq ?? 0,
      written: fromSyllabus?.written ?? 0,
      bankName,
    };
  };

  const subjectStatsMap = useMemo(() => {
    const map = new Map<string, { total: number; done: number; minutes: number }>();
    for (const l of lessonsMeta) {
      const cur = map.get(l.subject_id) || { total: 0, done: 0, minutes: 0 };
      cur.total += 1;
      cur.minutes += l.minutes || 0;
      if (completedIds.has(l.id)) cur.done += 1;
      map.set(l.subject_id, cur);
    }
    return map;
  }, [lessonsMeta, completedIds]);

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  );

  const subjectAllLessons = useMemo(
    () => lessonsMeta.filter((l) => l.subject_id === (activeLesson?.subject_id || selectedSubjectId)),
    [lessonsMeta, activeLesson?.subject_id, selectedSubjectId]
  );

  const subjectLessons = useMemo(() => {
    const base = lessonsMeta.filter((l) => l.subject_id === selectedSubjectId);
    const term = searchQuery.trim().toLowerCase();
    return base.filter((l) => {
      if (lessonFilter === 'completed' && !completedIds.has(l.id)) return false;
      if (lessonFilter === 'unread' && completedIds.has(l.id)) return false;
      if (term) {
        return (
          l.title_en.toLowerCase().includes(term) ||
          (l.title_bn || '').toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [lessonsMeta, selectedSubjectId, lessonFilter, completedIds, searchQuery]);

  const filteredSubjects = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const matchingSubjectIds = term
      ? new Set(
          trackLessons
            .filter(
              (l) =>
                l.title_en.toLowerCase().includes(term) ||
                (l.title_bn || '').toLowerCase().includes(term)
            )
            .map((l) => l.subject_id)
        )
      : null;

    return trackSubjects.filter((s) => {
      const stat = subjectStatsMap.get(s.id) || { total: s.lesson_count, done: 0, minutes: 0 };
      if (subjectStatus === 'completed' && !(stat.total > 0 && stat.done >= stat.total)) return false;
      if (subjectStatus === 'in_progress' && !(stat.done > 0 && stat.done < stat.total)) return false;
      if (subjectStatus === 'unread' && stat.done > 0) return false;
      if (!term) return true;
      return (
        s.title_en.toLowerCase().includes(term) ||
        (s.title_bn || '').toLowerCase().includes(term) ||
        s.description.toLowerCase().includes(term) ||
        Boolean(matchingSubjectIds?.has(s.id))
      );
    });
  }, [trackSubjects, trackLessons, searchQuery, subjectStatus, subjectStatsMap]);

  const matchingLessonsSearch = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (term.length < 2 || selectedSubjectId) return [];
    return trackLessons
      .filter(
        (l) =>
          l.title_en.toLowerCase().includes(term) ||
          (l.title_bn || '').toLowerCase().includes(term)
      )
      .slice(0, 12);
  }, [trackLessons, searchQuery, selectedSubjectId]);

  const syllabusSubjectNames = useMemo(() => {
    const set = new Set(chapters.map((c) => c.subject_name));
    return ['All', ...Array.from(set)];
  }, [chapters]);

  const syllabusSubjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of chapters) {
      counts.set(c.subject_name, (counts.get(c.subject_name) ?? 0) + 1);
    }
    return counts;
  }, [chapters]);

  const filteredChapters = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return chapters.filter((c) => {
      if (syllabusSubject !== 'All' && c.subject_name !== syllabusSubject) return false;
      if (term) {
        return (
          c.chapter_name.toLowerCase().includes(term) ||
          c.subject_name.toLowerCase().includes(term) ||
          c.subject_desc.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [chapters, syllabusSubject, searchQuery]);

  const groupedSyllabus = useMemo(() => {
    const map = new Map<
      string,
      {
        subjectName: string;
        subjectId: string;
        subjectDesc: string;
        chapters: PrepSyllabusChapter[];
        totalMcq: number;
        totalWritten: number;
      }
    >();
    for (const ch of filteredChapters) {
      const existing = map.get(ch.subject_name);
      if (!existing) {
        map.set(ch.subject_name, {
          subjectName: ch.subject_name,
          subjectId: ch.subject_id,
          subjectDesc: ch.subject_desc,
          chapters: [ch],
          totalMcq: ch.mcq_count,
          totalWritten: ch.written_count,
        });
      } else {
        existing.chapters.push(ch);
        existing.totalMcq += ch.mcq_count;
        existing.totalWritten += ch.written_count;
      }
    }
    return Array.from(map.values());
  }, [filteredChapters]);

  const maxChapterWeight = useMemo(
    () =>
      filteredChapters.reduce(
        (max, c) => Math.max(max, c.mcq_count + c.written_count * 2),
        1
      ),
    [filteredChapters]
  );

  const syllabusTotals = useMemo(
    () =>
      filteredChapters.reduce(
        (acc, c) => {
          acc.mcq += c.mcq_count;
          acc.written += c.written_count;
          return acc;
        },
        { mcq: 0, written: 0 }
      ),
    [filteredChapters]
  );

  const priorityChapters = useMemo(
    () =>
      [...filteredChapters].sort(
        (a, b) => b.mcq_count + b.written_count * 2 - (a.mcq_count + a.written_count * 2)
      ),
    [filteredChapters]
  );

  const switchTab = (tab: LibraryTab) => {
    setActiveTab(tab);
    setSelectedSubjectId('');
    setSelectedLessonId('');
    setActiveLesson(null);
    setSearchParams(tab === 'syllabus' ? { tab: 'syllabus' } : { course: tab });
  };

  const openSubject = (subjectId: string) => {
    const matched = subjects.find((s) => s.id === subjectId);
    const nextTab: LibraryTab = matched?.course_key || 'learn';
    setActiveTab(nextTab);
    setSelectedSubjectId(subjectId);
    setSelectedLessonId('');
    setActiveLesson(null);
    setSearchParams({ course: nextTab, subject: subjectId });
  };

  const openLesson = (lessonId: string, subjectId?: string) => {
    if (lessonDrawerRef.current?.open) {
      lessonDrawerRef.current.close();
    }
    setSelectedLessonId(lessonId);
    const params: Record<string, string> = { course: trackKey, lesson: lessonId };
    if (subjectId || selectedSubjectId) params.subject = subjectId || selectedSubjectId;
    setSearchParams(params);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleCompleted = async (lessonId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!user) return;
    const currentlyDone = completedIds.has(lessonId);
    const nextDone = !currentlyDone;
    const ok = await prepService.setLessonCompleted(user.id, lessonId, nextDone, readerMode);
    if (!ok) {
      addToast('Could not save lesson progress', 'error');
      return;
    }
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (nextDone) next.add(lessonId);
      else next.delete(lessonId);
      return next;
    });
    addToast(nextDone ? 'Lesson marked completed' : 'Marked as unread', 'success');
  };

  const currentLessonIndex = useMemo(
    () => subjectAllLessons.findIndex((l) => l.id === selectedLessonId),
    [subjectAllLessons, selectedLessonId]
  );
  const prevLesson = currentLessonIndex > 0 ? subjectAllLessons[currentLessonIndex - 1] : null;
  const nextLesson =
    currentLessonIndex >= 0 && currentLessonIndex < subjectAllLessons.length - 1
      ? subjectAllLessons[currentLessonIndex + 1]
      : null;

  const readerMarkdown = useMemo(() => {
    if (!activeLesson) return '';
    const useBn = lang === 'bn' && activeLesson.has_bn;
    if (readerMode === 'core') {
      return (useBn ? activeLesson.short_bn : activeLesson.short_en) ||
        activeLesson.short_en ||
        activeLesson.body_en;
    }
    if (readerMode === 'revision') {
      return (useBn ? activeLesson.bullets_bn : activeLesson.bullets_en) ||
        activeLesson.bullets_en ||
        activeLesson.short_en;
    }
    return (useBn ? activeLesson.body_bn : activeLesson.body_en) || activeLesson.body_en;
  }, [activeLesson, lang, readerMode]);

  const headings: LessonHeading[] = useMemo(() => {
    if (!selectedLessonId || readerMode === 'questions' || !readerMarkdown) return [];
    return extractLessonHeadings(readerMarkdown);
  }, [selectedLessonId, readerMode, readerMarkdown]);

  // Fallback reading progress tracker for reduced-motion or browsers without animation-timeline: scroll()
  useEffect(() => {
    if (!selectedLessonId || readerMode === 'questions') return;
    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced && typeof CSS !== 'undefined' && CSS.supports?.('animation-timeline', 'scroll()')) {
      return;
    }

    const updateProgress = () => {
      const el = progressBarRef.current;
      if (!el) return;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const frac = Math.max(0.04, Math.min(1, window.scrollY / maxScroll));
      el.style.setProperty('--read-progress', String(frac));
    };

    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    return () => window.removeEventListener('scroll', updateProgress);
  }, [selectedLessonId, readerMode, activeLesson?.id]);

  // IntersectionObserver fallback + aria-current sync for Table of Contents scrollspy
  useEffect(() => {
    if (headings.length === 0) {
      setActiveHeadingId('');
      return;
    }
    setActiveHeadingId(headings[0].id);

    const targets = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length > 0) {
          visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          setActiveHeadingId(visible[0].target.id);
        }
      },
      { rootMargin: '-12% 0px -70% 0px', threshold: 0 }
    );
    targets.forEach((t) => observer.observe(t));
    return () => observer.disconnect();
  }, [headings]);

  const jumpToHeading = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const target = document.getElementById(id);
    if (!target) return;
    setActiveHeadingId(id);
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.focus({ preventScroll: true });
  };

  // -------------------------------------------------------
  // 1. Calm Distraction-Free Reader Studio
  // -------------------------------------------------------
  if (selectedLessonId) {
    const isCompleted = completedIds.has(selectedLessonId);
    const subjectTitle = selectedSubject?.title_en || 'Subject';
    const bankSubjectTitle = selectedSubject ? resolveBankSubjectName(selectedSubject) : 'Subject';
    const activeCourseMeta =
      (activeLesson?.course_key && courseMap.get(activeLesson.course_key)) || currentCourseMeta;
    const moduleDoneCount = subjectAllLessons.filter((l) => completedIds.has(l.id)).length;

    const rawReturnTo = searchParams.get('returnTo');
    const returnTo = rawReturnTo && rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//') ? rawReturnTo : null;
    const returnLabel = searchParams.get('returnLabel');
    const readerTabModes: Array<{ id: ReaderMode; label: string; icon: React.ReactNode }> = [
      { id: 'in-depth', label: 'In-Depth Guide', icon: <BookOpen size={14} /> },
      { id: 'core', label: 'Core Summary', icon: <Layers size={14} /> },
      { id: 'revision', label: 'Quick Revision', icon: <Zap size={14} /> },
      {
        id: 'questions',
        label: `Practice Qs (${activeLesson?.linked_questions?.length ?? 0})`,
        icon: <FileQuestion size={14} />,
      },
    ];

    const writtenLink =
      bankSubjectTitle === 'Bangla' || bankSubjectTitle === 'English'
        ? `/exams?tab=written&q=${encodeURIComponent(bankSubjectTitle)}`
        : `/exams?tab=written&subject=${encodeURIComponent(bankSubjectTitle)}`;

    return (
      <div className="w-full min-w-0 pb-20">
        {readerMode !== 'questions' && (
          <div
            ref={progressBarRef}
            aria-hidden="true"
            className="mwg-reading-progress fixed inset-x-0 top-0 z-[120] h-[3px] pointer-events-none bg-zinc-200/70 dark:bg-zinc-800/80"
          >
            <span className="mwg-reading-progress-fill block h-full w-full" />
          </div>
        )}

        {/* Single Slim Sticky Reader Utility Bar (under 10% viewport height) */}
        <header className="sticky top-0 z-30 -mx-2 sm:mx-0 mb-6 flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--background)]/92 backdrop-blur-md px-3 sm:px-4 py-2.5">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {returnTo && (
              <Link to={returnTo} className={buttonClass('primary', 'sm', 'shrink-0')}>
                <ArrowLeft size={14} /> {returnLabel || 'Study Plan'}
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setReadingFocus(false);
                setSelectedLessonId('');
                setActiveLesson(null);
                setSearchParams(
                  selectedSubjectId ? { course: trackKey, subject: selectedSubjectId } : { course: trackKey }
                );
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-main)] transition-colors shrink-0 min-h-[34px]"
              aria-label="Back to module lessons"
            >
              <ArrowLeft size={15} />
              <span className="hidden xs:inline sm:inline">Back</span>
            </button>

            <div className="hidden md:flex items-center gap-1.5 text-xs text-[var(--text-muted)] min-w-0 truncate">
              <span className="truncate max-w-[140px]">{activeCourseMeta?.short_title || 'Library'}</span>
              <ChevronRight size={12} className="shrink-0 opacity-60" />
              <span className="truncate max-w-[200px] font-medium text-[var(--text-main)]">{subjectTitle}</span>
            </div>

            {subjectAllLessons.length > 1 && (
              <button
                type="button"
                onClick={() => lessonDrawerRef.current?.showModal()}
                className={`prep-reader-drawer-btn ${
                  isReadingFocus ? '!inline-flex' : ''
                } items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-main)] hover:border-[var(--primary)] transition-colors shrink-0 min-h-[34px]`}
                title="Browse all lessons in this module"
              >
                <List size={14} className="text-[var(--text-muted)]" />
                <span className="tabular-nums">
                  {currentLessonIndex >= 0 ? `${currentLessonIndex + 1}/${subjectAllLessons.length}` : `${subjectAllLessons.length} lessons`}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Segmented typography size control */}
            <div
              className="hidden sm:inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
              role="group"
              aria-label="Reading text size"
            >
              {(['sm', 'md', 'lg'] as ProseScale[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setProseScale(sc)}
                  aria-pressed={proseScale === sc}
                  title={`${PROSE_SCALE_STYLES[sc].label} text`}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors min-h-[28px] ${
                    proseScale === sc
                      ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {PROSE_SCALE_STYLES[sc].badge}
                </button>
              ))}
            </div>

            {activeLesson?.has_bn && (
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors min-h-[28px] ${
                    lang === 'en'
                      ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('bn')}
                  className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors min-h-[28px] ${
                    lang === 'bn'
                      ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  বাংলা
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={toggleReadingFocus}
              aria-pressed={isReadingFocus}
              title={isReadingFocus ? 'Exit Focus Reading Mode (Esc or F)' : 'Focus Reading Mode (F)'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors min-h-[34px] ${
                isReadingFocus
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {isReadingFocus ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span className="hidden sm:inline">{isReadingFocus ? 'Exit Focus' : 'Focus'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleCompleted(selectedLessonId)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors min-h-[34px] ${
                isCompleted
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-[var(--primary)] text-[var(--on-primary)] hover:opacity-95'
              }`}
            >
              {isCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
              <span className="hidden xs:inline sm:inline">{isCompleted ? 'Done' : 'Complete'}</span>
            </button>
          </div>
        </header>

        {/* Reader Workspace: Deterministic 3-pane Docs layout (1536px+), 2-pane (1024px+), and spacious Focus Studio */}
        <div className={`prep-reader-grid min-w-0 ${isReadingFocus ? 'is-focus' : ''}`}>
          {/* Left Module Navigator (Desktop 1536px+ outside Focus Mode) */}
          {!isReadingFocus && subjectAllLessons.length > 0 && (
            <aside className="prep-reader-aside-modules sticky top-16 space-y-2.5 min-w-0 py-1">
              <div className="flex items-center justify-between gap-2 px-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] truncate">
                  Module Lessons
                </span>
                <span className="text-[11px] font-semibold tabular-nums text-[var(--primary)]">
                  {moduleDoneCount}/{subjectAllLessons.length}
                </span>
              </div>
              <nav
                aria-label="Module lessons"
                className="space-y-0.5 max-h-[calc(100vh-8rem)] overflow-y-auto pr-1"
              >
                {subjectAllLessons.map((les, idx) => {
                  const current = les.id === selectedLessonId;
                  const done = completedIds.has(les.id);
                  return (
                    <button
                      key={les.id}
                      type="button"
                      onClick={() => openLesson(les.id, les.subject_id)}
                      className={`w-full flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                        current
                          ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                          : 'hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold tabular-nums ${
                          done
                            ? 'bg-emerald-500 text-white'
                            : current
                            ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                            : 'bg-[var(--surface-hover)] text-[var(--text-main)]'
                        }`}
                      >
                        {done ? <CheckCircle2 size={11} /> : idx + 1}
                      </span>
                      <span className="min-w-0 flex-1 leading-snug line-clamp-2">{les.title_en}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>
          )}

          <article
            className={`min-w-0 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${
              isReadingFocus ? 'px-5 py-6 sm:px-10 sm:py-9' : 'px-5 py-6 sm:px-9 sm:py-8'
            }`}
          >
            {lessonLoading || !activeLesson ? (
              <div className="space-y-4 py-4">
                <div className="h-4 w-40 animate-pulse rounded bg-[var(--surface-hover)]" />
                <div className="h-8 w-3/4 animate-pulse rounded-lg bg-[var(--surface-hover)]" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--surface-hover)]" />
                <div className="h-56 animate-pulse rounded-xl bg-[var(--surface-hover)]" />
              </div>
            ) : (
              <div className="w-full min-w-0">
                {/* Quiet Typographic Article Header */}
                <div className="space-y-3 pb-5 border-b border-[var(--border)]">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--primary)]">
                      {activeCourseMeta?.short_title || subjectTitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock size={12} /> {activeLesson.minutes} min read
                    </span>
                    {activeLesson.question_count > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{activeLesson.question_count} linked Qs</span>
                      </>
                    )}
                    {activeLesson.has_bn && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>EN / বাংলা</span>
                      </>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-[1.95rem] font-extrabold text-[var(--text-main)] leading-[1.22] tracking-tight [text-wrap:balance]">
                    {lang === 'bn' && activeLesson.has_bn && activeLesson.title_bn
                      ? activeLesson.title_bn
                      : activeLesson.title_en}
                  </h1>
                  {cleanInlineBangla(activeLesson.title_en, activeLesson.title_bn) && (
                    <p className="text-sm sm:text-base text-[var(--text-muted)]">
                      {lang === 'bn' ? activeLesson.title_en : activeLesson.title_bn}
                    </p>
                  )}

                  {/* Minimalist Underline View Switcher (MWG Tabs Pattern) */}
                  <div className="pt-2 -mb-[21px] min-w-0 max-w-full">
                    <div
                      role="tablist"
                      aria-label="Lesson study views"
                      className="flex min-w-0 max-w-full gap-4 overflow-x-auto"
                    >
                      {readerTabModes.map((m) => {
                        const selected = readerMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setReaderMode(m.id)}
                            className={`shrink-0 inline-flex items-center gap-1.5 border-b-2 pb-2.5 pt-1 text-xs sm:text-[13px] font-semibold transition-colors ${
                              selected
                                ? 'border-[var(--primary)] text-[var(--primary)]'
                                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                            }`}
                          >
                            {m.icon}
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Collapsible Section Outline on Mobile (< 1024px) */}
                {headings.length > 1 && readerMode !== 'questions' && (
                  <div className="prep-reader-mobile-outline mt-5 mwg-accordion">
                    <details>
                      <summary className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        In this lesson ({headings.length} sections)
                      </summary>
                      <nav aria-label="Lesson outline mobile" className="px-4 pb-3 space-y-1">
                        {headings.map((h) => (
                          <a
                            key={h.id}
                            href={`#${h.id}`}
                            onClick={(e) => jumpToHeading(e, h.id)}
                            className={`block rounded-md px-2.5 py-1.5 text-xs transition-colors hover:bg-[var(--surface-hover)] ${
                              h.level === 3 ? 'pl-5 text-[var(--text-muted)]' : 'font-semibold text-[var(--text-main)]'
                            }`}
                          >
                            {h.text}
                          </a>
                        ))}
                      </nav>
                    </details>
                  </div>
                )}

                {/* Focused Prose Canvas */}
                <div className="py-7 sm:py-9 min-w-0" style={PROSE_SCALE_STYLES[proseScale].vars}>
                  {readerMode === 'questions' ? (
                    <LinkedQuestionsPanel lesson={activeLesson} subjectTitle={bankSubjectTitle} />
                  ) : (
                    <RichLessonContent markdown={readerMarkdown} />
                  )}
                </div>

                {/* Calm Stepper Footer */}
                <footer className="border-t border-[var(--border)] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {prevLesson && (
                      <button
                        type="button"
                        onClick={() => openLesson(prevLesson.id)}
                        className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                      >
                        <ArrowLeft size={14} /> Previous
                      </button>
                    )}
                    {nextLesson && (
                      <button
                        type="button"
                        onClick={() => openLesson(nextLesson.id)}
                        className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
                      >
                        Next: <span className="max-w-[200px] truncate">{nextLesson.title_en}</span>{' '}
                        <ArrowRight size={14} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/exams?tab=bank&subject=${encodeURIComponent(bankSubjectTitle)}`}
                      className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1"
                    >
                      <Zap size={13} /> Drill {bankSubjectTitle} MCQs
                    </Link>
                    <span className="text-[var(--border)]" aria-hidden="true">|</span>
                    <button
                      type="button"
                      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                      className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center gap-1"
                    >
                      <ArrowUp size={13} /> Top
                    </button>
                  </div>
                </footer>
              </div>
            )}
          </article>

          {/* Quiet Right Outline Rail (Always visible 1024px+, clean TOC + quick jump) */}
          <aside className="prep-reader-aside-toc sticky top-16 space-y-6 min-w-0 py-2">
              {headings.length > 0 && readerMode !== 'questions' && (
                <div className="space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] px-2">
                    On This Page
                  </div>
                  <nav
                    aria-label="On this page"
                    className="mwg-toc-nav space-y-0.5 max-h-[62vh] overflow-y-auto border-l border-[var(--border)]"
                  >
                    {headings.map((h) => {
                      const isCurrent = activeHeadingId === h.id;
                      return (
                        <a
                          key={h.id}
                          href={`#${h.id}`}
                          aria-current={isCurrent ? 'true' : undefined}
                          onClick={(e) => jumpToHeading(e, h.id)}
                          className={`-ml-px block border-l-2 py-1.5 pr-2 text-xs leading-snug transition-colors line-clamp-2 ${
                            h.level === 3 ? 'pl-5' : 'pl-3'
                          } ${
                            isCurrent
                              ? 'target-current border-[var(--primary)] text-[var(--primary)] font-semibold'
                              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                        >
                          {h.text}
                        </a>
                      );
                    })}
                  </nav>
                </div>
              )}

              <div className="border-t border-[var(--border)] pt-4 space-y-2 px-1">
                {subjectAllLessons.length > 1 && (
                  <button
                    type="button"
                    onClick={() => lessonDrawerRef.current?.showModal()}
                    className={`prep-reader-drawer-btn ${
                      isReadingFocus ? '!flex' : ''
                    } w-full items-center justify-between text-xs font-medium text-[var(--text-main)] hover:text-[var(--primary)] py-1 transition-colors`}
                  >
                    <span>Module Lessons ({moduleDoneCount}/{subjectAllLessons.length})</span>
                    <ChevronRight size={13} className="text-[var(--text-muted)]" />
                  </button>
                )}
                <Link
                  to={`/exams?tab=bank&subject=${encodeURIComponent(bankSubjectTitle)}`}
                  className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)] hover:text-[var(--primary)] py-1 transition-colors"
                >
                  <span>MCQ Bank ({bankSubjectTitle})</span>
                  <ChevronRight size={13} />
                </Link>
                <Link
                  to={writtenLink}
                  className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)] hover:text-[var(--primary)] py-1 transition-colors"
                >
                  <span>Written Practice Guides</span>
                  <ChevronRight size={13} />
                </Link>
              </div>
            </aside>
        </div>

        {/* Progressive-Disclosure Slide-Over Module Lessons Dialog */}
        <dialog
          ref={lessonDrawerRef}
          aria-label={`${subjectTitle} lessons`}
          onClick={(e) => {
            if (e.target === lessonDrawerRef.current) lessonDrawerRef.current.close();
          }}
          className="m-0 ml-auto h-full max-h-full w-full max-w-sm border-l border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text-main)] shadow-2xl backdrop:bg-black/45 backdrop:backdrop-blur-[2px]"
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Module Outline · {moduleDoneCount}/{subjectAllLessons.length}
                </div>
                <div className="text-sm font-bold text-[var(--text-main)] truncate mt-0.5">
                  {subjectTitle}
                </div>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => lessonDrawerRef.current?.close()}
                aria-label="Close lessons outline"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-main)]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {subjectAllLessons.map((les, idx) => {
                const current = les.id === selectedLessonId;
                const done = completedIds.has(les.id);
                return (
                  <button
                    key={les.id}
                    type="button"
                    onClick={() => openLesson(les.id, les.subject_id)}
                    className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs transition-colors ${
                      current
                        ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                        : 'hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold ${
                        done
                          ? 'bg-emerald-500 text-white'
                          : current
                          ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                          : 'bg-[var(--surface-hover)] text-[var(--text-main)]'
                      }`}
                    >
                      {done ? <CheckCircle2 size={12} /> : idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{les.title_en}</div>
                      <div className="text-[11px] opacity-75 tabular-nums">{les.minutes}m</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </dialog>
      </div>
    );
  }

  // -------------------------------------------------------
  // 2. Calm Editorial Library & Syllabus Hub
  // -------------------------------------------------------
  const trackPct =
    trackLessons.length > 0 ? Math.round((completedCountInTrack / trackLessons.length) * 100) : 0;

  const libraryTabs: Array<{ id: LibraryTab; label: string; icon: React.ReactNode }> = [
    ...coursesList.map((c) => {
      const liveCount = lessonsMeta.filter((l) => l.course_key === c.key).length;
      const badgeCount = c.lesson_count > 0 ? c.lesson_count : liveCount;
      return {
        id: c.key,
        label: `${c.short_title} (${badgeCount})`,
        icon: c.icon_name === 'book' || !c.is_crash ? <BookOpen size={14} /> : <Flame size={14} />,
      };
    }),
    {
      id: 'syllabus',
      label: `Syllabus (${chapters.length})`,
      icon: <ListChecks size={14} />,
    },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 pb-16">
      {/* Clean Flat Editorial Hub Header */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-5 sm:px-7 sm:py-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0 space-y-1.5 max-w-2xl">
            <h1 className="text-2xl sm:text-[1.75rem] font-extrabold text-[var(--text-main)] tracking-tight [text-wrap:balance]">
              {activeTab === 'syllabus'
                ? 'Exam Syllabus Blueprint'
                : currentCourseMeta?.hero_title || currentCourseMeta?.title || 'Study Contents & Concept Guides'}
            </h1>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed [text-wrap:pretty]">
              {activeTab === 'syllabus'
                ? 'Inspect syllabus chapters ranked by exam bank density, open linked lessons, or practice topic MCQ & Written sets.'
                : currentCourseMeta?.description ||
                  'Bilingual concept guides with worked examples, revision notes, and linked PYQs.'}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs font-medium text-[var(--text-muted)] tabular-nums">
              {activeTab === 'syllabus' ? (
                <>
                  <span><strong className="text-[var(--text-main)]">{groupedSyllabus.length}</strong> subjects</span>
                  <span><strong className="text-[var(--text-main)]">{filteredChapters.length}</strong> chapters</span>
                  <span><strong className="text-[var(--text-main)]">{syllabusTotals.mcq.toLocaleString()}</strong> MCQs</span>
                </>
              ) : (
                <>
                  <span><strong className="text-[var(--text-main)]">{trackSubjects.length}</strong> modules</span>
                  <span><strong className="text-[var(--text-main)]">{trackLessons.length}</strong> lessons</span>
                  <span>
                    <strong className="text-emerald-600 dark:text-emerald-400">{completedCountInTrack}</strong> completed ({trackPct}%)
                  </span>
                </>
              )}
            </div>
          </div>

          {!loading && activeTab !== 'syllabus' && !selectedSubject && nextUnreadInTrack && (
            <button
              type="button"
              onClick={() => openLesson(nextUnreadInTrack.id, nextUnreadInTrack.subject_id)}
              className="btn btn-primary btn-sm inline-flex items-center gap-2 shrink-0 self-start lg:self-center"
            >
              <Play size={14} />
              <span className="max-w-[200px] truncate">
                {completedCountInTrack > 0 ? `Resume: ${nextUnreadInTrack.title_en}` : 'Start Lesson 1'}
              </span>
            </button>
          )}
        </div>

        {/* Single-Row Minimalist Underline Track Tabs + Search */}
        <div className="border-t border-[var(--border)] pt-3 -mb-5 sm:-mb-6 pb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
          <div className="min-w-0 max-w-full">
            <div
              role="tablist"
              aria-label="Knowledge library tracks"
              className="flex min-w-0 max-w-full gap-5 overflow-x-auto pb-1"
            >
              {libraryTabs.map((t) => {
                const selected = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => switchTab(t.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 border-b-2 py-2 text-xs sm:text-[13px] font-semibold transition-colors ${
                      selected
                        ? 'border-[var(--primary)] text-[var(--primary)]'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'syllabus' ? 'Search chapters or subjects...' : 'Search modules or lessons...'
              }
              className="input pl-9 py-1.5 text-sm w-full"
            />
          </div>
        </div>
      </section>

      <UpgradeBanner feature={activeTab === 'syllabus' ? 'mcq_bank' : 'library'} />

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="card p-5 h-40 animate-pulse bg-[var(--surface-hover)]/40" />
          ))}
        </div>
      ) : activeTab === 'syllabus' ? (
        /* -------------------------------------------------------
           Syllabus Blueprint View
        ------------------------------------------------------- */
        <div className="space-y-4 min-w-0">
          {/* Controls Strip: View Switcher + Expand/Collapse + Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-main)]">
                {filteredChapters.length} chapters
              </span>
              <span>·</span>
              <span className="tabular-nums">{syllabusTotals.mcq.toLocaleString()} MCQs</span>
              <span>·</span>
              <span className="tabular-nums">{syllabusTotals.written.toLocaleString()} Written Qs</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {syllabusView === 'grouped' && groupedSyllabus.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const anyClosed = groupedSyllabus.some((g) => expandedSyllabusSubjects[g.subjectName] === false);
                    const next: Record<string, boolean> = {};
                    groupedSyllabus.forEach((g) => {
                      next[g.subjectName] = anyClosed;
                    });
                    setExpandedSyllabusSubjects(next);
                  }}
                  className="btn btn-secondary btn-sm text-xs"
                >
                  {groupedSyllabus.some((g) => expandedSyllabusSubjects[g.subjectName] === false)
                    ? 'Expand All'
                    : 'Collapse All'}
                </button>
              )}

              <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--background)] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSyllabusView('grouped')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                    syllabusView === 'grouped'
                      ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <Layers size={13} /> Grouped
                </button>
                <button
                  type="button"
                  onClick={() => setSyllabusView('priority')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                    syllabusView === 'priority'
                      ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <BarChart3 size={13} /> Priority Ranking
                </button>
              </div>
            </div>
          </div>

          {/* Horizontal Subject Filter Pills */}
          <div className="min-w-0 max-w-full">
            <div className="flex min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1">
              {syllabusSubjectNames.map((name) => {
                const count = name === 'All' ? chapters.length : syllabusSubjectCounts.get(name) ?? 0;
                const active = syllabusSubject === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSyllabusSubject(name)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {name} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {filteredChapters.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--text-main)]">No matching syllabus chapters</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSyllabusSubject('All');
                  setSearchQuery('');
                }}
              >
                Reset filters
              </Button>
            </div>
          ) : syllabusView === 'grouped' ? (
            <div className="space-y-4">
              {groupedSyllabus.map((group) => {
                const isOpen = expandedSyllabusSubjects[group.subjectName] !== false;
                const resolvedSubjId = resolvePrepSubjectIdForSyllabus(
                  group.subjectName,
                  group.subjectId,
                  subjects
                );
                const matchedSubj = resolvedSubjId
                  ? subjects.find((s) => s.id === resolvedSubjId)
                  : undefined;
                const subjStat = matchedSubj ? subjectStatsMap.get(matchedSubj.id) : undefined;
                const totalQ = group.totalMcq + group.totalWritten;
                const grandTotal = Math.max(1, syllabusTotals.mcq + syllabusTotals.written);
                const sharePct = Math.max(2, Math.round((totalQ / grandTotal) * 100));

                return (
                  <section
                    key={group.subjectName}
                    className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpandedSyllabusSubjects((prev) => ({
                          ...prev,
                          [group.subjectName]: !isOpen,
                        }))
                      }
                      className="w-full p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left hover:bg-[var(--surface-hover)]/35 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-main)]">
                            {group.subjectName}
                          </h2>
                          <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)]">
                            {group.chapters.length} chapters
                          </span>
                          {subjStat && subjStat.total > 0 && (
                            <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              {subjStat.done}/{subjStat.total} lessons read
                            </span>
                          )}
                        </div>
                        {group.subjectDesc && (
                          <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                            {group.subjectDesc}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right space-y-1">
                          <div className="text-xs font-bold tabular-nums text-[var(--text-main)]">
                            {group.totalMcq.toLocaleString()} MCQs · {group.totalWritten.toLocaleString()} Written
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <div className="h-1.5 w-24 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--primary)]"
                                style={{ width: `${Math.min(100, sharePct * 2)}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                              {sharePct}% bank
                            </span>
                          </div>
                        </div>
                        <ChevronDown
                          size={18}
                          className={`text-[var(--text-muted)] transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--background)]/40">
                        {group.chapters.map((ch, idx) => {
                          const weightPct = Math.max(
                            6,
                            Math.round(((ch.mcq_count + ch.written_count * 2) / maxChapterWeight) * 100)
                          );
                          const matchedLesson = findMatchingLessonForChapter(ch, lessonsMeta, subjects);
                          return (
                            <div
                              key={ch.id}
                              className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[var(--surface)]/75 transition-colors"
                            >
                              <div className="min-w-0 flex-1 flex items-start gap-3">
                                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-hover)] text-[11px] font-bold text-[var(--text-main)] tabular-nums">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="text-sm font-semibold text-[var(--text-main)] leading-snug">
                                    {ch.chapter_name}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3">
                                    <div className="h-1.5 w-28 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-emerald-500"
                                        style={{ width: `${weightPct}%` }}
                                      />
                                    </div>
                                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                                      {ch.mcq_count} MCQs · {ch.written_count} Written
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {matchedLesson && (
                                  <button
                                    type="button"
                                    onClick={() => openLesson(matchedLesson.id, matchedLesson.subject_id)}
                                    className="btn btn-ghost btn-sm text-xs text-[var(--primary)]"
                                  >
                                    <BookOpen size={13} /> Read
                                  </button>
                                )}
                                <Link
                                  to={`/exams?tab=bank&subject=${encodeURIComponent(
                                    ch.subject_name
                                  )}&chapter=${encodeURIComponent(ch.chapter_name)}`}
                                  className="btn btn-secondary btn-sm text-xs"
                                >
                                  <Zap size={13} /> MCQs
                                </Link>
                                {ch.written_count > 0 && (
                                  <Link
                                    to={`/exams?tab=written&subject=${encodeURIComponent(
                                      ch.subject_name
                                    )}&q=${encodeURIComponent(ch.chapter_name)}`}
                                    className="btn btn-secondary btn-sm text-xs"
                                  >
                                    <PenLine size={13} /> Written
                                  </Link>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            /* High-Yield Priority View */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {priorityChapters.map((ch, idx) => {
                const weightPct = Math.max(
                  6,
                  Math.round(((ch.mcq_count + ch.written_count * 2) / maxChapterWeight) * 100)
                );
                const matchedLesson = findMatchingLessonForChapter(ch, lessonsMeta, subjects);
                return (
                  <div
                    key={ch.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--primary)]/60 transition-colors"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold uppercase tracking-wider text-[var(--primary)]">
                          #{idx + 1} · {ch.subject_name}
                        </span>
                        <span className="font-semibold tabular-nums text-[var(--text-muted)]">
                          {ch.mcq_count} MCQs · {ch.written_count} Written
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[var(--text-main)] leading-snug">
                        {ch.chapter_name}
                      </h3>
                      <div className="h-1.5 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-emerald-500"
                          style={{ width: `${weightPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border)]">
                      {matchedLesson && (
                        <button
                          type="button"
                          onClick={() => openLesson(matchedLesson.id, matchedLesson.subject_id)}
                          className="btn btn-ghost btn-sm text-xs text-[var(--primary)]"
                        >
                          <BookOpen size={13} /> Read Concept
                        </button>
                      )}
                      <Link
                        to={`/exams?tab=bank&subject=${encodeURIComponent(
                          ch.subject_name
                        )}&chapter=${encodeURIComponent(ch.chapter_name)}`}
                        className="btn btn-secondary btn-sm text-xs ml-auto"
                      >
                        <Zap size={13} /> Practice MCQs
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : selectedSubject ? (
        /* -------------------------------------------------------
           Selected Subject Curriculum Workspace
        ------------------------------------------------------- */
        (() => {
                  const allInSubj = lessonsMeta.filter((l) => l.subject_id === selectedSubject.id);
          const doneInSubj = allInSubj.filter((l) => completedIds.has(l.id)).length;
          const totalMins = allInSubj.reduce((acc, l) => acc + (l.minutes || 0), 0);
          const subjPct = allInSubj.length > 0 ? Math.round((doneInSubj / allInSubj.length) * 100) : 0;
          const nextToRead = allInSubj.find((l) => !completedIds.has(l.id)) || allInSubj[0];
          const bankInfo = getSubjectBankCounts(selectedSubject);

          return (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)] 2xl:grid-cols-[360px_minmax(0,1fr)] items-start min-w-0">
              {/* Left Sticky Module Summary Card */}
              <aside className="min-w-0 lg:sticky lg:top-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubjectId('');
                    setSearchParams({ course: trackKey });
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:underline"
                >
                  <ArrowLeft size={14} /> All {currentCourseMeta?.short_title || 'Library'} Modules
                </button>

                <div className="space-y-1">
                  <h2 className="text-xl font-extrabold text-[var(--text-main)] leading-snug">
                    {selectedSubject.title_en}
                  </h2>
                  {cleanInlineBangla(selectedSubject.title_en, selectedSubject.title_bn) && (
                    <p className="text-sm text-[var(--text-muted)]">{selectedSubject.title_bn}</p>
                  )}
                  {selectedSubject.description && (
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed pt-1">
                      {selectedSubject.description}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 rounded-2xl border border-[var(--border)] bg-[var(--background)] p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-main)]">
                      {doneInSubj} of {allInSubj.length} lessons read
                    </span>
                    <span className="font-bold tabular-nums text-[var(--primary)]">{subjPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-emerald-500 transition-all"
                      style={{ width: `${subjPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] pt-0.5 tabular-nums">
                    ~{Math.max(1, Math.round(totalMins))} min total reading · {bankInfo.mcq.toLocaleString()} MCQs ·{' '}
                    {bankInfo.written.toLocaleString()} Written
                  </div>
                </div>

                <div className="space-y-2">
                  {nextToRead && (
                    <button
                      type="button"
                      onClick={() => openLesson(nextToRead.id, selectedSubject.id)}
                      className="btn btn-primary btn-sm w-full justify-center inline-flex items-center gap-1.5"
                    >
                      <BookOpen size={14} /> {doneInSubj > 0 ? 'Resume Next Lesson' : 'Start Lesson 1'}
                    </button>
                  )}
                  <Link
                    to={`/exams?tab=bank&subject=${encodeURIComponent(bankInfo.bankName)}`}
                    className={buttonClass('secondary', 'sm', 'w-full justify-center')}
                  >
                    <Zap size={14} /> Practice Subject MCQs
                  </Link>
                  {bankInfo.written > 0 && (
                    <Link
                      to={
                        bankInfo.bankName === 'Bangla' || bankInfo.bankName === 'English'
                          ? `/exams?tab=written&q=${encodeURIComponent(bankInfo.bankName)}`
                          : `/exams?tab=written&subject=${encodeURIComponent(bankInfo.bankName)}`
                      }
                      className={buttonClass('secondary', 'sm', 'w-full justify-center')}
                    >
                      <PenLine size={14} /> Written Practice Guides
                    </Link>
                  )}
                </div>
              </aside>

              {/* Right Lesson Curriculum List */}
              <div className="min-w-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Curriculum ({subjectLessons.length})
                  </span>
                  <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--background)] p-0.5 text-xs font-semibold">
                    {(['all', 'unread', 'completed'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setLessonFilter(f)}
                        className={`rounded-lg px-3 py-1 capitalize transition-colors ${
                          lessonFilter === f
                            ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                {subjectLessons.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--text-muted)]">
                    No lessons match the current filter.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {subjectLessons.map((lesson, idx) => {
                      const done = completedIds.has(lesson.id);
                      return (
                        <div
                          key={lesson.id}
                          className={`rounded-2xl border bg-[var(--surface)] p-4 flex items-center justify-between gap-3 transition-all ${
                            done
                              ? 'border-emerald-500/35 hover:border-emerald-500/60'
                              : 'border-[var(--border)] hover:border-[var(--primary)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => handleToggleCompleted(lesson.id, e)}
                            aria-label={done ? 'Mark lesson unread' : 'Mark lesson completed'}
                            className={`h-9 w-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                              done
                                ? 'bg-emerald-500 text-white'
                                : 'bg-[var(--surface-hover)] text-[var(--text-main)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary)]'
                            }`}
                          >
                            {done ? <CheckCircle2 size={17} /> : String(idx + 1).padStart(2, '0')}
                          </button>

                          <button
                            type="button"
                            onClick={() => openLesson(lesson.id, lesson.subject_id)}
                            className="min-w-0 flex-1 text-left flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="text-sm sm:text-base font-bold text-[var(--text-main)] leading-snug">
                                {lesson.title_en}
                              </div>
                              {cleanInlineBangla(lesson.title_en, lesson.title_bn) && (
                                <div className="text-xs text-[var(--text-muted)] truncate">
                                  {lesson.title_bn}
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--text-muted)]">
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Clock size={12} /> {lesson.minutes}m
                                </span>
                                {lesson.has_bn && (
                                  <span className="rounded-md bg-[var(--primary-soft)] text-[var(--primary)] px-1.5 py-0.5 text-[11px] font-semibold">
                                    বাংলা + EN
                                  </span>
                                )}
                                {lesson.question_count > 0 && (
                                  <span className="tabular-nums">{lesson.question_count} Qs</span>
                                )}
                              </div>
                            </div>
                            <ChevronRight size={18} className="text-[var(--text-muted)] shrink-0" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()
      ) : (
        /* -------------------------------------------------------
           Subjects Overview Grid
        ------------------------------------------------------- */
        <div className="space-y-5 min-w-0">
          {matchingLessonsSearch.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Direct Lesson Matches ({matchingLessonsSearch.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {matchingLessonsSearch.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => openLesson(l.id, l.subject_id)}
                    className="min-w-0 text-left rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 hover:border-[var(--primary)] transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-main)] truncate">
                        {l.title_en}
                      </div>
                      {cleanInlineBangla(l.title_en, l.title_bn) && (
                        <div className="text-xs text-[var(--text-muted)] truncate">{l.title_bn}</div>
                      )}
                    </div>
                    <ChevronRight size={15} className="text-[var(--text-muted)] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Subject Status Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Modules' },
                  { id: 'in_progress', label: 'In Progress' },
                  { id: 'unread', label: 'Unread' },
                  { id: 'completed', label: 'Completed' },
                ] as Array<{ id: SubjectStatusFilter; label: string }>
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSubjectStatus(st.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                    subjectStatus === st.id
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Showing {filteredSubjects.length} of {trackSubjects.length}
            </span>
          </div>

          {filteredSubjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--text-main)]">
                No matching modules found
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSubjectStatus('all');
                  setSearchQuery('');
                }}
              >
                Reset filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 min-w-0">
              {filteredSubjects.map((subj, idx) => {
                const stat = subjectStatsMap.get(subj.id) || {
                  total: subj.lesson_count,
                  done: 0,
                  minutes: 0,
                };
                const pct = stat.total > 0 ? Math.round((stat.done / stat.total) * 100) : 0;
                const isDone = stat.total > 0 && stat.done >= stat.total;
                const bankInfo = getSubjectBankCounts(subj);

                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => openSubject(subj.id)}
                    className={`min-w-0 text-left rounded-3xl border bg-[var(--surface)] p-5 flex flex-col justify-between gap-4 transition-all group ${
                      isDone
                        ? 'border-emerald-500/40 hover:border-emerald-500'
                        : 'border-[var(--border)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <span
                          className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl shrink-0 font-bold text-xs ${
                            isDone
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-[var(--primary-soft)] text-[var(--primary)]'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 size={19} />
                          ) : isCrashTrack ? (
                            <Flame size={19} />
                          ) : (
                            String(idx + 1).padStart(2, '0')
                          )}
                        </span>
                        <span className="rounded-full border border-[var(--border)] bg-[var(--background)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                          {stat.total} lessons
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors">
                          {subj.title_en}
                        </h3>
                        {cleanInlineBangla(subj.title_en, subj.title_bn) && (
                          <p className="text-xs text-[var(--text-muted)] mt-0.5">{subj.title_bn}</p>
                        )}
                      </div>

                      {subj.description && (
                        <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                          {subj.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 pt-3 border-t border-[var(--border)]">
                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                        <span>
                          {stat.done}/{stat.total} read · {Math.max(1, Math.round(stat.minutes / 60))}h est.
                        </span>
                        <span className="font-bold text-[var(--text-main)]">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isDone ? 'bg-emerald-500' : 'bg-[var(--primary)]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {(bankInfo.mcq > 0 || bankInfo.written > 0) && (
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] pt-0.5 tabular-nums">
                          <span>
                            {bankInfo.mcq.toLocaleString()} MCQs · {bankInfo.written.toLocaleString()} Written
                          </span>
                          <span className="font-semibold text-[var(--primary)] inline-flex items-center gap-0.5">
                            Open <ChevronRight size={12} />
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
