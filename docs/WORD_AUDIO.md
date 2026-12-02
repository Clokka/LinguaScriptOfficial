# Word audio (one clip per saved word)

When a word is saved, a spoken clip is made once with Google Cloud Text-to-Speech,
stored in the `word-audio` bucket, and listed in `public.word_audio`. Every learner who
hears that word then gets the same clip, and nothing is paid for twice.

Pieces:
- `docs/sql/word-audio.sql`: the table, the bucket, and the trigger on `saved_words`.
- `supabase/functions/word-audio`: makes and stores the clip.
- `src/lib/wordAudio.ts`: the app plays the stored clip first (`speak()` in
  `src/contexts/LanguageContext.tsx`). If there is none yet, the phone voice plays and a
  clip is made for next time.

## One-off setup (run once, on the Supabase project wxlvxkeqhdlknthmliql)

1. **Google voice key.** In Google Cloud, enable the *Cloud Text-to-Speech API* for the
   project, and create an API key limited to that API.
2. **Shared secret.** Pick a long random text (for example 40 letters and numbers). In the
   Supabase SQL Editor run:
   `select vault.create_secret('THE_RANDOM_TEXT', 'word_audio_secret');`
3. **Function secrets** (Supabase → Edge Functions → Secrets):
   - `GOOGLE_TTS_API_KEY` = the Google key from step 1
   - `WORD_AUDIO_SECRET` = the same random text from step 2
4. **Run the SQL.** Paste `docs/sql/word-audio.sql` into the SQL Editor and run it.
5. **Deploy the function:** `supabase functions deploy word-audio --project-ref wxlvxkeqhdlknthmliql`
   (`verify_jwt = false` is already set in `supabase/config.toml`.)

Until steps 1–3 are done, saving still works; the trigger does nothing and the phone
voice is used, exactly as before.

## Cost and safety

- Each word is made once. Standard voices are cheap, and Google has a free monthly
  allowance. Check the current prices on Google's pricing page before a big import.
- The function only makes clips for the trigger (secret) or for a signed-in learner's own
  saved word. Words are capped at 80 characters.
