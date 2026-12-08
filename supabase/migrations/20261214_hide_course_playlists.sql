-- =======================================================
-- StudyMate: hide course YouTube playlist links from non-enrolled users (2026-12-14)
--
-- courses.youtube_playlist_url / youtube_playlist_id were public, so anyone
-- could open the whole playlist. They now live in course_playlists, readable
-- only by readers who can open the course (app.can_watch_course from
-- 20261213: admins, approved enrollments, free courses).
--
-- Saving a course still works as before: a BEFORE trigger moves any playlist
-- values written to courses into course_playlists and clears them on courses.
-- The apps read the link from course_playlists.
--
-- Requires 20261213_lock_course_content.sql. Idempotent.
-- =======================================================

CREATE TABLE IF NOT EXISTS public.course_playlists (
  course_id            uuid PRIMARY KEY
                       REFERENCES public.courses(id) ON DELETE CASCADE
                       DEFERRABLE INITIALLY DEFERRED,   -- the trigger writes before the course row exists
  youtube_playlist_url text,
  youtube_playlist_id  text,
  updated_at           timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.course_playlists ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.course_playlists FROM web_anon, anon, authenticated;
GRANT SELECT ON public.course_playlists TO web_anon, anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.course_playlists TO authenticated;

DROP POLICY IF EXISTS course_playlists_read ON public.course_playlists;
CREATE POLICY course_playlists_read ON public.course_playlists FOR SELECT
  USING (app.can_watch_course(course_id));
DROP POLICY IF EXISTS course_playlists_admin ON public.course_playlists;
CREATE POLICY course_playlists_admin ON public.course_playlists FOR ALL
  USING (app.is_admin()) WITH CHECK (app.is_admin());

-- Move playlist values written to courses into course_playlists.
CREATE OR REPLACE FUNCTION app.stash_course_playlist() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, app
AS $$
BEGIN
  IF COALESCE(NEW.youtube_playlist_url, '') <> '' OR COALESCE(NEW.youtube_playlist_id, '') <> '' THEN
    INSERT INTO public.course_playlists (course_id, youtube_playlist_url, youtube_playlist_id, updated_at)
    VALUES (NEW.id, NULLIF(NEW.youtube_playlist_url, ''), NULLIF(NEW.youtube_playlist_id, ''), now())
    ON CONFLICT (course_id) DO UPDATE
      SET youtube_playlist_url = COALESCE(EXCLUDED.youtube_playlist_url, course_playlists.youtube_playlist_url),
          youtube_playlist_id  = COALESCE(EXCLUDED.youtube_playlist_id,  course_playlists.youtube_playlist_id),
          updated_at = now();
  END IF;
  NEW.youtube_playlist_url := NULL;
  NEW.youtube_playlist_id  := NULL;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS stash_course_playlist ON public.courses;
CREATE TRIGGER stash_course_playlist
  BEFORE INSERT OR UPDATE OF youtube_playlist_url, youtube_playlist_id ON public.courses
  FOR EACH ROW EXECUTE FUNCTION app.stash_course_playlist();

-- Move existing links (the trigger does the work).
UPDATE public.courses
   SET youtube_playlist_url = youtube_playlist_url
 WHERE COALESCE(youtube_playlist_url, '') <> '' OR COALESCE(youtube_playlist_id, '') <> '';

NOTIFY pgrst, 'reload schema';
