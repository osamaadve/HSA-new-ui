-- =====================================================
-- HSA AUTHENTICATION ENHANCEMENTS - STEP BY STEP
-- =====================================================
-- This migration creates components step-by-step with proper dependency handling
-- =====================================================

-- =====================================================
-- STEP 1: ENSURE REQUIRED DEPENDENCIES EXIST
-- =====================================================

-- Create update_updated_at_column function if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public' AND p.proname = 'update_updated_at_column'
    ) THEN
        EXECUTE '
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $func$
        BEGIN
            NEW.updated_at = NOW();
            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql;
        ';
    END IF;
END $$;

-- =====================================================
-- STEP 2: CREATE TENANT INVITATIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.tenant_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    email TEXT NOT NULL,
    name TEXT,
    role TEXT NOT NULL CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    invitation_code TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    used_by UUID,
    invited_by UUID NOT NULL,
    message TEXT,
    team_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Add foreign key constraints if tables exist
DO $$
BEGIN
    -- Add tenant_id foreign key if tenants table exists
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tenants' AND table_schema = 'public') THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.table_constraints 
            WHERE constraint_name = 'tenant_invitations_tenant_id_fkey'
            AND table_name = 'tenant_invitations'
        ) THEN
            ALTER TABLE public.tenant_invitations 
            ADD CONSTRAINT tenant_invitations_tenant_id_fkey 
            FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
        END IF;
    END IF;
END $$;

-- =====================================================
-- STEP 3: CREATE INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_tenant_invitations_tenant_id ON public.tenant_invitations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON public.tenant_invitations(email);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_code ON public.tenant_invitations(invitation_code);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_expires ON public.tenant_invitations(expires_at);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_used ON public.tenant_invitations(used_at);

-- Create partial unique index
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_invitation_per_email_tenant 
    ON public.tenant_invitations(tenant_id, email) 
    WHERE used_at IS NULL;

-- =====================================================
-- STEP 4: CREATE TRIGGER
-- =====================================================

DROP TRIGGER IF EXISTS update_tenant_invitations_updated_at ON public.tenant_invitations;
CREATE TRIGGER update_tenant_invitations_updated_at 
    BEFORE UPDATE ON public.tenant_invitations 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- STEP 5: CREATE INVITATION FUNCTIONS (SIMPLIFIED)
-- =====================================================

-- Drop existing functions
DROP FUNCTION IF EXISTS create_tenant_invitation_enhanced CASCADE;

-- Create simplified invitation function
CREATE OR REPLACE FUNCTION create_tenant_invitation_enhanced(
    tenant_id_param UUID,
    email_param TEXT,
    name_param TEXT,
    role_param TEXT,
    invited_by_param UUID,
    team_id_param UUID DEFAULT NULL,
    message_param TEXT DEFAULT NULL,
    expires_in_hours INTEGER DEFAULT 168
) RETURNS TABLE(
    success BOOLEAN,
    invitation_id UUID,
    invitation_code TEXT,
    expires_at TIMESTAMPTZ,
    message TEXT
) AS $$
DECLARE
    new_invitation_id UUID;
    new_invitation_code TEXT;
    expiry_time TIMESTAMPTZ;
BEGIN
    -- Generate unique invitation code
    new_invitation_code := 'INV' || UPPER(SUBSTRING(MD5(RANDOM()::TEXT || NOW()::TEXT), 1, 8));
    
    -- Ensure uniqueness
    WHILE EXISTS (SELECT 1 FROM public.tenant_invitations WHERE invitation_code = new_invitation_code) LOOP
        new_invitation_code := 'INV' || UPPER(SUBSTRING(MD5(RANDOM()::TEXT || NOW()::TEXT), 1, 8));
    END LOOP;

    -- Calculate expiry
    expiry_time := NOW() + (expires_in_hours || ' hours')::INTERVAL;

    -- Create invitation
    INSERT INTO public.tenant_invitations (
        tenant_id, email, name, role, invitation_code, 
        expires_at, invited_by, message, team_id
    ) VALUES (
        tenant_id_param, email_param, name_param, role_param, 
        new_invitation_code, expiry_time, invited_by_param, 
        message_param, team_id_param
    ) RETURNING id INTO new_invitation_id;

    RETURN QUERY SELECT TRUE, new_invitation_id, new_invitation_code, expiry_time, 'Invitation created successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- STEP 6: CREATE VALIDATION FUNCTION
-- =====================================================

DROP FUNCTION IF EXISTS validate_invitation_code CASCADE;

CREATE OR REPLACE FUNCTION validate_invitation_code(
    invitation_code_param TEXT,
    email_param TEXT
) RETURNS TABLE(
    is_valid BOOLEAN,
    message TEXT,
    tenant_id UUID,
    tenant_name TEXT,
    schema_name TEXT,
    user_role TEXT
) AS $$
DECLARE
    invitation_record RECORD;
BEGIN
    -- Find the invitation
    SELECT ti.*, 'Unknown' as tenant_name, 'public' as schema_name
    INTO invitation_record
    FROM public.tenant_invitations ti
    WHERE ti.invitation_code = invitation_code_param
    AND ti.email = email_param;

    -- Check if invitation exists
    IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, 'Invalid invitation code or email'::TEXT, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT;
        RETURN;
    END IF;

    -- Check if already used
    IF invitation_record.used_at IS NOT NULL THEN
        RETURN QUERY SELECT FALSE, 'Invitation has already been used'::TEXT, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT;
        RETURN;
    END IF;

    -- Check if expired
    IF invitation_record.expires_at < NOW() THEN
        RETURN QUERY SELECT FALSE, 'Invitation has expired'::TEXT, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT;
        RETURN;
    END IF;

    -- Valid invitation
    RETURN QUERY SELECT 
        TRUE, 
        'Valid invitation'::TEXT, 
        invitation_record.tenant_id, 
        invitation_record.tenant_name, 
        invitation_record.schema_name, 
        invitation_record.role;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- STEP 7: CREATE COMPLETION FUNCTION (SIMPLIFIED)
-- =====================================================

DROP FUNCTION IF EXISTS complete_invited_registration CASCADE;

CREATE OR REPLACE FUNCTION complete_invited_registration(
    invitation_code_param TEXT,
    auth_user_id_param UUID,
    email_param TEXT,
    name_param TEXT
) RETURNS TABLE(
    success BOOLEAN,
    tenant_id UUID,
    schema_name TEXT,
    user_role TEXT,
    message TEXT
) AS $$
DECLARE
    invitation_record RECORD;
BEGIN
    -- Find and validate invitation
    SELECT * INTO invitation_record
    FROM public.tenant_invitations ti
    WHERE ti.invitation_code = invitation_code_param
    AND ti.email = email_param
    AND ti.used_at IS NULL
    AND ti.expires_at > NOW();

    IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, NULL::TEXT, 'Invalid or expired invitation'::TEXT;
        RETURN;
    END IF;

    -- Mark invitation as used
    UPDATE public.tenant_invitations 
    SET used_at = NOW(), used_by = auth_user_id_param, updated_at = NOW()
    WHERE id = invitation_record.id;

    -- Create user-tenant mapping if table exists
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_tenant_mappings' AND table_schema = 'public') THEN
        INSERT INTO public.user_tenant_mappings (
            auth_user_id, 
            tenant_id, 
            tenant_role, 
            is_active, 
            created_by,
            created_at,
            updated_at
        ) VALUES (
            auth_user_id_param, 
            invitation_record.tenant_id, 
            invitation_record.role,
            true,
            auth_user_id_param,
            NOW(),
            NOW()
        ) ON CONFLICT (auth_user_id, tenant_id) 
        DO UPDATE SET 
            tenant_role = invitation_record.role,
            is_active = true,
            updated_at = NOW();
    END IF;

    RETURN QUERY SELECT 
        TRUE, 
        invitation_record.tenant_id, 
        'public'::TEXT, 
        invitation_record.role, 
        'Registration completed successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- STEP 8: GRANT PERMISSIONS
-- =====================================================

GRANT SELECT, INSERT, UPDATE ON public.tenant_invitations TO authenticated;
GRANT EXECUTE ON FUNCTION create_tenant_invitation_enhanced(UUID, TEXT, TEXT, TEXT, UUID, UUID, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION validate_invitation_code(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION complete_invited_registration(TEXT, UUID, TEXT, TEXT) TO authenticated;

-- =====================================================
-- STEP 9: ENABLE RLS
-- =====================================================

ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;

-- Basic RLS policy (can be made more specific later)
CREATE POLICY "Enable all for authenticated users" ON public.tenant_invitations
    FOR ALL USING (auth.role() = 'authenticated');

-- =====================================================
-- FINAL TEST
-- =====================================================

-- Test function creation
SELECT 
    'create_tenant_invitation_enhanced' as function_name,
    EXISTS(
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public' AND p.proname = 'create_tenant_invitation_enhanced'
    ) as exists;

SELECT 'Step-by-step migration completed successfully!' as status;
