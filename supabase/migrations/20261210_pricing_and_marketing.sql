BEGIN;

-- ============================================================================
-- Configurable Pricing Tiers & Landing/Marketing Settings
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pricing_plans (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                     text NOT NULL UNIQUE CHECK (char_length(slug) BETWEEN 1 AND 64),
  name                     text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  tagline                  text NOT NULL DEFAULT '' CHECK (char_length(tagline) <= 220),
  badge_text               text NOT NULL DEFAULT '' CHECK (char_length(badge_text) <= 40),
  currency                 text NOT NULL DEFAULT '৳' CHECK (char_length(currency) BETWEEN 1 AND 8),
  price_monthly            numeric NOT NULL DEFAULT 0 CHECK (price_monthly >= 0),
  price_quarterly          numeric NOT NULL DEFAULT 0 CHECK (price_quarterly >= 0),
  price_lifetime           numeric NOT NULL DEFAULT 0 CHECK (price_lifetime >= 0),
  original_price_monthly   numeric,
  original_price_quarterly numeric,
  original_price_lifetime  numeric,
  billing_note             text NOT NULL DEFAULT '' CHECK (char_length(billing_note) <= 140),
  course_id                uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  cta_label                text NOT NULL DEFAULT 'Get Started' CHECK (char_length(cta_label) BETWEEN 1 AND 50),
  cta_href                 text NOT NULL DEFAULT '/login' CHECK (char_length(cta_href) <= 200),
  features                 jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_featured              boolean NOT NULL DEFAULT false,
  is_active                boolean NOT NULL DEFAULT true,
  sort_order               integer NOT NULL DEFAULT 0,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pricing_plans_order_idx ON public.pricing_plans (sort_order, created_at);

ALTER TABLE public.pricing_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pricing_plans FROM web_anon, anon, authenticated;
GRANT SELECT ON public.pricing_plans TO web_anon, anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.pricing_plans TO authenticated;

DROP POLICY IF EXISTS pricing_plans_read  ON public.pricing_plans;
DROP POLICY IF EXISTS pricing_plans_admin ON public.pricing_plans;
CREATE POLICY pricing_plans_read  ON public.pricing_plans FOR SELECT USING (is_active OR app.is_admin());
CREATE POLICY pricing_plans_admin ON public.pricing_plans FOR ALL USING (app.is_admin()) WITH CHECK (app.is_admin());

-- ============================================================================
-- Site Landing & Marketing Config (publicly readable, admin-editable)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.site_marketing_config (
  id                       text PRIMARY KEY DEFAULT 'default',
  hero_badge               text NOT NULL DEFAULT '2026 IT & Govt Job Preparation · Web + Android',
  hero_title               text NOT NULL DEFAULT 'Everything you need to crack Bangladesh IT & Govt exams.',
  hero_subtitle            text NOT NULL DEFAULT 'Structured 120-day daily roadmaps, 20,000+ verified MCQs, written guides, viva cards and offline Android sync in one clean workspace, plus video courses you can enroll in separately.',
  hero_primary_cta_label   text NOT NULL DEFAULT 'Start Free Preparation',
  hero_primary_cta_href    text NOT NULL DEFAULT '/login?mode=signup',
  hero_secondary_cta_label text NOT NULL DEFAULT 'Explore Features',
  hero_secondary_cta_href  text NOT NULL DEFAULT '/features',
  promo_enabled            boolean NOT NULL DEFAULT true,
  promo_badge              text NOT NULL DEFAULT 'NEW COHORT',
  promo_text               text NOT NULL DEFAULT 'Save 25% on quarterly exam sprint plans & get full AD (ICT) Crash Course access.',
  promo_href               text NOT NULL DEFAULT '/pricing',
  currency_symbol          text NOT NULL DEFAULT '৳',
  default_cycle            text NOT NULL DEFAULT 'quarterly' CHECK (default_cycle IN ('monthly', 'quarterly', 'lifetime')),
  cycle_labels             jsonb NOT NULL DEFAULT '{"monthly":"Monthly","quarterly":"3 Months · Sprint","lifetime":"Full Cohort","quarterly_badge":"Save 25%","lifetime_badge":"Best Value"}'::jsonb,
  comparison_rows          jsonb NOT NULL DEFAULT '[]'::jsonb,
  testimonials             jsonb NOT NULL DEFAULT '[]'::jsonb,
  faqs                     jsonb NOT NULL DEFAULT '[]'::jsonb,
  support_email            text NOT NULL DEFAULT 'support@armorclub.org',
  support_phone            text NOT NULL DEFAULT '',
  support_telegram         text NOT NULL DEFAULT '',
  updated_at               timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_marketing_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_marketing_config FROM web_anon, anon, authenticated;
GRANT SELECT ON public.site_marketing_config TO web_anon, anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.site_marketing_config TO authenticated;

DROP POLICY IF EXISTS site_marketing_read  ON public.site_marketing_config;
DROP POLICY IF EXISTS site_marketing_admin ON public.site_marketing_config;
CREATE POLICY site_marketing_read  ON public.site_marketing_config FOR SELECT USING (true);
CREATE POLICY site_marketing_admin ON public.site_marketing_config FOR ALL USING (app.is_admin()) WITH CHECK (app.is_admin());

-- ============================================================================
-- Plan Subscription Requests (for platform tiers not tied to a single course)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.plan_subscription_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE DEFAULT app.uid(),
  plan_id         uuid REFERENCES public.pricing_plans(id) ON DELETE SET NULL,
  plan_name       text NOT NULL CHECK (char_length(plan_name) BETWEEN 1 AND 80),
  billing_cycle   text NOT NULL DEFAULT 'quarterly' CHECK (billing_cycle IN ('monthly', 'quarterly', 'lifetime')),
  amount          numeric NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency        text NOT NULL DEFAULT '৳',
  payment_method  text NOT NULL CHECK (char_length(payment_method) BETWEEN 1 AND 60),
  sender_number   text NOT NULL CHECK (char_length(sender_number) BETWEEN 3 AND 40),
  transaction_id  text NOT NULL CHECK (char_length(transaction_id) BETWEEN 3 AND 100),
  notes           text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  reviewed_at     timestamptz
);

CREATE INDEX IF NOT EXISTS plan_sub_req_user_idx ON public.plan_subscription_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS plan_sub_req_status_idx ON public.plan_subscription_requests (status, created_at DESC);

ALTER TABLE public.plan_subscription_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_subscription_requests FROM web_anon, anon, authenticated;
GRANT SELECT, INSERT ON public.plan_subscription_requests TO authenticated;
GRANT UPDATE, DELETE ON public.plan_subscription_requests TO authenticated;

CREATE OR REPLACE FUNCTION app.guard_plan_subscription_request()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT app.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.status := 'pending';
      NEW.reviewed_at := NULL;
      NEW.user_id := app.uid();
    ELSE
      RAISE EXCEPTION 'Only admins can update subscription request status' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_plan_subscription ON public.plan_subscription_requests;
CREATE TRIGGER trg_guard_plan_subscription
  BEFORE INSERT OR UPDATE ON public.plan_subscription_requests
  FOR EACH ROW EXECUTE FUNCTION app.guard_plan_subscription_request();

DROP POLICY IF EXISTS plan_sub_read   ON public.plan_subscription_requests;
DROP POLICY IF EXISTS plan_sub_insert ON public.plan_subscription_requests;
DROP POLICY IF EXISTS plan_sub_admin  ON public.plan_subscription_requests;
CREATE POLICY plan_sub_read   ON public.plan_subscription_requests FOR SELECT USING (user_id = app.uid() OR app.is_admin());
CREATE POLICY plan_sub_insert ON public.plan_subscription_requests FOR INSERT WITH CHECK (user_id = app.uid() OR app.is_admin());
CREATE POLICY plan_sub_admin  ON public.plan_subscription_requests FOR UPDATE USING (app.is_admin()) WITH CHECK (app.is_admin());
CREATE POLICY plan_sub_delete ON public.plan_subscription_requests FOR DELETE USING (app.is_admin());

-- ============================================================================
-- Seed Default Pricing Plans & Marketing Config
-- ============================================================================

INSERT INTO public.pricing_plans (
  slug, name, tagline, badge_text, currency,
  price_monthly, price_quarterly, price_lifetime,
  original_price_monthly, original_price_quarterly, original_price_lifetime,
  billing_note, cta_label, cta_href, features, is_featured, is_active, sort_order
)
VALUES
  (
    'free-starter',
    'Starter Free',
    'Try core study roadmaps, sample lessons, and free preview videos.',
    'FREE FOREVER',
    '৳',
    0, 0, 0,
    NULL, NULL, NULL,
    'No credit card required · upgrade anytime',
    'Create Free Account',
    '/login?mode=signup',
    '[
      {"text": "All 21 structured study plan roadmaps", "included": true},
      {"text": "Free preview lessons & Study Library overview", "included": true},
      {"text": "Daily progress tracking & streak sync", "included": true},
      {"text": "Community Forum & Open Job Circulars", "included": true},
      {"text": "Unlimited timed mocks & mistake recovery", "included": false},
      {"text": "Full video course cohorts & PDF downloads", "included": false}
    ]'::jsonb,
    false, true, 0
  ),
  (
    'pro-exam-sprint',
    'Pro Exam Prep',
    'Full MCQ & written bank, past papers, weighted mocks, Viva & AD Crash Course.',
    'MOST POPULAR',
    '৳',
    490, 1190, 2490,
    690, 1650, 3500,
    'Includes Web + Android APK sync across all devices',
    'Upgrade to Pro',
    '/pricing',
    '[
      {"text": "20,398+ MCQs with verified keys & explanations", "included": true},
      {"text": "7,283+ Written prompts with model guides", "included": true},
      {"text": "358+ Past papers & 39 Live Weighted Mocks", "included": true},
      {"text": "AD (ICT) 54-lesson Crash Course + Bilingual notes", "included": true},
      {"text": "250 Viva flashcards & Maths Speed Drill", "included": true},
      {"text": "Offline Android APK access & bookmark sync", "included": true}
    ]'::jsonb,
    true, true, 1
  ),
  (
    'complete-batch',
    'All-Access Batch',
    'Everything in Pro plus handwritten PDFs, written evaluation & mock reviews. Video courses are sold separately.',
    'COMPLETE BUNDLE',
    '৳',
    790, 1990, 3990,
    1100, 2750, 5500,
    'Best for AD (ICT), Bank Officer & Govt IT cohorts',
    'Get All-Access',
    '#checkout',
    '[
      {"text": "Everything included in Pro Exam Prep", "included": true},
      {"text": "Handwritten PDF notes for every subject", "included": true},
      {"text": "Downloadable handouts & slides", "included": true},
      {"text": "Subject-wise written evaluation & priority support", "included": true},
      {"text": "Custom AI study planner & exam simulator", "included": true},
      {"text": "Direct instructor Q&A & cohort updates", "included": true}
    ]'::jsonb,
    false, true, 2
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.site_marketing_config (
  id, comparison_rows, testimonials, faqs
)
VALUES (
  'default',
  '[
    {"category": "Curriculum & Plans", "feature": "21 Official Track Study Plans (Bank, BPSC, Govt, ICT)", "values": {"free-starter": true, "pro-exam-sprint": true, "complete-batch": true}},
    {"category": "Curriculum & Plans", "feature": "Daily 8-Sitting Workspace & Stage Personalization", "values": {"free-starter": true, "pro-exam-sprint": true, "complete-batch": true}},
    {"category": "Question Bank", "feature": "Verified MCQ Bank (20,398+ questions)", "values": {"free-starter": "Limited preview", "pro-exam-sprint": "Unlimited", "complete-batch": "Unlimited"}},
    {"category": "Question Bank", "feature": "Past Papers & Weighted Live Mocks (397 papers)", "values": {"free-starter": "2 samples", "pro-exam-sprint": "All 397 papers", "complete-batch": "All 397 papers"}},
    {"category": "Question Bank", "feature": "Written Practice & Model Guides (7,283 questions)", "values": {"free-starter": "Preview", "pro-exam-sprint": true, "complete-batch": true}},
    {"category": "Library & Viva", "feature": "Study Library, AD Crash Course & 250 Viva Cards", "values": {"free-starter": "Sample chapters", "pro-exam-sprint": true, "complete-batch": true}},
    {"category": "Video Courses", "feature": "HD Video Courses, Handouts & Timestamped Notes", "values": {"free-starter": "Free preview lessons", "pro-exam-sprint": "Sold separately", "complete-batch": "Sold separately"}},
    {"category": "Platform", "feature": "Android Native App Offline Video & Lesson Sync", "values": {"free-starter": true, "pro-exam-sprint": true, "complete-batch": true}}
  ]'::jsonb,
  '[
    {"name": "Rafiqul Islam", "role": "Bangladesh Bank AD (ICT) Candidate", "badge": "120-Day Plan", "quote": "Having the daily 8-sitting breakdown with lessons, MCQs, and written prompts on one screen stopped me from drowning in scattered PDFs."},
    {"name": "Nusrat Jahan", "role": "Senior Officer (IT) Aspirant", "badge": "Speed Drill + Bank", "quote": "I commute two hours a day, so syncing my progress and explanations between the Android app and my laptop made consistency automatic."},
    {"name": "Tanvir Ahmed", "role": "BPSC & Asst. Programmer Prep", "badge": "Question Bank", "quote": "Past question papers with instant negative-mark simulation and a dedicated Mistakes queue helped raise my mock scores in three weeks."}
  ]'::jsonb,
  '[
    {"category": "General", "q": "What exams does StudyMate cover?", "a": "StudyMate includes dedicated roadmaps and question banks for Bangladesh Bank AD (ICT), Bank IT/SO, BPSC Non-Cadre (Assistant Programmer / Maintenance Engineer), BUET-pattern sets, NTRCA ICT, and Govt IT recruitment exams."},
    {"category": "Pricing & Payments", "q": "How do I pay and activate a plan?", "a": "Select your preferred tier or video course, pay via bKash, Nagad, or Bank transfer shown in checkout, and submit your Transaction ID (TrxID). Admins verify requests quickly and unlock full access."},
    {"category": "Pricing & Payments", "q": "Can pricing or plans change?", "a": "Admins can update tier pricing, billing cycles, discounts, and included features at any time in Admin -> Pricing & Landing, and existing approved enrollments keep their cohort access."},
    {"category": "Study Plans & Exams", "q": "What happens if I switch my active Study Plan?", "a": "All your completed days, completed sittings, MCQ attempts, and bookmarks are preserved safely — switching lets you compare another post or resume seamlessly whenever you switch back."},
    {"category": "Android App & Offline", "q": "Does my progress sync between the Web app and Android APK?", "a": "Yes. Signing in with the same account syncs your active Study Plan, completed sittings, MCQ accuracy, bookmarks, video resume positions, and Viva mastery in real time."}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';
