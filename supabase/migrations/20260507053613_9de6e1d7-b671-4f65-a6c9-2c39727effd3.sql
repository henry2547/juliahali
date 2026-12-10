
-- Tighten message insert policy: banned/deleted users can't post
DROP POLICY IF EXISTS "Users can insert their own messages" ON public.messages;
CREATE POLICY "Users can insert their own messages"
ON public.messages
FOR INSERT
TO public
WITH CHECK (
  user_id IN (
    SELECT u.id FROM public.users u
    WHERE u.auth_uid = auth.uid() AND u.is_deleted = false
  )
);

-- Ensure realtime delivers full rows for moderation dashboard
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.message_reports REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reports;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

-- The moderator account that used to be seeded here (with a password committed
-- to this repository) is no longer created by migrations. Create the moderator
-- identity in Supabase → Authentication → Users and grant the role with:
--   INSERT INTO public.user_roles (user_id, role) VALUES ('<auth user id>', 'moderator');
