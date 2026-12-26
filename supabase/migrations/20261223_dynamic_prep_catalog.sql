-- 20261223_dynamic_prep_catalog.sql
-- Makes prep library tracks, course badges, navigation metadata, subject bank
-- mappings, and dashboard bank counts 100% data-driven from PostgreSQL so
-- adding/updating crash courses, modules, or question counts never requires a
-- Web or Android rebuild.

BEGIN;

CREATE TABLE IF NOT EXISTS public.prep_courses (
  key          text PRIMARY KEY,
  title        text NOT NULL,
  short_title  text NOT NULL,
  hero_title   text NOT NULL DEFAULT '',
  description  text NOT NULL DEFAULT '',
  icon_name    text NOT NULL DEFAULT 'flame',
  badge_tone   text NOT NULL DEFAULT 'warning',
  is_crash     boolean NOT NULL DEFAULT true,
  show_in_nav  boolean NOT NULL DEFAULT true,
  is_active    boolean NOT NULL DEFAULT true,
  order_index  integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.prep_courses (
  key, title, short_title, hero_title, description,
  icon_name, badge_tone, is_crash, show_in_nav, is_active, order_index
)
VALUES
  (
    'learn',
    'Study Contents',
    'Study Contents',
    'Study Contents & Concept Guides',
    'Bilingual English and বাংলা concept handbooks, worked examples, and linked PYQ practice across core CS & non-tech subjects.',
    'book',
    'primary',
    false,
    true,
    true,
    0
  ),
  (
    'bb-ad-ict',
    'AD (ICT) Crash Course',
    'AD Crash',
    'Bangladesh Bank AD (ICT) Crash',
    'High-yield rapid revision modules tailored to Bangladesh Bank Assistant Director (ICT) and Bank IT officer exams.',
    'flame',
    'warning',
    true,
    true,
    true,
    1
  ),
  (
    'petro-buet-it',
    'Petrobangla BUET Crash',
    'Petrobangla Crash',
    'Petrobangla AP/AM (IT) BUET Crash',
    'BUET-pattern bilingual handbook with written exam solutions, trace problems, and topic-linked Petrobangla PYQs.',
    'flame',
    'warning',
    true,
    true,
    true,
    2
  )
ON CONFLICT (key) DO UPDATE SET
  title       = EXCLUDED.title,
  short_title = EXCLUDED.short_title,
  hero_title  = EXCLUDED.hero_title,
  description = EXCLUDED.description,
  icon_name   = EXCLUDED.icon_name,
  badge_tone  = EXCLUDED.badge_tone,
  is_crash    = EXCLUDED.is_crash,
  show_in_nav = EXCLUDED.show_in_nav,
  is_active   = EXCLUDED.is_active,
  order_index = EXCLUDED.order_index;

-- Replace hardcoded CHECK constraints with FK to prep_courses so any future track
-- added in Postgres works immediately with zero schema migration or app rebuild.
ALTER TABLE public.prep_subjects DROP CONSTRAINT IF EXISTS prep_subjects_course_key_check;
ALTER TABLE public.prep_subjects DROP CONSTRAINT IF EXISTS prep_subjects_course_key_fkey;
ALTER TABLE public.prep_subjects
  ADD CONSTRAINT prep_subjects_course_key_fkey
  FOREIGN KEY (course_key) REFERENCES public.prep_courses(key) ON UPDATE CASCADE;

ALTER TABLE public.prep_lessons DROP CONSTRAINT IF EXISTS prep_lessons_course_key_check;
ALTER TABLE public.prep_lessons DROP CONSTRAINT IF EXISTS prep_lessons_course_key_fkey;
ALTER TABLE public.prep_lessons
  ADD CONSTRAINT prep_lessons_course_key_fkey
  FOREIGN KEY (course_key) REFERENCES public.prep_courses(key) ON UPDATE CASCADE;

-- Store Question Bank subject mapping directly on prep_subjects so new subjects
-- never need a frontend lookup dictionary edit.
ALTER TABLE public.prep_subjects
  ADD COLUMN IF NOT EXISTS bank_name text NOT NULL DEFAULT '';

UPDATE public.prep_subjects SET bank_name = CASE id
  WHEN 'db'            THEN 'Database'
  WHEN 'net'           THEN 'Networking'
  WHEN 'prog'          THEN 'Programming'
  WHEN 'web'           THEN 'Web Technology'
  WHEN 'dl'            THEN 'Digital Logic'
  WHEN 'bnl'           THEN 'Bangla'
  WHEN 'enl'           THEN 'English'
  WHEN 'ict'           THEN 'General ICT'
  WHEN 'dm'            THEN 'Mathematics'
  WHEN 'cf'            THEN 'General ICT'
  WHEN 'ds'            THEN 'Data Structures'
  WHEN 'algo'          THEN 'Algorithms'
  WHEN 'ca'            THEN 'Computer Architecture'
  WHEN 'os'            THEN 'Operating Systems'
  WHEN 'se'            THEN 'Software Engineering'
  WHEN 'sec'           THEN 'Cyber Security'
  WHEN 'eee'           THEN 'Electrical & General Engineering'
  WHEN 'gk'            THEN 'General Knowledge'
  WHEN 'math'          THEN 'Mathematics'
  WHEN 'ai'            THEN 'AI & Trending Tech'
  WHEN 'crash:db'      THEN 'Database'
  WHEN 'crash:net'     THEN 'Networking'
  WHEN 'crash:prog'    THEN 'Programming'
  WHEN 'crash:se-web'  THEN 'Web Technology'
  WHEN 'crash:dl'      THEN 'Digital Logic'
  WHEN 'crash:dsa'     THEN 'Data Structures'
  WHEN 'crash:os'      THEN 'Operating Systems'
  WHEN 'crash:sec'     THEN 'Cyber Security'
  WHEN 'crash:ict'     THEN 'General ICT'
  WHEN 'crash:ee'      THEN 'Electrical & General Engineering'
  WHEN 'crash:math'    THEN 'Mathematics'
  WHEN 'crash:gk'      THEN 'General Knowledge'
  WHEN 'crash:hw'      THEN 'Computer Architecture'
  WHEN 'crash:final'   THEN 'General ICT'
  WHEN 'petro:net'     THEN 'Networking'
  WHEN 'petro:prog'    THEN 'Programming'
  WHEN 'petro:os'      THEN 'Operating Systems'
  WHEN 'petro:algo'    THEN 'Algorithms'
  WHEN 'petro:db'      THEN 'Database'
  WHEN 'petro:dl'      THEN 'Digital Logic'
  WHEN 'petro:ds'      THEN 'Data Structures'
  WHEN 'petro:se'      THEN 'Software Engineering'
  WHEN 'petro:sec'     THEN 'Cyber Security'
  WHEN 'petro:cloud'   THEN 'Cloud & Emerging Tech'
  WHEN 'petro:arch'    THEN 'Computer Architecture'
  WHEN 'petro:web'     THEN 'Web Technology'
  WHEN 'petro:nontech' THEN 'General Knowledge'
  WHEN 'petro:final'   THEN 'General ICT'
  ELSE CASE WHEN bank_name <> '' THEN bank_name ELSE title_en END
END;

ALTER TABLE public.prep_courses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prep_courses_public_read ON public.prep_courses;
CREATE POLICY prep_courses_public_read ON public.prep_courses
  FOR SELECT USING (is_active OR app.is_admin());

DROP POLICY IF EXISTS prep_courses_admin_write ON public.prep_courses;
CREATE POLICY prep_courses_admin_write ON public.prep_courses
  FOR ALL USING (app.is_admin()) WITH CHECK (app.is_admin());

CREATE OR REPLACE VIEW public.prep_course_summaries AS
SELECT
  c.key,
  c.title,
  c.short_title,
  c.hero_title,
  c.description,
  c.icon_name,
  c.badge_tone,
  c.is_crash,
  c.show_in_nav,
  c.is_active,
  c.order_index,
  COALESCE(s.subject_count, 0)::integer         AS subject_count,
  COALESCE(l.lesson_count, 0)::integer          AS lesson_count,
  COALESCE(l.linked_question_count, 0)::integer AS linked_question_count
FROM public.prep_courses c
LEFT JOIN (
  SELECT course_key, count(*) AS subject_count
  FROM public.prep_subjects
  GROUP BY course_key
) s ON s.course_key = c.key
LEFT JOIN (
  SELECT
    course_key,
    count(*) AS lesson_count,
    coalesce(sum(question_count), 0) AS linked_question_count
  FROM public.prep_lessons
  GROUP BY course_key
) l ON l.course_key = c.key
WHERE c.is_active
ORDER BY c.order_index ASC, c.created_at ASC;

GRANT SELECT ON public.prep_courses TO web_anon, anon, authenticated;
GRANT SELECT ON public.prep_course_summaries TO web_anon, anon, authenticated;

-- Extend dashboard summary RPC with dynamic bank sub-totals + live courses list
CREATE OR REPLACE FUNCTION public.prep_dashboard_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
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
    'pastPapersTotal', (SELECT count(*) FROM prep_exam_papers WHERE source_kind = 'past_paper'),
    'liveMocksTotal', (SELECT count(*) FROM prep_exam_papers WHERE source_kind = 'live_mock'),
    'vivaTotal', (SELECT count(*) FROM prep_viva_cards),
    'digestsTotal', (SELECT count(*) FROM prep_digests),
    'circularsTotal', (SELECT count(*) FROM prep_job_circulars),
    'openCircularsCount', (SELECT count(*) FROM prep_job_circulars WHERE is_open),
    'officialPlansCount', (SELECT count(*) FROM study_plans WHERE is_official AND visibility = 'public'),
    'courses', coalesce((
      SELECT jsonb_agg(row_to_json(cs))
      FROM prep_course_summaries cs
    ), '[]'::jsonb),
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
END $function$;

COMMIT;

NOTIFY pgrst, 'reload schema';
