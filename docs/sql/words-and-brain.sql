-- 1. Words: every save, from the site, the extension or an AI, is tidied here, so an old extension is fixed too.
CREATE OR REPLACE FUNCTION public.ls_word_key(w text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $f$
  SELECT btrim(regexp_replace(lower(coalesce(w, '')), '[.,!?;:"''`«»()…“”‘’¿¡\[\]]', '', 'g'));
$f$;

CREATE OR REPLACE FUNCTION public.ls_tidy_saved_word() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $f$
DECLARE
  k text; rest text; pat text; hit text; had record; d record; mine text;
BEGIN
  k := public.ls_word_key(NEW.word);
  IF k = '' OR length(k) > 200 THEN RETURN NEW; END IF;

  -- The same word is already there, spelled with or without its apostrophe.
  IF TG_OP = 'INSERT' THEN
    SELECT s.id, s.word INTO had FROM public.saved_words s
     WHERE s.user_id = NEW.user_id AND s.language = NEW.language AND s.word <> NEW.word AND s.word LIKE '%''%' AND public.ls_word_key(s.word) = k LIMIT 1;
    IF FOUND THEN
      IF NEW.video_saved_at IS NOT NULL AND NEW.word !~ '''' THEN
        UPDATE public.saved_words SET video_saved_at = NEW.video_saved_at WHERE id = had.id;
        RETURN NULL;
      END IF;
      NEW.word := had.word;
    END IF;
  END IF;

  -- "lépuisement" came from "l'épuisement": put the apostrophe back from the sentence it was saved from.
  IF NEW.word !~ '[''’]' AND NEW.language IN ('fr', 'it', 'en') AND coalesce(NEW.context, '') ~ '[''’]' AND k ~ '^[[:alpha:] -]+$' THEN
    SELECT string_agg(c, '[''’]?') INTO pat FROM regexp_split_to_table(k, '') c;
    hit := (regexp_match(NEW.context, '(?:^|[^[:alpha:]''’])(' || pat || ')(?:$|[^[:alpha:]])', 'i'))[1];
    IF hit ~ '[''’]' THEN
      hit := lower(replace(hit, '’', ''''));
      IF NOT EXISTS (SELECT 1 FROM public.saved_words s WHERE s.user_id = NEW.user_id AND s.language = NEW.language AND s.word = hit AND s.id <> NEW.id) THEN
        NEW.word := hit;
      END IF;
    END IF;
  END IF;

  -- The base form and its meaning, from the dictionary.
  IF NEW.word !~ '\s' THEN
    IF NEW.language IN ('fr', 'it') THEN rest := public.ls_word_key(substring(replace(NEW.word, '’', '''') from '^[[:alpha:]]{1,7}''([[:alpha:]].*)$')); END IF;
    SELECT native_language INTO mine FROM public.profiles WHERE user_id = NEW.user_id;
    mine := coalesce(nullif(mine, ''), 'en');
    SELECT w.lemma, w.translation, w.pos, w.target INTO d FROM public.word_dictionary w
     WHERE w.language = NEW.language AND w.word IN (k, nullif(rest, '')) AND w.lemma IS NOT NULL
     -- "t'as" is "as" (avoir), not "tas" (a heap); but "aujourd'hui" is a word of its own.
     ORDER BY (w.target = mine) DESC, CASE WHEN w.word <> k THEN 1 WHEN w.lemma ~ '''' THEN 2 ELSE 0 END DESC LIMIT 1;
    IF FOUND THEN
      NEW.lemma := d.lemma;
      NEW.pos := coalesce(nullif(d.pos, ''), NEW.pos);
      NEW.is_inflected := public.ls_word_key(d.lemma) <> public.ls_word_key(NEW.word);
      IF d.target = mine THEN
        NEW.lemma_translation := d.translation;
        IF btrim(coalesce(NEW.translation, '')) = '' THEN NEW.translation := d.translation; END IF;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW; -- tidying must never stop a word from being saved
END $f$;

CREATE OR REPLACE TRIGGER saved_words_tidy BEFORE INSERT OR UPDATE OF word ON public.saved_words
  FOR EACH ROW EXECUTE FUNCTION public.ls_tidy_saved_word();

-- 2. The brain: a few short lines an AI may keep about a learner. Only the learner can read or change theirs.
CREATE TABLE IF NOT EXISTS public.learner_notes (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic text NOT NULL CHECK (length(topic) BETWEEN 2 AND 30),
  note text NOT NULL CHECK (length(note) BETWEEN 3 AND 160),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, topic)
);
ALTER TABLE public.learner_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own notes" ON public.learner_notes FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_notes TO authenticated;

CREATE OR REPLACE FUNCTION public.ls_notes_limit() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $f$
BEGIN
  IF (SELECT count(*) FROM public.learner_notes n WHERE n.user_id = NEW.user_id AND n.topic <> NEW.topic) >= 12 THEN RAISE EXCEPTION 'The brain holds 12 topics'; END IF;
  RETURN NEW;
END $f$;
CREATE OR REPLACE TRIGGER learner_notes_limit BEFORE INSERT ON public.learner_notes FOR EACH ROW EXECUTE FUNCTION public.ls_notes_limit();
