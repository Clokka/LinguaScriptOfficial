-- A gift for one person (1 Jan 2027): their name on it, who it is from, one claim only, and a friend at the end.
-- Used by src/pages/ProChameleonClaim.tsx, src/pages/Friends.tsx (friends_wear) and src/components/admin/ChameleonLinks.tsx.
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
  select _uid, r.pet_id, s.slot, s.id from (values ('sneakers', 'feet'), ('trucker_hat', 'head')) as s(id, slot)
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
revoke all on function public.befriend_gift_sender(text) from public, anon;
grant execute on function public.befriend_gift_sender(text) to authenticated;

-- What my animals and my friends' chosen animals are wearing.
create or replace function public.friends_wear() returns table(user_id uuid, pet_id text, wear text[])
language sql stable security definer set search_path to 'public' as $$
  select e.user_id, e.pet_id, array_agg(e.accessory_id order by e.slot) from public.pet_equipment e
    join public.profiles p on p.user_id = e.user_id
   where auth.uid() is not null and e.equipped and e.user_id in (select friends_circle(auth.uid()))
     and (e.user_id = auth.uid() or e.pet_id = coalesce(p.active_pet, 'chameleon'))
   group by e.user_id, e.pet_id $$;
revoke all on function public.friends_wear() from public, anon;
grant execute on function public.friends_wear() to authenticated;

drop function if exists public.create_pro_chameleon_link(text, text, text[], integer);
create or replace function public.create_pro_chameleon_link(_label text default null, _pet_id text default 'chameleon', _accessories text[] default '{}', _days integer default null, _to_name text default null)
returns json language plpgsql security definer set search_path to 'public' as $$
declare _token text; _to text := nullif(left(btrim(_to_name), 40), '');
begin
  if not public.can_open('campaigns') then return json_build_object('error', 'not_admin'); end if;
  if _days not between 1 and 3650 then return json_build_object('error', 'Pro can last 1 to 3650 days'); end if;
  _token := replace(gen_random_uuid()::text, '-', '') || substr(md5(gen_random_uuid()::text), 1, 8);
  insert into public.pro_chameleon_links (token, label, pet_id, accessories, days, created_by, to_name, max_claims)
  values (_token, nullif(btrim(_label), ''), coalesce(nullif(_pet_id, ''), 'chameleon'), coalesce(_accessories, '{}'), _days, auth.uid(), _to, case when _to is null then null else 1 end);
  return json_build_object('token', _token);
end $$;
revoke all on function public.create_pro_chameleon_link(text, text, text[], integer, text) from public, anon;
grant execute on function public.create_pro_chameleon_link(text, text, text[], integer, text) to authenticated;
