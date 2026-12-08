CREATE TABLE public.rooms (
  code text PRIMARY KEY CHECK (char_length(code) = 6),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  dismissed_at timestamptz
);

GRANT SELECT, INSERT ON public.rooms TO anon;
GRANT SELECT, INSERT ON public.rooms TO authenticated;
GRANT ALL ON public.rooms TO service_role;

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read rooms"
ON public.rooms
FOR SELECT
TO anon
USING (true);

CREATE POLICY "Anyone can create active rooms"
ON public.rooms
FOR INSERT
TO anon
WITH CHECK (dismissed_at IS NULL);

INSERT INTO public.rooms (code, created_by)
SELECT DISTINCT room_code, 'backfilled'
FROM public.messages
ON CONFLICT (code) DO NOTHING;

CREATE FUNCTION public.dismiss_room(p_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.rooms WHERE code = upper(p_code)) THEN
    UPDATE public.rooms
    SET dismissed_at = coalesce(dismissed_at, now())
    WHERE code = upper(p_code);

    DELETE FROM public.messages
    WHERE room_code = upper(p_code);

    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.dismiss_room(text) FROM public;
GRANT EXECUTE ON FUNCTION public.dismiss_room(text) TO anon;
GRANT EXECUTE ON FUNCTION public.dismiss_room(text) TO service_role;