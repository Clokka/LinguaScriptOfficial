-- Shark slides in gift links (2 Jan 2027). Only the list of clothes grows; everything else is as it was. Safe to run twice.
-- Keep the ids in step with src/lib/accessories.ts.

CREATE OR REPLACE FUNCTION public.claim_pro_chameleon_link(_token text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.pro_chameleon_links%rowtype; _uid uuid := auth.uid(); _email text; _first boolean; _given boolean := true;
begin
  if _uid is null then return json_build_object('error', 'not_signed_in'); end if;
  select * into r from public.pro_chameleon_links where token = _token for update;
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
  if not _first and not exists (select 1 from public.profiles where user_id = _uid and is_pro and (pro_expires_at is null or pro_expires_at > now())) then
    return json_build_object('error', 'already_claimed');
  end if;
  insert into public.pet_collection (user_id, pet_id) values (_uid, r.pet_id) on conflict (user_id, pet_id) do nothing;
  insert into public.pet_equipment (user_id, pet_id, slot, accessory_id)
  select _uid, r.pet_id, s.slot, s.id from (values ('sneakers', 'feet'), ('shark_yellow', 'feet'), ('shark_mint', 'feet'), ('shark_pink', 'feet'), ('shark_grey', 'feet'), ('trucker_hat', 'head')) as s(id, slot)
  where s.id = any (r.accessories)
  on conflict (user_id, pet_id, slot) do update set accessory_id = excluded.accessory_id, equipped = true;
  if _first then
    _given := public.give_gift_pro(_uid, r.days, r.created_by);
    update public.profiles set active_pet = r.pet_id where user_id = _uid;
  end if;
  return json_build_object('ok', true, 'pet_id', r.pet_id, 'accessories', r.accessories, 'days', r.days, 'kept_longer_pro', not _given);
end $function$;

CREATE OR REPLACE FUNCTION public.claim_gift_link(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_claimer_id uuid := auth.uid();
  v_link pet_gift_links%ROWTYPE;
  v_accessory text;
  v_slot text;
BEGIN
  IF v_claimer_id IS NULL THEN
    RETURN json_build_object('error', 'not_authenticated');
  END IF;

  SELECT * INTO v_link
  FROM pet_gift_links
  WHERE token = p_token
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'Link not found');
  END IF;

  IF v_link.claimed_by IS NOT NULL THEN
    RETURN json_build_object('error', 'This gift has already been claimed');
  END IF;

  IF v_link.expires_at < now() THEN
    RETURN json_build_object('error', 'This gift link has expired');
  END IF;

  IF v_link.sender_id = v_claimer_id THEN
    RETURN json_build_object('error', 'You cannot claim your own gift');
  END IF;

  INSERT INTO pet_collection (user_id, pet_id, gifted_from)
  VALUES (v_claimer_id, v_link.pet_id, v_link.sender_id)
  ON CONFLICT (user_id, pet_id) DO NOTHING;

  IF v_link.accessories IS NOT NULL THEN
    FOREACH v_accessory IN ARRAY v_link.accessories LOOP
      -- Map accessory id → slot. Keep this in sync with src/lib/accessories.ts.
      v_slot := CASE v_accessory
        WHEN 'sneakers' THEN 'feet'
        WHEN 'shark_yellow' THEN 'feet'
        WHEN 'shark_mint' THEN 'feet'
        WHEN 'shark_pink' THEN 'feet'
        WHEN 'shark_grey' THEN 'feet'
        WHEN 'trucker_hat' THEN 'head'
        ELSE NULL
      END;
      IF v_slot IS NOT NULL THEN
        INSERT INTO pet_equipment (user_id, pet_id, slot, accessory_id)
        VALUES (v_claimer_id, v_link.pet_id, v_slot, v_accessory)
        ON CONFLICT (user_id, pet_id, slot) DO UPDATE
          SET accessory_id = EXCLUDED.accessory_id, equipped = true;
      END IF;
    END LOOP;
  END IF;

  UPDATE pet_gift_links
  SET claimed_by = v_claimer_id, claimed_at = now()
  WHERE token = p_token;

  INSERT INTO pet_gifts (sender_id, recipient_id, pet_id)
  VALUES (v_link.sender_id, v_claimer_id, v_link.pet_id)
  ON CONFLICT DO NOTHING;

  RETURN json_build_object(
    'success', true,
    'pet_id', v_link.pet_id,
    'accessories', COALESCE(v_link.accessories, ARRAY[]::text[])
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
