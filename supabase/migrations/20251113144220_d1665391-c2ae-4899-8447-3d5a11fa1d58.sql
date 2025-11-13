-- Add foreign key with CASCADE DELETE so reactions auto-delete when messages expire
ALTER TABLE public.message_reactions
DROP CONSTRAINT IF EXISTS message_reactions_message_id_fkey;

ALTER TABLE public.message_reactions
ADD CONSTRAINT message_reactions_message_id_fkey
FOREIGN KEY (message_id) REFERENCES public.messages(id) ON DELETE CASCADE;

-- Also add foreign key for user_id if not exists
ALTER TABLE public.message_reactions
DROP CONSTRAINT IF EXISTS message_reactions_user_id_fkey;

ALTER TABLE public.message_reactions
ADD CONSTRAINT message_reactions_user_id_fkey
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;