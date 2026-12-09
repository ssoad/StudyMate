-- =======================================================
-- StudyMate: enforce every access rule on the server (2026-12-15)
--
-- Before: the study_plans, job_circulars and discussion rules in
-- feature_access were shown in the admin page but nothing checked them, so
-- changing their level did nothing.
--
-- After (all read live from feature_access, so admin edits apply at once):
--   * study_plans  - readers below the level see the first N days of each plan
--                    (free_limit, "days per plan"); the rest stay in the public
--                    outline (week, day, subject, module) marked locked.
--                    Plan owners always see their own plans. Creating or copying
--                    a plan needs the level.
--   * job_circulars - readers below the level see the latest N circulars.
--   * discussion   - reading and posting need the level.
--   * leaderboard  - shown from public profile points, so the apps gate it.
--
-- Defaults on first run: study plans need Pro, with the first 7 days of each
-- plan free. Later runs keep whatever the admin has set.
--
-- Idempotent: safe to run more than once.
-- =======================================================

-- ---------- study plans ----------

-- Is this plan day open to the current reader?
CREATE OR REPLACE FUNCTION app.plan_day_open(p_plan uuid, p_week integer, p_day integer, p_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT app.is_admin() OR app.is_service() OR app.can_use('study_plans')
      OR EXISTS (SELECT 1 FROM public.study_plans p WHERE p.id = p_plan AND p.owner_id = app.uid())
      OR (SELECT count(*) FROM public.study_plan_days d
          WHERE d.plan_id = p_plan AND (d.week, d.day, d.id) < (p_week, p_day, p_id)) < app.free_limit('study_plans');
$$;
REVOKE ALL ON FUNCTION app.plan_day_open(uuid, integer, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.plan_day_open(uuid, integer, integer, uuid) TO web_anon, anon, authenticated;

DROP POLICY IF EXISTS plan_days_read ON public.study_plan_days;
CREATE POLICY plan_days_read ON public.study_plan_days FOR SELECT
  USING (app.can_view_plan(plan_id) AND app.plan_day_open(plan_id, week, day, id));

-- Outline of every day, so plan pages can still show the whole schedule.
-- Runs with the view owner's rights and exposes no tasks or checklists.
CREATE OR REPLACE VIEW public.study_plan_day_outline AS
  SELECT d.id, d.plan_id, d.week, d.day, d.phase, d.subject, d.module, d.hours,
         NOT app.plan_day_open(d.plan_id, d.week, d.day, d.id) AS locked
  FROM public.study_plan_days d
  WHERE app.can_view_plan(d.plan_id);
REVOKE ALL ON public.study_plan_day_outline FROM PUBLIC;
GRANT SELECT ON public.study_plan_day_outline TO web_anon, anon, authenticated;

-- Creating a plan needs the level (admins always can).
DROP POLICY IF EXISTS plans_insert ON public.study_plans;
CREATE POLICY plans_insert ON public.study_plans FOR INSERT
  WITH CHECK (app.uid() IS NOT NULL AND (app.is_admin() OR app.can_use('study_plans')));

-- Copying would hand over every day, so it needs the level too.
CREATE OR REPLACE FUNCTION public.copy_study_plan(p_plan_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_new uuid; v_title text;
BEGIN
  IF app.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to copy plans' USING ERRCODE = '42501'; END IF;
  IF NOT app.can_view_plan(p_plan_id) THEN RAISE EXCEPTION 'Plan not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT (app.is_admin() OR app.can_use('study_plans')) THEN
    RAISE EXCEPTION 'Copying plans needs a premium plan' USING ERRCODE = '42501';
  END IF;
  SELECT left('Copy of ' || title, 120) INTO v_title FROM public.study_plans WHERE id = p_plan_id;
  INSERT INTO public.study_plans (owner_id, title, description, visibility, copied_from, metadata)
    SELECT app.uid(), v_title, description, 'private', id, metadata
    FROM public.study_plans WHERE id = p_plan_id
    RETURNING id INTO v_new;
  INSERT INTO public.study_plan_days (
    plan_id, week, day, phase, subject, module, detailed_topics, hours,
    mcq_target, written_target, pyq_target, practice_checklist, daily_deliverable, source,
    sittings, exam_share
  )
    SELECT v_new, week, day, phase, subject, module, detailed_topics, hours,
           mcq_target, written_target, pyq_target, practice_checklist, daily_deliverable, source,
           sittings, exam_share
    FROM public.study_plan_days WHERE plan_id = p_plan_id;
  RETURN v_new;
END $$;

-- ---------- job circulars ----------

CREATE OR REPLACE FUNCTION app.circular_open(p_slug text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT app.is_admin() OR app.is_service() OR app.can_use('job_circulars')
      OR p_slug IN (SELECT c.slug FROM public.prep_job_circulars c
                    ORDER BY c.published_at DESC NULLS LAST, c.slug
                    LIMIT app.free_limit('job_circulars'));
$$;
REVOKE ALL ON FUNCTION app.circular_open(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.circular_open(text) TO web_anon, anon, authenticated;

DROP POLICY IF EXISTS prep_circulars_read ON public.prep_job_circulars;
CREATE POLICY prep_circulars_read ON public.prep_job_circulars FOR SELECT
  USING (app.circular_open(slug));

-- Global search: circulars follow the same rule.
DO $$
DECLARE v_def text;
BEGIN
  v_def := pg_get_functiondef('public.prep_global_search(text, integer)'::regprocedure);
  IF position('app.circular_open' IN v_def) = 0 THEN
    v_def := replace(v_def,
      'WHERE title ILIKE ''%'' || v_q || ''%'' OR org_name ILIKE ''%'' || v_q || ''%''',
      'WHERE (title ILIKE ''%'' || v_q || ''%'' OR org_name ILIKE ''%'' || v_q || ''%'') AND app.circular_open(slug)');
    IF position('app.circular_open' IN v_def) = 0 THEN
      RAISE EXCEPTION 'prep_global_search: circular filter not found';
    END IF;
    EXECUTE v_def;
  END IF;
END $$;

-- ---------- forum ----------

DROP POLICY IF EXISTS discussions_read ON public.discussions;
CREATE POLICY discussions_read ON public.discussions FOR SELECT
  USING (app.is_admin() OR app.can_use('discussion'));

DROP POLICY IF EXISTS discussions_insert ON public.discussions;
CREATE POLICY discussions_insert ON public.discussions FOR INSERT
  WITH CHECK (author_id = app.uid() AND (app.is_admin() OR app.can_use('discussion')));

-- ---------- totals for the "free preview of N" banners ----------

CREATE OR REPLACE FUNCTION public.premium_content_totals()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'library',       (SELECT count(*) FROM prep_lessons),
    'mcq_bank',      (SELECT count(*) FROM prep_mcqs),
    'written_bank',  (SELECT count(*) FROM prep_written_questions),
    'past_papers',   (SELECT count(*) FROM prep_exam_papers WHERE source_kind = 'past_paper'),
    'live_mocks',    (SELECT count(*) FROM prep_exam_papers WHERE source_kind = 'live_mock'),
    'viva_cards',    (SELECT count(*) FROM prep_viva_cards),
    'digests',       (SELECT count(*) FROM prep_digests),
    'job_circulars', (SELECT count(*) FROM prep_job_circulars)
  )
$$;

-- ---------- rule rows ----------

-- First run only (limit_unit still empty): lock study plans with a week free.
UPDATE public.feature_access
   SET required_level = 1, free_limit = 7, limit_unit = 'days per plan',
       description = 'Follow full study plans, and create or copy your own.', updated_at = now()
 WHERE key = 'study_plans' AND coalesce(limit_unit, '') = '';

UPDATE public.feature_access
   SET limit_unit = 'latest', free_limit = coalesce(free_limit, 10), updated_at = now()
 WHERE key = 'job_circulars' AND coalesce(limit_unit, '') = '';

NOTIFY pgrst, 'reload schema';
