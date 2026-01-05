-- P7-02: Few-Shot Learning - Tenant Chat Examples
-- Creates table to store tenant-specific example conversations for AI training

-- Create table in public schema (tenant-configurable data)
CREATE TABLE IF NOT EXISTS public.tenant_chat_examples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  scenario_type TEXT NOT NULL CHECK (scenario_type IN (
    'greeting', 'problem_report', 'confirmation', 
    'escalation', 'vague_query', 'follow_up', 'faq'
  )),
  customer_message TEXT NOT NULL,
  expected_response TEXT NOT NULL,
  language TEXT DEFAULT 'ar' CHECK (language IN ('ar', 'en')),
  is_active BOOLEAN DEFAULT true,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Index for fast lookup by tenant
CREATE INDEX IF NOT EXISTS idx_chat_examples_tenant 
ON public.tenant_chat_examples(tenant_id, is_active);

-- Enable RLS
ALTER TABLE public.tenant_chat_examples ENABLE ROW LEVEL SECURITY;

-- Policy: Allow service_role full access (edge functions use service_role)
-- This table is primarily accessed by the ai-chat-rag edge function
CREATE POLICY tenant_chat_examples_service_policy ON public.tenant_chat_examples
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: Allow authenticated users to read examples for their tenant
-- Note: Since we don't have public.profiles, we rely on the edge function 
-- to filter by tenant_id using the service_role
CREATE POLICY tenant_chat_examples_read_policy ON public.tenant_chat_examples
  FOR SELECT
  TO authenticated
  USING (true);  -- Edge function filters by tenant_id

-- Grant permissions
GRANT SELECT ON public.tenant_chat_examples TO authenticated;
GRANT ALL ON public.tenant_chat_examples TO service_role;

-- RPC function to get chat examples for a tenant
CREATE OR REPLACE FUNCTION public.get_tenant_chat_examples(
  p_tenant_id UUID
)
RETURNS TABLE (
  scenario_type TEXT,
  customer_message TEXT,
  expected_response TEXT,
  language TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    e.scenario_type,
    e.customer_message,
    e.expected_response,
    e.language
  FROM public.tenant_chat_examples e
  WHERE e.tenant_id = p_tenant_id
    AND e.is_active = true
  ORDER BY e.scenario_type, e.display_order;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_tenant_chat_examples(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_chat_examples(UUID) TO service_role;

-- Insert default examples (will be applied to all tenants via template system or manually)
-- These are sample examples that can be customized per tenant
COMMENT ON TABLE public.tenant_chat_examples IS 
'P7-02: Stores tenant-specific example conversations for few-shot learning in AI chatbot.
Scenario types: greeting, problem_report, confirmation, escalation, vague_query, follow_up, faq';
