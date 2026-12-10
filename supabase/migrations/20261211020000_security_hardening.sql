-- Security hardening: close five blocking findings found in the chat.
--
-- 1. public.users was readable by every signed-in user with `USING (true)`,
--    so anyone could read every profile's `reclaim_token_hash` (the recovery
--    credential), `auth_uid` and ban fields. The hash moves to a private table
--    with RLS enabled and no policies, so only the SECURITY DEFINER functions
--    below can touch it.
-- 2. Users could UPDATE their own `users` row without restriction, which let a
--    banned account set `is_deleted = false` and unban itself.
-- 3. Users could rename themselves to any other member's nickname, and post
--    messages under any nickname, impersonating them.
-- 4. Message authors could flip `is_deleted` back to false after a moderator
--    removed a message, and edit the moderation counters.
-- 5. The moderator account seeded in 20260507053613 shipped with a password
--    committed to this repository; that password is rotated out here.

-- ---------------------------------------------------------------------------
-- 1. Recovery-key hashes move to a table the client cannot read
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_recovery_keys (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_recovery_keys ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: anon/authenticated get no access at all.
REVOKE ALL ON public.user_recovery_keys FROM PUBLIC, anon, authenticated;

INSERT INTO public.user_recovery_keys (user_id, token_hash)
SELECT id, reclaim_token_hash
FROM public.users
WHERE reclaim_token_hash IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.set_reclaim_token(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_caller uuid := auth.uid();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_token IS NULL OR length(btrim(p_token)) < 32 THEN
    RAISE EXCEPTION 'Recovery key is too short';
  END IF;

  SELECT id INTO v_user_id FROM public.users WHERE auth_uid = v_caller LIMIT 1;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No profile for this session';
  END IF;

  INSERT INTO public.user_recovery_keys (user_id, token_hash, updated_at)
  VALUES (v_user_id, encode(sha256(convert_to(p_token, 'UTF8')), 'hex'), now())
  ON CONFLICT (user_id) DO UPDATE
    SET token_hash = EXCLUDED.token_hash,
        updated_at = now();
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

  IF p_nickname IS NULL OR p_token IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT u.id, k.token_hash INTO v_user_id, v_stored_hash
  FROM public.users u
  JOIN public.user_recovery_keys k ON k.user_id = u.id
  WHERE u.nickname = p_nickname
    AND u.is_deleted = false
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

  SELECT u.id, u.nickname INTO v_user_id, v_nickname
  FROM public.users u
  JOIN public.user_recovery_keys k ON k.user_id = u.id
  WHERE k.token_hash = v_provided_hash
    AND u.is_deleted = false
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.users
  SET auth_uid = v_caller,
      last_active = now()
  WHERE id = v_user_id;

  RETURN v_nickname;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_user_id uuid;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id INTO v_user_id FROM public.users WHERE auth_uid = v_caller LIMIT 1;
  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.messages
  SET is_deleted = true,
      text = '',
      nickname = 'Julia user'
  WHERE user_id = v_user_id;

  DELETE FROM public.active_nicknames WHERE user_id = v_user_id;
  DELETE FROM public.dm_requests WHERE sender_id = v_user_id OR receiver_id = v_user_id;
  DELETE FROM public.user_recovery_keys WHERE user_id = v_user_id;

  UPDATE public.users
  SET is_deleted = true,
      nickname = 'Julia user'
  WHERE id = v_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mod_ban_user(
  p_user_id uuid,
  p_reason text DEFAULT NULL::text,
  p_until timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_current_nick text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'moderator') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT nickname INTO v_current_nick FROM public.users WHERE id = p_user_id;

  UPDATE public.messages
  SET is_deleted = true, text = '', nickname = 'Julia user'
  WHERE user_id = p_user_id;
  DELETE FROM public.active_nicknames WHERE user_id = p_user_id;
  DELETE FROM public.dm_requests WHERE sender_id = p_user_id OR receiver_id = p_user_id;
  DELETE FROM public.user_recovery_keys WHERE user_id = p_user_id;
  UPDATE public.users
  SET is_deleted = true,
      pre_ban_nickname = COALESCE(pre_ban_nickname, v_current_nick),
      nickname = 'Julia user',
      ban_reason = p_reason,
      ban_until  = p_until
  WHERE id = p_user_id;
END;
$function$;

-- The 1-argument overload still referenced the dropped column.
DROP FUNCTION IF EXISTS public.mod_ban_user(uuid);

REVOKE ALL ON FUNCTION public.set_reclaim_token(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_reclaim_token(text) TO authenticated;
REVOKE ALL ON FUNCTION public.reclaim_nickname(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reclaim_nickname(text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.reclaim_by_key(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reclaim_by_key(text) TO authenticated;
REVOKE ALL ON FUNCTION public.delete_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_account() TO authenticated;
REVOKE ALL ON FUNCTION public.mod_ban_user(uuid, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mod_ban_user(uuid, text, timestamptz) TO authenticated;

ALTER TABLE public.users DROP COLUMN IF EXISTS reclaim_token_hash;

-- ---------------------------------------------------------------------------
-- 2. A profile can no longer be self-unbanned or rewritten by its owner
-- ---------------------------------------------------------------------------
-- RLS cannot restrict columns, so revoke the table-level UPDATE grant and hand
-- back only the column the profile screen actually edits.
REVOKE UPDATE ON public.users FROM authenticated, anon;
GRANT UPDATE (nickname) ON public.users TO authenticated;

-- 3. Nicknames cannot be taken from another member
CREATE OR REPLACE FUNCTION public.guard_nickname_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Moderator RPCs (ban / unban) restore nicknames on purpose.
  IF public.has_role(auth.uid(), 'moderator') THEN
    RETURN NEW;
  END IF;

  IF NEW.nickname IS DISTINCT FROM OLD.nickname
     AND EXISTS (
       SELECT 1 FROM public.active_nicknames
       WHERE nickname = NEW.nickname AND user_id <> OLD.id
     ) THEN
    RAISE EXCEPTION 'That nickname is already taken';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_nickname_change ON public.users;
CREATE TRIGGER guard_nickname_change
BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.guard_nickname_change();

-- ---------------------------------------------------------------------------
-- 4. Messages: author nickname is server-owned, moderation state is not theirs
-- ---------------------------------------------------------------------------
-- Authors may edit their own text only; is_deleted / report_count / nickname
-- stay with the moderator RPCs (which run as the table owner).
REVOKE UPDATE ON public.messages FROM authenticated, anon;
GRANT UPDATE (text, edited_at) ON public.messages TO authenticated;

-- Collapse the two overlapping insert policies: the older one skipped the
-- banned-user check, so it silently relaxed the newer one. The nickname must
-- now match the author's own profile.
DROP POLICY IF EXISTS "Authed insert own messages" ON public.messages;
DROP POLICY IF EXISTS "Users can insert their own messages" ON public.messages;
CREATE POLICY "Authed insert own messages"
ON public.messages FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = messages.user_id
      AND u.auth_uid = auth.uid()
      AND u.is_deleted = false
      AND u.nickname = messages.nickname
  )
);

-- ---------------------------------------------------------------------------
-- 5. Rotate out the moderator password that was committed to this repository
-- ---------------------------------------------------------------------------
-- Password sign-in is disabled for that account so the published password can
-- never be used again. The account itself stays, and the owner sets a new
-- password in Supabase → Authentication → Users → the account → Reset password
-- (or with: update auth.users set encrypted_password = crypt('<new>', gen_salt('bf'))
--  where email = 'henrynjue255@gmail.com';).
UPDATE auth.users
SET encrypted_password = NULL,
    updated_at = now()
WHERE email = 'henrynjue255@gmail.com';

NOTIFY pgrst, 'reload schema';
