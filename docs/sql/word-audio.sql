-- LinguaScript word audio: one spoken clip per word, made when the word is saved.
-- One paste, safe to run again. Supabase → SQL Editor (project wxlvxkeqhdlknthmliql).
--
-- Before or after running this, do the two one-off steps in docs/WORD_AUDIO.md:
--   1. Make the shared secret (Vault) and the same value as the WORD_AUDIO_SECRET
--      function secret.
--   2. Add GOOGLE_TTS_API_KEY and WORD_AUDIO_SECRET to the Edge Function secrets.

create extension if not exists supabase_vault;
create extension if not exists pg_net;

-- One clip per language + word, shared by every learner (the same word is never paid for twice).
create table if not exists public.word_audio (
  language text not null,
  word_key text not null,
  storage_path text not null,
  created_at timestamptz not null default now(),
  primary key (language, word_key)
);

alter table public.word_audio enable row level security;

drop policy if exists "word audio is readable by everyone" on public.word_audio;
create policy "word audio is readable by everyone"
  on public.word_audio for select
  using (true);
-- No insert/update/delete policies: only the word-audio function (service role) writes here.

-- The clips themselves: a public bucket (the words are not personal data).
insert into storage.buckets (id, name, public)
values ('word-audio', 'word-audio', true)
on conflict (id) do nothing;

-- Runs for every new saved word, from any screen (website, app, extension, MCP tools).
-- It asks the word-audio function to make the clip in the background; the save never waits.
create or replace function public.queue_word_audio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  secret text;
begin
  if new.word is null or length(trim(new.word)) = 0 or length(new.word) > 80 then
    return new;
  end if;

  select decrypted_secret into secret
  from vault.decrypted_secrets
  where name = 'word_audio_secret'
  limit 1;

  -- Without the secret, do nothing: saving must never fail because of audio.
  if secret is null then
    return new;
  end if;

  perform net.http_post(
    url := 'https://wxlvxkeqhdlknthmliql.supabase.co/functions/v1/word-audio',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-word-audio-secret', secret
    ),
    body := jsonb_build_object('language', new.language, 'word', new.word)
  );

  return new;
end;
$$;

drop trigger if exists saved_words_queue_audio on public.saved_words;
create trigger saved_words_queue_audio
  after insert on public.saved_words
  for each row
  execute function public.queue_word_audio();

notify pgrst, 'reload schema';
