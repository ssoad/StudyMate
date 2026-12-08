-- Tests for 20261214_hide_course_playlists.sql.
-- Run ONLY against a disposable copy of the database:
--   psql -d studymate -f scripts/test-course-playlists.sql
-- Prints PASS/FAIL per check; everything is rolled back.

\set QUIET on
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.check(name text, ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN RAISE NOTICE '% %', CASE WHEN coalesce(ok, false) THEN 'PASS' ELSE 'FAIL' END, name; END $$;
CREATE OR REPLACE FUNCTION pg_temp.act(p_role text, p_sub uuid, p_app_role text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claims', json_build_object('role', p_role, 'sub', p_sub, 'app_role', p_app_role)::text, true); END $$;
CREATE OR REPLACE FUNCTION pg_temp.raises(q text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; RETURN false; EXCEPTION WHEN others THEN RETURN true; END $$;

SELECT pg_temp.act('service_role', NULL, NULL);
INSERT INTO profiles (id, email, full_name) VALUES
  ('55555555-0000-0000-0000-000000000001', 'pl-enrolled@test.invalid', 'Enrolled'),
  ('55555555-0000-0000-0000-000000000002', 'pl-none@test.invalid',     'Nobody');

-- ---------- admin creates a paid course with a playlist (as the web form does) ----------
SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', '55555555-0000-0000-0000-000000000009', 'admin');
INSERT INTO courses (id, title, price, youtube_playlist_url, youtube_playlist_id)
VALUES ('66666666-0000-0000-0000-00000000000a', 'Paid with playlist', 2500, 'https://www.youtube.com/playlist?list=PLsecret', 'PLsecret');
SELECT pg_temp.check('course row keeps no playlist URL',
  (SELECT youtube_playlist_url IS NULL AND youtube_playlist_id IS NULL FROM courses WHERE id = '66666666-0000-0000-0000-00000000000a'));
SELECT pg_temp.check('admin reads the playlist from course_playlists',
  (SELECT youtube_playlist_id FROM course_playlists WHERE course_id = '66666666-0000-0000-0000-00000000000a') = 'PLsecret');

-- Admin changes the playlist: stored, still not on courses.
UPDATE courses SET youtube_playlist_url = 'https://www.youtube.com/playlist?list=PLnew', youtube_playlist_id = 'PLnew'
 WHERE id = '66666666-0000-0000-0000-00000000000a';
SELECT pg_temp.check('admin update moves the new playlist',
  (SELECT youtube_playlist_id FROM course_playlists WHERE course_id = '66666666-0000-0000-0000-00000000000a') = 'PLnew'
  AND (SELECT youtube_playlist_id IS NULL FROM courses WHERE id = '66666666-0000-0000-0000-00000000000a'));

-- Editing other fields leaves the playlist alone.
UPDATE courses SET title = 'Renamed' WHERE id = '66666666-0000-0000-0000-00000000000a';
SELECT pg_temp.check('editing the title keeps the playlist',
  (SELECT youtube_playlist_id FROM course_playlists WHERE course_id = '66666666-0000-0000-0000-00000000000a') = 'PLnew');

-- A free course with a playlist.
INSERT INTO courses (id, title, price, youtube_playlist_id) VALUES ('66666666-0000-0000-0000-00000000000b', 'Free', 0, 'PLfree');
RESET ROLE;

SELECT pg_temp.act('service_role', NULL, NULL);
INSERT INTO course_enrollments (course_id, user_id, status)
VALUES ('66666666-0000-0000-0000-00000000000a', '55555555-0000-0000-0000-000000000001', 'approved');

-- ---------- readers ----------
SET LOCAL ROLE web_anon; SELECT pg_temp.act('web_anon', NULL, NULL);
SELECT pg_temp.check('anon cannot read the paid playlist',
  NOT EXISTS (SELECT 1 FROM course_playlists WHERE course_id = '66666666-0000-0000-0000-00000000000a'));
SELECT pg_temp.check('anon sees no playlist on the course row',
  (SELECT youtube_playlist_id IS NULL FROM courses WHERE id = '66666666-0000-0000-0000-00000000000a'));
SELECT pg_temp.check('anon can read the free course playlist',
  EXISTS (SELECT 1 FROM course_playlists WHERE course_id = '66666666-0000-0000-0000-00000000000b'));
SELECT pg_temp.check('anon cannot write playlists',
  pg_temp.raises($q$INSERT INTO course_playlists (course_id, youtube_playlist_id) VALUES ('66666666-0000-0000-0000-00000000000a', 'x')$q$));
RESET ROLE;

SET LOCAL ROLE authenticated; SELECT pg_temp.act('authenticated', '55555555-0000-0000-0000-000000000002', 'student');
SELECT pg_temp.check('student without enrollment cannot read the paid playlist',
  NOT EXISTS (SELECT 1 FROM course_playlists WHERE course_id = '66666666-0000-0000-0000-00000000000a'));
SELECT pg_temp.check('student cannot write playlists',
  pg_temp.raises($q$INSERT INTO course_playlists (course_id, youtube_playlist_id) VALUES ('66666666-0000-0000-0000-00000000000b', 'x')$q$));

SELECT pg_temp.act('authenticated', '55555555-0000-0000-0000-000000000001', 'student');
SELECT pg_temp.check('enrolled student reads the paid playlist',
  (SELECT youtube_playlist_id FROM course_playlists WHERE course_id = '66666666-0000-0000-0000-00000000000a') = 'PLnew');
RESET ROLE;

-- Deleting the course removes its playlist.
DELETE FROM courses WHERE id = '66666666-0000-0000-0000-00000000000a';
SELECT pg_temp.check('deleting the course removes its playlist',
  NOT EXISTS (SELECT 1 FROM course_playlists WHERE course_id = '66666666-0000-0000-0000-00000000000a'));

ROLLBACK;
