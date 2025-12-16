-- =====================================================
-- TENANT TEMPLATES TABLE
-- =====================================================
-- This migration creates the tenant_templates table for
-- managing multiple industry-specific templates that can
-- be used when provisioning new tenants.
-- =====================================================

-- =====================================================
-- STEP 1: CREATE TENANT_TEMPLATES TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.tenant_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Template identification
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(50) NOT NULL UNIQUE,
    schema_name VARCHAR(100) NOT NULL UNIQUE,
    
    -- Template metadata
    description TEXT,
    industry VARCHAR(50) NOT NULL DEFAULT 'general',
    icon VARCHAR(50) DEFAULT 'building-2',
    
    -- Template status
    is_default BOOLEAN DEFAULT false NOT NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    
    -- Configuration
    seed_data_tables TEXT[] DEFAULT ARRAY[
        'teams',
        'ticket_priorities', 
        'ticket_categories'
    ]::TEXT[] NOT NULL,
    metadata JSONB DEFAULT '{}'::JSONB NOT NULL,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Constraints
    CONSTRAINT chk_slug_format CHECK (slug ~ '^[a-z0-9-]+$'),
    CONSTRAINT chk_schema_name_format CHECK (schema_name ~ '^template_[a-z0-9_]+$' OR schema_name = 'template')
);

-- =====================================================
-- STEP 2: CREATE INDEXES
-- =====================================================

CREATE INDEX idx_tenant_templates_slug ON public.tenant_templates(slug);
CREATE INDEX idx_tenant_templates_industry ON public.tenant_templates(industry);
CREATE INDEX idx_tenant_templates_is_active ON public.tenant_templates(is_active) WHERE is_active = true;
CREATE INDEX idx_tenant_templates_is_default ON public.tenant_templates(is_default) WHERE is_default = true;

-- =====================================================
-- STEP 3: ADD UPDATED_AT TRIGGER
-- =====================================================

DROP TRIGGER IF EXISTS update_tenant_templates_updated_at ON public.tenant_templates;
CREATE TRIGGER update_tenant_templates_updated_at
    BEFORE UPDATE ON public.tenant_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- STEP 4: ADD COMMENTS
-- =====================================================

COMMENT ON TABLE public.tenant_templates IS 'Industry-specific templates for tenant provisioning with customizable seed data';
COMMENT ON COLUMN public.tenant_templates.slug IS 'URL-safe unique identifier for the template';
COMMENT ON COLUMN public.tenant_templates.schema_name IS 'PostgreSQL schema containing the template tables and seed data';
COMMENT ON COLUMN public.tenant_templates.seed_data_tables IS 'Array of table names whose data should be copied during tenant provisioning';
COMMENT ON COLUMN public.tenant_templates.is_default IS 'Only one template can be default, used when no template is specified';

-- =====================================================
-- STEP 5: INSERT DEFAULT TEMPLATE
-- =====================================================
-- Register the existing 'template' schema as the default template

INSERT INTO public.tenant_templates (
    id,
    name,
    slug,
    schema_name,
    description,
    industry,
    icon,
    is_default,
    is_active,
    seed_data_tables,
    metadata
) VALUES (
    'a0000000-0000-0000-0000-000000000100'::UUID,
    'Default Template',
    'default',
    'template',
    'Standard support desk template with basic teams, ticket categories, and priorities. Suitable for general customer support operations.',
    'general',
    'building-2',
    true,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['tickets', 'teams', 'categories', 'priorities']
    )
) ON CONFLICT (slug) DO NOTHING;

-- =====================================================
-- STEP 6: ADD TEMPLATE_ID TO TENANTS TABLE
-- =====================================================

DO $$
BEGIN
    -- Add template_id column if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants' 
        AND column_name = 'template_id'
    ) THEN
        ALTER TABLE public.tenants 
        ADD COLUMN template_id UUID REFERENCES public.tenant_templates(id) ON DELETE SET NULL;
        
        RAISE NOTICE 'Added template_id column to tenants table';
    END IF;
END $$;

-- Create index for template lookups
CREATE INDEX IF NOT EXISTS idx_tenants_template_id ON public.tenants(template_id);

-- =====================================================
-- STEP 7: FUNCTION TO ENSURE SINGLE DEFAULT
-- =====================================================
-- Ensures only one template can be marked as default

CREATE OR REPLACE FUNCTION ensure_single_default_template()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_default = true THEN
        -- Unset any other default template
        UPDATE public.tenant_templates 
        SET is_default = false 
        WHERE id != NEW.id AND is_default = true;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_ensure_single_default_template ON public.tenant_templates;
CREATE TRIGGER trigger_ensure_single_default_template
    BEFORE INSERT OR UPDATE OF is_default ON public.tenant_templates
    FOR EACH ROW
    WHEN (NEW.is_default = true)
    EXECUTE FUNCTION ensure_single_default_template();

-- =====================================================
-- STEP 8: GRANT PERMISSIONS
-- =====================================================

GRANT SELECT ON public.tenant_templates TO authenticated;
GRANT ALL ON public.tenant_templates TO service_role;

-- =====================================================
-- STEP 9: VERIFICATION
-- =====================================================

DO $$
DECLARE
    template_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO template_count FROM public.tenant_templates;
    
    RAISE NOTICE '=== Tenant Templates Setup Complete ===';
    RAISE NOTICE 'Templates registered: %', template_count;
    
    IF EXISTS (SELECT 1 FROM public.tenant_templates WHERE is_default = true) THEN
        RAISE NOTICE '✓ Default template configured';
    ELSE
        RAISE WARNING '✗ No default template set';
    END IF;
    
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants' 
        AND column_name = 'template_id'
    ) THEN
        RAISE NOTICE '✓ template_id column added to tenants table';
    ELSE
        RAISE WARNING '✗ template_id column not found in tenants table';
    END IF;
END $$;
