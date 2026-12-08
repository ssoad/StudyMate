-- =======================================================
-- StudyMate: lock video course content to enrolled students (2026-12-13)
--
-- Before: every course_lessons row (video IDs, video URLs, transcripts) and
-- every course_resources file was readable by anyone, so course access was
-- enforced only by the apps.
--
-- After:
--   * Courses, sections and the lesson outline (titles, durations, order,
--     preview flag) stay public through the course_lesson_outline view.
--   * A full lesson row and its files are readable only when the reader can
--     open that lesson, using the same rules as the web and Android apps:
--       - admins (and the server's service role),
--       - free courses (price 0 or empty),
--       - an approved enrollment for that course,
--       - preview lessons, and the first lesson of the first section.
--   * Nothing about enrollments changes: everyone who has access keeps it.
--
-- Idempotent: safe to run more than once.
-- =======================================================

-- Can the current reader open every lesson in this course?
CREATE OR REPLACE FUNCTION app.can_watch_course(p_course uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT app.is_admin() OR app.is_service()
      OR EXISTS (SELECT 1 FROM public.courses c
                 WHERE c.id = p_course AND COALESCE(c.price, 0) <= 0)
      OR (app.uid() IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.course_enrollments e
            WHERE e.course_id = p_course AND e.user_id = app.uid() AND e.status = 'approved'));
$$;

-- Is this lesson open to everyone (preview, or first lesson of the first section)?
CREATE OR REPLACE FUNCTION app.is_open_lesson(p_lesson uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT EXISTS (SELECT 1 FROM public.course_lessons l WHERE l.id = p_lesson AND COALESCE(l.is_preview, false))
      OR p_lesson = (
           SELECT l.id
           FROM public.course_lessons l
           JOIN public.course_sections s ON s.id = l.section_id
           WHERE l.course_id = (SELECT course_id FROM public.course_lessons WHERE id = p_lesson)
           ORDER BY s.order_index, s.created_at, l.order_index, l.created_at
           LIMIT 1);
$$;

REVOKE ALL ON FUNCTION app.can_watch_course(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.is_open_lesson(uuid)   FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.can_watch_course(uuid) TO web_anon, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.is_open_lesson(uuid)   TO web_anon, anon, authenticated;

-- Full lesson rows: only for readers who can open the lesson.
DROP POLICY IF EXISTS lessons_read ON public.course_lessons;
CREATE POLICY lessons_read ON public.course_lessons FOR SELECT
  USING (COALESCE(is_preview, false) OR app.can_watch_course(course_id) OR app.is_open_lesson(id));

-- Course files: course-level and section-level files need access to the course;
-- files attached to an open lesson stay open.
DROP POLICY IF EXISTS course_resources_read ON public.course_resources;
CREATE POLICY course_resources_read ON public.course_resources FOR SELECT
  USING (app.can_watch_course(course_id) OR (lesson_id IS NOT NULL AND app.is_open_lesson(lesson_id)));

-- Public outline so the course page can still list every lesson.
-- Runs with the view owner's rights (not the reader's), and exposes no video
-- or transcript columns.
CREATE OR REPLACE VIEW public.course_lesson_outline AS
  SELECT l.id, l.section_id, l.course_id, l.title, l.description,
         l.duration_seconds, l.order_index, COALESCE(l.is_preview, false) AS is_preview, l.created_at
  FROM public.course_lessons l
  JOIN public.courses c ON c.id = l.course_id
  WHERE c.is_published OR app.is_admin();

REVOKE ALL ON public.course_lesson_outline FROM PUBLIC;
GRANT SELECT ON public.course_lesson_outline TO web_anon, anon, authenticated;

NOTIFY pgrst, 'reload schema';
