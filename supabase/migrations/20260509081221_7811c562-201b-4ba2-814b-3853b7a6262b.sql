
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS ban_reason text,
  ADD COLUMN IF NOT EXISTS ban_until  timestamptz;

CREATE OR REPLACE FUNCTION public.mod_ban_user(
  p_user_id uuid,
  p_reason  text DEFAULT NULL,
  p_until   timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'moderator') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  UPDATE public.messages
  SET is_deleted = true, text = '', nickname = 'Julia user'
  WHERE user_id = p_user_id;
  DELETE FROM public.active_nicknames WHERE user_id = p_user_id;
  DELETE FROM public.dm_requests WHERE sender_id = p_user_id OR receiver_id = p_user_id;
  UPDATE public.users
  SET is_deleted = true,
      reclaim_token_hash = NULL,
      nickname = 'Julia user',
      ban_reason = p_reason,
      ban_until  = p_until
  WHERE id = p_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mod_unban_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'moderator') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  UPDATE public.users
  SET is_deleted = false,
      ban_reason = NULL,
      ban_until  = NULL
  WHERE id = p_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mod_ban_user(uuid, text, timestamptz) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.mod_ban_user(uuid, text, timestamptz) TO authenticated;
