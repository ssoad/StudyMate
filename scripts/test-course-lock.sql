-- Tests for 20261213_lock_course_content.sql.
-- Run ONLY against a disposable copy of the database:
--   psql -d studymate -f scripts/test-course-lock.sql
-- Prints PASS/FAIL per check; everything is rolled back.

\set QUIET on
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.check(name text, ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN RAISE NOTICE '% %', CASE WHEN coalesce(ok, false) THEN 'PASS' ELSE 'FAIL' END, name; END $$;
CREATE OR REPLACE FUNCTION pg_temp.act(p_role text, p_sub uuid, p_app_role text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claims', json_build_object('role', p_role, 'sub', p_sub, 'app_role', p_app_role)::text, true); END $$;

CREATE OR REPLACE FUNCTION pg_temp.affected(q text) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int; BEGIN EXECUTE q; GET DIAGNOSTICS n = ROW_COUNT; RETURN n; END $$;

-- ---------- fixtures ----------
-- Act as the server so the enrollment guard trigger keeps the given statuses.
SELECT pg_temp.act('service_role', NULL, NULL);
-- Users: s1 enrolled (approved), s2 pending, s3 nothing, admin.
INSERT INTO profiles (id, email, full_name) VALUES
  ('11111111-0000-0000-0000-000000000001', 'cl-enrolled@test.invalid', 'Enrolled Eva'),
  ('11111111-0000-0000-0000-000000000002', 'cl-pending@test.invalid',  'Pending Pia'),
  ('11111111-0000-0000-0000-000000000003', 'cl-none@test.invalid',     'Nobody Ned'),
  ('11111111-0000-0000-0000-000000000004', 'cl-admin@test.invalid',    'Admin Ari');

-- Paid course P (2 sections x 3 lessons; lesson P-2-2 is a preview), free course F, draft course D.
INSERT INTO courses (id, title, price, is_published) VALUES
  ('22222222-0000-0000-0000-00000000000a', 'Paid', 2500, true),
  ('22222222-0000-0000-0000-00000000000b', 'Free', 0,    true),
  ('22222222-0000-0000-0000-00000000000c', 'Draft', 2500, false);
INSERT INTO course_sections (id, course_id, title, order_index) VALUES
  ('33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-00000000000a', 'P1', 0),
  ('33333333-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-00000000000a', 'P2', 1),
  ('33333333-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-00000000000b', 'F1', 0),
  ('33333333-0000-0000-0000-0000000000c1', '22222222-0000-0000-0000-00000000000c', 'D1', 0);
INSERT INTO course_lessons (id, section_id, course_id, title, youtube_video_id, order_index, is_preview, transcript)
SELECT ('44444444-0000-0000-0000-00000000' || s || l)::uuid, ('33333333-0000-0000-0000-0000000000' || s)::uuid,
       CASE left(s, 1) WHEN 'a' THEN '22222222-0000-0000-0000-00000000000a'::uuid
                       WHEN 'b' THEN '22222222-0000-0000-0000-00000000000b'::uuid
                       ELSE '22222222-0000-0000-0000-00000000000c'::uuid END,
       'L ' || s || '-' || l, 'vid' || s || l, l::int, (s = 'a2' AND l = '02'), 'secret transcript'
FROM unnest(ARRAY['a1', 'a2', 'b1', 'c1']) s, unnest(ARRAY['01', '02', '03']) l;
INSERT INTO course_resources (course_id, lesson_id, title, file_url) VALUES
  ('22222222-0000-0000-0000-00000000000a', NULL, 'Course PDF', '/f/course.pdf'),
  ('22222222-0000-0000-0000-00000000000a', '44444444-0000-0000-0000-00000000a102', 'Locked lesson PDF', '/f/locked.pdf'),
  ('22222222-0000-0000-0000-00000000000a', '44444444-0000-0000-0000-00000000a101', 'First lesson PDF', '/f/first.pdf'),
  ('22222222-0000-0000-0000-00000000000b', NULL, 'Free course PDF', '/f/free.pdf');
INSERT INTO course_enrollments (course_id, user_id, status) VALUES
  ('22222222-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-000000000001', 'approved'),
  ('22222222-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-000000000002', 'pending');

CREATE OR REPLACE FUNCTION pg_temp.paid_lessons() RETURNS int LANGUAGE sql AS
  $$ SELECT count(*)::int FROM course_lessons WHERE course_id = '22222222-0000-0000-0000-00000000000a' $$;
CREATE OR REPLACE FUNCTION pg_temp.paid_outline() RETURNS int LANGUAGE sql AS
  $$ SELECT count(*)::int FROM course_lesson_outline WHERE course_id = '22222222-0000-0000-0000-00000000000a' $$;
CREATE OR REPLACE FUNCTION pg_temp.paid_files() RETURNS text LANGUAGE sql AS
  $$ SELECT coalesce(string_agg(title, ',' ORDER BY title), '') FROM course_resources WHERE course_id = '22222222-0000-0000-0000-00000000000a' $$;

-- ---------- anonymous visitor ----------
SET LOCAL ROLE web_anon; SELECT pg_temp.act('web_anon', NULL, NULL);
SELECT pg_temp.check('anon still sees the paid course', EXISTS (SELECT 1 FROM courses WHERE id = '22222222-0000-0000-0000-00000000000a'));
SELECT pg_temp.check('anon sees both sections', (SELECT count(*) FROM course_sections WHERE course_id = '22222222-0000-0000-0000-00000000000a') = 2);
SELECT pg_temp.check('anon gets only first + preview lesson rows (2)', pg_temp.paid_lessons() = 2);
SELECT pg_temp.check('anon outline lists all 6 lessons', pg_temp.paid_outline() = 6);
SELECT pg_temp.check('anon cannot read a locked video ID', NOT EXISTS (SELECT 1 FROM course_lessons WHERE youtube_video_id = 'vida102'));
SELECT pg_temp.check('anon can read the first lesson video', EXISTS (SELECT 1 FROM course_lessons WHERE youtube_video_id = 'vida101'));
SELECT pg_temp.check('anon can read the preview lesson video', EXISTS (SELECT 1 FROM course_lessons WHERE youtube_video_id = 'vida202'));
SELECT pg_temp.check('anon sees only the open lesson file', pg_temp.paid_files() = 'First lesson PDF');
SELECT pg_temp.check('anon gets every free-course lesson', (SELECT count(*) FROM course_lessons WHERE course_id = '22222222-0000-0000-0000-00000000000b') = 3);
SELECT pg_temp.check('anon gets free-course files', EXISTS (SELECT 1 FROM course_resources WHERE title = 'Free course PDF'));
SELECT pg_temp.check('anon outline hides draft course', NOT EXISTS (SELECT 1 FROM course_lesson_outline WHERE course_id = '22222222-0000-0000-0000-00000000000c'));
SELECT pg_temp.check('outline has no video or transcript columns',
  NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'course_lesson_outline'
              AND column_name IN ('youtube_video_id', 'youtube_video_url', 'video_url', 'transcript')));
RESET ROLE;

-- ---------- signed-in students ----------
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', '11111111-0000-0000-0000-000000000001', 'student');
SELECT pg_temp.check('approved student keeps all 6 lessons', pg_temp.paid_lessons() = 6);
SELECT pg_temp.check('approved student keeps transcripts', (SELECT count(*) FROM course_lessons WHERE course_id = '22222222-0000-0000-0000-00000000000a' AND transcript IS NOT NULL) = 6);
SELECT pg_temp.check('approved student keeps all 3 files', pg_temp.paid_files() = 'Course PDF,First lesson PDF,Locked lesson PDF');

SELECT pg_temp.act('authenticated', '11111111-0000-0000-0000-000000000002', 'student');
SELECT pg_temp.check('pending student gets only open lessons', pg_temp.paid_lessons() = 2);

SELECT pg_temp.act('authenticated', '11111111-0000-0000-0000-000000000003', 'student');
SELECT pg_temp.check('student without enrollment gets only open lessons', pg_temp.paid_lessons() = 2);
SELECT pg_temp.check('student without enrollment cannot read locked transcript',
  NOT EXISTS (SELECT 1 FROM course_lessons WHERE id = '44444444-0000-0000-0000-00000000a103'));
SELECT pg_temp.check('student without enrollment sees outline of all 6', pg_temp.paid_outline() = 6);

-- Enrolment approval takes effect immediately.
RESET ROLE;
SELECT pg_temp.act('service_role', NULL, NULL);
UPDATE course_enrollments SET status = 'approved' WHERE user_id = '11111111-0000-0000-0000-000000000002';
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', '11111111-0000-0000-0000-000000000002', 'student');
SELECT pg_temp.check('newly approved student gets all 6 lessons', pg_temp.paid_lessons() = 6);

-- ---------- admin ----------
SELECT pg_temp.act('authenticated', '11111111-0000-0000-0000-000000000004', 'admin');
SELECT pg_temp.check('admin gets all 6 lessons', pg_temp.paid_lessons() = 6);
SELECT pg_temp.check('admin sees draft course lessons', (SELECT count(*) FROM course_lessons WHERE course_id = '22222222-0000-0000-0000-00000000000c') = 3);
SELECT pg_temp.check('admin outline includes draft course', (SELECT count(*) FROM course_lesson_outline WHERE course_id = '22222222-0000-0000-0000-00000000000c') = 3);
SELECT pg_temp.check('admin can still edit lessons',
  pg_temp.affected($q$UPDATE course_lessons SET title = 'Edited' WHERE id = '44444444-0000-0000-0000-00000000a103'$q$) = 1);
SELECT pg_temp.act('authenticated', '11111111-0000-0000-0000-000000000003', 'student');
SELECT pg_temp.check('student cannot edit lessons',
  pg_temp.affected($q$UPDATE course_lessons SET title = 'Hacked' WHERE id = '44444444-0000-0000-0000-00000000a101'$q$) = 0);
RESET ROLE;

ROLLBACK;
