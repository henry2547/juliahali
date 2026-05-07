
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

-- Seed moderator account: henrynjue255@gmail.com / 12345678
DO $$
DECLARE v_uid uuid;
BEGIN
  SELECT id INTO v_uid FROM auth.users WHERE email = 'henrynjue255@gmail.com';
  IF v_uid IS NULL THEN
    v_uid := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated','authenticated',
      'henrynjue255@gmail.com', crypt('12345678', gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
      '', '', '', ''
    );
    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_uid,
      jsonb_build_object('sub', v_uid::text, 'email', 'henrynjue255@gmail.com'),
      'email', v_uid::text, now(), now(), now()
    );
  END IF;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_uid, 'moderator')
  ON CONFLICT DO NOTHING;
END $$;
