-- User feedback queue and moderator announcements.
--
-- Apply this in the Supabase SQL editor (or `supabase db push`). Until it is
-- applied the Feedback dialog and the moderation Broadcast tab show a setup
-- notice instead of failing hard.

-- ---------------------------------------------------------------------------
-- feedback
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('bug', 'feature', 'safety', 'general')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 500),
  room_id uuid REFERENCES public.rooms(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feedback_created_at_idx ON public.feedback (created_at DESC);
CREATE INDEX IF NOT EXISTS feedback_status_idx ON public.feedback (status);

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- Chat members may file feedback under their own anonymous profile only.
DROP POLICY IF EXISTS "Authed submit own feedback" ON public.feedback;
CREATE POLICY "Authed submit own feedback" ON public.feedback FOR INSERT TO authenticated
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

DROP POLICY IF EXISTS "Moderators read feedback" ON public.feedback;
CREATE POLICY "Moderators read feedback" ON public.feedback FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'moderator') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Moderators update feedback" ON public.feedback;
CREATE POLICY "Moderators update feedback" ON public.feedback FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'moderator') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'moderator') OR public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------------
-- announcements
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  -- null target_room_id = global broadcast to every room
  target_room_id uuid REFERENCES public.rooms(id) ON DELETE CASCADE,
  -- auth.uid() of the moderator who sent it
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- null expires_at = sticky until dismissed
  expires_at timestamptz
);

CREATE INDEX IF NOT EXISTS announcements_created_at_idx ON public.announcements (created_at DESC);
CREATE INDEX IF NOT EXISTS announcements_room_idx ON public.announcements (target_room_id);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authed read announcements" ON public.announcements;
CREATE POLICY "Authed read announcements" ON public.announcements FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Moderators create announcements" ON public.announcements;
CREATE POLICY "Moderators create announcements" ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'moderator') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Moderators update announcements" ON public.announcements;
CREATE POLICY "Moderators update announcements" ON public.announcements FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'moderator') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'moderator') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Moderators delete announcements" ON public.announcements;
CREATE POLICY "Moderators delete announcements" ON public.announcements FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'moderator') OR public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------------
-- Realtime: moderation queue + in-chat announcements
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
