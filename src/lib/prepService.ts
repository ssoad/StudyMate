import { supabase } from './supabase';
import type {
  PrepCourseKey,
  PrepCourseMeta,
  PrepDashboardSummary,
  PrepDigest,
  PrepExamAttempt,
  PrepExamPaper,
  PrepExamPaperSummary,
  PrepGlobalSearchResults,
  PrepJobCircular,
  PrepLesson,
  PrepLessonMeta,
  PrepMcq,
  PrepMcqAttempt,
  PrepSubject,
  PrepSyllabusChapter,
  PrepVivaCard,
  PrepVivaCategory,
  PrepVivaProgress,
  PrepWrittenProgress,
  PrepWrittenQuestion,
} from '../types/prep';

const EMPTY_SUMMARY: PrepDashboardSummary = {
  signedIn: false,
  lessonsTotal: 0,
  mcqsTotal: 0,
  verifiedMcqsTotal: 0,
  writtenTotal: 0,
  papersTotal: 0,
  vivaTotal: 0,
  digestsTotal: 0,
  circularsTotal: 0,
  openCircularsCount: 0,
  officialPlansCount: 0,
  courses: [],
  lessonsRead: 0,
  mcqSolved: 0,
  mcqCorrect: 0,
  mcqMistakes: 0,
  mcqBookmarked: 0,
  writtenDone: 0,
  vivaMastered: 0,
  examAttemptsCount: 0,
  latestDigests: [],
  openCirculars: [],
  recentAttempts: [],
};

export const prepService = {
  async getDashboardSummary(): Promise<PrepDashboardSummary> {
    if (!supabase) return EMPTY_SUMMARY;
    try {
      const { data, error } = await supabase.rpc('prep_dashboard_summary');
      if (error || !data) return EMPTY_SUMMARY;
      return data as PrepDashboardSummary;
    } catch {
      return EMPTY_SUMMARY;
    }
  },

  async globalSearch(query: string, limit = 8): Promise<PrepGlobalSearchResults> {
    if (!supabase || query.trim().length < 2) {
      return { lessons: [], papers: [], circulars: [], viva: [] };
    }
    try {
      const { data, error } = await supabase.rpc('prep_global_search', { p_query: query.trim(), p_limit: limit });
      if (error || !data) return { lessons: [], papers: [], circulars: [], viva: [] };
      return data as PrepGlobalSearchResults;
    } catch {
      return { lessons: [], papers: [], circulars: [], viva: [] };
    }
  },

  // -------------------------------------------------------
  // Dynamic Prep Catalog & Study Library Tracks
  // -------------------------------------------------------
  async getCoursesMeta(): Promise<PrepCourseMeta[]> {
    if (!supabase) return [];
    try {
      const { data, error } = await supabase
        .from('prep_course_summaries')
        .select('*')
        .order('order_index', { ascending: true });
      if (error || !data) return [];
      return data as PrepCourseMeta[];
    } catch {
      return [];
    }
  },

  async getSubjects(courseKey?: PrepCourseKey): Promise<PrepSubject[]> {
    if (!supabase) return [];
    let q = supabase.from('prep_subjects').select('*').order('order_index', { ascending: true });
    if (courseKey) q = q.eq('course_key', courseKey);
    const { data, error } = await q;
    if (error || !data) return [];
    return data as PrepSubject[];
  },

  async getLessonsMeta(subjectId?: string, courseKey?: PrepCourseKey): Promise<PrepLessonMeta[]> {
    if (!supabase) return [];
    let q = supabase
      .from('prep_lessons')
      .select('id, subject_id, course_key, title_en, title_bn, order_index, minutes, question_count, has_bn')
      .order('order_index', { ascending: true });
    if (subjectId) q = q.eq('subject_id', subjectId);
    if (courseKey) q = q.eq('course_key', courseKey);
    const { data, error } = await q;
    if (error || !data) return [];
    return data as PrepLessonMeta[];
  },

  async getLesson(lessonId: string): Promise<PrepLesson | null> {
    if (!supabase) return null;
    const { data, error } = await supabase.from('prep_lessons').select('*').eq('id', lessonId).maybeSingle();
    if (error || !data) return null;
    return data as PrepLesson;
  },

  async getCompletedLessonIds(userId: string): Promise<Set<string>> {
    if (!supabase) return new Set();
    const { data } = await supabase
      .from('prep_lesson_progress')
      .select('lesson_id')
      .eq('user_id', userId)
      .eq('status', 'completed');
    return new Set((data ?? []).map((r: any) => String(r.lesson_id)));
  },

  async setLessonCompleted(userId: string, lessonId: string, completed: boolean, mode = 'in-depth'): Promise<boolean> {
    if (!supabase) return false;
    if (completed) {
      const { error } = await supabase.from('prep_lesson_progress').upsert({
        user_id: userId,
        lesson_id: lessonId,
        status: 'completed',
        last_mode: mode,
        updated_at: new Date().toISOString(),
      });
      return !error;
    } else {
      const { error } = await supabase
        .from('prep_lesson_progress')
        .delete()
        .eq('user_id', userId)
        .eq('lesson_id', lessonId);
      return !error;
    }
  },

  async getSyllabusChapters(subjectName?: string): Promise<PrepSyllabusChapter[]> {
    if (!supabase) return [];
    let q = supabase
      .from('prep_syllabus_chapters')
      .select('id, subject_id, subject_name, subject_desc, chapter_name, order_index, mcq_count, written_count')
      .order('subject_name', { ascending: true })
      .order('order_index', { ascending: true });
    if (subjectName && subjectName !== 'All') q = q.eq('subject_name', subjectName);
    const { data } = await q;
    return (data ?? []) as PrepSyllabusChapter[];
  },

  // -------------------------------------------------------
  // MCQ Practice Bank, Quiz Engine & Attempts
  // -------------------------------------------------------
  async getMcqSubjects(): Promise<string[]> {
    if (!supabase) return [];
    const { data } = await supabase.from('prep_syllabus_chapters').select('subject_name').order('subject_name', { ascending: true });
    const set = new Set<string>((data ?? []).map((r: any) => r.subject_name));
    return Array.from(set).sort();
  },

  async getMcqsPage(params: {
    subject?: string;
    chapter?: string;
    origin?: string;
    onlyVerified?: boolean;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ items: PrepMcq[]; total: number }> {
    if (!supabase) return { items: [], total: 0 };
    const page = Math.max(0, params.page ?? 0);
    const pageSize = params.pageSize ?? 25;
    const from = page * pageSize;
    const to = from + pageSize - 1;

    let q = supabase.from('prep_mcqs').select('*', { count: 'exact' });
    if (params.subject && params.subject !== 'All') q = q.eq('subject', params.subject);
    if (params.chapter && params.chapter !== 'All') q = q.eq('chapter', params.chapter);
    if (params.origin && params.origin !== 'all') q = q.eq('origin', params.origin);
    if (params.onlyVerified) q = q.eq('has_verified_answer', true);
    if (params.search && params.search.trim().length >= 2) {
      const term = params.search.trim();
      q = q.or(`question.ilike.%${term}%,section.ilike.%${term}%,chapter.ilike.%${term}%`);
    }
    q = q.order('has_verified_answer', { ascending: false }).order('id', { ascending: true }).range(from, to);

    const { data, count, error } = await q;
    if (error || !data) return { items: [], total: 0 };
    return { items: data as PrepMcq[], total: count ?? data.length };
  },

  async getMcqAttempts(userId: string, mcqIds?: string[]): Promise<Record<string, PrepMcqAttempt>> {
    if (!supabase) return {};
    let q = supabase.from('prep_mcq_attempts').select('*').eq('user_id', userId);
    if (mcqIds && mcqIds.length > 0) q = q.in('mcq_id', mcqIds.slice(0, 150));
    else q = q.order('updated_at', { ascending: false }).limit(500);
    const { data } = await q;
    const map: Record<string, PrepMcqAttempt> = {};
    for (const row of (data ?? []) as PrepMcqAttempt[]) {
      map[row.mcq_id] = row;
    }
    return map;
  },

  async getFilteredReviewMcqs(userId: string, filter: 'mistakes' | 'bookmarked'): Promise<{ items: PrepMcq[]; attempts: Record<string, PrepMcqAttempt> }> {
    if (!supabase) return { items: [], attempts: {} };
    let q = supabase.from('prep_mcq_attempts').select('*').eq('user_id', userId);
    q = filter === 'mistakes' ? q.eq('is_mistake', true) : q.eq('is_bookmarked', true);
    const { data: attRows } = await q.order('updated_at', { ascending: false }).limit(120);
    const rows = (attRows ?? []) as PrepMcqAttempt[];
    if (rows.length === 0) return { items: [], attempts: {} };

    const ids = rows.map((r) => r.mcq_id);
    const { data: mcqs } = await supabase.from('prep_mcqs').select('*').in('id', ids);
    const attempts: Record<string, PrepMcqAttempt> = {};
    for (const r of rows) attempts[r.mcq_id] = r;
    return { items: (mcqs ?? []) as PrepMcq[], attempts };
  },

  async recordMcqAttempt(
    userId: string,
    mcqId: string,
    selectedOption: string | null,
    isCorrect: boolean | null,
    prevAttempt?: PrepMcqAttempt
  ): Promise<PrepMcqAttempt | null> {
    if (!supabase) return null;
    const payload = {
      user_id: userId,
      mcq_id: mcqId,
      selected_option: selectedOption,
      is_correct: isCorrect,
      is_mistake: isCorrect === false,
      is_bookmarked: prevAttempt?.is_bookmarked ?? false,
      attempts_count: (prevAttempt?.attempts_count ?? 0) + 1,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase.from('prep_mcq_attempts').upsert(payload).select().maybeSingle();
    if (error) return null;
    return (data as PrepMcqAttempt | null) ?? payload;
  },

  async toggleMcqBookmark(userId: string, mcqId: string, nextBookmarked: boolean, prevAttempt?: PrepMcqAttempt): Promise<PrepMcqAttempt | null> {
    if (!supabase) return null;
    const payload = {
      user_id: userId,
      mcq_id: mcqId,
      selected_option: prevAttempt?.selected_option ?? null,
      is_correct: prevAttempt?.is_correct ?? null,
      is_mistake: prevAttempt?.is_mistake ?? false,
      is_bookmarked: nextBookmarked,
      attempts_count: prevAttempt?.attempts_count ?? 0,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase.from('prep_mcq_attempts').upsert(payload).select().maybeSingle();
    if (error) return null;
    return (data as PrepMcqAttempt | null) ?? payload;
  },

  async generateCustomQuiz(params: {
    subject?: string;
    chapter?: string;
    origin?: string;
    onlyVerified?: boolean;
    limit?: number;
  }): Promise<PrepMcq[]> {
    if (!supabase) return [];
    const { data, error } = await supabase.rpc('prep_generate_quiz', {
      p_subject: params.subject && params.subject !== 'All' ? params.subject : null,
      p_chapter: params.chapter && params.chapter !== 'All' ? params.chapter : null,
      p_origin: params.origin && params.origin !== 'all' ? params.origin : null,
      p_only_verified: params.onlyVerified ?? true,
      p_limit: params.limit ?? 20,
    });
    if (error || !data) return [];
    return (data as any[]).map((r) => ({
      ...r,
      options: r.options ?? {},
      explanation: r.explanation ?? '',
    })) as PrepMcq[];
  },

  // -------------------------------------------------------
  // Written Questions
  // -------------------------------------------------------
  async getWrittenPage(params: {
    subject?: string;
    hasAnswerOnly?: boolean;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ items: PrepWrittenQuestion[]; total: number }> {
    if (!supabase) return { items: [], total: 0 };
    const page = Math.max(0, params.page ?? 0);
    const pageSize = params.pageSize ?? 20;
    const from = page * pageSize;
    const to = from + pageSize - 1;

    let q = supabase.from('prep_written_questions').select('*', { count: 'exact' });
    if (params.subject && params.subject !== 'All') q = q.eq('subject', params.subject);
    if (params.hasAnswerOnly) q = q.eq('has_answer', true);
    if (params.search && params.search.trim().length >= 2) {
      const t = params.search.trim();
      q = q.or(`question.ilike.%${t}%,topic.ilike.%${t}%,chapter.ilike.%${t}%,section.ilike.%${t}%`);
    }
    q = q.order('has_answer', { ascending: false }).order('id', { ascending: true }).range(from, to);

    const { data, count, error } = await q;
    if (error || !data) return { items: [], total: 0 };
    return { items: data as PrepWrittenQuestion[], total: count ?? data.length };
  },

  async getWrittenProgress(userId: string, qIds: string[]): Promise<Record<string, PrepWrittenProgress>> {
    if (!supabase || qIds.length === 0) return {};
    const { data } = await supabase
      .from('prep_written_progress')
      .select('*')
      .eq('user_id', userId)
      .in('question_id', qIds.slice(0, 100));
    const map: Record<string, PrepWrittenProgress> = {};
    for (const r of (data ?? []) as PrepWrittenProgress[]) map[r.question_id] = r;
    return map;
  },

  async saveWrittenProgress(userId: string, questionId: string, updates: Partial<PrepWrittenProgress>): Promise<void> {
    if (!supabase) return;
    await supabase.from('prep_written_progress').upsert({
      user_id: userId,
      question_id: questionId,
      is_done: updates.is_done ?? false,
      is_bookmarked: updates.is_bookmarked ?? false,
      user_notes: updates.user_notes ?? '',
      updated_at: new Date().toISOString(),
    });
  },

  // -------------------------------------------------------
  // Past Exam Papers & Live Mock Models
  // -------------------------------------------------------
  async getExamPapers(params: {
    sourceKind?: 'past_paper' | 'live_mock' | 'all';
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ items: PrepExamPaperSummary[]; total: number; error?: string }> {
    if (!supabase) return { items: [], total: 0 };
    const page = Math.max(0, params.page ?? 0);
    const pageSize = params.pageSize ?? 24;
    const from = page * pageSize;
    const to = from + pageSize - 1;

    let q = supabase
      .from('prep_exam_papers')
      .select('paper_key, source_kind, title, organization, year, duration_minutes, max_marks, negative_mark, mcq_count, written_count, subjects, starts_at, ends_at', {
        count: 'exact',
      });
    if (params.sourceKind && params.sourceKind !== 'all') q = q.eq('source_kind', params.sourceKind);
    if (params.search && params.search.trim().length >= 2) {
      const t = params.search.trim();
      q = q.or(`title.ilike.%${t}%,organization.ilike.%${t}%`);
    }
    q = q.order('year', { ascending: false, nullsFirst: false }).order('mcq_count', { ascending: false }).range(from, to);

    try {
      const { data, count, error } = await q;
      if (error || !data) {
        return { items: [], total: 0, error: error?.message || 'Failed to load exam papers.' };
      }
      return { items: data as PrepExamPaperSummary[], total: count ?? data.length };
    } catch (err) {
      return {
        items: [],
        total: 0,
        error: err instanceof Error ? err.message : 'Failed to load exam papers.',
      };
    }
  },

  async getExamPaper(paperKey: string): Promise<PrepExamPaper | null> {
    if (!supabase) return null;
    const { data, error } = await supabase.from('prep_exam_papers').select('*').eq('paper_key', paperKey).maybeSingle();
    if (error || !data) return null;
    return data as PrepExamPaper;
  },

  async saveExamAttempt(attempt: Omit<PrepExamAttempt, 'id' | 'completed_at'> & { user_id: string }): Promise<PrepExamAttempt | null> {
    if (!supabase) return null;
    const { data, error } = await supabase.from('prep_exam_attempts').insert(attempt).select().maybeSingle();
    if (error) return null;
    return (data as PrepExamAttempt | null) ?? null;
  },

  async getMyExamAttempts(userId: string): Promise<PrepExamAttempt[]> {
    if (!supabase) return [];
    const { data } = await supabase
      .from('prep_exam_attempts')
      .select('id, source_kind, paper_key, title, total_questions, answered_count, correct_count, wrong_count, score, max_marks, duration_seconds, completed_at')
      .eq('user_id', userId)
      .order('completed_at', { ascending: false })
      .limit(30);
    return (data ?? []) as PrepExamAttempt[];
  },

  // -------------------------------------------------------
  // Viva Flashcards
  // -------------------------------------------------------
  async getVivaCategories(): Promise<PrepVivaCategory[]> {
    if (!supabase) return [];
    const { data } = await supabase.from('prep_viva_categories').select('*').order('order_index', { ascending: true });
    return (data ?? []) as PrepVivaCategory[];
  },

  async getVivaCards(categoryKey?: string, difficulty?: string): Promise<PrepVivaCard[]> {
    if (!supabase) return [];
    let q = supabase.from('prep_viva_cards').select('*').order('order_index', { ascending: true });
    if (categoryKey && categoryKey !== 'all') q = q.eq('category_key', categoryKey);
    if (difficulty && difficulty !== 'all') q = q.eq('difficulty', difficulty);
    const { data } = await q;
    return (data ?? []) as PrepVivaCard[];
  },

  async getVivaProgress(userId: string): Promise<Record<string, PrepVivaProgress>> {
    if (!supabase) return {};
    const { data } = await supabase.from('prep_viva_progress').select('*').eq('user_id', userId);
    const map: Record<string, PrepVivaProgress> = {};
    for (const r of (data ?? []) as PrepVivaProgress[]) map[r.card_id] = r;
    return map;
  },

  async setVivaCardStatus(
    userId: string,
    cardId: string,
    status: 'learning' | 'mastered',
    isBookmarked = false
  ): Promise<void> {
    if (!supabase) return;
    await supabase.from('prep_viva_progress').upsert({
      user_id: userId,
      card_id: cardId,
      status,
      is_bookmarked: isBookmarked,
      updated_at: new Date().toISOString(),
    });
  },

  // -------------------------------------------------------
  // Daily News Digests & Job Circulars
  // -------------------------------------------------------
  async getDigests(): Promise<PrepDigest[]> {
    if (!supabase) return [];
    const { data } = await supabase.from('prep_digests').select('*').order('digest_date', { ascending: false });
    return (data ?? []) as PrepDigest[];
  },

  async getCirculars(onlyOpen = false): Promise<PrepJobCircular[]> {
    if (!supabase) return [];
    let q = supabase
      .from('prep_job_circulars')
      .select('*')
      .order('is_open', { ascending: false })
      .order('published_at', { ascending: false, nullsFirst: false });
    if (onlyOpen) q = q.eq('is_open', true);
    const { data } = await q;
    return (data ?? []) as PrepJobCircular[];
  },

  // -------------------------------------------------------
  // Study Plan Workspace Helpers (Slices, Lessons, Weighted Mocks)
  // -------------------------------------------------------
  async getMcqsSlice(params: {
    chapter?: string;
    subject?: string;
    offset?: number;
    limit?: number;
    origin?: string;
  }): Promise<PrepMcq[]> {
    if (!supabase) return [];
    const offset = Math.max(0, params.offset ?? 0);
    const limit = Math.max(1, Math.min(60, params.limit ?? 30));
    const run = async (useChapter: boolean, onlyVerified: boolean, fromOffset: number) => {
      let q = supabase!.from('prep_mcqs').select('*');
      if (useChapter && params.chapter) q = q.eq('chapter', params.chapter);
      else if (params.subject && params.subject !== 'All') q = q.eq('subject', params.subject);
      if (params.origin && params.origin !== 'all') q = q.eq('origin', params.origin);
      if (onlyVerified) q = q.eq('has_verified_answer', true).not('correct_option', 'is', null);
      q = q.order('has_verified_answer', { ascending: false }).order('id', { ascending: true });
      const { data } = await q.range(fromOffset, fromOffset + limit - 1);
      return (data ?? []) as PrepMcq[];
    };
    const countVerified = async (useChapter: boolean) => {
      let q = supabase!.from('prep_mcqs').select('id', { count: 'exact', head: true })
        .eq('has_verified_answer', true).not('correct_option', 'is', null);
      if (useChapter && params.chapter) q = q.eq('chapter', params.chapter);
      else if (params.subject && params.subject !== 'All') q = q.eq('subject', params.subject);
      if (params.origin && params.origin !== 'all') q = q.eq('origin', params.origin);
      const { count } = await q;
      return count ?? 0;
    };

    const hasChap = Boolean(params.chapter);
    const verifiedChapCnt = hasChap ? await countVerified(true) : 0;
    if (hasChap && verifiedChapCnt > 0) {
      const wrapped = verifiedChapCnt > limit ? offset % verifiedChapCnt : 0;
      const items = await run(true, true, wrapped);
      if (items.length > 0) return items;
    }

    const verifiedSubjCnt = params.subject && params.subject !== 'All' ? await countVerified(false) : 0;
    if (!hasChap && verifiedSubjCnt > 0) {
      const wrapped = verifiedSubjCnt > limit ? offset % verifiedSubjCnt : 0;
      const items = await run(false, true, wrapped);
      if (items.length > 0) return items;
    }

    // Fallback to all chapter/subject MCQs when no verified keys exist
    let items = hasChap ? await run(true, false, offset) : await run(false, false, offset);
    if (items.length === 0 && offset > 0) {
      items = await run(hasChap, false, 0);
    }
    if (items.length === 0 && hasChap && params.subject) {
      if (verifiedSubjCnt > 0) items = await run(false, true, offset % verifiedSubjCnt);
      else items = await run(false, false, 0);
    }
    return items;
  },

  async getWrittenSlice(params: {
    chapter?: string;
    subject?: string;
    offset?: number;
    limit?: number;
  }): Promise<PrepWrittenQuestion[]> {
    if (!supabase) return [];
    const offset = Math.max(0, params.offset ?? 0);
    const limit = Math.max(1, Math.min(30, params.limit ?? 6));
    const run = async (filterField: 'chapter' | 'subject', val: string, from: number, requireBody: boolean) => {
      let q = supabase!
        .from('prep_written_questions')
        .select('*')
        .eq(filterField, val);
      if (requireBody) {
        q = q.or('body.neq.,model_answer.neq.');
      }
      const { data } = await q
        .order('has_answer', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + limit - 1);
      return (data ?? []) as PrepWrittenQuestion[];
    };

    let items: PrepWrittenQuestion[] = [];
    if (params.chapter) {
      items = await run('chapter', params.chapter, offset, true);
      if (items.length === 0 && offset > 0) items = await run('chapter', params.chapter, 0, true);
      if (items.length === 0) items = await run('chapter', params.chapter, offset, false);
      if (items.length === 0 && offset > 0) items = await run('chapter', params.chapter, 0, false);
    }
    if (items.length === 0 && params.subject && params.subject !== 'All') {
      items = await run('subject', params.subject, offset, true);
      if (items.length === 0 && offset > 0) items = await run('subject', params.subject, 0, true);
      if (items.length === 0) items = await run('subject', params.subject, 0, false);
    }
    return items;
  },

  async getLessonsByIdsOrChapter(lessonIds: string[], chapterName?: string): Promise<PrepLessonMeta[]> {
    if (!supabase) return [];
    const cols = 'id, subject_id, course_key, title_en, title_bn, order_index, minutes, question_count, has_bn';
    if (lessonIds.length > 0) {
      const { data } = await supabase
        .from('prep_lessons')
        .select(cols)
        .in('id', lessonIds.slice(0, 12))
        .order('order_index', { ascending: true });
      if (data && data.length > 0) return data as PrepLessonMeta[];
    }
    if (chapterName) {
      const { data } = await supabase
        .from('prep_lessons')
        .select(cols)
        .eq('course_key', 'learn')
        .ilike('title_en', `%${chapterName.split('&')[0].trim()}%`)
        .order('order_index', { ascending: true })
        .limit(6);
      if (data && data.length > 0) return data as PrepLessonMeta[];
    }
    return [];
  },

  async generateWeightedMock(params: {
    sectionMix?: Array<{ name: string; pct: number }>;
    totalQuestions?: number;
  }): Promise<PrepMcq[]> {
    const total = Math.max(10, Math.min(100, params.totalQuestions ?? 40));
    const mix = params.sectionMix && params.sectionMix.length > 0
      ? params.sectionMix
      : [{ name: 'All', pct: 100 }];

    const mapSectionToSubject = (name: string): string => {
      const lower = name.toLowerCase();
      if (lower.includes('math')) return 'Mathematics';
      if (lower === 'gk' || lower.includes('general knowledge')) return 'General Knowledge';
      if (lower.includes('bangla')) return 'Bangla';
      if (lower.includes('english')) return 'English';
      if (lower.includes('writing') || lower.includes('translation')) return 'English';
      if (lower === 'it' || lower.includes('ict')) return 'All';
      return 'All';
    };

    const rawBuckets = await Promise.all(
      mix.map(async (item) => {
        const count = Math.max(2, Math.round((item.pct / 100) * total));
        const subj = mapSectionToSubject(item.name);
        return this.generateCustomQuiz({ subject: subj, onlyVerified: true, limit: count });
      })
    );

    const seen = new Set<string>();
    const combined: PrepMcq[] = [];
    for (const bucket of rawBuckets) {
      for (const q of bucket) {
        if (!seen.has(q.id)) {
          seen.add(q.id);
          combined.push(q);
        }
      }
    }
    if (combined.length < total) {
      const filler = await this.generateCustomQuiz({ subject: 'All', onlyVerified: true, limit: Math.min(100, total - combined.length + 35) });
      for (const q of filler) {
        if (!seen.has(q.id) && combined.length < total) {
          seen.add(q.id);
          combined.push(q);
        }
      }
    }
    return combined.slice(0, total);
  },
};
