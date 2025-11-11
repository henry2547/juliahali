-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table for anonymous users with nicknames
CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auth_uid UUID NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '3 days'),
  last_active TIMESTAMPTZ DEFAULT NOW()
);

-- Active nicknames table for nickname locking
CREATE TABLE public.active_nicknames (
  nickname TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '3 days')
);

-- Rooms table
CREATE TABLE public.rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  emoji TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Messages table
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  text TEXT NOT NULL,
  reply_to UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  mentions TEXT[] DEFAULT ARRAY[]::TEXT[],
  moderated BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '3 days'),
  edited_at TIMESTAMPTZ,
  is_deleted BOOLEAN DEFAULT false
);

-- Message reactions table
CREATE TABLE public.message_reactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(message_id, user_id, emoji)
);

-- Typing indicators table
CREATE TABLE public.typing_indicators (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(room_id, user_id)
);

-- Enable Row Level Security
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_nicknames ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.typing_indicators ENABLE ROW LEVEL SECURITY;

-- RLS Policies for users
CREATE POLICY "Users can view all users"
  ON public.users FOR SELECT
  USING (true);

CREATE POLICY "Users can insert their own profile"
  ON public.users FOR INSERT
  WITH CHECK (auth.uid() = auth_uid);

CREATE POLICY "Users can update their own profile"
  ON public.users FOR UPDATE
  USING (auth.uid() = auth_uid);

-- RLS Policies for active_nicknames
CREATE POLICY "Anyone can view active nicknames"
  ON public.active_nicknames FOR SELECT
  USING (true);

CREATE POLICY "Users can insert nickname locks"
  ON public.active_nicknames FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can delete their own nickname lock"
  ON public.active_nicknames FOR DELETE
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

-- RLS Policies for rooms
CREATE POLICY "Anyone can view rooms"
  ON public.rooms FOR SELECT
  USING (true);

-- RLS Policies for messages
CREATE POLICY "Anyone can view messages"
  ON public.messages FOR SELECT
  USING (true);

CREATE POLICY "Users can insert their own messages"
  ON public.messages FOR INSERT
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

CREATE POLICY "Users can update their own messages"
  ON public.messages FOR UPDATE
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

CREATE POLICY "Users can delete their own messages"
  ON public.messages FOR DELETE
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

-- RLS Policies for message_reactions
CREATE POLICY "Anyone can view reactions"
  ON public.message_reactions FOR SELECT
  USING (true);

CREATE POLICY "Users can add their own reactions"
  ON public.message_reactions FOR INSERT
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

CREATE POLICY "Users can remove their own reactions"
  ON public.message_reactions FOR DELETE
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

-- RLS Policies for typing_indicators
CREATE POLICY "Anyone can view typing indicators"
  ON public.typing_indicators FOR SELECT
  USING (true);

CREATE POLICY "Users can manage their own typing indicator"
  ON public.typing_indicators FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid()));

-- Create indexes for performance
CREATE INDEX idx_messages_room_id ON public.messages(room_id);
CREATE INDEX idx_messages_created_at ON public.messages(created_at DESC);
CREATE INDEX idx_message_reactions_message_id ON public.message_reactions(message_id);
CREATE INDEX idx_typing_indicators_room_id ON public.typing_indicators(room_id);
CREATE INDEX idx_active_nicknames_expires_at ON public.active_nicknames(expires_at);

-- Function to update last_active timestamp
CREATE OR REPLACE FUNCTION update_user_last_active()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.users
  SET last_active = NOW()
  WHERE auth_uid = auth.uid();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to update last_active on message insert
CREATE TRIGGER update_last_active_on_message
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION update_user_last_active();

-- Insert default chat rooms
INSERT INTO public.rooms (name, description, emoji) VALUES
  ('Open & Random', 'Share anything on your mind in a judgment-free space', '💬'),
  ('Mental Health & Emotions', 'Discuss feelings, anxiety, depression, and mental wellness', '🧠'),
  ('Relationships & Social Life', 'Talk about friendships, family, dating, and connections', '💝'),
  ('Identity & Belonging', 'Explore questions about identity, culture, and finding your place', '🌈'),
  ('Healing & Recovery', 'Support for overcoming challenges and personal growth', '🌱'),
  ('Youth & Student Life', 'School, college, career choices, and growing up', '📚'),
  ('Positive Vibes Only', 'Share wins, gratitude, and uplifting moments', '✨');