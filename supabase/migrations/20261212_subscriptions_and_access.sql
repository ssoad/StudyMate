-- =======================================================
-- StudyMate: subscriptions, premium access, coupons (2026-12-12)
--
-- Access model
--   Every pricing plan has an access_level: 0 = free, 1 = Pro, 2 = All-Access.
--   Video courses are separate: they use per-course enrollment, never a subscription.
--   A user's level is the highest level among their active, unexpired
--   user_subscriptions rows (admins always get the top level).
--   feature_access lists each gated section, the level it needs and how many
--   items free users may preview. Content rows marked free_preview are the
--   preview set; app.refresh_free_previews() recomputes them from the limits.
--
-- How subscriptions are created (no payment gateway yet)
--   1. Manual payment: a student submits plan_subscription_requests (TrxID);
--      when an admin sets it to 'approved' a subscription is granted
--      (monthly 30 days, quarterly 90 days, lifetime no end; time stacks).
--      Setting an approved request back to rejected revokes it.
--   2. Admin grant: admin_grant_subscription(user, plan, days, note).
--   3. Coupon: admins generate codes (admin_create_coupons); students call
--      redeem_coupon(code).
--
-- Enforcement is in row level security, so a modified client or a direct API
-- call still only sees free-preview rows without the right level.
--
-- Depends on 20261113_security_hardening.sql, 20261208_prep_hub_and_models.sql
-- and 20261210_pricing_and_marketing.sql. Idempotent.
--   docker exec -i study-mate-db psql -U postgres -d studymate < supabase/migrations/20261212_subscriptions_and_access.sql
-- =======================================================

BEGIN;

-- =======================================================
-- 1. Plan access levels
-- =======================================================
ALTER TABLE public.pricing_plans
  ADD COLUMN IF NOT EXISTS access_level smallint NOT NULL DEFAULT 1 CHECK (access_level BETWEEN 0 AND 2);

-- Seeded tiers: set once (only while still at the column default) so later admin edits stick.
UPDATE public.pricing_plans SET access_level = 0 WHERE slug = 'free-starter'   AND access_level = 1;
UPDATE public.pricing_plans SET access_level = 2 WHERE slug = 'complete-batch' AND access_level = 1;

-- =======================================================
-- 2. Feature access rules (admin-editable, public read)
-- =======================================================
CREATE TABLE IF NOT EXISTS public.feature_access (
  key            text PRIMARY KEY CHECK (key ~ '^[a-z_]{2,40}$'),
  label          text NOT NULL,
  description    text NOT NULL DEFAULT '',
  required_level smallint NOT NULL DEFAULT 1 CHECK (required_level BETWEEN 0 AND 2),
  free_limit     integer CHECK (free_limit IS NULL OR free_limit >= 0),  -- items free users can preview
  limit_unit     text NOT NULL DEFAULT '',                              -- "per subject", "total", ...
  sort_order     integer NOT NULL DEFAULT 0,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.feature_access (key, label, description, required_level, free_limit, limit_unit, sort_order) VALUES
  ('study_plans',   'Study plans',          'Browse, follow, create and share study plans.',          0, NULL, '',             0),
  ('job_circulars', 'Job circulars',        'Open government and bank IT job circulars.',             0, NULL, '',             1),
  ('discussion',    'Community forum',      'Ask and answer questions with other students.',          0, NULL, '',             2),
  ('leaderboard',   'Leaderboard',          'Points ranking.',                                        0, NULL, '',             3),
  ('library',       'Study library',        'Lessons with bilingual notes.',                          1, 2,    'per subject',  10),
  ('mcq_bank',      'MCQ bank',             'Verified MCQs with explanations.',                       1, 20,   'per subject',  11),
  ('written_bank',  'Written questions',    'Written prompts with model answers.',                    1, 5,    'per subject',  12),
  ('past_papers',   'Past papers',          'Previous exam papers with negative marking.',            1, 2,    'total',        13),
  ('live_mocks',    'Live mock exams',      'Weighted, timed mock exams.',                            1, 0,    'total',        14),
  ('viva_cards',    'Viva flashcards',      'Viva questions with model answers.',                     1, 10,   'per category', 15),
  ('digests',       'Daily digests',        'Downloadable current-affairs digests.',                  1, 3,    'latest',       16),
  ('exams',         'Practice exams',       'Admin-created practice exams.',                          1, NULL, '',             17)
ON CONFLICT (key) DO NOTHING;

-- Video courses are not part of any subscription: each course keeps its own
-- enrollment (buy the course, admin approves). Remove the rule if an earlier
-- draft of this migration added it.
DELETE FROM public.feature_access WHERE key = 'video_courses';

ALTER TABLE public.feature_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.feature_access FROM web_anon, anon, authenticated;
GRANT SELECT ON public.feature_access TO web_anon, anon, authenticated;
GRANT UPDATE (label, description, required_level, free_limit, limit_unit, sort_order, updated_at) ON public.feature_access TO authenticated;
DROP POLICY IF EXISTS feature_access_read  ON public.feature_access;
DROP POLICY IF EXISTS feature_access_admin ON public.feature_access;
CREATE POLICY feature_access_read  ON public.feature_access FOR SELECT USING (true);
CREATE POLICY feature_access_admin ON public.feature_access FOR UPDATE USING (app.is_admin()) WITH CHECK (app.is_admin());

-- =======================================================
-- 3. Subscriptions
-- =======================================================
CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id       uuid REFERENCES public.pricing_plans(id) ON DELETE SET NULL,
  plan_name     text NOT NULL,
  access_level  smallint NOT NULL CHECK (access_level BETWEEN 1 AND 2),
  source        text NOT NULL CHECK (source IN ('payment', 'admin', 'coupon')),
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  starts_at     timestamptz NOT NULL DEFAULT now(),
  ends_at       timestamptz,                      -- NULL = lifetime
  request_id    uuid UNIQUE REFERENCES public.plan_subscription_requests(id) ON DELETE SET NULL,
  coupon_id     uuid,                             -- FK added after coupons exists
  granted_by    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note          text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  created_at    timestamptz NOT NULL DEFAULT now(),
  revoked_at    timestamptz
);
CREATE INDEX IF NOT EXISTS user_subscriptions_user_idx ON public.user_subscriptions (user_id, status, ends_at);

ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_subscriptions FROM web_anon, anon, authenticated;
GRANT SELECT ON public.user_subscriptions TO authenticated;   -- writes only through the RPCs below
DROP POLICY IF EXISTS user_subscriptions_read ON public.user_subscriptions;
CREATE POLICY user_subscriptions_read ON public.user_subscriptions FOR SELECT USING (user_id = app.uid() OR app.is_admin());

-- =======================================================
-- 4. Coupons
-- =======================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code             text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9-]{6,32}$'),
  plan_id          uuid REFERENCES public.pricing_plans(id) ON DELETE SET NULL,
  plan_name        text NOT NULL,
  access_level     smallint NOT NULL CHECK (access_level BETWEEN 1 AND 2),
  duration_days    integer CHECK (duration_days IS NULL OR duration_days BETWEEN 1 AND 3650),  -- NULL = lifetime
  max_redemptions  integer CHECK (max_redemptions IS NULL OR max_redemptions >= 1),           -- NULL = unlimited
  redemption_count integer NOT NULL DEFAULT 0,
  expires_at       timestamptz,
  is_active        boolean NOT NULL DEFAULT true,
  note             text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  created_by       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  coupon_id       uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.user_subscriptions(id) ON DELETE SET NULL,
  redeemed_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coupon_id, user_id)
);

-- Failed redemption attempts, for throttling guesses.
CREATE TABLE IF NOT EXISTS public.coupon_failed_attempts (
  user_id      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coupon_failed_attempts_idx ON public.coupon_failed_attempts (user_id, attempted_at DESC);

DO $$ BEGIN
  ALTER TABLE public.user_subscriptions
    ADD CONSTRAINT user_subscriptions_coupon_fk FOREIGN KEY (coupon_id) REFERENCES public.coupons(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.coupons                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_failed_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coupons, public.coupon_redemptions, public.coupon_failed_attempts FROM web_anon, anon, authenticated;
GRANT SELECT ON public.coupons, public.coupon_redemptions TO authenticated;
GRANT UPDATE (is_active, note, expires_at, max_redemptions) ON public.coupons TO authenticated;
DROP POLICY IF EXISTS coupons_admin_read   ON public.coupons;
DROP POLICY IF EXISTS coupons_admin_update ON public.coupons;
DROP POLICY IF EXISTS coupon_redemptions_read ON public.coupon_redemptions;
CREATE POLICY coupons_admin_read   ON public.coupons FOR SELECT USING (app.is_admin());
CREATE POLICY coupons_admin_update ON public.coupons FOR UPDATE USING (app.is_admin()) WITH CHECK (app.is_admin());
CREATE POLICY coupon_redemptions_read ON public.coupon_redemptions FOR SELECT USING (user_id = app.uid() OR app.is_admin());

-- =======================================================
-- 5. Access helpers
-- =======================================================
CREATE OR REPLACE FUNCTION app.access_level(p_user uuid DEFAULT NULL) RETURNS smallint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN coalesce(p_user, app.uid()) IS NULL THEN 0::smallint
    WHEN p_user IS NULL AND app.is_admin() THEN 2::smallint
    ELSE coalesce((
      SELECT max(s.access_level) FROM user_subscriptions s
      WHERE s.user_id = coalesce(p_user, app.uid())
        AND s.status = 'active'
        AND s.starts_at <= now()
        AND (s.ends_at IS NULL OR s.ends_at > now())
    ), 0)::smallint
  END
$$;

-- True when the caller's level meets the feature's requirement. Unknown keys need Pro.
CREATE OR REPLACE FUNCTION app.can_use(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT app.is_admin() OR coalesce((SELECT required_level FROM feature_access WHERE key = p_key), 1) <= app.access_level()
$$;

REVOKE ALL ON FUNCTION app.access_level(uuid), app.can_use(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.access_level(uuid), app.can_use(text) TO web_anon, anon, authenticated;

-- Caller's access summary for the apps.
CREATE OR REPLACE FUNCTION public.my_access() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'level', app.access_level(),
    'is_admin', app.is_admin(),
    'subscriptions', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'plan_name', s.plan_name, 'access_level', s.access_level, 'source', s.source,
        'starts_at', s.starts_at, 'ends_at', s.ends_at) ORDER BY s.access_level DESC, s.ends_at DESC NULLS FIRST)
      FROM user_subscriptions s
      WHERE s.user_id = app.uid() AND s.status = 'active' AND (s.ends_at IS NULL OR s.ends_at > now())
    ), '[]'::jsonb)
  )
$$;
REVOKE ALL ON FUNCTION public.my_access() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_access() TO web_anon, anon, authenticated;

-- =======================================================
-- 6. Granting (internal) + admin RPCs
-- =======================================================
CREATE OR REPLACE FUNCTION app.grant_subscription(
  p_user uuid, p_plan uuid, p_plan_name text, p_level smallint, p_days integer,
  p_source text, p_request uuid, p_coupon uuid, p_granted_by uuid, p_note text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_base timestamptz; v_id uuid;
BEGIN
  IF p_level IS NULL OR p_level < 1 THEN RAISE EXCEPTION 'This plan does not include premium access'; END IF;
  -- Time stacks: a new timed grant starts after the latest active timed grant at the same or higher level.
  SELECT greatest(now(), coalesce(max(ends_at), now())) INTO v_base
  FROM user_subscriptions
  WHERE user_id = p_user AND status = 'active' AND access_level >= p_level AND ends_at IS NOT NULL AND ends_at > now();

  INSERT INTO user_subscriptions (user_id, plan_id, plan_name, access_level, source, starts_at, ends_at,
                                  request_id, coupon_id, granted_by, note)
  VALUES (p_user, p_plan, coalesce(nullif(p_plan_name, ''), 'Premium'), p_level, p_source, now(),
          CASE WHEN p_days IS NULL THEN NULL ELSE coalesce(v_base, now()) + make_interval(days => p_days) END,
          p_request, p_coupon, p_granted_by, coalesce(p_note, ''))
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION app.grant_subscription(uuid, uuid, text, smallint, integer, text, uuid, uuid, uuid, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.cycle_days(p_cycle text) RETURNS integer
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_cycle WHEN 'monthly' THEN 30 WHEN 'quarterly' THEN 90 ELSE NULL END
$$;

-- Approving a manual payment request grants the plan; un-approving revokes it.
CREATE OR REPLACE FUNCTION app.on_subscription_request_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_level smallint; v_name text;
BEGIN
  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    SELECT access_level, name INTO v_level, v_name FROM pricing_plans WHERE id = NEW.plan_id;
    v_level := coalesce(v_level, 1);
    IF v_level >= 1 AND NOT EXISTS (SELECT 1 FROM user_subscriptions WHERE request_id = NEW.id) THEN
      PERFORM app.grant_subscription(NEW.user_id, NEW.plan_id, coalesce(v_name, NEW.plan_name), v_level,
                                     app.cycle_days(NEW.billing_cycle), 'payment', NEW.id, NULL, app.uid(),
                                     'Approved payment ' || NEW.payment_method || ' TrxID ' || NEW.transaction_id);
    ELSIF EXISTS (SELECT 1 FROM user_subscriptions WHERE request_id = NEW.id AND status = 'revoked') THEN
      UPDATE user_subscriptions SET status = 'active', revoked_at = NULL WHERE request_id = NEW.id;
    END IF;
  ELSIF OLD.status = 'approved' AND NEW.status <> 'approved' THEN
    UPDATE user_subscriptions SET status = 'revoked', revoked_at = now() WHERE request_id = NEW.id AND status = 'active';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_subscription_request_review ON public.plan_subscription_requests;
CREATE TRIGGER trg_subscription_request_review
  AFTER UPDATE OF status ON public.plan_subscription_requests
  FOR EACH ROW EXECUTE FUNCTION app.on_subscription_request_review();

CREATE OR REPLACE FUNCTION public.admin_grant_subscription(p_user uuid, p_plan uuid, p_days integer, p_note text DEFAULT '')
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_level smallint; v_name text;
BEGIN
  IF NOT app.is_admin() THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  IF p_days IS NOT NULL AND (p_days < 1 OR p_days > 3650) THEN RAISE EXCEPTION 'Days must be between 1 and 3650'; END IF;
  SELECT access_level, name INTO v_level, v_name FROM pricing_plans WHERE id = p_plan;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Plan not found'; END IF;
  RETURN app.grant_subscription(p_user, p_plan, v_name, v_level, p_days, 'admin', NULL, NULL, app.uid(), p_note);
END $$;

CREATE OR REPLACE FUNCTION public.admin_revoke_subscription(p_subscription uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT app.is_admin() THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  UPDATE user_subscriptions SET status = 'revoked', revoked_at = now() WHERE id = p_subscription;
END $$;

-- Generate coupons. With p_code set, creates that single custom code.
CREATE OR REPLACE FUNCTION public.admin_create_coupons(
  p_plan uuid, p_days integer, p_count integer DEFAULT 1, p_max_redemptions integer DEFAULT 1,
  p_expires_at timestamptz DEFAULT NULL, p_code text DEFAULT NULL, p_note text DEFAULT ''
) RETURNS SETOF text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_level smallint; v_name text; v_code text; i integer;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- no 0/O/1/I
BEGIN
  IF NOT app.is_admin() THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  SELECT access_level, name INTO v_level, v_name FROM pricing_plans WHERE id = p_plan;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Plan not found'; END IF;
  IF v_level < 1 THEN RAISE EXCEPTION 'Choose a paid plan for coupons'; END IF;
  IF p_count < 1 OR p_count > 500 THEN RAISE EXCEPTION 'Create between 1 and 500 codes at a time'; END IF;
  IF p_code IS NOT NULL AND p_count <> 1 THEN RAISE EXCEPTION 'A custom code creates exactly one coupon'; END IF;

  FOR i IN 1..p_count LOOP
    IF p_code IS NOT NULL THEN
      v_code := upper(regexp_replace(trim(p_code), '\s+', '', 'g'));
    ELSE
      LOOP
        v_code := 'SM-' || (SELECT string_agg(substr(alphabet, (get_byte(b, k) % 32) + 1, 1), '' ORDER BY k)
                            FROM (SELECT gen_random_bytes(10) AS b) r, generate_series(0, 9) k);
        EXIT WHEN NOT EXISTS (SELECT 1 FROM coupons WHERE code = v_code);
      END LOOP;
    END IF;
    INSERT INTO coupons (code, plan_id, plan_name, access_level, duration_days, max_redemptions, expires_at, note, created_by)
    VALUES (v_code, p_plan, v_name, v_level, p_days, p_max_redemptions, p_expires_at, coalesce(p_note, ''), app.uid());
    RETURN NEXT v_code;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.redeem_coupon(p_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_c coupons%ROWTYPE; v_sub uuid; v_code text; v_ends timestamptz;
BEGIN
  IF app.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to redeem a code' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM coupon_failed_attempts WHERE user_id = app.uid() AND attempted_at > now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'Too many attempts. Try again in an hour.' USING ERRCODE = 'P0001';
  END IF;
  v_code := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '', 'g'));

  SELECT * INTO v_c FROM coupons WHERE code = v_code FOR UPDATE;
  IF v_c.id IS NULL OR NOT v_c.is_active
     OR (v_c.expires_at IS NOT NULL AND v_c.expires_at <= now())
     OR (v_c.max_redemptions IS NOT NULL AND v_c.redemption_count >= v_c.max_redemptions) THEN
    INSERT INTO coupon_failed_attempts (user_id) VALUES (app.uid());
    -- One message for every failure so codes can't be probed for state.
    RETURN jsonb_build_object('ok', false, 'error', 'This code is invalid, expired or already used.');
  END IF;
  IF EXISTS (SELECT 1 FROM coupon_redemptions WHERE coupon_id = v_c.id AND user_id = app.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You have already used this code.');
  END IF;

  v_sub := app.grant_subscription(app.uid(), v_c.plan_id, v_c.plan_name, v_c.access_level, v_c.duration_days,
                                  'coupon', NULL, v_c.id, NULL, 'Coupon ' || v_c.code);
  INSERT INTO coupon_redemptions (coupon_id, user_id, subscription_id) VALUES (v_c.id, app.uid(), v_sub);
  UPDATE coupons SET redemption_count = redemption_count + 1 WHERE id = v_c.id;
  SELECT ends_at INTO v_ends FROM user_subscriptions WHERE id = v_sub;
  RETURN jsonb_build_object('ok', true, 'plan_name', v_c.plan_name, 'access_level', v_c.access_level, 'ends_at', v_ends);
END $$;

REVOKE ALL ON FUNCTION public.admin_grant_subscription(uuid, uuid, integer, text),
                       public.admin_revoke_subscription(uuid),
                       public.admin_create_coupons(uuid, integer, integer, integer, timestamptz, text, text),
                       public.redeem_coupon(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_grant_subscription(uuid, uuid, integer, text),
                          public.admin_revoke_subscription(uuid),
                          public.admin_create_coupons(uuid, integer, integer, integer, timestamptz, text, text),
                          public.redeem_coupon(text) TO authenticated;

-- =======================================================
-- 7. Free previews on content tables
-- =======================================================
ALTER TABLE public.prep_lessons           ADD COLUMN IF NOT EXISTS free_preview boolean NOT NULL DEFAULT false;
ALTER TABLE public.prep_mcqs              ADD COLUMN IF NOT EXISTS free_preview boolean NOT NULL DEFAULT false;
ALTER TABLE public.prep_written_questions ADD COLUMN IF NOT EXISTS free_preview boolean NOT NULL DEFAULT false;
ALTER TABLE public.prep_exam_papers       ADD COLUMN IF NOT EXISTS free_preview boolean NOT NULL DEFAULT false;
ALTER TABLE public.prep_viva_cards        ADD COLUMN IF NOT EXISTS free_preview boolean NOT NULL DEFAULT false;
ALTER TABLE public.prep_digests           ADD COLUMN IF NOT EXISTS free_preview boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION app.free_limit(p_key text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT free_limit FROM feature_access WHERE key = p_key), 0)
$$;

-- Recompute which rows free users can see, from feature_access.free_limit.
CREATE OR REPLACE FUNCTION app.refresh_free_previews() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  n := app.free_limit('library');
  UPDATE prep_lessons t SET free_preview = (r.rn <= n)
  FROM (SELECT id, row_number() OVER (PARTITION BY subject_id ORDER BY order_index, id) rn FROM prep_lessons) r
  WHERE t.id = r.id AND t.free_preview IS DISTINCT FROM (r.rn <= n);

  n := app.free_limit('mcq_bank');
  UPDATE prep_mcqs t SET free_preview = (r.rn <= n)
  FROM (SELECT id, row_number() OVER (PARTITION BY subject ORDER BY has_verified_answer DESC, id) rn FROM prep_mcqs) r
  WHERE t.id = r.id AND t.free_preview IS DISTINCT FROM (r.rn <= n);

  n := app.free_limit('written_bank');
  UPDATE prep_written_questions t SET free_preview = (r.rn <= n)
  FROM (SELECT id, row_number() OVER (PARTITION BY subject ORDER BY has_answer DESC, id) rn FROM prep_written_questions) r
  WHERE t.id = r.id AND t.free_preview IS DISTINCT FROM (r.rn <= n);

  UPDATE prep_exam_papers t SET free_preview = (r.rn <= CASE t.source_kind WHEN 'live_mock' THEN app.free_limit('live_mocks') ELSE app.free_limit('past_papers') END)
  FROM (SELECT paper_key, row_number() OVER (PARTITION BY source_kind ORDER BY year DESC NULLS LAST, title, paper_key) rn FROM prep_exam_papers) r
  WHERE t.paper_key = r.paper_key
    AND t.free_preview IS DISTINCT FROM (r.rn <= CASE t.source_kind WHEN 'live_mock' THEN app.free_limit('live_mocks') ELSE app.free_limit('past_papers') END);

  n := app.free_limit('viva_cards');
  UPDATE prep_viva_cards t SET free_preview = (r.rn <= n)
  FROM (SELECT id, row_number() OVER (PARTITION BY category_key ORDER BY order_index, id) rn FROM prep_viva_cards) r
  WHERE t.id = r.id AND t.free_preview IS DISTINCT FROM (r.rn <= n);

  n := app.free_limit('digests');
  UPDATE prep_digests t SET free_preview = (r.rn <= n)
  FROM (SELECT digest_date, row_number() OVER (ORDER BY digest_date DESC) rn FROM prep_digests) r
  WHERE t.digest_date = r.digest_date AND t.free_preview IS DISTINCT FROM (r.rn <= n);
END $$;

CREATE OR REPLACE FUNCTION app.on_feature_access_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM app.refresh_free_previews();
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_feature_access_change ON public.feature_access;
CREATE TRIGGER trg_feature_access_change AFTER INSERT OR UPDATE ON public.feature_access
  FOR EACH STATEMENT EXECUTE FUNCTION app.on_feature_access_change();

-- Admins (or the import scripts) call this after loading new content.
CREATE OR REPLACE FUNCTION public.admin_refresh_free_previews() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (app.is_admin() OR app.is_service()) THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  PERFORM app.refresh_free_previews();
END $$;
REVOKE ALL ON FUNCTION public.admin_refresh_free_previews() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_refresh_free_previews() TO authenticated, service_role;

SELECT app.refresh_free_previews();

-- =======================================================
-- 8. Row level security: premium content
--    (SELECT app.can_use(...)) is a scalar subquery so it runs once per query, not per row.
-- =======================================================
DROP POLICY IF EXISTS prep_lessons_auth_read ON public.prep_lessons;
DROP POLICY IF EXISTS prep_lessons_access_read ON public.prep_lessons;
CREATE POLICY prep_lessons_access_read ON public.prep_lessons FOR SELECT
  USING (app.uid() IS NOT NULL AND (free_preview OR (SELECT app.can_use('library'))));

DROP POLICY IF EXISTS prep_mcqs_auth_read ON public.prep_mcqs;
DROP POLICY IF EXISTS prep_mcqs_access_read ON public.prep_mcqs;
CREATE POLICY prep_mcqs_access_read ON public.prep_mcqs FOR SELECT
  USING (app.uid() IS NOT NULL AND (free_preview OR (SELECT app.can_use('mcq_bank'))));

DROP POLICY IF EXISTS prep_written_questions_auth_read ON public.prep_written_questions;
DROP POLICY IF EXISTS prep_written_questions_access_read ON public.prep_written_questions;
CREATE POLICY prep_written_questions_access_read ON public.prep_written_questions FOR SELECT
  USING (app.uid() IS NOT NULL AND (free_preview OR (SELECT app.can_use('written_bank'))));

DROP POLICY IF EXISTS prep_exam_papers_auth_read ON public.prep_exam_papers;
DROP POLICY IF EXISTS prep_exam_papers_access_read ON public.prep_exam_papers;
CREATE POLICY prep_exam_papers_access_read ON public.prep_exam_papers FOR SELECT
  USING (app.uid() IS NOT NULL AND (
    free_preview
    OR (source_kind = 'past_paper' AND (SELECT app.can_use('past_papers')))
    OR (source_kind = 'live_mock'  AND (SELECT app.can_use('live_mocks')))
  ));

DROP POLICY IF EXISTS prep_viva_cards_auth_read ON public.prep_viva_cards;
DROP POLICY IF EXISTS prep_viva_cards_access_read ON public.prep_viva_cards;
CREATE POLICY prep_viva_cards_access_read ON public.prep_viva_cards FOR SELECT
  USING (app.uid() IS NOT NULL AND (free_preview OR (SELECT app.can_use('viva_cards'))));

DROP POLICY IF EXISTS prep_digests_auth_read ON public.prep_digests;
DROP POLICY IF EXISTS prep_digests_access_read ON public.prep_digests;
CREATE POLICY prep_digests_access_read ON public.prep_digests FOR SELECT
  USING (app.uid() IS NOT NULL AND (free_preview OR (SELECT app.can_use('digests'))));

-- Admin-created practice exams.
DROP POLICY IF EXISTS exams_read ON public.exams;
CREATE POLICY exams_read ON public.exams FOR SELECT USING (app.uid() IS NOT NULL AND (SELECT app.can_use('exams')));
DROP POLICY IF EXISTS exam_questions_read ON public.exam_questions;
CREATE POLICY exam_questions_read ON public.exam_questions FOR SELECT USING (app.uid() IS NOT NULL AND (SELECT app.can_use('exams')));

-- prep_generate_quiz is SECURITY DEFINER (bypasses RLS), so it must apply the same rule.
CREATE OR REPLACE FUNCTION public.prep_generate_quiz(
  p_subject text DEFAULT NULL,
  p_chapter text DEFAULT NULL,
  p_origin text DEFAULT NULL,
  p_only_verified boolean DEFAULT true,
  p_limit integer DEFAULT 20
)
RETURNS TABLE (
  id text, subject text, chapter text, section text, origin text, question text,
  options jsonb, correct_option text, explanation text, has_verified_answer boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, app AS $$
DECLARE
  v_lim integer := LEAST(GREATEST(coalesce(p_limit, 20), 1), 100);
  v_full boolean := app.can_use('mcq_bank');
BEGIN
  IF app.uid() IS NULL AND NOT app.is_admin() THEN
    RAISE EXCEPTION 'Sign in required to generate quizzes' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT m.id, m.subject, m.chapter, m.section, m.origin, m.question, m.options, m.correct_option, m.explanation, m.has_verified_answer
  FROM public.prep_mcqs m
  WHERE (v_full OR m.free_preview)
    AND (p_subject IS NULL OR p_subject = '' OR p_subject = 'All' OR m.subject = p_subject)
    AND (p_chapter IS NULL OR p_chapter = '' OR m.chapter = p_chapter)
    AND (p_origin IS NULL OR p_origin = '' OR p_origin = 'all' OR m.origin = p_origin)
    AND (NOT p_only_verified OR m.has_verified_answer = true)
  ORDER BY random()
  LIMIT v_lim;
END $$;
REVOKE ALL ON FUNCTION public.prep_generate_quiz(text, text, text, boolean, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prep_generate_quiz(text, text, text, boolean, integer) TO authenticated;

-- Content totals for "X of Y unlocked" messages (counts only, no content).
CREATE OR REPLACE FUNCTION public.premium_content_totals() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'library',      (SELECT count(*) FROM prep_lessons),
    'mcq_bank',     (SELECT count(*) FROM prep_mcqs),
    'written_bank', (SELECT count(*) FROM prep_written_questions),
    'past_papers',  (SELECT count(*) FROM prep_exam_papers WHERE source_kind = 'past_paper'),
    'live_mocks',   (SELECT count(*) FROM prep_exam_papers WHERE source_kind = 'live_mock'),
    'viva_cards',   (SELECT count(*) FROM prep_viva_cards),
    'digests',      (SELECT count(*) FROM prep_digests)
  )
$$;
REVOKE ALL ON FUNCTION public.premium_content_totals() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.premium_content_totals() TO web_anon, anon, authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
