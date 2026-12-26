export type PrepCourseKey = string;

export interface PrepCourseMeta {
  key: string;
  title: string;
  short_title: string;
  hero_title: string;
  description: string;
  icon_name: 'book' | 'flame' | 'sparkles' | string;
  badge_tone: 'primary' | 'warning' | 'neutral' | string;
  is_crash: boolean;
  show_in_nav: boolean;
  is_active: boolean;
  order_index: number;
  subject_count: number;
  lesson_count: number;
  linked_question_count: number;
}

export interface PrepSubject {
  id: string;
  course_key: PrepCourseKey;
  slug: string;
  title_en: string;
  title_bn: string;
  description: string;
  bank_name?: string | null;
  order_index: number;
  lesson_count: number;
  mcq_count: number;
  written_count: number;
}

export interface PrepLinkedChapter {
  name?: string;
  count?: number;
  mcq?: number;
  written?: number;
  papers?: number;
  last?: { name?: string };
}

export interface PrepLinkedQuestion {
  id: string;
  kind?: 'mcq' | 'written' | string;
  q: string;
  opts?: Record<string, string> | null;
  ans?: string;
  explanation?: string;
  paper?: { name?: string; slug?: string; year?: number };
}

export interface PrepLessonMeta {
  id: string;
  subject_id: string;
  course_key: PrepCourseKey;
  title_en: string;
  title_bn: string;
  order_index: number;
  minutes: number;
  question_count: number;
  has_bn: boolean;
}

export interface PrepLesson extends PrepLessonMeta {
  body_en: string;
  body_bn: string;
  short_en: string;
  short_bn: string;
  bullets_en: string;
  bullets_bn: string;
  linked_chapters: Record<string, PrepLinkedChapter>;
  linked_questions: PrepLinkedQuestion[];
}

export interface PrepSyllabusChapter {
  id: string;
  subject_id: string;
  subject_name: string;
  subject_desc: string;
  chapter_name: string;
  order_index: number;
  mcq_count: number;
  written_count: number;
}

export interface PrepMcq {
  id: string;
  subject: string;
  chapter: string;
  chapter_id?: string;
  section: string;
  origin: 'exam' | 'exercise' | string;
  question: string;
  options: Record<string, string>;
  correct_option?: string | null;
  explanation: string;
  sources?: string[];
  pages?: string;
  has_verified_answer: boolean;
}

export interface PrepMcqAttempt {
  user_id: string;
  mcq_id: string;
  selected_option: string | null;
  is_correct: boolean | null;
  is_mistake: boolean;
  is_bookmarked: boolean;
  attempts_count: number;
  updated_at?: string;
}

export interface PrepWrittenQuestion {
  id: string;
  subject: string;
  chapter: string;
  topic: string;
  section: string;
  origin: string;
  question: string;
  body: string;
  model_answer: string;
  has_answer: boolean;
}

export interface PrepWrittenProgress {
  user_id: string;
  question_id: string;
  is_done: boolean;
  is_bookmarked: boolean;
  user_notes: string;
  updated_at?: string;
}

export interface PrepExamPaperSummary {
  paper_key: string;
  source_kind: 'past_paper' | 'live_mock';
  title: string;
  organization: string;
  year?: number | null;
  duration_minutes: number;
  max_marks: number;
  negative_mark: number;
  mcq_count: number;
  written_count: number;
  subjects: string[];
  starts_at?: string | null;
  ends_at?: string | null;
}

export interface PrepExamPaperMcq {
  id: string;
  q: string;
  opts: Record<string, string>;
  ans?: string;
  explanation?: string;
  subject?: string;
}

export interface PrepExamPaperWritten {
  id: string;
  q: string;
  subject?: string;
  topic?: string;
}

export interface PrepExamPaper extends PrepExamPaperSummary {
  mcqs: PrepExamPaperMcq[];
  written: PrepExamPaperWritten[];
}

export interface PrepExamAttempt {
  id: string;
  user_id?: string;
  source_kind: 'past_paper' | 'live_mock' | 'custom_quiz';
  paper_key: string;
  title: string;
  total_questions: number;
  answered_count?: number;
  correct_count: number;
  wrong_count: number;
  score: number;
  max_marks: number;
  duration_seconds?: number;
  answers?: Record<string, string>;
  completed_at: string;
}

export interface PrepVivaCategory {
  key: string;
  name_en: string;
  name_bn: string;
  total_count: number;
  order_index: number;
}

export interface PrepVivaCard {
  id: string;
  category_key: string;
  difficulty: 'easy' | 'medium' | 'hard' | string;
  posts: string[];
  q_en: string;
  q_bn: string;
  a_en: string;
  a_bn: string;
  tip_en: string;
  tip_bn: string;
  followups: string[];
  sources: Array<{ title?: string; url?: string } | string>;
  order_index: number;
}

export interface PrepVivaProgress {
  user_id: string;
  card_id: string;
  status: 'learning' | 'mastered';
  is_bookmarked: boolean;
  updated_at?: string;
}

export interface PrepDigest {
  digest_date: string;
  title: string;
  pages: number;
  file_size?: number;
  file_size_label: string;
  pdf_url: string;
  cover_url: string;
  uploaded_at?: string;
}

export interface PrepCircularFile {
  label: string;
  url: string;
  source?: string;
  is_local?: boolean;
}

export interface PrepCircularTimelineItem {
  kind: string;
  title: string;
  state: string;
  start?: string | null;
  end?: string | null;
  note?: string;
  panel?: string;
  source_url?: string;
  files?: PrepCircularFile[];
}

export interface PrepJobCircular {
  slug: string;
  title: string;
  org_name: string;
  org_full_name: string;
  org_sector: string;
  org_initials: string;
  grade: string;
  bucket: string;
  vacancies: string;
  is_open: boolean;
  status_title: string;
  status_tone: string;
  deadline_at?: string | null;
  published_at?: string | null;
  summary: string;
  facts: Array<{ label: string; value: string }>;
  eligibility: Record<string, any>;
  apply_info: { where?: string; url?: string; fee?: string; need?: string[] };
  timeline: PrepCircularTimelineItem[];
  pdf_files: PrepCircularFile[];
}

export interface PrepDashboardSummary {
  signedIn: boolean;
  lessonsTotal: number;
  mcqsTotal: number;
  verifiedMcqsTotal: number;
  writtenTotal: number;
  papersTotal: number;
  pastPapersTotal?: number;
  liveMocksTotal?: number;
  vivaTotal: number;
  digestsTotal: number;
  circularsTotal?: number;
  openCircularsCount: number;
  officialPlansCount: number;
  courses?: PrepCourseMeta[];
  lessonsRead: number;
  mcqSolved: number;
  mcqCorrect: number;
  mcqMistakes: number;
  mcqBookmarked: number;
  writtenDone: number;
  vivaMastered: number;
  examAttemptsCount: number;
  latestDigests: PrepDigest[];
  openCirculars: Array<{
    slug: string;
    title: string;
    org_name: string;
    org_sector: string;
    org_initials: string;
    status_title: string;
    status_tone: string;
    deadline_at?: string | null;
  }>;
  recentAttempts: PrepExamAttempt[];
}

export interface PrepGlobalSearchResults {
  lessons: Array<{
    id: string;
    subject_id: string;
    course_key: PrepCourseKey;
    title_en: string;
    title_bn: string;
    minutes: number;
  }>;
  papers: Array<{
    paper_key: string;
    source_kind: 'past_paper' | 'live_mock';
    title: string;
    organization: string;
    year?: number | null;
    mcq_count: number;
    written_count: number;
  }>;
  circulars: Array<{
    slug: string;
    title: string;
    org_name: string;
    status_title: string;
    is_open: boolean;
  }>;
  viva: Array<{
    id: string;
    category_key: string;
    difficulty: string;
    q_en: string;
    q_bn: string;
  }>;
}
