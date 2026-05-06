-- 1. Pin search_path on all SECURITY DEFINER functions
ALTER FUNCTION public.delete_expired_messages() SET search_path = public;
ALTER FUNCTION public.update_user_last_active() SET search_path = public;
ALTER FUNCTION public.increment_report_count() SET search_path = public;
ALTER FUNCTION public.decrement_report_count() SET search_path = public;

-- 2. Lock down EXECUTE: only authenticated callers can hit our definers
REVOKE EXECUTE ON FUNCTION public.delete_account() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.delete_account() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.reclaim_nickname(text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.reclaim_nickname(text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.set_reclaim_token(text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.set_reclaim_token(text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.delete_expired_messages() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.update_user_last_active() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.increment_report_count() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.decrement_report_count() FROM anon, public;

-- 3. Replace overly permissive nickname-lock INSERT policy
DROP POLICY IF EXISTS "Users can insert nickname locks" ON public.active_nicknames;
CREATE POLICY "Users can insert their own nickname lock"
ON public.active_nicknames
FOR INSERT
TO authenticated
WITH CHECK (
  user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid())
);

-- 4. Roles infrastructure
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('moderator', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

DROP POLICY IF EXISTS "Users view own roles" ON public.user_roles;
CREATE POLICY "Users view own roles"
ON public.user_roles FOR SELECT TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Mods view all roles" ON public.user_roles;
CREATE POLICY "Mods view all roles"
ON public.user_roles FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'moderator'));

-- 5. Moderator RPCs
CREATE OR REPLACE FUNCTION public.mod_soft_delete_message(p_message_id uuid)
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
  SET is_deleted = true, text = ''
  WHERE id = p_message_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.mod_soft_delete_message(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.mod_soft_delete_message(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mod_dismiss_reports(p_message_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'moderator') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  DELETE FROM public.message_reports WHERE message_id = p_message_id;
  UPDATE public.messages SET report_count = 0 WHERE id = p_message_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.mod_dismiss_reports(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.mod_dismiss_reports(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mod_ban_user(p_user_id uuid)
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
  SET is_deleted = true, reclaim_token_hash = NULL, nickname = 'Julia user'
  WHERE id = p_user_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.mod_ban_user(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.mod_ban_user(uuid) TO authenticated;

-- Allow moderators to read message_reports (already true) and view all users for triage
DROP POLICY IF EXISTS "Mods view all reports" ON public.message_reports;
CREATE POLICY "Mods view all reports"
ON public.message_reports FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'moderator'));

-- 6. Server-synced bookmarks (3-day ephemeral, tied to public.users.id)
CREATE TABLE IF NOT EXISTS public.bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  message_id uuid NOT NULL,
  message_text text NOT NULL,
  message_nickname text NOT NULL,
  room_id uuid,
  room_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '3 days'),
  UNIQUE (user_id, message_id)
);
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_bookmarks_user_id ON public.bookmarks(user_id);

CREATE POLICY "Users view own bookmarks"
ON public.bookmarks FOR SELECT TO authenticated
USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

CREATE POLICY "Users insert own bookmarks"
ON public.bookmarks FOR INSERT TO authenticated
WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

CREATE POLICY "Users delete own bookmarks"
ON public.bookmarks FOR DELETE TO authenticated
USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

-- Cleanup expired bookmarks alongside expired messages
CREATE OR REPLACE FUNCTION public.delete_expired_bookmarks()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.bookmarks WHERE expires_at < NOW();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_expired_bookmarks() FROM anon, public;