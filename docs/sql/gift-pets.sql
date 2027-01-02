-- Gift links with any animal and extras (hat, trainers, flowers).
-- Safe to run more than once. Links that already exist keep their chameleon.

-- 1. A Pro + pet giveaway link remembers its extras.
ALTER TABLE public.pro_chameleon_links ADD COLUMN IF NOT EXISTS accessories text[] NOT NULL DEFAULT '{}';

-- 1b. How long Pro lasts: a number of days from the claim, empty = lifetime (every older link).
ALTER TABLE public.pro_chameleon_links ADD COLUMN IF NOT EXISTS days integer CHECK (days BETWEEN 1 AND 3650);

-- The lock on Pro: learners can't give it to themselves. A gift claim runs as the
-- learner, so the lock used to undo it silently; the claim functions below now
-- open it for their own update only (ls.pro_gift can't be set from the website).
CREATE OR REPLACE FUNCTION public.protect_profile_pro_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.role() = 'service_role' OR public.has_role(auth.uid(), 'admin')
     OR current_setting('ls.pro_gift', true) = 'on' THEN
    RETURN NEW;
  END IF;
  NEW.is_pro := OLD.is_pro;
  NEW.pro_source := OLD.pro_source;
  NEW.pro_expires_at := OLD.pro_expires_at;
  NEW.pro_granted_at := OLD.pro_granted_at;
  NEW.pro_granted_by := OLD.pro_granted_by;
  RETURN NEW;
END $$;

-- Gives Pro for _days (NULL = lifetime), counted from now. Never shortens what
-- someone already has. Returns false when they keep their own, longer Pro.
-- Only the claim functions may call it.
CREATE OR REPLACE FUNCTION public.give_gift_pro(_user uuid, _days integer, _by uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _until timestamptz := now() + make_interval(days => _days); _given boolean;
BEGIN
  PERFORM set_config('ls.pro_gift', 'on', true);
  UPDATE public.profiles
     SET is_pro = true, pro_source = 'admin_grant', pro_expires_at = _until,
         pro_granted_by = _by, pro_granted_at = now(), updated_at = now()
   WHERE user_id = _user
     AND NOT (COALESCE(is_pro, false) AND (pro_expires_at IS NULL OR (_until IS NOT NULL AND pro_expires_at >= _until)));
  _given := FOUND;
  PERFORM set_config('ls.pro_gift', 'off', true);
  RETURN _given;
END $$;
REVOKE ALL ON FUNCTION public.give_gift_pro(uuid, integer, uuid) FROM public, anon, authenticated;

-- 2. Create a link with an animal, extras and a Pro length.
DROP FUNCTION IF EXISTS public.create_pro_chameleon_link(text);
DROP FUNCTION IF EXISTS public.create_pro_chameleon_link(text, text, text[]);
CREATE OR REPLACE FUNCTION public.create_pro_chameleon_link(_label text DEFAULT NULL, _pet_id text DEFAULT 'chameleon', _accessories text[] DEFAULT '{}', _days integer DEFAULT NULL)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _token text;
BEGIN
  IF NOT public.can_open('campaigns') THEN RETURN json_build_object('error', 'not_admin'); END IF;
  IF _days NOT BETWEEN 1 AND 3650 THEN RETURN json_build_object('error', 'Pro can last 1 to 3650 days'); END IF;
  _token := replace(gen_random_uuid()::text, '-', '') || substr(md5(gen_random_uuid()::text), 1, 8);
  INSERT INTO public.pro_chameleon_links (token, label, pet_id, accessories, days, created_by)
  VALUES (_token, NULLIF(btrim(_label), ''), COALESCE(NULLIF(_pet_id, ''), 'chameleon'), COALESCE(_accessories, '{}'), _days, auth.uid());
  RETURN json_build_object('token', _token);
END $$;
REVOKE ALL ON FUNCTION public.create_pro_chameleon_link(text, text, text[], integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_pro_chameleon_link(text, text, text[], integer) TO authenticated;

-- 3. The gift page asks what is inside.
CREATE OR REPLACE FUNCTION public.preview_pro_chameleon_link(_token text)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.pro_chameleon_links%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.pro_chameleon_links WHERE token = _token;
  IF NOT FOUND THEN RETURN json_build_object('error', 'not_found'); END IF;
  IF NOT r.active THEN RETURN json_build_object('error', 'inactive'); END IF;
  RETURN json_build_object('ok', true, 'label', r.label, 'pet_id', r.pet_id, 'accessories', r.accessories, 'days', r.days);
END $$;

-- 4. Claiming gives the animal, its clothes and Pro. The first claim also makes it the active pet.
CREATE OR REPLACE FUNCTION public.claim_pro_chameleon_link(_token text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  r public.pro_chameleon_links%ROWTYPE;
  _uid uuid := auth.uid();
  _email text;
  _first boolean;
  _given boolean := true;
BEGIN
  IF _uid IS NULL THEN RETURN json_build_object('error', 'not_signed_in'); END IF;
  SELECT * INTO r FROM public.pro_chameleon_links WHERE token = _token;
  IF NOT FOUND THEN RETURN json_build_object('error', 'not_found'); END IF;
  IF NOT r.active THEN RETURN json_build_object('error', 'inactive'); END IF;

  SELECT email INTO _email FROM auth.users WHERE id = _uid;
  INSERT INTO public.pro_chameleon_claims (link_id, user_id, email, pet_id)
  VALUES (r.id, _uid, _email, r.pet_id)
  ON CONFLICT (link_id, user_id) DO NOTHING;
  _first := FOUND;
  -- One claim per person: opening the link again must not restart the Pro time.
  IF NOT _first AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _uid AND is_pro AND (pro_expires_at IS NULL OR pro_expires_at > now())) THEN
    RETURN json_build_object('error', 'already_claimed');
  END IF;

  INSERT INTO public.pet_collection (user_id, pet_id) VALUES (_uid, r.pet_id)
  ON CONFLICT (user_id, pet_id) DO NOTHING;

  -- Accessory id -> slot: keep in step with src/lib/accessories.ts (flowers aren't worn).
  INSERT INTO public.pet_equipment (user_id, pet_id, slot, accessory_id)
  SELECT _uid, r.pet_id, s.slot, s.id
  FROM (VALUES ('sneakers', 'feet'), ('shark_yellow', 'feet'), ('shark_mint', 'feet'), ('shark_pink', 'feet'), ('shark_grey', 'feet'), ('trucker_hat', 'head')) AS s(id, slot)
  WHERE s.id = ANY (r.accessories)
  ON CONFLICT (user_id, pet_id, slot) DO UPDATE SET accessory_id = EXCLUDED.accessory_id, equipped = true;

  IF _first THEN
    _given := public.give_gift_pro(_uid, r.days, r.created_by);
    UPDATE public.profiles SET active_pet = r.pet_id WHERE user_id = _uid;
  END IF;

  RETURN json_build_object('ok', true, 'pet_id', r.pet_id, 'accessories', r.accessories, 'days', r.days, 'kept_longer_pro', NOT _given);
END $$;

-- 5. The single-use "Pro gift" links had the same silent failure.
CREATE OR REPLACE FUNCTION public.claim_pro_gift_link(_token text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  r public.pro_gift_links%ROWTYPE;
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RETURN json_build_object('error', 'not_signed_in'); END IF;
  SELECT * INTO r FROM public.pro_gift_links WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('error', 'not_found'); END IF;
  IF r.claimed_by IS NOT NULL THEN RETURN json_build_object('error', 'already_claimed'); END IF;
  IF r.expires_at < now() THEN RETURN json_build_object('error', 'expired'); END IF;
  UPDATE public.pro_gift_links SET claimed_by = _uid, claimed_at = now() WHERE id = r.id;
  PERFORM public.give_gift_pro(_uid, r.days, r.created_by);
  RETURN json_build_object('ok', true, 'days', r.days);
END $$;

-- 6. Pet gift: learners can only give a pet they own; the Campaigns team can give any animal.
CREATE OR REPLACE FUNCTION public.create_gift_link(p_pet_id text, p_accessories text[] DEFAULT NULL)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_sender_id uuid := auth.uid();
  v_token text;
BEGIN
  IF v_sender_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_open('campaigns') AND NOT EXISTS (
    SELECT 1 FROM public.pet_collection WHERE user_id = v_sender_id AND pet_id = p_pet_id
  ) THEN
    RETURN json_build_object('error', 'You do not own this pet');
  END IF;
  v_token := replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.pet_gift_links (sender_id, pet_id, token, accessories)
  VALUES (v_sender_id, p_pet_id, v_token, p_accessories);
  RETURN json_build_object('token', v_token);
END $$;

NOTIFY pgrst, 'reload schema';
