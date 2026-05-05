ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false;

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

  -- Soft-delete all of this user's messages and rename author
  UPDATE public.messages
  SET is_deleted = true,
      text = '',
      nickname = 'Julia user'
  WHERE user_id = v_user_id;

  -- Free the nickname so others can claim it
  DELETE FROM public.active_nicknames WHERE user_id = v_user_id;

  -- Remove their whisper/DM requests
  DELETE FROM public.dm_requests WHERE sender_id = v_user_id OR receiver_id = v_user_id;

  -- Mark the profile deleted, blank reclaim, rename
  UPDATE public.users
  SET is_deleted = true,
      reclaim_token_hash = NULL,
      nickname = 'Julia user'
  WHERE id = v_user_id;
END;
$$;