-- Known words turn green for the level a learner picked. Run core-vocabulary.sql first. Safe to run more than once.
--   Fast track: the most used words, as many as the level's target.
--   CEFR: every word of the levels BELOW theirs. Their own level is what they are working through, so the bar can climb.
-- A word that was added for them and never practised turns green too. A word they practised keeps its colour.
CREATE OR REPLACE FUNCTION public.mark_known_words(_user uuid, _language text, _level text, _mode text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  target integer := public.cefr_cumulative_target(_level);
  levels text[] := ARRAY['a1','a2','b1','b2','c1','c2'];
  mine integer := array_position(levels, lower(coalesce(_level,'')));
  below integer := CASE WHEN mine > 1 THEN public.cefr_cumulative_target(levels[mine - 1]) ELSE 0 END;
  n integer;
BEGIN
  IF mine IS NULL THEN RETURN 0; END IF;
  WITH known AS (
    SELECT cv.word, cv.translation, cv.rank, cv.cefr_level
      FROM public.core_vocabulary cv
     WHERE cv.language = _language
       AND CASE WHEN lower(coalesce(_mode,'fluency')) = 'cefr'
                THEN array_position(levels, cv.cefr_level) < mine
                  -- "est" and "suis" are in no level list, only "être" is. The common ones count as known too.
                  OR (cv.cefr_level IS NULL AND cv.rank <= below)
                ELSE cv.rank <= target END
  ), done AS (
    INSERT INTO public.saved_words AS sw
      (user_id, word, translation, language, state, state_changed_at, green_revealed_at, next_review, frequency_rank, frequency_level)
    SELECT _user, k.word, coalesce(k.translation,''), _language, 'green', now(), now(), DATE '2999-01-01', k.rank, k.cefr_level
      FROM known k
    ON CONFLICT (user_id, word, language) DO UPDATE
       SET state = 'green', state_changed_at = now(), green_revealed_at = now(), next_review = DATE '2999-01-01'
     WHERE sw.state = 'red' AND sw.review_count = 0 AND sw.times_correct = 0
    RETURNING 1
  )
  SELECT count(*) INTO n FROM done;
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
