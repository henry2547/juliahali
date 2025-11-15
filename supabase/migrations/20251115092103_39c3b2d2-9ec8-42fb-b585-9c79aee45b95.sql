-- Enable pg_cron extension for scheduled jobs
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Create function to delete expired messages
CREATE OR REPLACE FUNCTION delete_expired_messages()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.messages
  WHERE expires_at < NOW();
END;
$$;

-- Schedule the cleanup to run every hour
SELECT cron.schedule(
  'delete-expired-messages',
  '0 * * * *', -- Every hour at minute 0
  'SELECT delete_expired_messages();'
);