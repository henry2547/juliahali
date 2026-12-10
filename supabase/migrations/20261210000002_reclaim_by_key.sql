-- Key-only account recovery.
--
-- /recovery lets a user restore their nickname on a new device with the
-- 64-character recovery key alone, so the profile has to be found by the
-- SHA-256 hash of that key instead of by nickname.
--
-- Uses PostgreSQL's built-in sha256(bytea) (pg_catalog, no extension needed) so
-- it produces the same lowercase hex digest the web app computes with Web
-- Crypto and that set_reclaim_token / reclaim_nickname already store.

CREATE OR REPLACE FUNCTION public.reclaim_by_key(p_token text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_nickname text;
  v_provided_hash text;
  v_caller uuid := auth.uid();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_token IS NULL OR length(p_token) = 0 THEN
    RETURN NULL;
  END IF;

  v_provided_hash := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');

  SELECT id, nickname INTO v_user_id, v_nickname
  FROM public.users
  WHERE reclaim_token_hash = v_provided_hash
    AND is_deleted = false
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Bind the existing profile to the new anonymous session and refresh expiry
  UPDATE public.users
  SET auth_uid = v_caller,
      last_active = now(),
      expires_at = now() + interval '3 days'
  WHERE id = v_user_id;

  UPDATE public.active_nicknames
  SET expires_at = now() + interval '3 days'
  WHERE user_id = v_user_id;

  RETURN v_nickname;
END;
$$;

REVOKE ALL ON FUNCTION public.reclaim_by_key(text) FROM public;
GRANT EXECUTE ON FUNCTION public.reclaim_by_key(text) TO authenticated;
