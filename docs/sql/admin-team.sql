-- LinguaScript admin: the master login decides who sees what, plus the people
-- list, creator videos and team check-ins.
-- Paste all of this into Supabase → SQL Editor and press Run. Safe to run again.
-- (First time on a new database: run docs/sql/hq-setup.sql before this one.)

-- 0. Who is on the team and what they may open. Role "admin" = master login.
CREATE TABLE IF NOT EXISTS public.team_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  job text NOT NULL DEFAULT 'Team' CHECK (char_length(job) BETWEEN 1 AND 40),
  areas text[] NOT NULL DEFAULT '{}'
    CHECK (areas <@ ARRAY['people', 'campaigns', 'ugc', 'tracking', 'partners', 'videos', 'website']::text[]),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.team_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_access FROM anon, authenticated; -- only through the functions below

-- People who already had a marketing or engineer login keep what they had.
INSERT INTO public.team_access (user_id, job, areas)
SELECT r.user_id, CASE WHEN bool_or(r.role::text = 'marketer') THEN 'Marketing' ELSE 'Engineer' END,
  CASE WHEN bool_or(r.role::text = 'marketer') THEN ARRAY['ugc', 'tracking', 'partners', 'website'] ELSE ARRAY['tracking', 'website'] END
FROM public.user_roles r
WHERE r.role::text IN ('marketer', 'engineer')
  AND NOT EXISTS (SELECT 1 FROM public.user_roles a WHERE a.user_id = r.user_id AND a.role::text = 'admin')
GROUP BY r.user_id
ON CONFLICT (user_id) DO NOTHING;

-- The one question every rule asks: may the signed-in person open this area?
CREATE OR REPLACE FUNCTION public.can_open(_area text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM team_access t WHERE t.user_id = auth.uid() AND _area = ANY (t.areas));
END $$;
CREATE OR REPLACE FUNCTION public.is_team_member()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN public.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM team_access t WHERE t.user_id = auth.uid());
END $$;
-- The signed-in person's ticks; NULL when they aren't on the team.
CREATE OR REPLACE FUNCTION public.my_team_access()
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT areas FROM team_access WHERE user_id = auth.uid()
$$;

-- HQ (landing pages) and partner numbers now follow the ticks too.
CREATE OR REPLACE FUNCTION public.is_site_team(_uid uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN public.has_role(_uid, 'admin') OR EXISTS (SELECT 1 FROM team_access t WHERE t.user_id = _uid AND 'website' = ANY (t.areas));
END $$;
CREATE OR REPLACE FUNCTION public.is_growth_team(_uid uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN public.has_role(_uid, 'admin') OR EXISTS (SELECT 1 FROM team_access t WHERE t.user_id = _uid AND 'partners' = ANY (t.areas));
END $$;

-- The master's page (/admin/admin).
CREATE OR REPLACE FUNCTION public.master_team()
RETURNS TABLE (user_id uuid, email text, job text, areas text[], master boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Only the master login can do this'; END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, COALESCE(t.job, 'Master'), COALESCE(t.areas, '{}'::text[]), public.has_role(u.id, 'admin')
  FROM auth.users u LEFT JOIN team_access t ON t.user_id = u.id
  WHERE t.user_id IS NOT NULL OR public.has_role(u.id, 'admin')
  ORDER BY 2;
END $$;
CREATE OR REPLACE FUNCTION public.master_set_access(_email text, _job text, _areas text[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Only the master login can do this'; END IF;
  SELECT id INTO _uid FROM auth.users WHERE lower(auth.users.email) = lower(trim(_email));
  IF _uid IS NULL THEN RAISE EXCEPTION 'No LinguaScript account uses that email yet. Ask them to sign up first.'; END IF;
  IF public.has_role(_uid, 'admin') THEN RAISE EXCEPTION 'That is a master login. It already sees everything.'; END IF;
  INSERT INTO team_access (user_id, job, areas) VALUES (_uid, trim(_job), COALESCE(_areas, '{}'))
  ON CONFLICT (user_id) DO UPDATE SET job = EXCLUDED.job, areas = EXCLUDED.areas, updated_at = now();
END $$;
CREATE OR REPLACE FUNCTION public.master_remove(_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Only the master login can do this'; END IF;
  DELETE FROM team_access WHERE user_id = _user_id;
  DELETE FROM user_roles WHERE user_id = _user_id AND role::text IN ('marketer', 'engineer'); -- so a re-run can't add them back
END $$;
REVOKE EXECUTE ON FUNCTION public.can_open(text), public.is_team_member(), public.my_team_access(), public.master_team(),
  public.master_set_access(text, text, text[]), public.master_remove(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_open(text), public.is_team_member(), public.my_team_access(), public.master_team(),
  public.master_set_access(text, text, text[]), public.master_remove(uuid) TO authenticated;

-- 1. People list (the "People" tick). Languages are blank until the learner has
--    really answered, because new accounts start with a database default.
CREATE OR REPLACE FUNCTION public.admin_people(_limit integer DEFAULT 200)
RETURNS TABLE (user_id uuid, email text, created_at timestamptz, native_language text, learning_language text,
  cef_level text, onboarded boolean, is_pro boolean, words bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.can_open('people') THEN RAISE EXCEPTION 'You can''t open People'; END IF;
  RETURN QUERY
  SELECT p.user_id, u.email::text, u.created_at,
    CASE WHEN p.onboarded OR p.cef_level IS NOT NULL THEN p.native_language::text END,
    CASE WHEN p.onboarded OR p.cef_level IS NOT NULL THEN p.learning_language::text END,
    p.cef_level::text, (p.onboarded OR p.cef_level IS NOT NULL),
    (COALESCE(p.is_pro, false) AND (p.pro_expires_at IS NULL OR p.pro_expires_at > now())),
    (SELECT count(*) FROM public.saved_words w WHERE w.user_id = p.user_id)
  FROM public.profiles p JOIN auth.users u ON u.id = p.user_id
  ORDER BY u.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(_limit, 200), 1), 500);
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_people(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_people(integer) TO authenticated;

DROP POLICY IF EXISTS "people tick reads email signups" ON public.email_signups;
CREATE POLICY "people tick reads email signups" ON public.email_signups FOR SELECT TO authenticated USING (public.can_open('people'));

-- 2. Creator videos (the "UGC" tick).
CREATE TABLE IF NOT EXISTS public.ugc_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator text NOT NULL CHECK (char_length(creator) BETWEEN 1 AND 80),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  platform text NOT NULL DEFAULT 'Other' CHECK (char_length(platform) <= 40),
  link text CHECK (link IS NULL OR (link ~* '^https?://' AND char_length(link) <= 500)),
  status text NOT NULL DEFAULT 'Brief' CHECK (status IN ('Brief', 'Filming', 'To check', 'Approved', 'Posted')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ugc_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ugc_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ugc_items TO authenticated;
DROP POLICY IF EXISTS "team manages ugc" ON public.ugc_items;
CREATE POLICY "team manages ugc" ON public.ugc_items FOR ALL TO authenticated
  USING (public.can_open('ugc')) WITH CHECK (public.can_open('ugc'));

-- 3. Team check-ins (everyone on the team). The name comes from the login, so nobody can write as someone else.
CREATE TABLE IF NOT EXISTS public.team_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  author text NOT NULL DEFAULT split_part(COALESCE(auth.jwt() ->> 'email', 'Team'), '@', 1),
  done text NOT NULL CHECK (char_length(done) BETWEEN 1 AND 500),
  next text NOT NULL CHECK (char_length(next) BETWEEN 1 AND 500),
  stuck text NOT NULL DEFAULT '' CHECK (char_length(stuck) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.team_checkins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_checkins FROM anon, authenticated;
GRANT SELECT ON public.team_checkins TO authenticated;
GRANT INSERT (done, next, stuck) ON public.team_checkins TO authenticated;
DROP POLICY IF EXISTS "team reads checkins" ON public.team_checkins;
CREATE POLICY "team reads checkins" ON public.team_checkins FOR SELECT TO authenticated USING (public.is_team_member());
DROP POLICY IF EXISTS "team writes own checkins" ON public.team_checkins;
CREATE POLICY "team writes own checkins" ON public.team_checkins FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_team_member());

-- 4. Campaigns: gift links.
DROP POLICY IF EXISTS "campaigns tick reads pro gift links" ON public.pro_gift_links;
CREATE POLICY "campaigns tick reads pro gift links" ON public.pro_gift_links FOR SELECT TO authenticated USING (public.can_open('campaigns'));
DROP POLICY IF EXISTS "campaigns tick manages chameleon links" ON public.pro_chameleon_links;
CREATE POLICY "campaigns tick manages chameleon links" ON public.pro_chameleon_links FOR ALL TO authenticated
  USING (public.can_open('campaigns')) WITH CHECK (public.can_open('campaigns'));
CREATE OR REPLACE FUNCTION public.create_pro_chameleon_link(_label text DEFAULT NULL)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _token text;
BEGIN
  IF NOT public.can_open('campaigns') THEN RETURN json_build_object('error', 'not_admin'); END IF;
  _token := replace(gen_random_uuid()::text, '-', '') || substr(md5(gen_random_uuid()::text), 1, 8);
  INSERT INTO public.pro_chameleon_links (token, label, created_by) VALUES (_token, NULLIF(btrim(_label), ''), auth.uid());
  RETURN json_build_object('token', _token);
END $$;
CREATE OR REPLACE FUNCTION public.create_pro_gift_link(_days integer DEFAULT NULL, _note text DEFAULT NULL)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _token text;
BEGIN
  IF NOT public.can_open('campaigns') THEN RETURN json_build_object('error', 'not_admin'); END IF;
  _token := replace(gen_random_uuid()::text, '-', '') || substr(md5(gen_random_uuid()::text), 1, 8);
  INSERT INTO public.pro_gift_links (token, days, note, created_by) VALUES (_token, NULLIF(_days, 0), _note, auth.uid());
  RETURN json_build_object('token', _token);
END $$;
CREATE OR REPLACE FUNCTION public.admin_list_pro_chameleon_claims()
RETURNS TABLE (user_id uuid, email text, display_name text, username text, link_label text, is_pro boolean, claimed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT c.user_id, c.email, p.display_name, p.username, l.label, COALESCE(p.is_pro, false), c.created_at
  FROM public.pro_chameleon_claims c
  JOIN public.pro_chameleon_links l ON l.id = c.link_id
  LEFT JOIN public.profiles p ON p.user_id = c.user_id
  WHERE public.can_open('campaigns')
  ORDER BY c.created_at DESC
$$;

-- 5. School requests follow the "Partners" tick.
DROP POLICY IF EXISTS "site team reads school enquiries" ON public.school_enquiries;
DROP POLICY IF EXISTS "site team updates school enquiries" ON public.school_enquiries;
DROP POLICY IF EXISTS "partners tick reads school enquiries" ON public.school_enquiries;
CREATE POLICY "partners tick reads school enquiries" ON public.school_enquiries FOR SELECT TO authenticated USING (public.can_open('partners'));
DROP POLICY IF EXISTS "partners tick updates school enquiries" ON public.school_enquiries;
CREATE POLICY "partners tick updates school enquiries" ON public.school_enquiries FOR UPDATE TO authenticated
  USING (public.can_open('partners')) WITH CHECK (public.can_open('partners'));

-- 6. Films, subtitles and rows follow the "Videos" tick. Learners' own private
--    videos stay private: the tick only reaches public films and your own.
DROP POLICY IF EXISTS "videos tick adds films" ON public.films;
CREATE POLICY "videos tick adds films" ON public.films FOR INSERT TO authenticated
  WITH CHECK (public.can_open('videos') AND created_by = auth.uid());
DROP POLICY IF EXISTS "videos tick changes films" ON public.films;
CREATE POLICY "videos tick changes films" ON public.films FOR UPDATE TO authenticated
  USING (public.can_open('videos') AND (is_public OR created_by = auth.uid())) WITH CHECK (public.can_open('videos'));
DROP POLICY IF EXISTS "videos tick deletes films" ON public.films;
CREATE POLICY "videos tick deletes films" ON public.films FOR DELETE TO authenticated
  USING (public.can_open('videos') AND (is_public OR created_by = auth.uid()));
DROP POLICY IF EXISTS "videos tick adds subtitles" ON public.subtitles;
CREATE POLICY "videos tick adds subtitles" ON public.subtitles FOR INSERT TO authenticated WITH CHECK (public.can_open('videos'));
DROP POLICY IF EXISTS "videos tick deletes subtitles" ON public.subtitles;
CREATE POLICY "videos tick deletes subtitles" ON public.subtitles FOR DELETE TO authenticated USING (public.can_open('videos'));
DROP POLICY IF EXISTS "videos tick manages rows" ON public.catalog_rows;
CREATE POLICY "videos tick manages rows" ON public.catalog_rows FOR ALL TO authenticated
  USING (public.can_open('videos')) WITH CHECK (public.can_open('videos'));
DROP POLICY IF EXISTS "videos tick manages row films" ON public.catalog_row_films;
CREATE POLICY "videos tick manages row films" ON public.catalog_row_films FOR ALL TO authenticated
  USING (public.can_open('videos')) WITH CHECK (public.can_open('videos'));

NOTIFY pgrst, 'reload schema';
