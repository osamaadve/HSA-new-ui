-- Fix: Grant EXECUTE permission on execute_sql function to authenticated users
-- This is required for API routes to query tenant schemas dynamically

GRANT EXECUTE ON FUNCTION public.execute_sql(text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.execute_sql(text, jsonb) TO service_role;
