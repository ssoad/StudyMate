-- =======================================================
-- StudyMate: Private Assigned-Only Video Courses (2026-12-22)
--
-- Requirements:
--   * Video course metadata, sections, lessons, playlists, outlines,
--     and course files are visible ONLY to:
--       1) admins (`app.is_admin()`) / service role (`app.is_service()`), OR
--       2) authenticated users explicitly assigned in `public.course_enrollments`
--          with `status = 'approved'`.
--   * Removes the free-course (`price <= 0`) and preview-lesson (`is_preview` /
--     first-lesson) public bypasses.
--   * Cleans public Landing / Pricing marketing copy so Video Courses are not
--     advertised publicly to unassigned visitors.
-- =======================================================

-- 1. Only admin, service role, or users with an approved assignment can watch/see a course.
CREATE OR REPLACE FUNCTION app.can_watch_course(p_course uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT app.is_admin() OR app.is_service()
      OR (app.uid() IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.course_enrollments e
            WHERE e.course_id = p_course
              AND e.user_id = app.uid()
              AND e.status = 'approved'));
$$;

-- 2. Disable public preview / first-lesson open bypasses; require course assignment.
CREATE OR REPLACE FUNCTION app.is_open_lesson(p_lesson uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.course_lessons l
    WHERE l.id = p_lesson AND app.can_watch_course(l.course_id)
  );
$$;

REVOKE ALL ON FUNCTION app.can_watch_course(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.is_open_lesson(uuid)   FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.can_watch_course(uuid) TO web_anon, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.is_open_lesson(uuid)   TO web_anon, anon, authenticated;

-- 3. Lock courses, sections, lessons, resources, playlists, and outline view.
DROP POLICY IF EXISTS courses_read ON public.courses;
CREATE POLICY courses_read ON public.courses FOR SELECT
  USING (app.is_admin() OR app.is_service() OR (is_published AND app.can_watch_course(id)));

DROP POLICY IF EXISTS sections_read ON public.course_sections;
CREATE POLICY sections_read ON public.course_sections FOR SELECT
  USING (app.can_watch_course(course_id));

DROP POLICY IF EXISTS lessons_read ON public.course_lessons;
CREATE POLICY lessons_read ON public.course_lessons FOR SELECT
  USING (app.can_watch_course(course_id));

DROP POLICY IF EXISTS course_resources_read ON public.course_resources;
CREATE POLICY course_resources_read ON public.course_resources FOR SELECT
  USING (app.can_watch_course(course_id));

DROP POLICY IF EXISTS course_playlists_read ON public.course_playlists;
CREATE POLICY course_playlists_read ON public.course_playlists FOR SELECT
  USING (app.can_watch_course(course_id));

CREATE OR REPLACE VIEW public.course_lesson_outline AS
  SELECT l.id, l.section_id, l.course_id, l.title, l.description,
         l.duration_seconds, l.order_index, COALESCE(l.is_preview, false) AS is_preview, l.created_at
  FROM public.course_lessons l
  JOIN public.courses c ON c.id = l.course_id
  WHERE app.is_admin() OR app.is_service() OR (c.is_published AND app.can_watch_course(c.id));

REVOKE ALL ON public.course_lesson_outline FROM PUBLIC;
GRANT SELECT ON public.course_lesson_outline TO web_anon, anon, authenticated;

-- 4. Clean video-course teasers from public landing & pricing config in Postgres.
UPDATE public.site_marketing_config
SET
  hero_subtitle = 'Structured 120-day daily roadmaps, 20,000+ verified MCQs, written guides, viva cards, and offline Android sync in one clean workspace.',
  comparison_rows = COALESCE((
    SELECT jsonb_agg(
      CASE
        WHEN elem->>'feature' ILIKE '%Offline Video%' THEN jsonb_set(elem, '{feature}', '"Android Native App Offline Lesson Sync"'::jsonb)
        ELSE elem
      END
    )
    FROM jsonb_array_elements(comparison_rows) AS elem
    WHERE COALESCE(elem->>'category', '') <> 'Video Courses'
      AND COALESCE(elem->>'feature', '') NOT ILIKE '%Video Course%'
  ), '[]'::jsonb),
  faqs = COALESCE((
    SELECT jsonb_agg(
      CASE
        WHEN elem->>'a' ILIKE '%video course%' THEN
          jsonb_set(elem, '{a}', to_jsonb(replace(replace(elem->>'a', ' tier or video course,', ' plan tier,'), ', video resume positions', '')))
        ELSE elem
      END
    )
    FROM jsonb_array_elements(faqs) AS elem
  ), '[]'::jsonb),
  updated_at = now()
WHERE id = 'default';

UPDATE public.pricing_plans
SET
  tagline = replace(replace(tagline, ' Video courses are sold separately.', ''), ', and free preview videos', ''),
  features = COALESCE((
    SELECT jsonb_agg(f)
    FROM jsonb_array_elements(features) AS f
    WHERE COALESCE(f->>'text', '') NOT ILIKE '%video course%'
  ), '[]'::jsonb)
WHERE tagline ILIKE '%video%' OR features::text ILIKE '%video course%';

-- 5. Tidy non-chapter 'petro-*' IDs out of petro-buet-it linked_chapters (so only real syllabus IDs render).
UPDATE public.prep_lessons
SET linked_chapters = COALESCE((
  SELECT jsonb_agg(el)
  FROM jsonb_array_elements_text(linked_chapters) AS el
  WHERE el NOT LIKE 'petro-%'
), '[]'::jsonb)
WHERE course_key = 'petro-buet-it'
  AND linked_chapters::text LIKE '%petro-%';

NOTIFY pgrst, 'reload schema';
