-- Add reclaim token hash to users
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS reclaim_token_hash text;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- RPC: reclaim a nickname using a local device token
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

  v_provided_hash := encode(digest(p_token, 'sha256'), 'hex');

  IF v_provided_hash <> v_stored_hash THEN
    RETURN NULL;
  END IF;

  -- Bind the existing profile to the new auth session and refresh expiry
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

REVOKE ALL ON FUNCTION public.reclaim_nickname(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.reclaim_nickname(text, text) TO authenticated, anon;

-- RPC: store the reclaim token hash for the caller's profile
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
  SET reclaim_token_hash = encode(digest(p_token, 'sha256'), 'hex')
  WHERE auth_uid = v_caller;
END;
$$;

REVOKE ALL ON FUNCTION public.set_reclaim_token(text) FROM public;
GRANT EXECUTE ON FUNCTION public.set_reclaim_token(text) TO authenticated, anon;