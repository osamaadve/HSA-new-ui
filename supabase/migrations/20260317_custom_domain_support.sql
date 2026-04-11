-- ═══════════════════════════════════════════════════════════════════════════
-- Custom Domain Support for Tenant Landing Pages
-- Date: 2026-03-17
-- Reference: Doc/TENANT_LANDING_PAGE_GAP_ANALYSIS.md §20
-- 
-- Adds:
--   1. Custom domain columns to tenants table
--   2. resolve_custom_domain RPC for middleware
--   3. Indexes for fast domain lookup
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────
-- 1. Add custom domain columns to tenants table
-- ─────────────────────────────────────────────────────
ALTER TABLE public.tenants
ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS custom_domain_verified BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS custom_domain_verification_token VARCHAR(64) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS custom_domain_verified_at TIMESTAMPTZ DEFAULT NULL,
ADD COLUMN IF NOT EXISTS custom_domain_ssl_status VARCHAR(20) DEFAULT NULL
    CHECK (custom_domain_ssl_status IN ('pending', 'active', 'expired', 'error')),
ADD COLUMN IF NOT EXISTS custom_domain_dns_status VARCHAR(20) DEFAULT NULL
    CHECK (custom_domain_dns_status IN ('pending', 'verified', 'failed', 'expired'));

COMMENT ON COLUMN public.tenants.custom_domain IS 'Custom domain for tenant landing page (e.g., www.acmecorp.sa)';
COMMENT ON COLUMN public.tenants.custom_domain_verified IS 'Whether custom domain DNS has been verified';
COMMENT ON COLUMN public.tenants.custom_domain_verification_token IS 'TXT record token for domain ownership verification';
COMMENT ON COLUMN public.tenants.custom_domain_verified_at IS 'Timestamp when domain was last verified';
COMMENT ON COLUMN public.tenants.custom_domain_ssl_status IS 'SSL certificate status: pending, active, expired, error';
COMMENT ON COLUMN public.tenants.custom_domain_dns_status IS 'DNS verification status: pending, verified, failed, expired';


-- ─────────────────────────────────────────────────────
-- 2. Indexes for fast custom domain lookup
-- ─────────────────────────────────────────────────────

-- Unique constraint: only one tenant per custom domain
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_custom_domain
    ON public.tenants(custom_domain) WHERE custom_domain IS NOT NULL;

-- Fast lookup index for middleware resolution
CREATE INDEX IF NOT EXISTS idx_tenants_custom_domain_lookup
    ON public.tenants(custom_domain, status) WHERE custom_domain IS NOT NULL;


-- ─────────────────────────────────────────────────────
-- 3. RPC: Resolve custom domain → tenant info
-- Used by middleware to route custom domain requests
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.resolve_custom_domain(p_domain TEXT)
RETURNS TABLE(
    tenant_id UUID,
    tenant_subdomain TEXT,
    tenant_name TEXT,
    domain_verified BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.subdomain,
        t.name,
        t.custom_domain_verified
    FROM public.tenants t
    WHERE t.custom_domain = p_domain
      AND t.status = 'active'
      AND t.custom_domain_verified = TRUE
    LIMIT 1;
END;
$$;

COMMENT ON FUNCTION public.resolve_custom_domain IS 'Resolves a custom domain to tenant info for middleware routing';

-- Grant execute to necessary roles
GRANT EXECUTE ON FUNCTION public.resolve_custom_domain(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_custom_domain(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.resolve_custom_domain(TEXT) TO anon;


-- ─────────────────────────────────────────────────────
-- 4. RPC: Set custom domain for a tenant
-- Admin operation with validation
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_tenant_custom_domain(
    p_tenant_id UUID,
    p_domain TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_token TEXT;
    v_existing UUID;
BEGIN
    -- Validate domain format (basic check)
    IF p_domain IS NOT NULL AND p_domain != '' THEN
        -- Check no protocol
        IF p_domain LIKE 'http://%' OR p_domain LIKE 'https://%' THEN
            RETURN jsonb_build_object('success', false, 'error', 'Domain should not include protocol (http/https)');
        END IF;
        
        -- Check no trailing slash
        IF p_domain LIKE '%/' THEN
            RETURN jsonb_build_object('success', false, 'error', 'Domain should not end with /');
        END IF;
        
        -- Check not already used by another tenant
        SELECT id INTO v_existing
        FROM public.tenants
        WHERE custom_domain = p_domain AND id != p_tenant_id;
        
        IF FOUND THEN
            RETURN jsonb_build_object('success', false, 'error', 'Domain is already used by another tenant');
        END IF;
        
        -- Generate verification token
        v_token := encode(gen_random_bytes(32), 'hex');
        
        -- Set the custom domain (unverified)
        UPDATE public.tenants
        SET custom_domain = p_domain,
            custom_domain_verified = FALSE,
            custom_domain_verification_token = v_token,
            custom_domain_verified_at = NULL,
            custom_domain_ssl_status = 'pending',
            custom_domain_dns_status = 'pending',
            updated_at = NOW()
        WHERE id = p_tenant_id;
        
        RETURN jsonb_build_object(
            'success', true,
            'domain', p_domain,
            'verification_token', v_token,
            'dns_instructions', jsonb_build_object(
                'cname_record', jsonb_build_object(
                    'type', 'CNAME',
                    'name', p_domain,
                    'value', 'cname.vercel-dns.com'
                ),
                'txt_record', jsonb_build_object(
                    'type', 'TXT',
                    'name', '_vercel.' || p_domain,
                    'value', v_token
                )
            )
        );
    ELSE
        -- Clear custom domain
        UPDATE public.tenants
        SET custom_domain = NULL,
            custom_domain_verified = FALSE,
            custom_domain_verification_token = NULL,
            custom_domain_verified_at = NULL,
            custom_domain_ssl_status = NULL,
            custom_domain_dns_status = NULL,
            updated_at = NOW()
        WHERE id = p_tenant_id;
        
        RETURN jsonb_build_object('success', true, 'domain', NULL);
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_tenant_custom_domain(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_tenant_custom_domain(UUID, TEXT) TO service_role;


-- ─────────────────────────────────────────────────────
-- 5. RPC: Verify custom domain DNS
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.verify_custom_domain(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_domain TEXT;
    v_token TEXT;
BEGIN
    -- Get current domain info
    SELECT custom_domain, custom_domain_verification_token
    INTO v_domain, v_token
    FROM public.tenants
    WHERE id = p_tenant_id;
    
    IF v_domain IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No custom domain configured');
    END IF;
    
    -- Note: Actual DNS verification is done server-side via the API route
    -- This RPC just marks the domain as verified after the API confirms DNS
    UPDATE public.tenants
    SET custom_domain_verified = TRUE,
        custom_domain_verified_at = NOW(),
        custom_domain_dns_status = 'verified',
        updated_at = NOW()
    WHERE id = p_tenant_id;
    
    RETURN jsonb_build_object(
        'success', true,
        'domain', v_domain,
        'verified_at', NOW()
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_custom_domain(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_custom_domain(UUID) TO service_role;
