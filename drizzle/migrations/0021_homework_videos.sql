-- Homework videos: let a class open the videos its teacher set.
-- Safe to run more than once.

-- True when the signed-in person is in a class that has this video set.
CREATE OR REPLACE FUNCTION public.is_my_class_film(_film_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.class_assignments ca
  JOIN public.school_members sm ON sm.school_id = ca.school_id
  WHERE ca.film_id = _film_id AND sm.user_id = auth.uid()
 );
$$;
REVOKE ALL ON FUNCTION public.is_my_class_film(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_my_class_film(uuid) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Class members view assigned films" ON public.films;
CREATE POLICY "Class members view assigned films" ON public.films FOR SELECT TO authenticated
 USING (public.is_my_class_film(id));

-- A teacher can only set a library video, their own video, or one their class
-- already has. Without this, knowing another person's private video id would be
-- enough to open it.
CREATE OR REPLACE FUNCTION public.create_class_assignment(_school_id uuid, _film_id uuid, _note text, _due_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE result uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_school_staff(_school_id, auth.uid()) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.films WHERE id = _film_id AND (is_public OR created_by = auth.uid() OR public.is_my_class_film(id)))
  THEN RAISE EXCEPTION 'That video was not found in LinguaScript.'; END IF;
 IF length(coalesce(_note,'')) > 500 THEN RAISE EXCEPTION 'Keep the note under 500 characters.'; END IF;
 INSERT INTO public.class_assignments(school_id, film_id, note, due_at, created_by)
 VALUES (_school_id, _film_id, nullif(trim(coalesce(_note,'')),''), _due_at, auth.uid())
 ON CONFLICT (school_id, film_id) DO UPDATE SET note = EXCLUDED.note, due_at = EXCLUDED.due_at
 RETURNING id INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.create_class_assignment(uuid,uuid,text,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_class_assignment(uuid,uuid,text,timestamptz) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
