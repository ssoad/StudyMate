-- Tests for 20261212_subscriptions_and_access.sql.
-- Run ONLY against a disposable copy of the database (schema + this script's own fixtures):
--   psql -d studymate -f scripts/test-subscriptions.sql
-- Prints PASS/FAIL per check; everything is rolled back.

\set QUIET on
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.check(name text, ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN RAISE NOTICE '% %', CASE WHEN coalesce(ok, false) THEN 'PASS' ELSE 'FAIL' END, name; END $$;
CREATE OR REPLACE FUNCTION pg_temp.act(p_role text, p_sub uuid, p_app_role text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claims', json_build_object('role', p_role, 'sub', p_sub, 'app_role', p_app_role)::text, true); END $$;
CREATE OR REPLACE FUNCTION pg_temp.affected(q text) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int; BEGIN EXECUTE q; GET DIAGNOSTICS n = ROW_COUNT; RETURN n; END $$;
CREATE OR REPLACE FUNCTION pg_temp.raises(q text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; RETURN false; EXCEPTION WHEN others THEN RETURN true; END $$;

-- ---------- fixtures ----------
INSERT INTO profiles (id, email, full_name) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'sub-free@test.invalid', 'Free Fiona'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'sub-pro@test.invalid',  'Pro Pat'),
  ('cccccccc-0000-0000-0000-00000000000c', 'sub-admin@test.invalid', 'Admin Ada');

INSERT INTO prep_subjects (id, title_en) VALUES ('t-sub', 'Test subject') ON CONFLICT DO NOTHING;
INSERT INTO prep_mcqs (id, subject, question, has_verified_answer)
  SELECT 't-mcq-' || g, 'TestSubject', 'Q' || g, true FROM generate_series(1, 30) g;
INSERT INTO prep_lessons (id, subject_id, title_en, order_index)
  SELECT 't-les-' || g, 't-sub', 'Lesson ' || g, g FROM generate_series(1, 5) g;
INSERT INTO prep_exam_papers (paper_key, source_kind, title, year)
  SELECT 't-paper-' || g, 'past_paper', 'Paper ' || g, 2000 + g FROM generate_series(1, 4) g;
INSERT INTO prep_exam_papers (paper_key, source_kind, title, year) VALUES ('t-mock-1', 'live_mock', 'Mock', 2026);
SELECT app.refresh_free_previews();

SELECT pg_temp.check('plans have access levels',
  (SELECT access_level FROM pricing_plans WHERE slug = 'free-starter') = 0
  AND (SELECT access_level FROM pricing_plans WHERE slug = 'pro-exam-sprint') = 1
  AND (SELECT access_level FROM pricing_plans WHERE slug = 'complete-batch') = 2);
SELECT pg_temp.check('free preview: 20 MCQs per subject', (SELECT count(*) FROM prep_mcqs WHERE subject = 'TestSubject' AND free_preview) = 20);
SELECT pg_temp.check('free preview: 2 lessons per subject', (SELECT count(*) FROM prep_lessons WHERE subject_id = 't-sub' AND free_preview) = 2);
SELECT pg_temp.check('free preview: live mocks have none', NOT (SELECT free_preview FROM prep_exam_papers WHERE paper_key = 't-mock-1'));

-- ---------- free user ----------
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'aaaaaaaa-0000-0000-0000-00000000000a', 'student');
SELECT pg_temp.check('free user level 0', app.access_level() = 0);
SELECT pg_temp.check('free user sees only 20 MCQs', (SELECT count(*) FROM prep_mcqs WHERE subject = 'TestSubject') = 20);
SELECT pg_temp.check('free user sees 2 lessons', (SELECT count(*) FROM prep_lessons WHERE subject_id = 't-sub') = 2);
SELECT pg_temp.check('free user sees no live mock', NOT EXISTS (SELECT 1 FROM prep_exam_papers WHERE paper_key = 't-mock-1'));
SELECT pg_temp.check('free user quiz limited to free MCQs',
  NOT EXISTS (SELECT 1 FROM prep_generate_quiz('TestSubject', NULL, NULL, false, 100) q JOIN prep_mcqs m USING (id) WHERE NOT m.free_preview));
SELECT pg_temp.check('free user cannot grant themselves',
  pg_temp.raises($q$SELECT admin_grant_subscription('aaaaaaaa-0000-0000-0000-00000000000a', (SELECT id FROM pricing_plans WHERE slug='complete-batch'), NULL)$q$));
SELECT pg_temp.check('free user cannot insert subscriptions',
  pg_temp.raises($q$INSERT INTO user_subscriptions (user_id, plan_name, access_level, source) VALUES ('aaaaaaaa-0000-0000-0000-00000000000a', 'x', 2, 'admin')$q$));
SELECT pg_temp.check('free user cannot create coupons',
  pg_temp.raises($q$SELECT admin_create_coupons((SELECT id FROM pricing_plans WHERE slug='pro-exam-sprint'), 30)$q$));
SELECT pg_temp.check('free user cannot read coupons', (SELECT count(*) FROM coupons) = 0);
SELECT pg_temp.check('free user cannot change feature rules',
  pg_temp.affected($q$UPDATE feature_access SET required_level = 0 WHERE key = 'mcq_bank'$q$) = 0);
-- Submits a payment request, cannot approve it.
INSERT INTO plan_subscription_requests (plan_id, plan_name, billing_cycle, amount, payment_method, sender_number, transaction_id)
  SELECT id, name, 'quarterly', 1190, 'bKash', '01700000000', 'TRX-TEST-1' FROM pricing_plans WHERE slug = 'pro-exam-sprint';
SELECT pg_temp.check('student cannot approve own request',
  pg_temp.affected($q$UPDATE plan_subscription_requests SET status = 'approved' WHERE transaction_id = 'TRX-TEST-1'$q$) = 0
  AND (SELECT status FROM plan_subscription_requests WHERE transaction_id = 'TRX-TEST-1') = 'pending'
  AND app.access_level() = 0);
RESET ROLE;

-- ---------- admin approves the payment ----------
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'cccccccc-0000-0000-0000-00000000000c', 'admin');
SELECT pg_temp.check('admin level is top', app.access_level() = 2);
UPDATE plan_subscription_requests SET status = 'approved', reviewed_at = now() WHERE transaction_id = 'TRX-TEST-1';
SELECT pg_temp.check('approval created a 90-day Pro subscription',
  EXISTS (SELECT 1 FROM user_subscriptions WHERE user_id = 'aaaaaaaa-0000-0000-0000-00000000000a' AND source = 'payment'
          AND access_level = 1 AND ends_at BETWEEN now() + interval '89 days' AND now() + interval '91 days'));
RESET ROLE;

SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'aaaaaaaa-0000-0000-0000-00000000000a', 'student');
SELECT pg_temp.check('approved user is level 1', app.access_level() = 1);
SELECT pg_temp.check('Pro sees all MCQs', (SELECT count(*) FROM prep_mcqs WHERE subject = 'TestSubject') = 30);
SELECT pg_temp.check('Pro sees live mock', EXISTS (SELECT 1 FROM prep_exam_papers WHERE paper_key = 't-mock-1'));
SELECT pg_temp.check('Video courses are not a subscription feature', NOT EXISTS (SELECT 1 FROM feature_access WHERE key = 'video_courses'));
SELECT pg_temp.check('my_access reports Pro', (my_access() ->> 'level')::int = 1 AND jsonb_array_length(my_access() -> 'subscriptions') = 1);
RESET ROLE;

-- Un-approving revokes, re-approving restores (no duplicate).
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'cccccccc-0000-0000-0000-00000000000c', 'admin');
UPDATE plan_subscription_requests SET status = 'rejected' WHERE transaction_id = 'TRX-TEST-1';
SELECT pg_temp.check('rejecting after approval revokes', app.access_level('aaaaaaaa-0000-0000-0000-00000000000a') = 0);
UPDATE plan_subscription_requests SET status = 'approved' WHERE transaction_id = 'TRX-TEST-1';
SELECT pg_temp.check('re-approving restores without duplicates',
  app.access_level('aaaaaaaa-0000-0000-0000-00000000000a') = 1
  AND (SELECT count(*) FROM user_subscriptions WHERE user_id = 'aaaaaaaa-0000-0000-0000-00000000000a') = 1);

-- Admin grants All-Access for 30 days to Pat, then a second grant stacks.
SELECT admin_grant_subscription('bbbbbbbb-0000-0000-0000-00000000000b', (SELECT id FROM pricing_plans WHERE slug = 'complete-batch'), 30, 'test');
SELECT admin_grant_subscription('bbbbbbbb-0000-0000-0000-00000000000b', (SELECT id FROM pricing_plans WHERE slug = 'complete-batch'), 30, 'test');
SELECT pg_temp.check('admin grants stack (about 60 days)',
  (SELECT max(ends_at) FROM user_subscriptions WHERE user_id = 'bbbbbbbb-0000-0000-0000-00000000000b')
    BETWEEN now() + interval '59 days' AND now() + interval '61 days');
SELECT pg_temp.check('admin sees all subscriptions', (SELECT count(*) FROM user_subscriptions WHERE user_id IN ('aaaaaaaa-0000-0000-0000-00000000000a','bbbbbbbb-0000-0000-0000-00000000000b')) = 3);

-- Coupons
SELECT set_config('test.code', (SELECT c FROM admin_create_coupons((SELECT id FROM pricing_plans WHERE slug = 'pro-exam-sprint'), 7, 1, 2) c LIMIT 1), true);
SELECT pg_temp.check('generated code format', current_setting('test.code') ~ '^SM-[A-Z2-9]{10}$');
SELECT pg_temp.check('custom code created',
  (SELECT c FROM admin_create_coupons((SELECT id FROM pricing_plans WHERE slug = 'complete-batch'), NULL, 1, NULL, NULL, 'welcome-2027') c) = 'WELCOME-2027');
SELECT pg_temp.check('bulk create 25', (SELECT count(*) FROM admin_create_coupons((SELECT id FROM pricing_plans WHERE slug = 'pro-exam-sprint'), 30, 25, 1)) = 25);
SELECT pg_temp.check('free plan rejected for coupons',
  pg_temp.raises($q$SELECT admin_create_coupons((SELECT id FROM pricing_plans WHERE slug='free-starter'), 30)$q$));
RESET ROLE;

SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'bbbbbbbb-0000-0000-0000-00000000000b', 'student');
SELECT pg_temp.check('All-Access does not enroll in courses', NOT EXISTS (SELECT 1 FROM course_enrollments WHERE user_id = 'bbbbbbbb-0000-0000-0000-00000000000b'));
SELECT pg_temp.check('redeem valid code', (redeem_coupon(lower(current_setting('test.code'))) ->> 'ok')::boolean);
SELECT pg_temp.check('same user cannot redeem twice', NOT (redeem_coupon(current_setting('test.code')) ->> 'ok')::boolean);
SELECT pg_temp.check('unknown code fails', NOT (redeem_coupon('SM-NOPENOPE00') ->> 'ok')::boolean);
SELECT pg_temp.check('user sees own redemption only', (SELECT count(*) FROM coupon_redemptions) = 1);
RESET ROLE;

SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'cccccccc-0000-0000-0000-00000000000c', 'admin');
SELECT pg_temp.check('redemption counted', (SELECT redemption_count FROM coupons WHERE code = current_setting('test.code')) = 1);
RESET ROLE;

-- Second user uses up the 2-redemption code; a third attempt by anyone fails.
INSERT INTO profiles (id, email) VALUES ('dddddddd-0000-0000-0000-00000000000d', 'sub-d@test.invalid');
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'cccccccc-0000-0000-0000-00000000000c', 'student');
SELECT pg_temp.check('second redemption ok', (redeem_coupon(current_setting('test.code')) ->> 'ok')::boolean);
RESET ROLE;
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'dddddddd-0000-0000-0000-00000000000d', 'student');
SELECT pg_temp.check('max redemptions enforced', NOT (redeem_coupon(current_setting('test.code')) ->> 'ok')::boolean);
-- Throttle: 10 failures in an hour blocks further attempts.
SELECT redeem_coupon('SM-WRONG' || g) FROM generate_series(1, 9) g;
SELECT pg_temp.check('throttled after 10 failures', pg_temp.raises($q$SELECT redeem_coupon('SM-WRONGXX')$q$));
RESET ROLE;

-- Revoke and expiry
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'cccccccc-0000-0000-0000-00000000000c', 'admin');
SELECT admin_revoke_subscription(id) FROM user_subscriptions WHERE user_id = 'bbbbbbbb-0000-0000-0000-00000000000b' AND source = 'admin';
SELECT pg_temp.check('revoking admin grants leaves coupon Pro', app.access_level('bbbbbbbb-0000-0000-0000-00000000000b') = 1);
RESET ROLE;
UPDATE user_subscriptions SET ends_at = now() - interval '1 minute' WHERE user_id = 'bbbbbbbb-0000-0000-0000-00000000000b';
SELECT pg_temp.check('expired subscription gives level 0', app.access_level('bbbbbbbb-0000-0000-0000-00000000000b') = 0);

-- Admin changes the free limit -> previews recomputed.
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', 'cccccccc-0000-0000-0000-00000000000c', 'admin');
UPDATE feature_access SET free_limit = 5 WHERE key = 'mcq_bank';
RESET ROLE;
SELECT pg_temp.check('free limit change recomputes previews', (SELECT count(*) FROM prep_mcqs WHERE subject = 'TestSubject' AND free_preview) = 5);

-- Anonymous visitors
SET LOCAL ROLE web_anon; SELECT pg_temp.act('web_anon', NULL, NULL);
SELECT pg_temp.check('anon level 0', app.access_level() = 0);
SELECT pg_temp.check('anon reads feature rules', (SELECT count(*) FROM feature_access) >= 10);
SELECT pg_temp.check('anon cannot read MCQs', pg_temp.raises($q$SELECT 1 FROM prep_mcqs LIMIT 1$q$));
SELECT pg_temp.check('anon cannot redeem', pg_temp.raises($q$SELECT redeem_coupon('WELCOME-2027')$q$));
RESET ROLE;

ROLLBACK;
