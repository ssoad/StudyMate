-- =======================================================
-- StudyMate: ARBS Prep Hub, Practice Banks, Circulars, Digests & User Progress Models
-- (2026-12-08)
--
-- Depends on 20261113_security_hardening.sql (app.uid(), app.is_admin(), app.is_service()).
-- Idempotent: safe to run more than once.
-- Apply with:
--   docker exec -i study-mate-db psql -U postgres -d studymate < supabase/migrations/20261208_prep_hub_and_models.sql
-- =======================================================

BEGIN;

-- =======================================================
-- 1. Prep Library: Subjects & Bilingual Lessons (/learn & AD ICT Crash Course)
-- =======================================================
CREATE TABLE IF NOT EXISTS public.prep_subjects (
  id            text PRIMARY KEY,
  course_key    text NOT NULL DEFAULT 'learn' CHECK (course_key IN ('learn', 'bb-ad-ict')),
  slug          text NOT NULL DEFAULT '',
  title_en      text NOT NULL,
  title_bn      text NOT NULL DEFAULT '',
  description   text NOT NULL DEFAULT '',
  order_index   integer NOT NULL DEFAULT 0,
  lesson_count  integer NOT NULL DEFAULT 0,
  mcq_count     integer NOT NULL DEFAULT 0,
  written_count integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prep_subjects_course_idx ON public.prep_subjects (course_key, order_index);

CREATE TABLE IF NOT EXISTS public.prep_lessons (
  id               text PRIMARY KEY,
  subject_id       text NOT NULL REFERENCES public.prep_subjects(id) ON DELETE CASCADE,
  course_key       text NOT NULL DEFAULT 'learn' CHECK (course_key IN ('learn', 'bb-ad-ict')),
  title_en         text NOT NULL,
  title_bn         text NOT NULL DEFAULT '',
  order_index      integer NOT NULL DEFAULT 0,
  minutes          integer NOT NULL DEFAULT 30,
  body_en          text NOT NULL DEFAULT '',
  body_bn          text NOT NULL DEFAULT '',
  short_en         text NOT NULL DEFAULT '',
  short_bn         text NOT NULL DEFAULT '',
  bullets_en       text NOT NULL DEFAULT '',
  bullets_bn       text NOT NULL DEFAULT '',
  linked_chapters  jsonb NOT NULL DEFAULT '{}'::jsonb,
  linked_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  question_count   integer NOT NULL DEFAULT 0,
  has_bn           boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prep_lessons_subject_idx ON public.prep_lessons (course_key, subject_id, order_index);

-- =======================================================
-- 2. Syllabus Chapter Tree (maps subjects -> chapters -> question IDs)
-- =======================================================
CREATE TABLE IF NOT EXISTS public.prep_syllabus_chapters (
  id            text PRIMARY KEY,
  subject_id    text NOT NULL DEFAULT '',
  subject_name  text NOT NULL,
  subject_desc  text NOT NULL DEFAULT '',
  chapter_name  text NOT NULL,
  order_index   integer NOT NULL DEFAULT 0,
  mcq_count     integer NOT NULL DEFAULT 0,
  written_count integer NOT NULL DEFAULT 0,
  mcq_ids       jsonb NOT NULL DEFAULT '[]'::jsonb,
  written_ids   jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS prep_syllabus_subject_idx ON public.prep_syllabus_chapters (subject_name, order_index);

-- =======================================================
-- 3. Practice Banks: MCQs (20,398+) & Written Questions (7,283+)
-- =======================================================
CREATE TABLE IF NOT EXISTS public.prep_mcqs (
  id                  text PRIMARY KEY,
  subject             text NOT NULL,
  chapter             text NOT NULL DEFAULT '',
  chapter_id          text NOT NULL DEFAULT '',
  section             text NOT NULL DEFAULT '',
  origin              text NOT NULL DEFAULT 'exercise',
  question            text NOT NULL,
  options             jsonb NOT NULL DEFAULT '{}'::jsonb,
  correct_option      text,
  explanation         text NOT NULL DEFAULT '',
  sources             jsonb NOT NULL DEFAULT '[]'::jsonb,
  pages               text NOT NULL DEFAULT '',
  has_verified_answer boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prep_mcqs_subject_idx ON public.prep_mcqs (subject, origin, has_verified_answer);
CREATE INDEX IF NOT EXISTS prep_mcqs_chapter_idx ON public.prep_mcqs (chapter_id);

CREATE TABLE IF NOT EXISTS public.prep_written_questions (
  id           text PRIMARY KEY,
  subject      text NOT NULL,
  chapter      text NOT NULL DEFAULT '',
  topic        text NOT NULL DEFAULT '',
  section      text NOT NULL DEFAULT '',
  origin       text NOT NULL DEFAULT 'exam',
  question     text NOT NULL,
  body         text NOT NULL DEFAULT '',
  model_answer text NOT NULL DEFAULT '',
  has_answer   boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prep_written_subject_idx ON public.prep_written_questions (subject, origin, has_answer);

-- =======================================================
-- 4. Past Exam Papers & Live Mock Models (397+ full papers)
-- =======================================================
CREATE TABLE IF NOT EXISTS public.prep_exam_papers (
  paper_key        text PRIMARY KEY,
  source_kind      text NOT NULL DEFAULT 'past_paper' CHECK (source_kind IN ('past_paper', 'live_mock')),
  title            text NOT NULL,
  organization     text NOT NULL DEFAULT '',
  year             integer,
  duration_minutes integer NOT NULL DEFAULT 60,
  max_marks        integer NOT NULL DEFAULT 100,
  negative_mark    numeric NOT NULL DEFAULT 0.25,
  mcq_count        integer NOT NULL DEFAULT 0,
  written_count    integer NOT NULL DEFAULT 0,
  subjects         jsonb NOT NULL DEFAULT '[]'::jsonb,
  mcqs             jsonb NOT NULL DEFAULT '[]'::jsonb,
  written          jsonb NOT NULL DEFAULT '[]'::jsonb,
  starts_at        timestamptz,
  ends_at          timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prep_exam_papers_kind_idx ON public.prep_exam_papers (source_kind, year DESC NULLS LAST, title);

-- =======================================================
-- 5. Viva Board Q&A Flashcards (9 categories, 250 cards)
-- =======================================================
CREATE TABLE IF NOT EXISTS public.prep_viva_categories (
  key         text PRIMARY KEY,
  name_en     text NOT NULL,
  name_bn     text NOT NULL DEFAULT '',
  total_count integer NOT NULL DEFAULT 0,
  order_index integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.prep_viva_cards (
  id           text PRIMARY KEY,
  category_key text NOT NULL REFERENCES public.prep_viva_categories(key) ON DELETE CASCADE,
  difficulty   text NOT NULL DEFAULT 'medium',
  posts        jsonb NOT NULL DEFAULT '[]'::jsonb,
  q_en         text NOT NULL,
  q_bn         text NOT NULL DEFAULT '',
  a_en         text NOT NULL,
  a_bn         text NOT NULL DEFAULT '',
  tip_en       text NOT NULL DEFAULT '',
  tip_bn       text NOT NULL DEFAULT '',
  followups    jsonb NOT NULL DEFAULT '[]'::jsonb,
  sources      jsonb NOT NULL DEFAULT '[]'::jsonb,
  order_index  integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS prep_viva_cards_cat_idx ON public.prep_viva_cards (category_key, order_index);

-- =======================================================
-- 6. Daily News Digests & Job Circulars
-- =======================================================
CREATE TABLE IF NOT EXISTS public.prep_digests (
  digest_date     date PRIMARY KEY,
  title           text NOT NULL,
  pages           integer NOT NULL DEFAULT 0,
  file_size       bigint NOT NULL DEFAULT 0,
  file_size_label text NOT NULL DEFAULT '',
  pdf_url         text NOT NULL,
  cover_url       text NOT NULL,
  uploaded_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.prep_job_circulars (
  slug          text PRIMARY KEY,
  title         text NOT NULL,
  org_name      text NOT NULL DEFAULT '',
  org_full_name text NOT NULL DEFAULT '',
  org_sector    text NOT NULL DEFAULT 'govt',
  org_initials  text NOT NULL DEFAULT '',
  grade         text NOT NULL DEFAULT '',
  bucket        text NOT NULL DEFAULT '',
  vacancies     text NOT NULL DEFAULT '',
  is_open       boolean NOT NULL DEFAULT false,
  status_title  text NOT NULL DEFAULT '',
  status_tone   text NOT NULL DEFAULT 'idle',
  deadline_at   timestamptz,
  published_at  timestamptz,
  summary       text NOT NULL DEFAULT '',
  facts         jsonb NOT NULL DEFAULT '[]'::jsonb,
  eligibility   jsonb NOT NULL DEFAULT '{}'::jsonb,
  apply_info    jsonb NOT NULL DEFAULT '{}'::jsonb,
  timeline      jsonb NOT NULL DEFAULT '[]'::jsonb,
  pdf_files     jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS prep_circulars_open_idx ON public.prep_job_circulars (is_open DESC, published_at DESC NULLS LAST);

-- =======================================================
-- 7. Per-User Prep Progress, Mistake Bank, Bookmarks & Mock Attempts
-- =======================================================
CREATE TABLE IF NOT EXISTS public.prep_lesson_progress (
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lesson_id  text NOT NULL REFERENCES public.prep_lessons(id) ON DELETE CASCADE,
  status     text NOT NULL DEFAULT 'completed' CHECK (status IN ('in_progress', 'completed')),
  last_mode  text NOT NULL DEFAULT 'in-depth',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS public.prep_mcq_attempts (
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mcq_id          text NOT NULL REFERENCES public.prep_mcqs(id) ON DELETE CASCADE,
  selected_option text,
  is_correct      boolean,
  is_mistake      boolean NOT NULL DEFAULT false,
  is_bookmarked   boolean NOT NULL DEFAULT false,
  attempts_count  integer NOT NULL DEFAULT 1,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, mcq_id)
);
CREATE INDEX IF NOT EXISTS prep_mcq_attempts_user_idx ON public.prep_mcq_attempts (user_id, is_mistake, is_bookmarked);

CREATE TABLE IF NOT EXISTS public.prep_written_progress (
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id   text NOT NULL REFERENCES public.prep_written_questions(id) ON DELETE CASCADE,
  is_done       boolean NOT NULL DEFAULT false,
  is_bookmarked boolean NOT NULL DEFAULT false,
  user_notes    text NOT NULL DEFAULT '',
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.prep_exam_attempts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_kind      text NOT NULL DEFAULT 'custom_quiz' CHECK (source_kind IN ('past_paper', 'live_mock', 'custom_quiz')),
  paper_key        text NOT NULL DEFAULT '',
  title            text NOT NULL,
  total_questions  integer NOT NULL DEFAULT 0,
  answered_count   integer NOT NULL DEFAULT 0,
  correct_count    integer NOT NULL DEFAULT 0,
  wrong_count      integer NOT NULL DEFAULT 0,
  score            numeric NOT NULL DEFAULT 0,
  max_marks        numeric NOT NULL DEFAULT 100,
  duration_seconds integer NOT NULL DEFAULT 0,
  answers          jsonb NOT NULL DEFAULT '{}'::jsonb,
  completed_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prep_exam_attempts_user_idx ON public.prep_exam_attempts (user_id, completed_at DESC);

CREATE TABLE IF NOT EXISTS public.prep_viva_progress (
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  card_id       text NOT NULL REFERENCES public.prep_viva_cards(id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'learning' CHECK (status IN ('learning', 'mastered')),
  is_bookmarked boolean NOT NULL DEFAULT false,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, card_id)
);

-- =======================================================
-- 8. Row Level Security & Least-Privilege Grants
--    Policy matches user preference:
--    - Job circulars browseable by anyone (web_anon + authenticated)
--    - Prep Library, MCQs, Written, Past/Live Exams, Viva, Digests free for signed-in users
--    - Personal progress/attempts scoped strictly to owner (user_id = app.uid())
-- =======================================================
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'prep_subjects', 'prep_lessons', 'prep_syllabus_chapters',
    'prep_mcqs', 'prep_written_questions', 'prep_exam_papers',
    'prep_viva_categories', 'prep_viva_cards', 'prep_digests',
    'prep_job_circulars', 'prep_lesson_progress', 'prep_mcq_attempts',
    'prep_written_progress', 'prep_exam_attempts', 'prep_viva_progress'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM web_anon, anon, authenticated', tbl);
  END LOOP;
END $$;

-- Public-browseable catalog: Job Circulars
GRANT SELECT ON public.prep_job_circulars TO web_anon, anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.prep_job_circulars TO authenticated;
DROP POLICY IF EXISTS prep_circulars_read ON public.prep_job_circulars;
DROP POLICY IF EXISTS prep_circulars_admin ON public.prep_job_circulars;
CREATE POLICY prep_circulars_read ON public.prep_job_circulars FOR SELECT USING (true);
CREATE POLICY prep_circulars_admin ON public.prep_job_circulars FOR ALL USING (app.is_admin()) WITH CHECK (app.is_admin());

-- Signed-in student free archive tables
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'prep_subjects', 'prep_lessons', 'prep_syllabus_chapters',
    'prep_mcqs', 'prep_written_questions', 'prep_exam_papers',
    'prep_viva_categories', 'prep_viva_cards', 'prep_digests'
  ] LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', tbl);
    EXECUTE format('GRANT INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_auth_read', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_admin_write', tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (app.uid() IS NOT NULL OR app.is_admin())', tbl || '_auth_read', tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL USING (app.is_admin()) WITH CHECK (app.is_admin())', tbl || '_admin_write', tbl);
  END LOOP;
END $$;

-- User-owned progress tables
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'prep_lesson_progress', 'prep_mcq_attempts',
    'prep_written_progress', 'prep_exam_attempts', 'prep_viva_progress'
  ] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_owner_select', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_owner_write', tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (user_id = app.uid() OR app.is_admin())', tbl || '_owner_select', tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL USING (user_id = app.uid() OR app.is_admin()) WITH CHECK (user_id = app.uid() OR app.is_admin())', tbl || '_owner_write', tbl);
  END LOOP;
END $$;

-- =======================================================
-- 9. High-Performance RPC Helpers
-- =======================================================

-- Dashboard summary in a single fast call for Web & Android
CREATE OR REPLACE FUNCTION public.prep_dashboard_summary()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, app AS $$
DECLARE
  v_uid uuid := app.uid();
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'signedIn', v_uid IS NOT NULL,
    'lessonsTotal', (SELECT count(*) FROM prep_lessons),
    'mcqsTotal', (SELECT count(*) FROM prep_mcqs),
    'verifiedMcqsTotal', (SELECT count(*) FROM prep_mcqs WHERE has_verified_answer),
    'writtenTotal', (SELECT count(*) FROM prep_written_questions),
    'papersTotal', (SELECT count(*) FROM prep_exam_papers),
    'vivaTotal', (SELECT count(*) FROM prep_viva_cards),
    'digestsTotal', (SELECT count(*) FROM prep_digests),
    'openCircularsCount', (SELECT count(*) FROM prep_job_circulars WHERE is_open),
    'officialPlansCount', (SELECT count(*) FROM study_plans WHERE is_official AND visibility = 'public'),
    'lessonsRead', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM prep_lesson_progress WHERE user_id = v_uid AND status = 'completed') END,
    'mcqSolved', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM prep_mcq_attempts WHERE user_id = v_uid AND selected_option IS NOT NULL) END,
    'mcqCorrect', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM prep_mcq_attempts WHERE user_id = v_uid AND is_correct IS TRUE) END,
    'mcqMistakes', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM prep_mcq_attempts WHERE user_id = v_uid AND is_mistake IS TRUE) END,
    'mcqBookmarked', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM prep_mcq_attempts WHERE user_id = v_uid AND is_bookmarked IS TRUE) END,
    'writtenDone', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM prep_written_progress WHERE user_id = v_uid AND is_done IS TRUE) END,
    'vivaMastered', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM prep_viva_progress WHERE user_id = v_uid AND status = 'mastered') END,
    'examAttemptsCount', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM prep_exam_attempts WHERE user_id = v_uid) END,
    'latestDigests', coalesce((
      SELECT jsonb_agg(row_to_json(d))
      FROM (
        SELECT digest_date, title, pages, file_size_label, pdf_url, cover_url
        FROM prep_digests ORDER BY digest_date DESC LIMIT 4
      ) d
    ), '[]'::jsonb),
    'openCirculars', coalesce((
      SELECT jsonb_agg(row_to_json(c))
      FROM (
        SELECT slug, title, org_name, org_sector, org_initials, status_title, status_tone, deadline_at
        FROM prep_job_circulars WHERE is_open ORDER BY deadline_at ASC NULLS LAST, published_at DESC NULLS LAST LIMIT 5
      ) c
    ), '[]'::jsonb),
    'recentAttempts', CASE WHEN v_uid IS NULL THEN '[]'::jsonb ELSE coalesce((
      SELECT jsonb_agg(row_to_json(a))
      FROM (
        SELECT id, source_kind, paper_key, title, total_questions, correct_count, wrong_count, score, max_marks, completed_at
        FROM prep_exam_attempts WHERE user_id = v_uid ORDER BY completed_at DESC LIMIT 5
      ) a
    ), '[]'::jsonb) END
  ) INTO v_result;
  RETURN v_result;
END $$;

-- Generate randomized filtered MCQ sprint or custom model test
CREATE OR REPLACE FUNCTION public.prep_generate_quiz(
  p_subject text DEFAULT NULL,
  p_chapter text DEFAULT NULL,
  p_origin text DEFAULT NULL,
  p_only_verified boolean DEFAULT true,
  p_limit integer DEFAULT 20
)
RETURNS TABLE (
  id text,
  subject text,
  chapter text,
  section text,
  origin text,
  question text,
  options jsonb,
  correct_option text,
  explanation text,
  has_verified_answer boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, app AS $$
DECLARE
  v_lim integer := LEAST(GREATEST(coalesce(p_limit, 20), 1), 100);
BEGIN
  IF app.uid() IS NULL AND NOT app.is_admin() THEN
    RAISE EXCEPTION 'Sign in required to generate quizzes' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT m.id, m.subject, m.chapter, m.section, m.origin, m.question, m.options, m.correct_option, m.explanation, m.has_verified_answer
  FROM public.prep_mcqs m
  WHERE (p_subject IS NULL OR p_subject = '' OR p_subject = 'All' OR m.subject = p_subject)
    AND (p_chapter IS NULL OR p_chapter = '' OR m.chapter = p_chapter)
    AND (p_origin IS NULL OR p_origin = '' OR p_origin = 'all' OR m.origin = p_origin)
    AND (NOT p_only_verified OR m.has_verified_answer = true)
  ORDER BY random()
  LIMIT v_lim;
END $$;

-- Fast cross-archive search for Spotlight / Global search
CREATE OR REPLACE FUNCTION public.prep_global_search(p_query text, p_limit integer DEFAULT 12)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, app AS $$
DECLARE
  v_q text := trim(coalesce(p_query, ''));
  v_lim integer := LEAST(GREATEST(coalesce(p_limit, 12), 1), 30);
  v_signed_in boolean := (app.uid() IS NOT NULL OR app.is_admin());
BEGIN
  IF length(v_q) < 2 THEN
    RETURN jsonb_build_object('lessons', '[]'::jsonb, 'papers', '[]'::jsonb, 'circulars', '[]'::jsonb, 'viva', '[]'::jsonb);
  END IF;

  RETURN jsonb_build_object(
    'lessons', CASE WHEN NOT v_signed_in THEN '[]'::jsonb ELSE coalesce((
      SELECT jsonb_agg(row_to_json(l)) FROM (
        SELECT id, subject_id, course_key, title_en, title_bn, minutes
        FROM prep_lessons
        WHERE title_en ILIKE '%' || v_q || '%' OR title_bn ILIKE '%' || v_q || '%'
        ORDER BY course_key, order_index LIMIT v_lim
      ) l
    ), '[]'::jsonb) END,
    'papers', CASE WHEN NOT v_signed_in THEN '[]'::jsonb ELSE coalesce((
      SELECT jsonb_agg(row_to_json(p)) FROM (
        SELECT paper_key, source_kind, title, organization, year, mcq_count, written_count
        FROM prep_exam_papers
        WHERE title ILIKE '%' || v_q || '%' OR organization ILIKE '%' || v_q || '%'
        ORDER BY year DESC NULLS LAST, title LIMIT v_lim
      ) p
    ), '[]'::jsonb) END,
    'circulars', coalesce((
      SELECT jsonb_agg(row_to_json(c)) FROM (
        SELECT slug, title, org_name, status_title, is_open
        FROM prep_job_circulars
        WHERE title ILIKE '%' || v_q || '%' OR org_name ILIKE '%' || v_q || '%'
        ORDER BY is_open DESC, published_at DESC NULLS LAST LIMIT v_lim
      ) c
    ), '[]'::jsonb),
    'viva', CASE WHEN NOT v_signed_in THEN '[]'::jsonb ELSE coalesce((
      SELECT jsonb_agg(row_to_json(v)) FROM (
        SELECT id, category_key, difficulty, q_en, q_bn
        FROM prep_viva_cards
        WHERE q_en ILIKE '%' || v_q || '%' OR q_bn ILIKE '%' || v_q || '%'
        LIMIT v_lim
      ) v
    ), '[]'::jsonb) END
  );
END $$;

REVOKE ALL ON FUNCTION public.prep_dashboard_summary(),
                       public.prep_generate_quiz(text, text, text, boolean, integer),
                       public.prep_global_search(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prep_dashboard_summary(),
                          public.prep_global_search(text, integer) TO web_anon, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prep_generate_quiz(text, text, text, boolean, integer) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
