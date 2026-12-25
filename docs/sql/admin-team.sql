-- LinguaScript admin: people list, creator videos and team check-ins.
-- Paste all of this into Supabase → SQL Editor and press Run. Safe to run again.

-- 1. People list (admins only). Languages are blank until the learner has
--    really answered, because new accounts start with a database default.
CREATE OR REPLACE FUNCTION public.admin_people(_limit integer DEFAULT 200)
RETURNS TABLE (user_id uuid, email text, created_at timestamptz, native_language text, learning_language text,
  cef_level text, onboarded boolean, is_pro boolean, words bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'admins only'; END IF;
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

-- 2. Creator videos (whole team).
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
  USING (public.is_site_team(auth.uid())) WITH CHECK (public.is_site_team(auth.uid()));

-- 3. Team check-ins. The name comes from the login, so nobody can write as someone else.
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
CREATE POLICY "team reads checkins" ON public.team_checkins FOR SELECT TO authenticated USING (public.is_site_team(auth.uid()));
DROP POLICY IF EXISTS "team writes own checkins" ON public.team_checkins;
CREATE POLICY "team writes own checkins" ON public.team_checkins FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_site_team(auth.uid()));

NOTIFY pgrst, 'reload schema';
