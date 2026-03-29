
CREATE TABLE public.message_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT 'inappropriate',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(message_id, reporter_id)
);

ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view reports" ON public.message_reports FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can report messages" ON public.message_reports FOR INSERT TO authenticated WITH CHECK (
  reporter_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid())
);
CREATE POLICY "Users can remove their own reports" ON public.message_reports FOR DELETE TO authenticated USING (
  reporter_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid())
);

-- Add report_count to messages for easy blurring threshold
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS report_count int NOT NULL DEFAULT 0;

-- Function to increment report count
CREATE OR REPLACE FUNCTION public.increment_report_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.messages SET report_count = report_count + 1 WHERE id = NEW.message_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.decrement_report_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.messages SET report_count = GREATEST(report_count - 1, 0) WHERE id = OLD.message_id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER on_report_insert AFTER INSERT ON public.message_reports FOR EACH ROW EXECUTE FUNCTION public.increment_report_count();
CREATE TRIGGER on_report_delete AFTER DELETE ON public.message_reports FOR EACH ROW EXECUTE FUNCTION public.decrement_report_count();
