-- =====================================================
-- MINIMAL DATABASE SETUP - STEP BY STEP
-- =====================================================
-- Run each section separately in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- SECTION 1: DROP EXISTING TABLES (if needed)
-- =====================================================
-- Only run this if you need to start fresh
-- UNCOMMENT to use:
-- DROP TABLE IF EXISTS public.persistent_sessions CASCADE;
-- DROP TABLE IF EXISTS public.tenant_invitations CASCADE;
-- DROP TABLE IF EXISTS public.user_tenant_mapping CASCADE;
-- DROP TABLE IF EXISTS public.audit_logs CASCADE;

-- =====================================================
-- SECTION 2: CREATE CORE TABLES
-- =====================================================

-- User-Tenant Mapping
CREATE TABLE IF NOT EXISTS public.user_tenant_mapping (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    role VARCHAR(50) DEFAULT 'customer',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add unique constraint if table was just created
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'user_tenant_mapping_user_id_tenant_id_key'
    ) THEN
        ALTER TABLE public.user_tenant_mapping 
        ADD CONSTRAINT user_tenant_mapping_user_id_tenant_id_key 
        UNIQUE (user_id, tenant_id);
    END IF;
END $$;

-- Tenant Invitations
CREATE TABLE IF NOT EXISTS public.tenant_invitations (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id UUID NOT NULL,
    email TEXT NOT NULL,
    name TEXT,
    role TEXT NOT NULL,
    invitation_code TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    used_by UUID,
    invited_by UUID NOT NULL,
    message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Persistent Sessions
CREATE TABLE IF NOT EXISTS public.persistent_sessions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    session_id TEXT UNIQUE NOT NULL,
    user_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    device_info JSONB DEFAULT '{}',
    ip_address INET,
    last_activity TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID,
    tenant_id UUID,
    action VARCHAR(50) NOT NULL,
    table_name VARCHAR(100),
    record_id UUID,
    changes JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- SECTION 3: CREATE INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_user_tenant_user_id ON public.user_tenant_mapping(user_id);
CREATE INDEX IF NOT EXISTS idx_user_tenant_tenant_id ON public.user_tenant_mapping(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_code ON public.tenant_invitations(invitation_code);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_session_id ON public.persistent_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_user_id ON public.persistent_sessions(user_id);

-- =====================================================
-- SECTION 4: CREATE SESSION FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION create_persistent_session(
    session_id_param TEXT,
    user_id_param UUID,
    tenant_id_param UUID,
    device_info_param JSONB DEFAULT '{}',
    ip_address_param INET DEFAULT NULL,
    expires_in_hours_param INTEGER DEFAULT 24
) RETURNS UUID AS $$
DECLARE
    new_session_id UUID;
BEGIN
    INSERT INTO public.persistent_sessions (
        session_id,
        user_id,
        tenant_id,
        device_info,
        ip_address,
        expires_at
    ) VALUES (
        session_id_param,
        user_id_param,
        tenant_id_param,
        device_info_param,
        ip_address_param,
        NOW() + (expires_in_hours_param || ' hours')::INTERVAL
    )
    RETURNING id INTO new_session_id;
    
    RETURN new_session_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- SUCCESS!
-- =====================================================

SELECT 'Tables created successfully!' as status;
SELECT 'Now run SECTION 5 below to add test data' as next_step;
