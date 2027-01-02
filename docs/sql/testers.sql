-- Testers (2 Jan 2027): /try lets anyone test Pro free for 1, 2 or 3 weeks, or 1, 2 or 3 months. Once per account.
-- Only adds things, so it is safe to run twice. Pro ends by itself: the hourly job expire-lapsed-pro turns it off.
create table if not exists public.testers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  days integer not null check (days in (7, 14, 21, 30, 60, 90)),
  can_email boolean not null default false,
  source text check (char_length(source) <= 40),
  ends_at timestamptz, -- null = they already had Pro with no end
  created_at timestamptz not null default now()
);
-- Nobody reads or writes the table directly: only the functions below do.
alter table public.testers enable row level security;
revoke all on public.testers from anon, authenticated;

create or replace function public.join_testers(_days integer, _can_email boolean default false, _source text default null) returns json
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); t public.testers%rowtype; p record;
begin
  if me is null then return json_build_object('error', 'not_signed_in'); end if;
  if _days is null or _days not in (7, 14, 21, 30, 60, 90) then return json_build_object('error', 'bad_length'); end if;
  select * into t from public.testers where user_id = me;
  if found then return json_build_object('ok', true, 'again', true, 'ends_at', t.ends_at); end if;
  select is_pro, pro_source, pro_expires_at into p from public.profiles where user_id = me for update;
  if not found then return json_build_object('error', 'no_profile'); end if;
  if p.is_pro and p.pro_source = 'subscription' and (p.pro_expires_at is null or p.pro_expires_at > now()) then
    return json_build_object('error', 'paying');
  end if;
  insert into public.testers (user_id, days, can_email, source) values (me, _days, coalesce(_can_email, false), nullif(left(btrim(_source), 40), ''))
  on conflict (user_id) do nothing;
  perform public.give_gift_pro(me, _days, null); -- never shortens Pro that lasts longer
  update public.testers set ends_at = (select pro_expires_at from public.profiles where user_id = me) where user_id = me returning * into t;
  return json_build_object('ok', true, 'again', false, 'ends_at', t.ends_at);
end $$;

create or replace function public.my_tester() returns json
language sql stable security definer set search_path to 'public' as $$
  select json_build_object('ends_at', ends_at, 'over', coalesce(ends_at < now(), false)) from public.testers where user_id = auth.uid()
$$;

create or replace function public.admin_testers()
returns table(email text, display_name text, days integer, can_email boolean, source text, created_at timestamptz, ends_at timestamptz, green_words bigint)
language sql stable security definer set search_path to 'public' as $$
  select u.email::text, p.display_name, t.days, t.can_email, t.source, t.created_at, t.ends_at,
         (select count(*) from public.saved_words w where w.user_id = t.user_id and w.state = 'green')
    from public.testers t join auth.users u on u.id = t.user_id left join public.profiles p on p.user_id = t.user_id
   where public.can_open('campaigns') order by t.created_at desc
$$;

revoke all on function public.join_testers(integer, boolean, text), public.my_tester(), public.admin_testers() from public, anon;
grant execute on function public.join_testers(integer, boolean, text), public.my_tester(), public.admin_testers() to authenticated;
