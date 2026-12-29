-- Gift links with any animal and extras (hat, trainers, flowers).
-- Safe to run more than once. Links that already exist keep their chameleon.

-- 1. A Pro + pet giveaway link remembers its extras.
ALTER TABLE public.pro_chameleon_links ADD COLUMN IF NOT EXISTS accessories text[] NOT NULL DEFAULT '{}';

-- 2. Create a link with an animal and extras (the old one only took a label).
DROP FUNCTION IF EXISTS public.create_pro_chameleon_link(text);
CREATE OR REPLACE FUNCTION public.create_pro_chameleon_link(_label text DEFAULT NULL, _pet_id text DEFAULT 'chameleon', _accessories text[] DEFAULT '{}')
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _token text;
BEGIN
  IF NOT public.can_open('campaigns') THEN RETURN json_build_object('error', 'not_admin'); END IF;
  _token := replace(gen_random_uuid()::text, '-', '') || substr(md5(gen_random_uuid()::text), 1, 8);
  INSERT INTO public.pro_chameleon_links (token, label, pet_id, accessories, created_by)
  VALUES (_token, NULLIF(btrim(_label), ''), COALESCE(NULLIF(_pet_id, ''), 'chameleon'), COALESCE(_accessories, '{}'), auth.uid());
  RETURN json_build_object('token', _token);
END $$;
REVOKE ALL ON FUNCTION public.create_pro_chameleon_link(text, text, text[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_pro_chameleon_link(text, text, text[]) TO authenticated;

-- 3. The gift page asks what is inside.
CREATE OR REPLACE FUNCTION public.preview_pro_chameleon_link(_token text)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.pro_chameleon_links%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.pro_chameleon_links WHERE token = _token;
  IF NOT FOUND THEN RETURN json_build_object('error', 'not_found'); END IF;
  IF NOT r.active THEN RETURN json_build_object('error', 'inactive'); END IF;
  RETURN json_build_object('ok', true, 'label', r.label, 'pet_id', r.pet_id, 'accessories', r.accessories);
END $$;

-- 4. Claiming gives the animal, its clothes and Pro. The first claim also makes it the active pet.
CREATE OR REPLACE FUNCTION public.claim_pro_chameleon_link(_token text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  r public.pro_chameleon_links%ROWTYPE;
  _uid uuid := auth.uid();
  _email text;
  _first boolean;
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

  INSERT INTO public.pet_collection (user_id, pet_id) VALUES (_uid, r.pet_id)
  ON CONFLICT (user_id, pet_id) DO NOTHING;

  -- Accessory id -> slot: keep in step with src/lib/accessories.ts (flowers aren't worn).
  INSERT INTO public.pet_equipment (user_id, pet_id, slot, accessory_id)
  SELECT _uid, r.pet_id, s.slot, s.id
  FROM (VALUES ('sneakers', 'feet'), ('trucker_hat', 'head')) AS s(id, slot)
  WHERE s.id = ANY (r.accessories)
  ON CONFLICT (user_id, pet_id, slot) DO UPDATE SET accessory_id = EXCLUDED.accessory_id, equipped = true;

  UPDATE public.profiles
     SET is_pro = true,
         pro_source = 'admin_grant',
         pro_expires_at = NULL,
         pro_granted_by = r.created_by,
         pro_granted_at = now(),
         active_pet = CASE WHEN _first THEN r.pet_id ELSE COALESCE(active_pet, r.pet_id) END,
         updated_at = now()
   WHERE user_id = _uid;

  RETURN json_build_object('ok', true, 'pet_id', r.pet_id, 'accessories', r.accessories);
END $$;

-- 5. Pet gift: learners can only give a pet they own; the Campaigns team can give any animal.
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
