-- The Friends page (Buddy, Group, This week). Nobody reads these tables directly:
-- every read and write goes through the functions below, which check who you are.
-- Questions and answers are numbers (src/lib/friendQuestions.ts), so no free text is ever stored.
-- A "day" is a UTC day, so everyone gets the same question. A week starts on Monday.

create table if not exists public.friend_answers (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  question smallint not null check (question between 0 and 9),
  answer smallint not null check (answer between 0 and 3),
  language text not null check (language ~ '^[a-z]{2,3}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table if not exists public.friend_asks (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  question smallint not null check (question between 0 and 9),
  answer smallint check (answer between 0 and 3),
  answer_language text check (answer_language ~ '^[a-z]{2,3}$'),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  check (from_user <> to_user)
);
create unique index if not exists friend_asks_one_open on public.friend_asks (from_user, to_user) where answer is null;
create index if not exists friend_asks_to on public.friend_asks (to_user, created_at desc);
create table if not exists public.friend_nudges (
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (from_user, to_user, day)
);
create index if not exists friend_nudges_to on public.friend_nudges (to_user, day);
alter table public.friend_answers enable row level security;
alter table public.friend_asks enable row level security;
alter table public.friend_nudges enable row level security;
revoke all on public.friend_answers, public.friend_asks, public.friend_nudges from anon, authenticated;

-- Only the person who was asked can say yes. Before, someone could accept their own request
-- (or write an accepted one). Requests go through add_friend_by_code / accept_friend_request.
drop policy if exists "Users create friendship requests from themselves" on public.friendships;
drop policy if exists "Users update their friendships" on public.friendships;
-- A friend could read the whole profile row, watch history included. friends_home() gives only what the page shows.
drop policy if exists "Friends can view each other's profile" on public.profiles;

create or replace function public.friends_today() returns date language sql stable set search_path to 'public'
as $$ select (now() at time zone 'utc')::date $$;

-- Me and the people who said yes, either way round.
create or replace function public.friends_circle(_me uuid) returns setof uuid language sql stable security definer set search_path to 'public'
as $$ select _me union select friend_id from friendships where user_id = _me and status = 'accepted'
      union select user_id from friendships where friend_id = _me and status = 'accepted' $$;

-- Everything the page shows. Progress (days, words, the 5 words) only for people who switched "Public account" on.
create or replace function public.friends_home(_language text default null, _words text[] default '{}') returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); today date := friends_today(); mon date := date_trunc('week', friends_today())::date; out jsonb;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  with c as (select u from friends_circle(me) u),
  p as (
    select pr.user_id id, pr.user_id = me self, (pr.user_id = me or pr.is_public) open,
           case when pr.user_id = me and coalesce(pr.display_name,'') <> '' and position('@' in pr.display_name) = 0 then pr.display_name
                else safe_display_name(pr.user_id, pr.display_name, pr.username) end nm,
           coalesce(pr.active_pet, 'chameleon') pet, lower(coalesce(pr.learning_language, '')) lang, pr.cef_level, pr.is_public
      from profiles pr join c on c.u = pr.user_id)
  select jsonb_build_object('today', today, 'people', coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'self', p.self, 'name', p.nm, 'pet', p.pet, 'language', p.lang, 'open', p.open, 'public', p.is_public,
      'level', coalesce((select l.cefr_level from language_profiles l where l.user_id = p.id and l.language = p.lang limit 1), p.cef_level),
      'words', case when p.open then (select count(distinct w.id) from saved_words w where w.user_id = p.id and w.last_correct_at >= mon::timestamp at time zone 'utc') end,
      'days', case when p.open then (select coalesce(jsonb_agg(distinct d order by d), '[]') from (
          select extract(isodow from x.created_at at time zone 'utc')::int d from xp_events x where x.user_id = p.id and x.created_at >= mon::timestamp at time zone 'utc'
          union select extract(isodow from a.date)::int from activity_log a where a.user_id = p.id and a.date between mon and today) q) end,
      'five', case when p.open and _language is not null and (p.self or p.lang = _language) then (select count(distinct w.word) from saved_words w
          where w.user_id = p.id and w.language = _language and w.word = any(_words[1:5]) and w.last_correct_at >= today::timestamp at time zone 'utc') end
    ) order by p.self desc, p.nm), '[]')) into out from p;
  return out || jsonb_build_object(
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('user', a.user_id, 'day', a.day, 'question', a.question, 'answer', a.answer, 'language', a.language) order by a.day desc, a.created_at), '[]')
                  from friend_answers a where a.user_id in (select friends_circle(me)) and a.day > today - 30),
    'asks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'from', k.from_user, 'to', k.to_user, 'question', k.question, 'answer', k.answer, 'language', k.answer_language) order by k.created_at desc), '[]')
                  from friend_asks k where (k.from_user = me and k.to_user in (select friends_circle(me)) or k.to_user = me and k.from_user in (select friends_circle(me))) and k.created_at > now() - interval '30 days'),
    'nudgedBy', (select coalesce(jsonb_agg(n.from_user), '[]') from friend_nudges n where n.to_user = me and n.day = today and n.from_user in (select friends_circle(me))),
    'nudged', (select coalesce(jsonb_agg(n.to_user), '[]') from friend_nudges n where n.from_user = me and n.day = today),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('id', f.user_id, 'name', safe_display_name(pr.user_id, pr.display_name, pr.username), 'pet', coalesce(pr.active_pet, 'chameleon')) order by f.created_at), '[]')
                  from friendships f join profiles pr on pr.user_id = f.user_id where f.friend_id = me and f.status = 'pending'),
    'taipan', exists (select 1 from pet_collection where user_id = me and pet_id = 'taipan'));
end $$;

-- Today's question. You can change your mind until the day ends.
create or replace function public.friend_answer(_question int, _answer int, _language text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if _question <> (friends_today() - date '1970-01-01') % 10 then raise exception 'not_todays_question'; end if;
  insert into friend_answers (user_id, day, question, answer, language) values (auth.uid(), friends_today(), _question, _answer, _language)
    on conflict (user_id, day) do update set answer = excluded.answer, language = excluded.language;
end $$;

create or replace function public.friend_ask(_to uuid, _question int) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not are_friends(auth.uid(), _to) then raise exception 'not_friends'; end if;
  if (select count(*) from friend_asks where from_user = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many'; end if;
  insert into friend_asks (from_user, to_user, question) values (auth.uid(), _to, _question)
    on conflict (from_user, to_user) where answer is null do nothing;
end $$;

create or replace function public.friend_ask_answer(_id uuid, _answer int, _language text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update friend_asks set answer = _answer, answer_language = _language, answered_at = now()
   where id = _id and to_user = auth.uid() and answer is null and are_friends(from_user, to_user);
  if not found then raise exception 'not_found'; end if;
end $$;

create or replace function public.friend_nudge(_to uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not are_friends(auth.uid(), _to) then raise exception 'not_friends'; end if;
  insert into friend_nudges (from_user, to_user, day) values (auth.uid(), _to, friends_today()) on conflict do nothing;
end $$;

-- Exact username only, and only people who can be found. Same answer when hidden or missing.
create or replace function public.add_friend_by_username(_username text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select user_id into t from profiles where lower(username) = lower(trim(leading '@' from trim(_username))) and discoverable_by_search limit 1;
  if t is null then raise exception 'unknown_user'; end if;
  perform add_friend_by_user_id(t);
end $$;

-- 100 words right in one week between you and at least one friend: you get the taipan.
create or replace function public.claim_friends_pet() returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); n int; people int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select count(*), count(distinct w.user_id) into n, people from saved_words w join profiles p on p.user_id = w.user_id
   where w.user_id in (select friends_circle(me)) and (p.user_id = me or p.is_public) and w.last_correct_at >= date_trunc('week', friends_today()::timestamp) at time zone 'utc';
  if n < 100 or people < 2 then return false; end if;
  insert into pet_collection (user_id, pet_id, unlocked_at) values (me, 'taipan', now()) on conflict (user_id, pet_id) do nothing;
  return true;
end $$;

revoke all on function public.friends_circle(uuid) from public, anon, authenticated;
revoke all on function public.friends_home(text, text[]), public.friend_answer(int, int, text), public.friend_ask(uuid, int), public.friend_ask_answer(uuid, int, text),
  public.friend_nudge(uuid), public.add_friend_by_username(text), public.claim_friends_pet() from public, anon;
grant execute on function public.friends_home(text, text[]), public.friend_answer(int, int, text), public.friend_ask(uuid, int), public.friend_ask_answer(uuid, int, text),
  public.friend_nudge(uuid), public.add_friend_by_username(text), public.claim_friends_pet() to authenticated;
