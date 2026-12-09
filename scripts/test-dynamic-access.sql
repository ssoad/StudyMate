-- Tests for 20261215_dynamic_access_rules.sql.
-- Run ONLY against a disposable copy of the database:
--   psql -d studymate -f scripts/test-dynamic-access.sql
-- Prints PASS/FAIL per check; everything is rolled back.

\set QUIET on
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.check(name text, ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN RAISE NOTICE '% %', CASE WHEN coalesce(ok, false) THEN 'PASS' ELSE 'FAIL' END, name; END $$;
CREATE OR REPLACE FUNCTION pg_temp.act(p_role text, p_sub uuid, p_app_role text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claims', json_build_object('role', p_role, 'sub', p_sub, 'app_role', p_app_role)::text, true); END $$;
CREATE OR REPLACE FUNCTION pg_temp.raises(q text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; RETURN false; EXCEPTION WHEN others THEN RETURN true; END $$;

-- ---------- fixtures (as the server) ----------
SELECT pg_temp.act('service_role', NULL, NULL);
INSERT INTO profiles (id, email, full_name) VALUES
  ('77777777-0000-0000-0000-000000000001', 'da-free@test.invalid',  'Free'),
  ('77777777-0000-0000-0000-000000000002', 'da-pro@test.invalid',   'Pro'),
  ('77777777-0000-0000-0000-000000000003', 'da-owner@test.invalid', 'Owner');
INSERT INTO user_subscriptions (user_id, plan_name, access_level, source)
  VALUES ('77777777-0000-0000-0000-000000000002', 'Pro', 1, 'admin');

-- A public official plan with 12 days, and a free user's own 10-day plan.
INSERT INTO study_plans (id, owner_id, title, visibility, is_official, share_code)
VALUES ('88888888-0000-0000-0000-000000000001', '10101010-1010-1010-1010-101010101010', 'Official', 'public', true, 'da-off-1'),
       ('88888888-0000-0000-0000-000000000002', '77777777-0000-0000-0000-000000000003', 'Mine', 'private', false, 'da-own-1');
INSERT INTO study_plan_days (plan_id, week, day, subject, module)
  SELECT '88888888-0000-0000-0000-000000000001', (n - 1) / 7 + 1, (n - 1) % 7 + 1, 'Subj', 'Module ' || n FROM generate_series(1, 12) n;
INSERT INTO study_plan_days (plan_id, week, day, subject, module)
  SELECT '88888888-0000-0000-0000-000000000002', 1, n, 'Subj', 'Own ' || n FROM generate_series(1, 10) n;

INSERT INTO prep_job_circulars (slug, title, org_name, published_at)
  SELECT 'da-circ-' || n, 'Circular ' || n, 'Org', now() + (n || ' days')::interval FROM generate_series(1, 4) n;

UPDATE feature_access SET required_level = 1, free_limit = 7 WHERE key = 'study_plans';
UPDATE feature_access SET required_level = 1, free_limit = 2 WHERE key = 'job_circulars';
UPDATE feature_access SET required_level = 1 WHERE key = 'discussion';

-- ---------- free student ----------
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', '77777777-0000-0000-0000-000000000001', 'student');
SELECT pg_temp.check('free: sees the first 7 days of a public plan',
  (SELECT count(*) FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000001') = 7);
SELECT pg_temp.check('free: the open days are days 1-7 of week 1',
  (SELECT bool_and(week = 1) FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000001'));
SELECT pg_temp.check('free: outline lists all 12 days, 5 locked',
  (SELECT count(*) = 12 AND count(*) FILTER (WHERE locked) = 5 FROM study_plan_day_outline WHERE plan_id = '88888888-0000-0000-0000-000000000001'));
SELECT pg_temp.check('free: cannot see a private plan''s outline',
  (SELECT count(*) FROM study_plan_day_outline WHERE plan_id = '88888888-0000-0000-0000-000000000002') = 0);
SELECT pg_temp.check('free: cannot create a plan',
  pg_temp.raises($q$INSERT INTO study_plans (title, visibility) VALUES ('x', 'private')$q$));
SELECT pg_temp.check('free: cannot copy a plan',
  pg_temp.raises($q$SELECT copy_study_plan('88888888-0000-0000-0000-000000000001')$q$));
SELECT pg_temp.check('free: can follow a public plan',
  NOT pg_temp.raises($q$INSERT INTO study_plan_members (user_id, plan_id) VALUES ('77777777-0000-0000-0000-000000000001', '88888888-0000-0000-0000-000000000001')$q$));
SELECT pg_temp.check('free: can tick an open day',
  NOT pg_temp.raises($q$INSERT INTO study_plan_progress (user_id, day_id) SELECT '77777777-0000-0000-0000-000000000001', id FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000001' AND week = 1 AND day = 1$q$));
SELECT pg_temp.check('free: cannot tick a locked day',
  pg_temp.raises($q$INSERT INTO study_plan_progress (user_id, day_id) SELECT '77777777-0000-0000-0000-000000000001', id FROM study_plan_day_outline WHERE plan_id = '88888888-0000-0000-0000-000000000001' AND locked LIMIT 1$q$));
SELECT pg_temp.check('free: sees the 2 latest circulars only',
  (SELECT array_agg(slug ORDER BY slug) FROM prep_job_circulars WHERE slug LIKE 'da-circ-%') = ARRAY['da-circ-3', 'da-circ-4']);
SELECT pg_temp.check('free: search hides locked circulars',
  (SELECT jsonb_array_length(prep_global_search('Circular', 30)->'circulars')) = 2);
SELECT pg_temp.check('free: cannot read the forum',
  (SELECT count(*) FROM discussions) = 0);
SELECT pg_temp.check('free: cannot post in the forum',
  pg_temp.raises($q$INSERT INTO discussions (author_id, title, content) VALUES ('77777777-0000-0000-0000-000000000001', 't', 'c')$q$));
SELECT pg_temp.check('free: totals include circulars',
  (premium_content_totals()->>'job_circulars')::int >= 4);

-- ---------- plan owner on Free ----------
SELECT pg_temp.act('authenticated', '77777777-0000-0000-0000-000000000003', 'student');
SELECT pg_temp.check('owner on Free: sees every day of their own plan',
  (SELECT count(*) FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000002') = 10);
SELECT pg_temp.check('owner on Free: still limited on other plans',
  (SELECT count(*) FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000001') = 7);

-- ---------- signed out ----------
SELECT pg_temp.act('web_anon', NULL, NULL);
SET LOCAL ROLE web_anon;
SELECT pg_temp.check('signed out: sees the first 7 days',
  (SELECT count(*) FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000001') = 7);
SELECT pg_temp.check('signed out: sees the 2 latest circulars',
  (SELECT count(*) FROM prep_job_circulars WHERE slug LIKE 'da-circ-%') = 2);
RESET ROLE;

-- ---------- Pro ----------
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', '77777777-0000-0000-0000-000000000002', 'student');
SELECT pg_temp.check('pro: sees all 12 days',
  (SELECT count(*) FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000001') = 12);
SELECT pg_temp.check('pro: outline has nothing locked',
  (SELECT count(*) FILTER (WHERE locked) FROM study_plan_day_outline WHERE plan_id = '88888888-0000-0000-0000-000000000001') = 0);
SELECT copy_study_plan('88888888-0000-0000-0000-000000000001') AS copied_plan \gset
SELECT pg_temp.check('pro: can copy a plan with every day',
  (SELECT count(*) FROM study_plan_days WHERE plan_id = :'copied_plan') = 12);
SELECT pg_temp.check('pro: sees every circular',
  (SELECT count(*) FROM prep_job_circulars WHERE slug LIKE 'da-circ-%') = 4);
SELECT pg_temp.check('pro: can post in the forum',
  NOT pg_temp.raises($q$INSERT INTO discussions (author_id, title, content) VALUES ('77777777-0000-0000-0000-000000000002', 't', 'c')$q$));
SELECT pg_temp.check('pro: can read the forum',
  (SELECT count(*) FROM discussions WHERE author_id = '77777777-0000-0000-0000-000000000002') = 1);

-- ---------- admin changes the rules: applies at once ----------
RESET ROLE; SELECT pg_temp.act('service_role', NULL, NULL);
UPDATE feature_access SET free_limit = 3 WHERE key = 'study_plans';
UPDATE feature_access SET required_level = 0 WHERE key IN ('job_circulars', 'discussion');
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', '77777777-0000-0000-0000-000000000001', 'student');
SELECT pg_temp.check('rule edit: free limit 3 gives 3 days',
  (SELECT count(*) FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000001') = 3);
SELECT pg_temp.check('rule edit: circulars set to Free shows all',
  (SELECT count(*) FROM prep_job_circulars WHERE slug LIKE 'da-circ-%') = 4);
SELECT pg_temp.check('rule edit: forum set to Free is readable',
  (SELECT count(*) FROM discussions WHERE author_id = '77777777-0000-0000-0000-000000000002') = 1);
RESET ROLE; SELECT pg_temp.act('service_role', NULL, NULL);
UPDATE feature_access SET required_level = 0 WHERE key = 'study_plans';
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', '77777777-0000-0000-0000-000000000001', 'student');
SELECT pg_temp.check('rule edit: plans set to Free shows all 12 days',
  (SELECT count(*) FROM study_plan_days WHERE plan_id = '88888888-0000-0000-0000-000000000001') = 12);
SELECT pg_temp.check('rule edit: plans set to Free allows creating',
  NOT pg_temp.raises($q$INSERT INTO study_plans (title, visibility) VALUES ('x', 'private')$q$));

ROLLBACK;
