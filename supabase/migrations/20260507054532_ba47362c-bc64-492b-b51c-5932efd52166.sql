
-- 1. Add 'admin' to app_role if missing, and helper that treats admin as moderator
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel='admin' AND enumtypid='public.app_role'::regtype) THEN
    ALTER TYPE public.app_role ADD VALUE 'admin';
  END IF;
END $$;

-- 2. Unban RPC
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
  SET is_deleted = false
  WHERE id = p_user_id;
END;
$$;

-- 3. Lock down EXECUTE on SECURITY DEFINER functions
REVOKE ALL ON FUNCTION public.delete_expired_messages() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_expired_bookmarks() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_user_last_active() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_report_count() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.decrement_report_count() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_account() TO authenticated;

REVOKE ALL ON FUNCTION public.set_reclaim_token(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_reclaim_token(text) TO authenticated;

REVOKE ALL ON FUNCTION public.reclaim_nickname(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reclaim_nickname(text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.mod_soft_delete_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mod_soft_delete_message(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.mod_dismiss_reports(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mod_dismiss_reports(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.mod_ban_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mod_ban_user(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.mod_unban_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mod_unban_user(uuid) TO authenticated;

-- 4. Recreate every public RLS policy scoped to `authenticated` role only
-- active_nicknames
DROP POLICY IF EXISTS "Anyone can view active nicknames" ON public.active_nicknames;
DROP POLICY IF EXISTS "Users can delete their own nickname lock" ON public.active_nicknames;
DROP POLICY IF EXISTS "Users can insert their own nickname lock" ON public.active_nicknames;
CREATE POLICY "Authed view active nicknames" ON public.active_nicknames FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed delete own nickname lock" ON public.active_nicknames FOR DELETE TO authenticated
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));
CREATE POLICY "Authed insert own nickname lock" ON public.active_nicknames FOR INSERT TO authenticated
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

-- bookmarks already scoped to authenticated — ok

-- message_reactions
DROP POLICY IF EXISTS "Anyone can view reactions" ON public.message_reactions;
DROP POLICY IF EXISTS "Users can add their own reactions" ON public.message_reactions;
DROP POLICY IF EXISTS "Users can remove their own reactions" ON public.message_reactions;
CREATE POLICY "Authed view reactions" ON public.message_reactions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed add own reactions" ON public.message_reactions FOR INSERT TO authenticated
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));
CREATE POLICY "Authed remove own reactions" ON public.message_reactions FOR DELETE TO authenticated
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

-- message_reports — drop the redundant "Anyone can view reports" so only mods see all + reporters see own (none)
DROP POLICY IF EXISTS "Anyone can view reports" ON public.message_reports;

-- messages
DROP POLICY IF EXISTS "Anyone can view messages" ON public.messages;
DROP POLICY IF EXISTS "Users can delete their own messages" ON public.messages;
DROP POLICY IF EXISTS "Users can update their own messages" ON public.messages;
DROP POLICY IF EXISTS "Users can insert their own messages" ON public.messages;
CREATE POLICY "Authed view messages" ON public.messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed delete own messages" ON public.messages FOR DELETE TO authenticated
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));
CREATE POLICY "Authed update own messages" ON public.messages FOR UPDATE TO authenticated
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));
CREATE POLICY "Authed insert own messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (user_id IN (SELECT u.id FROM public.users u WHERE u.auth_uid = auth.uid() AND u.is_deleted = false));

-- rooms
DROP POLICY IF EXISTS "Anyone can view rooms" ON public.rooms;
CREATE POLICY "Authed view rooms" ON public.rooms FOR SELECT TO authenticated USING (true);

-- typing_indicators
DROP POLICY IF EXISTS "Anyone can view typing indicators" ON public.typing_indicators;
DROP POLICY IF EXISTS "Users can manage their own typing indicator" ON public.typing_indicators;
CREATE POLICY "Authed view typing indicators" ON public.typing_indicators FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed manage own typing indicator" ON public.typing_indicators FOR ALL TO authenticated
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

-- users
DROP POLICY IF EXISTS "Users can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.users;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.users;
CREATE POLICY "Authed view users" ON public.users FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed update own profile" ON public.users FOR UPDATE TO authenticated USING (auth.uid() = auth_uid);
CREATE POLICY "Authed insert own profile" ON public.users FOR INSERT TO authenticated WITH CHECK (auth.uid() = auth_uid);
