-- =======================================================
-- StudyMate: ARBS-Grade Study Plan Hub, Multi-Sitting Workspace & Stage Adaptation
-- (2026-12-09)
--
-- Depends on:
--   - 20261113_security_hardening.sql (app.uid(), app.is_admin(), app.is_service())
--   - 20261115_payments_and_study_plans.sql (study_plans, study_plan_days, study_plan_members, study_plan_progress)
-- Idempotent: safe to re-run.
-- =======================================================

BEGIN;

-- 1. Rich metadata on study_plans (lane, title_bn, phases, sectionMix, mock pattern, totals)
ALTER TABLE public.study_plans
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. Structured sitting breakdown + cumulative exam share per study_plan_day
ALTER TABLE public.study_plan_days
  ADD COLUMN IF NOT EXISTS sittings jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS exam_share numeric NOT NULL DEFAULT 0;

-- 3. Active plan selection, exam stage ("Where are you now?"), and target date per member
ALTER TABLE public.study_plan_members
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS exam_stage text NOT NULL DEFAULT 'preparing',
  ADD COLUMN IF NOT EXISTS target_date date,
  ADD COLUMN IF NOT EXISTS started_at date NOT NULL DEFAULT CURRENT_DATE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'study_plan_members_exam_stage_check'
  ) THEN
    ALTER TABLE public.study_plan_members
      ADD CONSTRAINT study_plan_members_exam_stage_check
      CHECK (exam_stage IN ('preparing', 'prelim_coming', 'prelim_written_same', 'passed_prelim', 'passed_written'));
  END IF;
END $$;

GRANT UPDATE ON TABLE public.study_plan_members TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'study_plan_members' AND policyname = 'plan_members_update'
  ) THEN
    CREATE POLICY "plan_members_update" ON public.study_plan_members
      FOR UPDATE USING (user_id = app.uid())
      WITH CHECK (user_id = app.uid());
  END IF;
END $$;

-- 4. Per-sitting completion tracking (Sittings 1..8 inside each Study Plan Day)
CREATE TABLE IF NOT EXISTS public.study_plan_sitting_progress (
  user_id      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day_id       uuid NOT NULL REFERENCES public.study_plan_days(id) ON DELETE CASCADE,
  sitting_n    integer NOT NULL CHECK (sitting_n >= 1 AND sitting_n <= 24),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day_id, sitting_n)
);
CREATE INDEX IF NOT EXISTS study_plan_sitting_progress_user_idx
  ON public.study_plan_sitting_progress (user_id, day_id);

ALTER TABLE public.study_plan_sitting_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.study_plan_sitting_progress FROM PUBLIC;
GRANT SELECT, INSERT, DELETE ON TABLE public.study_plan_sitting_progress TO authenticated;

DROP POLICY IF EXISTS "sitting_progress_own" ON public.study_plan_sitting_progress;
CREATE POLICY "sitting_progress_own" ON public.study_plan_sitting_progress
  FOR SELECT USING (user_id = app.uid());

DROP POLICY IF EXISTS "sitting_progress_insert" ON public.study_plan_sitting_progress;
CREATE POLICY "sitting_progress_insert" ON public.study_plan_sitting_progress
  FOR INSERT WITH CHECK (
    user_id = app.uid() AND EXISTS (
      SELECT 1 FROM public.study_plan_days d
      WHERE d.id = study_plan_sitting_progress.day_id
        AND app.can_view_plan(d.plan_id)
    )
  );

DROP POLICY IF EXISTS "sitting_progress_delete" ON public.study_plan_sitting_progress;
CREATE POLICY "sitting_progress_delete" ON public.study_plan_sitting_progress
  FOR DELETE USING (user_id = app.uid());

-- 5. Update list_public_study_plans() to expose plan metadata cleanly for Catalog cards & Preview modal
DROP FUNCTION IF EXISTS public.list_public_study_plans();
CREATE FUNCTION public.list_public_study_plans()
RETURNS TABLE (
  id uuid,
  title text,
  description text,
  is_official boolean,
  owner_name text,
  share_code text,
  day_count bigint,
  follower_count bigint,
  metadata jsonb,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.title, p.description, p.is_official,
         coalesce(nullif(pr.full_name, ''), 'StudyMate'),
         p.share_code,
         (SELECT count(*) FROM public.study_plan_days d WHERE d.plan_id = p.id),
         (SELECT count(*) FROM public.study_plan_members m WHERE m.plan_id = p.id),
         p.metadata,
         p.updated_at
  FROM public.study_plans p
  LEFT JOIN public.profiles pr ON pr.id = p.owner_id
  WHERE p.visibility = 'public'
  ORDER BY p.is_official DESC,
           coalesce((p.metadata->>'common')::boolean, false) DESC,
           p.updated_at DESC
$$;
REVOKE ALL ON FUNCTION public.list_public_study_plans() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_study_plans() TO web_anon, anon, authenticated;

-- 6. Preserve sittings & exam_share when copying a plan
CREATE OR REPLACE FUNCTION public.copy_study_plan(p_plan_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_new uuid; v_title text;
BEGIN
  IF app.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to copy plans' USING ERRCODE = '42501'; END IF;
  IF NOT app.can_view_plan(p_plan_id) THEN RAISE EXCEPTION 'Plan not found' USING ERRCODE = 'P0002'; END IF;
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
REVOKE ALL ON FUNCTION public.copy_study_plan(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.copy_study_plan(uuid) TO authenticated;

-- 7. RPC: switch/activate a study plan cleanly (preserving all past progress)
CREATE OR REPLACE FUNCTION public.set_active_study_plan(
  p_plan_id uuid,
  p_exam_stage text DEFAULT NULL,
  p_target_date date DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := app.uid();
  v_stage text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF NOT app.can_view_plan(p_plan_id) THEN
    RAISE EXCEPTION 'Plan not accessible' USING ERRCODE = 'P0002';
  END IF;

  v_stage := coalesce(nullif(trim(p_exam_stage), ''), 'preparing');
  IF v_stage NOT IN ('preparing', 'prelim_coming', 'prelim_written_same', 'passed_prelim', 'passed_written') THEN
    RAISE EXCEPTION 'Invalid exam stage' USING ERRCODE = '22023';
  END IF;

  UPDATE public.study_plan_members
  SET is_active = false
  WHERE user_id = v_uid AND plan_id <> p_plan_id AND is_active = true;

  INSERT INTO public.study_plan_members (user_id, plan_id, is_active, exam_stage, target_date)
  VALUES (v_uid, p_plan_id, true, v_stage, p_target_date)
  ON CONFLICT (user_id, plan_id) DO UPDATE
  SET is_active = true,
      exam_stage = coalesce(nullif(trim(p_exam_stage), ''), public.study_plan_members.exam_stage),
      target_date = CASE WHEN p_exam_stage IS NOT NULL THEN p_target_date ELSE public.study_plan_members.target_date END;
END $$;
REVOKE ALL ON FUNCTION public.set_active_study_plan(uuid, text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_active_study_plan(uuid, text, date) TO authenticated;

-- 8. RPC: update "Where are you now?" stage & target exam date for a plan
CREATE OR REPLACE FUNCTION public.update_study_plan_stage(
  p_plan_id uuid,
  p_exam_stage text,
  p_target_date date DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := app.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF NOT app.can_view_plan(p_plan_id) THEN
    RAISE EXCEPTION 'Plan not accessible' USING ERRCODE = 'P0002';
  END IF;
  IF p_exam_stage NOT IN ('preparing', 'prelim_coming', 'prelim_written_same', 'passed_prelim', 'passed_written') THEN
    RAISE EXCEPTION 'Invalid exam stage' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.study_plan_members (user_id, plan_id, is_active, exam_stage, target_date)
  VALUES (v_uid, p_plan_id, true, p_exam_stage, p_target_date)
  ON CONFLICT (user_id, plan_id) DO UPDATE
  SET exam_stage = p_exam_stage,
      target_date = p_target_date;
END $$;
REVOKE ALL ON FUNCTION public.update_study_plan_stage(uuid, text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_study_plan_stage(uuid, text, date) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
