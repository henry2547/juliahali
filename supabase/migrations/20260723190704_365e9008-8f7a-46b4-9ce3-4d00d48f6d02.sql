
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS pre_ban_nickname text;

CREATE OR REPLACE FUNCTION public.mod_ban_user(p_user_id uuid, p_reason text DEFAULT NULL::text, p_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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
  UPDATE public.users
  SET is_deleted = true,
      reclaim_token_hash = NULL,
      pre_ban_nickname = COALESCE(pre_ban_nickname, v_current_nick),
      nickname = 'Julia user',
      ban_reason = p_reason,
      ban_until  = p_until
  WHERE id = p_user_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mod_unban_user(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_original text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'moderator') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT pre_ban_nickname INTO v_original FROM public.users WHERE id = p_user_id;

  UPDATE public.users
  SET is_deleted = false,
      ban_reason = NULL,
      ban_until  = NULL,
      nickname   = COALESCE(v_original, nickname),
      pre_ban_nickname = NULL
  WHERE id = p_user_id;

  IF v_original IS NOT NULL THEN
    UPDATE public.messages
    SET nickname = v_original
    WHERE user_id = p_user_id AND nickname = 'Julia user';

    INSERT INTO public.active_nicknames (user_id, nickname, expires_at)
    VALUES (p_user_id, v_original, now() + interval '3 days')
    ON CONFLICT DO NOTHING;
  END IF;
END;
$function$;
