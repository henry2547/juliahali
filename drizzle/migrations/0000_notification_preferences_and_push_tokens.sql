CREATE TABLE public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  desktop_messages boolean NOT NULL DEFAULT true,
  whisper_in_app boolean NOT NULL DEFAULT true,
  firebase_push boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_preferences TO authenticated;
GRANT ALL ON public.notification_preferences TO service_role;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own notification preferences"
  ON public.notification_preferences
  FOR ALL
  TO authenticated
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

CREATE TABLE public.notification_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_push_tokens TO authenticated;
GRANT ALL ON public.notification_push_tokens TO service_role;
ALTER TABLE public.notification_push_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own push tokens"
  ON public.notification_push_tokens
  FOR ALL
  TO authenticated
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));
CREATE INDEX notification_push_tokens_user_id_idx ON public.notification_push_tokens(user_id);