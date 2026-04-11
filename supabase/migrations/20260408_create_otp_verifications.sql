-- OTP Verifications table for Phone OTP authentication
-- Supports WhatsApp OTP (via whatsapp-send edge function) and SMS OTP (via Supabase/Twilio)
-- Each tenant's OTP records are stored in the public schema with tenant_id isolation

CREATE TABLE IF NOT EXISTS public.otp_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    phone TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('whatsapp', 'sms')),
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Index for fast lookup by tenant + phone + active (not expired, not verified)
CREATE INDEX IF NOT EXISTS idx_otp_verifications_lookup
    ON public.otp_verifications (tenant_id, phone, expires_at DESC)
    WHERE verified_at IS NULL;

-- Index for cleanup of expired records
CREATE INDEX IF NOT EXISTS idx_otp_verifications_expires
    ON public.otp_verifications (expires_at)
    WHERE verified_at IS NULL;

-- RLS: Only service_role can access (API routes use service_role key)
ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;

-- No public policies — only service_role bypasses RLS
COMMENT ON TABLE public.otp_verifications IS 
'Stores OTP verification codes for phone-based authentication on tenant landing pages. Codes are stored as hashed values. Supports WhatsApp and SMS delivery methods.';

-- Cleanup function: delete expired/verified OTPs older than 1 hour
CREATE OR REPLACE FUNCTION public.cleanup_expired_otps()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM public.otp_verifications
    WHERE expires_at < NOW() - INTERVAL '1 hour'
       OR (verified_at IS NOT NULL AND verified_at < NOW() - INTERVAL '1 hour');
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

COMMENT ON FUNCTION public.cleanup_expired_otps() IS 
'Removes expired and already-verified OTP records older than 1 hour. Should be called periodically via pg_cron or similar.';
