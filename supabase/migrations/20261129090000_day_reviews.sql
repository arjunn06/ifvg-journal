-- Review: for each trading day, did the trader follow their rules or break them.
--
-- The journal's "Journal week" review shows every trading day of a week or month as a card; the trader drags it into
-- "Followed the rules" or "Broke the rules". One row per user per day (a day with no row has not been sorted yet).
-- The day is a calendar date in the trader's own time zone, the same date the calendar page files the trades under.
--
-- Until this migration is applied the app keeps the verdicts in the browser instead, and copies them up the first
-- time this table answers. Safe to run more than once.

CREATE TABLE IF NOT EXISTS public.day_reviews (
  user_id        uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  review_date    date        NOT NULL,
  followed_rules boolean     NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, review_date)
);

ALTER TABLE public.day_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own day reviews" ON public.day_reviews;
CREATE POLICY "Users can view their own day reviews"
  ON public.day_reviews FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create their own day reviews" ON public.day_reviews;
CREATE POLICY "Users can create their own day reviews"
  ON public.day_reviews FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own day reviews" ON public.day_reviews;
CREATE POLICY "Users can update their own day reviews"
  ON public.day_reviews FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own day reviews" ON public.day_reviews;
CREATE POLICY "Users can delete their own day reviews"
  ON public.day_reviews FOR DELETE USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_reviews TO authenticated;

-- Keep updated_at honest on edits. This is the table's own trigger function: the project's shared
-- public.update_updated_at_column() is not guaranteed to exist (it did not in the live database), and this
-- migration should not depend on it.
CREATE OR REPLACE FUNCTION public.day_reviews_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_day_reviews_updated_at ON public.day_reviews;
CREATE TRIGGER update_day_reviews_updated_at
  BEFORE UPDATE ON public.day_reviews
  FOR EACH ROW EXECUTE FUNCTION public.day_reviews_touch_updated_at();
