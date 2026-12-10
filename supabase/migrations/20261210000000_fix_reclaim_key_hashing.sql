-- Recovery keys: use PostgreSQL's built-in sha256() instead of pgcrypto's digest().
--
-- The hosted project does not expose pgcrypto on the functions' `public`
-- search_path, so both `set_reclaim_token` and `reclaim_nickname` failed with
--   42883: function digest(text, unknown) does not exist
-- and no recovery hash could be written or checked.
--
-- `sha256(bytea)` lives in pg_catalog on PostgreSQL 11+, needs no extension,
-- and produces the same lowercase hex SHA-256 that the web app computes with
-- Web Crypto. Existing hashes written by the client fallback keep working.

CREATE OR REPLACE FUNCTION public.set_reclaim_token(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.users
  SET reclaim_token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  WHERE auth_uid = v_caller;
END;
$$;

CREATE OR REPLACE FUNCTION public.reclaim_nickname(p_nickname text, p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_stored_hash text;
  v_provided_hash text;
  v_caller uuid := auth.uid();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id, reclaim_token_hash INTO v_user_id, v_stored_hash
  FROM public.users
  WHERE nickname = p_nickname
  LIMIT 1;

  IF v_user_id IS NULL OR v_stored_hash IS NULL THEN
    RETURN NULL;
  END IF;

  v_provided_hash := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');

  IF v_provided_hash <> v_stored_hash THEN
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

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_reclaim_token(text) FROM public;
GRANT EXECUTE ON FUNCTION public.set_reclaim_token(text) TO authenticated;

REVOKE ALL ON FUNCTION public.reclaim_nickname(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.reclaim_nickname(text, text) TO authenticated;
