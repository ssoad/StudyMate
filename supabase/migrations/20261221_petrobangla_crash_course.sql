-- Allow 'petro-buet-it' as a first-class Study Library crash course track
-- alongside 'learn' (Core Library) and 'bb-ad-ict' (AD (ICT) Crash Course).

BEGIN;

ALTER TABLE public.prep_subjects
  DROP CONSTRAINT IF EXISTS prep_subjects_course_key_check;

ALTER TABLE public.prep_subjects
  ADD CONSTRAINT prep_subjects_course_key_check
  CHECK (course_key = ANY (ARRAY['learn'::text, 'bb-ad-ict'::text, 'petro-buet-it'::text]));

ALTER TABLE public.prep_lessons
  DROP CONSTRAINT IF EXISTS prep_lessons_course_key_check;

ALTER TABLE public.prep_lessons
  ADD CONSTRAINT prep_lessons_course_key_check
  CHECK (course_key = ANY (ARRAY['learn'::text, 'bb-ad-ict'::text, 'petro-buet-it'::text]));

COMMIT;
