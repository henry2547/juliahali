-- Nicknames are permanent; only chats expire.
--
-- Nickname locks used to carry a 3-day `expires_at`, so a nickname looked
-- claimable again after three days. Nicknames — together with the SHA-256
-- recovery key bound to the profile (`users.reclaim_token_hash`) — are now
-- retained indefinitely. Only public.messages keeps its 3-day expiry and the
-- hourly delete_expired_messages() cron job.

ALTER TABLE public.active_nicknames ALTER COLUMN expires_at DROP NOT NULL;
ALTER TABLE public.active_nicknames ALTER COLUMN expires_at SET DEFAULT NULL;
ALTER TABLE public.users ALTER COLUMN expires_at DROP NOT NULL;
ALTER TABLE public.users ALTER COLUMN expires_at SET DEFAULT NULL;

-- Existing locks and profiles lose their old 3-day stamp.
UPDATE public.active_nicknames SET expires_at = NULL;
UPDATE public.users SET expires_at = NULL;

-- Reclaiming a nickname no longer re-stamps an expiry on the profile or its lock.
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

  -- Bind the existing profile to the new anonymous session. Nickname and
  -- recovery key stay as they are.
  UPDATE public.users
  SET auth_uid = v_caller,
      last_active = now()
  WHERE id = v_user_id;

  RETURN v_user_id;
END;
$$;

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

  -- Bind the existing profile to the new anonymous session. Nickname and
  -- recovery key stay as they are.
  UPDATE public.users
  SET auth_uid = v_caller,
      last_active = now()
  WHERE id = v_user_id;

  RETURN v_nickname;
END;
$$;

REVOKE ALL ON FUNCTION public.reclaim_nickname(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.reclaim_nickname(text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.reclaim_by_key(text) FROM public;
GRANT EXECUTE ON FUNCTION public.reclaim_by_key(text) TO authenticated;

-- Unbanning restores the nickname lock without an expiry stamp.
CREATE OR REPLACE FUNCTION public.mod_unban_user(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_original text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'moderator') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT pre_ban_nickname INTO v_original FROM public.users WHERE id = p_user_id;

  UPDATE public.users
  SET is_deleted = false,
      ban_reason = NULL,
      ban_until  = NULL,
      nickname   = COALESCE(v_original, nickname),
      pre_ban_nickname = NULL
  WHERE id = p_user_id;

  IF v_original IS NOT NULL THEN
    UPDATE public.messages
    SET nickname = v_original
    WHERE user_id = p_user_id AND nickname = 'Julia user';

    INSERT INTO public.active_nicknames (user_id, nickname)
    VALUES (p_user_id, v_original)
    ON CONFLICT DO NOTHING;
  END IF;
END;
$function$;
