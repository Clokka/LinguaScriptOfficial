-- Known words turn green for the level a learner picked. Run core-vocabulary.sql first. Safe to run more than once.
--   Fast track: the most used words, as many as the level's target.
--   CEFR: every word of the levels BELOW theirs. Their own level is what they are working through, so the bar can climb.
-- A word that was added for them and never practised turns green too. A word they practised keeps its colour.
-- Without this, adding thousands of words takes longer than the 8 seconds the app allows.
CREATE INDEX IF NOT EXISTS saved_words_apostrophe_idx ON public.saved_words (user_id, language) WHERE word LIKE '%''%';

CREATE OR REPLACE FUNCTION public.mark_known_words(_user uuid, _language text, _level text, _mode text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  target integer := public.cefr_cumulative_target(_level);
  levels text[] := ARRAY['a1','a2','b1','b2','c1','c2'];
  mine integer := array_position(levels, lower(coalesce(_level,'')));
  below integer := CASE WHEN mine > 1 THEN public.cefr_cumulative_target(levels[mine - 1]) ELSE 0 END;
  n integer;
  added integer;
BEGIN
  IF mine IS NULL THEN RETURN 0; END IF;
  -- Two steps, not one upsert: the live trigger saved_words_tidy can turn "dont" into "don't", so two list words may become one row.
  CREATE TEMP TABLE IF NOT EXISTS _known (word text, translation text, rank integer, cefr_level text) ON COMMIT DROP;
  TRUNCATE pg_temp._known;
  INSERT INTO pg_temp._known
    SELECT cv.word, cv.translation, cv.rank, cv.cefr_level
      FROM public.core_vocabulary cv
     WHERE cv.language = _language
       AND CASE WHEN lower(coalesce(_mode,'fluency')) = 'cefr'
                THEN array_position(levels, cv.cefr_level) < mine
                  -- "est" and "suis" are in no level list, only "être" is. The common ones count as known too.
                  OR (cv.cefr_level IS NULL AND cv.rank <= below)
                ELSE cv.rank <= target END;

  UPDATE public.saved_words sw
     SET state = 'green', state_changed_at = now(), green_revealed_at = now(), next_review = DATE '2999-01-01'
    FROM pg_temp._known k
   WHERE sw.user_id = _user AND sw.language = _language AND sw.word = k.word
     AND sw.state = 'red' AND sw.review_count = 0 AND sw.times_correct = 0;
  GET DIAGNOSTICS n = ROW_COUNT;

  INSERT INTO public.saved_words
    (user_id, word, translation, language, state, state_changed_at, green_revealed_at, next_review, frequency_rank, frequency_level)
  SELECT _user, k.word, coalesce(k.translation,''), _language, 'green', now(), now(), DATE '2999-01-01', k.rank, k.cefr_level
    FROM pg_temp._known k
   WHERE NOT EXISTS (SELECT 1 FROM public.saved_words s WHERE s.user_id = _user AND s.language = _language AND s.word = k.word)
   ORDER BY (k.word LIKE '%''%'), k.rank  -- plain words first, so "la" is saved before "l'a"
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS added = ROW_COUNT;
  n := n + added;
  RETURN n;
END $function$;
REVOKE ALL ON FUNCTION public.mark_known_words(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.seed_known_vocabulary(_language text, _level text, _mode text DEFAULT 'fluency'::text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE n integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF coalesce(trim(_language),'') = '' THEN RETURN 0; END IF;
  n := public.mark_known_words(auth.uid(), _language, _level, _mode);
  UPDATE public.language_profiles
     SET seeded_level = lower(coalesce(_level,'')), seeded_mode = lower(coalesce(_mode,'fluency'))
   WHERE user_id = auth.uid() AND language = _language;
  RETURN n;
END $function$;

-- Learners who picked a level while the list was empty (seeded_level is set only for a level they chose themselves).
SELECT language, cefr_level, public.mark_known_words(user_id, language, cefr_level, mode) AS turned_green
  FROM public.language_profiles WHERE seeded_level IS NOT NULL AND seeded_level <> '';
NOTIFY pgrst, 'reload schema';
