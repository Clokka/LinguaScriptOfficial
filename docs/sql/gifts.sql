-- Gifts (1 Jan 2027). Only adds things: nothing is dropped or deleted, so it is safe to run twice.
-- 1. A gift link for one person (src/pages/ProChameleonClaim.tsx, src/components/admin/ChameleonLinks.tsx).
-- 2. Gifts between friends (src/components/friends/Gifts.tsx).

-- ---------- 1. A gift link for one person ----------
alter table public.pro_chameleon_links add column if not exists to_name text check (char_length(to_name) <= 40);
alter table public.pro_chameleon_links add column if not exists max_claims integer check (max_claims > 0);

create or replace function public.preview_pro_chameleon_link(_token text) returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r public.pro_chameleon_links%rowtype; me uuid := auth.uid(); mine boolean; sender text;
begin
  select * into r from public.pro_chameleon_links where token = _token;
  if not found then return json_build_object('error', 'not_found'); end if;
  if not r.active then return json_build_object('error', 'inactive'); end if;
  mine := me is not null and exists (select 1 from public.pro_chameleon_claims where link_id = r.id and user_id = me);
  if r.max_claims is not null and not mine and (select count(*) from public.pro_chameleon_claims where link_id = r.id) >= r.max_claims then
    return json_build_object('error', 'taken');
  end if;
  -- The sender's name is shown only on a gift made for one person, never on open giveaways.
  if r.to_name is not null then
    select public.safe_display_name(p.user_id, p.display_name, p.username) into sender from public.profiles p where p.user_id = r.created_by;
  end if;
  return json_build_object('ok', true, 'label', r.label, 'pet_id', r.pet_id, 'accessories', r.accessories, 'days', r.days,
    'to_name', r.to_name, 'from_name', sender, 'mine', mine,
    'friends', me is not null and r.to_name is not null and (r.created_by = me or public.are_friends(me, r.created_by)));
end $$;

create or replace function public.claim_pro_chameleon_link(_token text) returns json
language plpgsql security definer set search_path to 'public' as $$
declare r public.pro_chameleon_links%rowtype; _uid uuid := auth.uid(); _email text; _first boolean; _given boolean := true;
begin
  if _uid is null then return json_build_object('error', 'not_signed_in'); end if;
  select * into r from public.pro_chameleon_links where token = _token for update; -- two people at once: only one gets it
  if not found then return json_build_object('error', 'not_found'); end if;
  if not r.active then return json_build_object('error', 'inactive'); end if;
  if r.max_claims is not null and not exists (select 1 from public.pro_chameleon_claims where link_id = r.id and user_id = _uid)
     and (select count(*) from public.pro_chameleon_claims where link_id = r.id) >= r.max_claims then
    return json_build_object('error', 'taken');
  end if;

  select email into _email from auth.users where id = _uid;
  insert into public.pro_chameleon_claims (link_id, user_id, email, pet_id) values (r.id, _uid, _email, r.pet_id)
  on conflict (link_id, user_id) do nothing;
  _first := found;
  -- One claim per person: opening the link again must not restart the Pro time.
  if not _first and not exists (select 1 from public.profiles where user_id = _uid and is_pro and (pro_expires_at is null or pro_expires_at > now())) then
    return json_build_object('error', 'already_claimed');
  end if;

  insert into public.pet_collection (user_id, pet_id) values (_uid, r.pet_id) on conflict (user_id, pet_id) do nothing;

  -- Accessory id -> slot: keep in step with src/lib/accessories.ts (flowers aren't worn).
  insert into public.pet_equipment (user_id, pet_id, slot, accessory_id)
  select _uid, r.pet_id, s.slot, s.id from (values ('sneakers', 'feet'), ('shark_yellow', 'feet'), ('shark_mint', 'feet'), ('shark_pink', 'feet'), ('shark_grey', 'feet'), ('trucker_hat', 'head')) as s(id, slot)
  where s.id = any (r.accessories)
  on conflict (user_id, pet_id, slot) do update set accessory_id = excluded.accessory_id, equipped = true;

  if _first then
    _given := public.give_gift_pro(_uid, r.days, r.created_by);
    update public.profiles set active_pet = r.pet_id where user_id = _uid;
  end if;
  return json_build_object('ok', true, 'pet_id', r.pet_id, 'accessories', r.accessories, 'days', r.days, 'kept_longer_pro', not _given);
end $$;

-- "Add rowan as a friend" on a personal gift. The sender already said yes by making the gift, so it counts at once.
create or replace function public.befriend_gift_sender(_token text) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare r public.pro_chameleon_links%rowtype; me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into r from public.pro_chameleon_links where token = _token and to_name is not null and active;
  if not found or r.created_by is null or r.created_by = me
     or not exists (select 1 from public.pro_chameleon_claims where link_id = r.id and user_id = me) then return false; end if;
  if exists (select 1 from public.friendships where status = 'blocked' and ((user_id = me and friend_id = r.created_by) or (user_id = r.created_by and friend_id = me))) then return false; end if;
  insert into public.friendships (user_id, friend_id, status) values (me, r.created_by, 'accepted'), (r.created_by, me, 'accepted')
  on conflict (user_id, friend_id) do update set status = 'accepted';
  return true;
end $$;
grant execute on function public.befriend_gift_sender(text) to authenticated;

-- A new name, so the old create_pro_chameleon_link (open giveaways) stays as it is.
create or replace function public.create_named_gift_link(_to_name text, _pet_id text, _accessories text[], _days integer) returns json
language plpgsql security definer set search_path to 'public' as $$
declare _token text; _to text := nullif(left(btrim(_to_name), 40), '');
begin
  if auth.uid() is null or not public.can_open('campaigns') then return json_build_object('error', 'not_admin'); end if;
  if _to is null then return json_build_object('error', 'Write a name first'); end if;
  if _days not between 1 and 3650 then return json_build_object('error', 'Pro can last 1 to 3650 days'); end if;
  _token := replace(gen_random_uuid()::text, '-', '') || substr(md5(gen_random_uuid()::text), 1, 8);
  insert into public.pro_chameleon_links (token, pet_id, accessories, days, created_by, to_name, max_claims)
  values (_token, coalesce(nullif(_pet_id, ''), 'chameleon'), coalesce(_accessories, '{}'), _days, auth.uid(), _to, 1);
  return json_build_object('token', _token);
end $$;
grant execute on function public.create_named_gift_link(text, text, text[], integer) to authenticated;

-- ---------- 2. Gifts between friends ----------
-- Nobody types: an item and the number of a ready-made line (src/lib/giftLines.ts). Never change those numbers.
create table if not exists public.friend_gifts (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'gift' check (kind in ('gift', 'borrow')),
  item text not null check (item in ('rose', 'tulips', 'star', 'balloon', 'trucker_hat', 'sneakers')),
  line integer not null default 0 check (line between 0 and 5),
  language text not null default 'en' check (char_length(language) <= 8),
  day date not null default public.friends_today(),
  created_at timestamptz not null default now(),
  answered_at timestamptz,  -- gift: opened. borrow: the friend said yes or no
  yes boolean,
  check (from_user <> to_user)
);
-- One gift a day to each friend, and one thing asked for at a time.
create unique index if not exists friend_gifts_one_a_day on public.friend_gifts (from_user, to_user, day) where kind = 'gift';
create unique index if not exists friend_gifts_one_ask on public.friend_gifts (from_user, to_user, item) where kind = 'borrow' and answered_at is null;
create index if not exists friend_gifts_to on public.friend_gifts (to_user) where answered_at is null;
alter table public.friend_gifts enable row level security; -- no policies on purpose: only the functions below touch it

create or replace function public.gift_slot(_item text) returns text language sql immutable set search_path to 'public' as
$$ select case _item when 'trucker_hat' then 'head' when 'sneakers' then 'feet' else 'body' end $$; -- "body" = stands beside the animal

-- Words this person got right today. Five wrap a gift.
create or replace function public.words_today(_user uuid) returns integer language sql stable security definer set search_path to 'public' as
$$ select case when _user = auth.uid() then (select count(distinct (w.language, w.word))::int from public.saved_words w where w.user_id = _user and w.last_correct_at >= public.friends_today()::timestamp at time zone 'utc') else 0 end $$;

-- New friends (last 7 days) who never got a gift from me: the welcome gift needs no words.
create or replace function public.gift_welcome(_to uuid) returns boolean language sql stable security definer set search_path to 'public' as
$$ select exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.user_id = auth.uid() and f.friend_id = _to) or (f.user_id = _to and f.friend_id = auth.uid())) having min(f.created_at) > now() - interval '7 days')
   and not exists (select 1 from public.friend_gifts g where g.kind = 'gift' and g.from_user = auth.uid() and g.to_user = _to) $$;

create or replace function public.gifts_home() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object(
    'words', words_today(me),
    'mine', (select coalesce(jsonb_agg(distinct e.accessory_id), '[]') from pet_equipment e where e.user_id = me and e.accessory_id in ('trucker_hat', 'sneakers')),
    'inbox', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'from', g.from_user, 'kind', g.kind, 'item', case when g.kind = 'borrow' then g.item end, 'language', g.language) order by g.created_at), '[]')
                from friend_gifts g where g.to_user = me and g.answered_at is null and g.from_user in (select friends_circle(me))),
    'sentToday', (select coalesce(jsonb_agg(g.to_user), '[]') from friend_gifts g where g.from_user = me and g.kind = 'gift' and g.day = friends_today()),
    'asked', (select coalesce(jsonb_agg(jsonb_build_object('to', g.to_user, 'item', g.item)), '[]') from friend_gifts g where g.from_user = me and g.kind = 'borrow' and g.answered_at is null),
    'welcome', (select coalesce(jsonb_agg(u), '[]') from friends_circle(me) u where u <> me and gift_welcome(u)));
end $$;
grant execute on function public.gifts_home() to authenticated;

create or replace function public.gift_send(_to uuid, _item text, _line integer, _language text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not are_friends(me, _to) then raise exception 'not_friends'; end if;
  if _line not between 0 and 3 then raise exception 'bad_line'; end if;
  if _item in ('trucker_hat', 'sneakers') and not exists (select 1 from pet_equipment where user_id = me and accessory_id = _item) then raise exception 'not_yours'; end if;
  if not gift_welcome(_to) and words_today(me) < 5 then raise exception 'not_wrapped'; end if;
  insert into friend_gifts (from_user, to_user, item, line, language) values (me, _to, _item, _line, _language) on conflict do nothing;
  if not found then raise exception 'already_today'; end if;
end $$;
grant execute on function public.gift_send(uuid, text, integer, text) to authenticated;

-- Opening it puts it on the animal you have now (shoes go to the chameleon if yours has no feet).
create or replace function public.gift_open(_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); g friend_gifts%rowtype; pet text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  update friend_gifts set answered_at = now(), yes = true where id = _id and to_user = me and kind = 'gift' and answered_at is null returning * into g;
  if not found then raise exception 'not_found'; end if;
  select coalesce(active_pet, 'chameleon') into pet from profiles where user_id = me;
  if g.item = 'sneakers' and pet in ('herring', 'inkfish', 'taipan') then pet := 'chameleon'; end if;
  insert into pet_equipment (user_id, pet_id, slot, accessory_id) values (me, pet, gift_slot(g.item), g.item)
  on conflict (user_id, pet_id, slot) do update set accessory_id = excluded.accessory_id, equipped = true;
  return jsonb_build_object('item', g.item, 'line', g.line, 'language', g.language, 'from', g.from_user);
end $$;
grant execute on function public.gift_open(uuid) to authenticated;

create or replace function public.borrow_ask(_to uuid, _item text, _language text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not are_friends(me, _to) then raise exception 'not_friends'; end if;
  if _item not in ('trucker_hat', 'sneakers') or not exists (select 1 from friends_wear() w where w.user_id = _to and _item = any (w.wear)) then raise exception 'not_there'; end if;
  if (select count(*) from friend_gifts where from_user = me and kind = 'borrow' and day = friends_today()) >= 3 then raise exception 'too_many'; end if;
  insert into friend_gifts (from_user, to_user, kind, item, line, language) values (me, _to, 'borrow', _item, case _item when 'trucker_hat' then 4 else 5 end, _language) on conflict do nothing;
end $$;
grant execute on function public.borrow_ask(uuid, text, text) to authenticated;

create or replace function public.borrow_answer(_id uuid, _yes boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update friend_gifts set answered_at = now(), yes = _yes where id = _id and to_user = auth.uid() and kind = 'borrow' and answered_at is null;
  if not found then raise exception 'not_found'; end if;
end $$;
grant execute on function public.borrow_answer(uuid, boolean) to authenticated;

-- What my animals and my friends' chosen animals are wearing. A lent thing is on the borrower for one day and
-- then back by itself: nothing in pet_equipment changes, it is worked out here.
create or replace function public.friends_wear() returns table(user_id uuid, pet_id text, wear text[])
language sql stable security definer set search_path to 'public' as $$
  with lent as (select g.from_user taker, g.to_user owner, g.item from friend_gifts g where g.kind = 'borrow' and g.yes and g.answered_at > now() - interval '1 day'),
  circle as (select c.u, coalesce(p.active_pet, 'chameleon') pet from friends_circle(auth.uid()) c(u) join profiles p on p.user_id = c.u where auth.uid() is not null),
  worn as (
    select e.user_id u, e.pet_id pet, e.slot, e.accessory_id item, 1 n from pet_equipment e join circle c on c.u = e.user_id
     where e.equipped and (e.user_id = auth.uid() or e.pet_id = c.pet)
       and not exists (select 1 from lent l where l.owner = e.user_id and l.item = e.accessory_id)
    union all
    select l.taker, c.pet, gift_slot(l.item), l.item, 0 from lent l join circle c on c.u = l.taker
     where not (l.item = 'sneakers' and c.pet in ('herring', 'inkfish', 'taipan'))),
  one as (select distinct on (u, pet, slot) u, pet, slot, item from worn order by u, pet, slot, n)
  select u, pet, array_agg(item order by slot) from one group by u, pet $$;
grant execute on function public.friends_wear() to authenticated;

-- Eleyna's gift, made 1 January 2027.
update public.pro_chameleon_links set to_name = 'Eleyna ☆', max_claims = 1 where id = '28e60ddf-489e-4e02-9191-91357293dc04' and to_name is null;
