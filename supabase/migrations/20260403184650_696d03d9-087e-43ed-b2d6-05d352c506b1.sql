
-- DM Requests table for the Whisper feature
CREATE TABLE public.dm_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sender_nickname text NOT NULL,
  receiver_nickname text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '3 days'),
  UNIQUE(sender_id, receiver_id)
);

ALTER TABLE public.dm_requests ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can view DM requests involving them
CREATE POLICY "Users can view their own DM requests"
ON public.dm_requests FOR SELECT TO authenticated
USING (
  sender_id IN (SELECT id FROM users WHERE auth_uid = auth.uid())
  OR receiver_id IN (SELECT id FROM users WHERE auth_uid = auth.uid())
);

-- Users can send DM requests
CREATE POLICY "Users can send DM requests"
ON public.dm_requests FOR INSERT TO authenticated
WITH CHECK (
  sender_id IN (SELECT id FROM users WHERE auth_uid = auth.uid())
);

-- Users can update DM requests they received (accept/reject)
CREATE POLICY "Receivers can update DM request status"
ON public.dm_requests FOR UPDATE TO authenticated
USING (
  receiver_id IN (SELECT id FROM users WHERE auth_uid = auth.uid())
);

-- Users can delete their own requests
CREATE POLICY "Users can delete their own DM requests"
ON public.dm_requests FOR DELETE TO authenticated
USING (
  sender_id IN (SELECT id FROM users WHERE auth_uid = auth.uid())
  OR receiver_id IN (SELECT id FROM users WHERE auth_uid = auth.uid())
);

-- Enable realtime for dm_requests
ALTER PUBLICATION supabase_realtime ADD TABLE public.dm_requests;
