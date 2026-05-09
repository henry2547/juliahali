
ALTER POLICY "Authed view active nicknames" ON public.active_nicknames TO authenticated;
ALTER POLICY "Authed delete own nickname lock" ON public.active_nicknames TO authenticated;
ALTER POLICY "Authed insert own nickname lock" ON public.active_nicknames TO authenticated;

ALTER POLICY "Users view own bookmarks" ON public.bookmarks TO authenticated;
ALTER POLICY "Users insert own bookmarks" ON public.bookmarks TO authenticated;
ALTER POLICY "Users delete own bookmarks" ON public.bookmarks TO authenticated;

ALTER POLICY "Users can view their own DM requests" ON public.dm_requests TO authenticated;
ALTER POLICY "Users can send DM requests" ON public.dm_requests TO authenticated;
ALTER POLICY "Receivers can update DM request status" ON public.dm_requests TO authenticated;
ALTER POLICY "Users can delete their own DM requests" ON public.dm_requests TO authenticated;

ALTER POLICY "Authed view reactions" ON public.message_reactions TO authenticated;
ALTER POLICY "Authed add own reactions" ON public.message_reactions TO authenticated;
ALTER POLICY "Authed remove own reactions" ON public.message_reactions TO authenticated;

ALTER POLICY "Users can report messages" ON public.message_reports TO authenticated;
ALTER POLICY "Users can remove their own reports" ON public.message_reports TO authenticated;
ALTER POLICY "Mods view all reports" ON public.message_reports TO authenticated;

ALTER POLICY "Authed view messages" ON public.messages TO authenticated;
ALTER POLICY "Authed delete own messages" ON public.messages TO authenticated;
ALTER POLICY "Authed update own messages" ON public.messages TO authenticated;
ALTER POLICY "Authed insert own messages" ON public.messages TO authenticated;

ALTER POLICY "Authed view rooms" ON public.rooms TO authenticated;

ALTER POLICY "Authed view typing indicators" ON public.typing_indicators TO authenticated;
ALTER POLICY "Authed manage own typing indicator" ON public.typing_indicators TO authenticated;

ALTER POLICY "Users view own roles" ON public.user_roles TO authenticated;
ALTER POLICY "Mods view all roles" ON public.user_roles TO authenticated;

ALTER POLICY "Authed view users" ON public.users TO authenticated;
ALTER POLICY "Authed update own profile" ON public.users TO authenticated;
ALTER POLICY "Authed insert own profile" ON public.users TO authenticated;
