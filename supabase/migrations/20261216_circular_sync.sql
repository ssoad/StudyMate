-- Hourly job-circular sync from the ARBS Academy board API (open access).
-- The server fetches https://api.arbsacademy.com/api/board/ at most once an hour
-- and caches everything here; apps only ever read this table.

ALTER TABLE public.prep_job_circulars
  ADD COLUMN IF NOT EXISTS posts            jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS source_post_slug text  NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS source_hash      text  NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS on_board         boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS detail_synced_at timestamptz,
  ADD COLUMN IF NOT EXISTS synced_at        timestamptz;

COMMENT ON COLUMN public.prep_job_circulars.posts IS
  'Every post in this circular from the source board: slug, title, grade, vacancies, bucket, is_open, status.';
COMMENT ON COLUMN public.prep_job_circulars.source_post_slug IS
  'The post whose details fill this row (the most active one).';

-- One row per sync source: when it last ran and what it did. Server-only.
CREATE TABLE IF NOT EXISTS public.prep_sync_state (
  source           text PRIMARY KEY,
  last_started_at  timestamptz,
  last_finished_at timestamptz,
  last_ok_at       timestamptz,
  last_error       text NOT NULL DEFAULT '',
  stats            jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE public.prep_sync_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prep_sync_state FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_anon') THEN
    EXECUTE 'REVOKE ALL ON public.prep_sync_state FROM web_anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.prep_sync_state FROM anon, authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON public.prep_sync_state TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
