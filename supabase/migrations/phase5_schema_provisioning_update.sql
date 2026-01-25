-- =====================================================
-- PHASE 5: SCHEMA PROVISIONING UPDATE
-- Critical Migration for Civil Services Integration
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Update base template schema (tenant_nojomarwa) to include
-- districts and service_catalog tables for new tenant provisioning
-- 
-- This ensures NEW tenants created via clone_schema will have
-- the Civil Services tables automatically.
-- =====================================================

-- =====================================================
-- PART 1: ADD DISTRICTS TABLE TO tenant_nojomarwa
-- =====================================================

-- Check if districts table exists, if not create it
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'districts'
    ) THEN
        CREATE TABLE tenant_nojomarwa.districts (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            code VARCHAR(50) UNIQUE NOT NULL,
            name_ar VARCHAR(100) NOT NULL,
            name_en VARCHAR(100),
            parent_district_id UUID REFERENCES tenant_nojomarwa.districts(id),
            district_type VARCHAR(20) DEFAULT 'district' 
                CHECK (district_type IN ('governorate', 'district', 'subdistrict')),
            display_order INTEGER DEFAULT 0,
            is_active BOOLEAN DEFAULT true,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        -- Create indexes
        CREATE INDEX idx_nojomarwa_districts_active ON tenant_nojomarwa.districts(is_active) WHERE is_active = true;
        CREATE INDEX idx_nojomarwa_districts_code ON tenant_nojomarwa.districts(code);
        CREATE INDEX idx_nojomarwa_districts_parent ON tenant_nojomarwa.districts(parent_district_id);
        CREATE INDEX idx_nojomarwa_districts_type ON tenant_nojomarwa.districts(district_type);

        RAISE NOTICE 'Created districts table in tenant_nojomarwa';
    ELSE
        RAISE NOTICE 'districts table already exists in tenant_nojomarwa';
    END IF;
END $$;

-- =====================================================
-- PART 2: ADD SERVICE_CATALOG TABLE TO tenant_nojomarwa
-- =====================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'service_catalog'
    ) THEN
        CREATE TABLE tenant_nojomarwa.service_catalog (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            
            -- Classification
            section_code VARCHAR(20) NOT NULL,
            section_name_ar VARCHAR(100) NOT NULL,
            section_name_en VARCHAR(100),
            agency_name_ar VARCHAR(200),
            
            -- Service Details
            service_name_ar VARCHAR(200) NOT NULL,
            service_name_en VARCHAR(200),
            description_ar TEXT,
            description_en TEXT,
            
            -- Requirements (JSON arrays)
            conditions JSONB DEFAULT '[]'::jsonb,
            required_documents JSONB DEFAULT '[]'::jsonb,
            
            -- Fees & Duration
            fees_text VARCHAR(100),
            fees_amount INTEGER,
            duration_text VARCHAR(100),
            duration_hours INTEGER,
            
            -- Workflow Steps
            workflow JSONB DEFAULT '[]'::jsonb,
            
            -- Linking
            category_id UUID REFERENCES tenant_nojomarwa.ticket_categories(id),
            knowledge_article_id UUID REFERENCES tenant_nojomarwa.knowledge_articles(id),
            
            -- Legal & Meta
            legal_reference TEXT,
            display_order INTEGER DEFAULT 0,
            is_active BOOLEAN DEFAULT true,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        -- Create indexes
        CREATE INDEX idx_nojomarwa_service_catalog_section ON tenant_nojomarwa.service_catalog(section_code);
        CREATE INDEX idx_nojomarwa_service_catalog_category ON tenant_nojomarwa.service_catalog(category_id);
        CREATE INDEX idx_nojomarwa_service_catalog_active ON tenant_nojomarwa.service_catalog(is_active) WHERE is_active = true;
        CREATE INDEX idx_nojomarwa_service_catalog_name ON tenant_nojomarwa.service_catalog 
            USING gin(to_tsvector('arabic', service_name_ar));

        RAISE NOTICE 'Created service_catalog table in tenant_nojomarwa';
    ELSE
        RAISE NOTICE 'service_catalog table already exists in tenant_nojomarwa';
    END IF;
END $$;

-- =====================================================
-- PART 3: ADD district_id COLUMN TO users TABLE
-- =====================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'users' 
        AND column_name = 'district_id'
    ) THEN
        ALTER TABLE tenant_nojomarwa.users 
        ADD COLUMN district_id UUID REFERENCES tenant_nojomarwa.districts(id);
        
        CREATE INDEX idx_nojomarwa_users_district ON tenant_nojomarwa.users(district_id);
        
        RAISE NOTICE 'Added district_id to tenant_nojomarwa.users';
    ELSE
        RAISE NOTICE 'district_id already exists in tenant_nojomarwa.users';
    END IF;
END $$;

-- =====================================================
-- PART 4: ADD district_id & service_catalog_id TO tickets TABLE
-- =====================================================

DO $$
BEGIN
    -- Add district_id
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'tickets' 
        AND column_name = 'district_id'
    ) THEN
        ALTER TABLE tenant_nojomarwa.tickets 
        ADD COLUMN district_id UUID REFERENCES tenant_nojomarwa.districts(id);
        
        CREATE INDEX idx_nojomarwa_tickets_district ON tenant_nojomarwa.tickets(district_id);
        
        RAISE NOTICE 'Added district_id to tenant_nojomarwa.tickets';
    ELSE
        RAISE NOTICE 'district_id already exists in tenant_nojomarwa.tickets';
    END IF;

    -- Add service_catalog_id
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'tickets' 
        AND column_name = 'service_catalog_id'
    ) THEN
        ALTER TABLE tenant_nojomarwa.tickets 
        ADD COLUMN service_catalog_id UUID REFERENCES tenant_nojomarwa.service_catalog(id);
        
        CREATE INDEX idx_nojomarwa_tickets_service ON tenant_nojomarwa.tickets(service_catalog_id);
        
        RAISE NOTICE 'Added service_catalog_id to tenant_nojomarwa.tickets';
    ELSE
        RAISE NOTICE 'service_catalog_id already exists in tenant_nojomarwa.tickets';
    END IF;
END $$;

-- =====================================================
-- PART 5: ADD SLA COLUMNS TO ticket_categories TABLE
-- =====================================================

DO $$
BEGIN
    -- Add sla_response_hours
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'sla_response_hours'
    ) THEN
        ALTER TABLE tenant_nojomarwa.ticket_categories 
        ADD COLUMN sla_response_hours INTEGER;
        RAISE NOTICE 'Added sla_response_hours to tenant_nojomarwa.ticket_categories';
    END IF;

    -- Add sla_resolution_hours
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'sla_resolution_hours'
    ) THEN
        ALTER TABLE tenant_nojomarwa.ticket_categories 
        ADD COLUMN sla_resolution_hours INTEGER;
        RAISE NOTICE 'Added sla_resolution_hours to tenant_nojomarwa.ticket_categories';
    END IF;

    -- Add icon
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'icon'
    ) THEN
        ALTER TABLE tenant_nojomarwa.ticket_categories 
        ADD COLUMN icon VARCHAR(50);
        RAISE NOTICE 'Added icon to tenant_nojomarwa.ticket_categories';
    END IF;

    -- Add section_code
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'section_code'
    ) THEN
        ALTER TABLE tenant_nojomarwa.ticket_categories 
        ADD COLUMN section_code VARCHAR(20);
        
        CREATE INDEX idx_nojomarwa_categories_section 
        ON tenant_nojomarwa.ticket_categories(section_code) 
        WHERE section_code IS NOT NULL;
        
        RAISE NOTICE 'Added section_code to tenant_nojomarwa.ticket_categories';
    END IF;
END $$;

-- =====================================================
-- PART 6: ENABLE RLS ON NEW TABLES
-- =====================================================

DO $$
BEGIN
    -- Enable RLS on districts
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'districts'
    ) THEN
        ALTER TABLE tenant_nojomarwa.districts ENABLE ROW LEVEL SECURITY;
        
        -- Create policy if not exists
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies 
            WHERE schemaname = 'tenant_nojomarwa' 
            AND tablename = 'districts'
        ) THEN
            CREATE POLICY districts_tenant_isolation ON tenant_nojomarwa.districts
                FOR ALL USING (true);
        END IF;
    END IF;

    -- Enable RLS on service_catalog
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'service_catalog'
    ) THEN
        ALTER TABLE tenant_nojomarwa.service_catalog ENABLE ROW LEVEL SECURITY;
        
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies 
            WHERE schemaname = 'tenant_nojomarwa' 
            AND tablename = 'service_catalog'
        ) THEN
            CREATE POLICY service_catalog_tenant_isolation ON tenant_nojomarwa.service_catalog
                FOR ALL USING (true);
        END IF;
    END IF;
END $$;

-- =====================================================
-- PART 7: CREATE UPDATED_AT TRIGGER FOR NEW TABLES
-- =====================================================

-- Districts updated_at trigger
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger 
        WHERE tgname = 'tr_districts_updated_at'
        AND tgrelid = 'tenant_nojomarwa.districts'::regclass
    ) THEN
        CREATE TRIGGER tr_districts_updated_at
            BEFORE UPDATE ON tenant_nojomarwa.districts
            FOR EACH ROW
            EXECUTE FUNCTION tenant_nojomarwa.set_updated_at();
        RAISE NOTICE 'Created updated_at trigger for districts';
    END IF;
EXCEPTION WHEN undefined_function THEN
    RAISE NOTICE 'set_updated_at function not found, skipping trigger';
END $$;

-- Service catalog updated_at trigger
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger 
        WHERE tgname = 'tr_service_catalog_updated_at'
        AND tgrelid = 'tenant_nojomarwa.service_catalog'::regclass
    ) THEN
        CREATE TRIGGER tr_service_catalog_updated_at
            BEFORE UPDATE ON tenant_nojomarwa.service_catalog
            FOR EACH ROW
            EXECUTE FUNCTION tenant_nojomarwa.set_updated_at();
        RAISE NOTICE 'Created updated_at trigger for service_catalog';
    END IF;
EXCEPTION WHEN undefined_function THEN
    RAISE NOTICE 'set_updated_at function not found, skipping trigger';
END $$;

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
DECLARE
    v_tables TEXT[] := ARRAY['districts', 'service_catalog'];
    v_table TEXT;
    v_exists BOOLEAN;
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'SCHEMA PROVISIONING UPDATE VERIFICATION';
    RAISE NOTICE '========================================';
    
    -- Check tables
    FOREACH v_table IN ARRAY v_tables LOOP
        SELECT EXISTS(
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'tenant_nojomarwa' 
            AND table_name = v_table
        ) INTO v_exists;
        
        IF v_exists THEN
            RAISE NOTICE '✅ Table: %', v_table;
        ELSE
            RAISE NOTICE '❌ MISSING Table: %', v_table;
        END IF;
    END LOOP;
    
    -- Check columns
    SELECT EXISTS(
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'users' 
        AND column_name = 'district_id'
    ) INTO v_exists;
    IF v_exists THEN
        RAISE NOTICE '✅ Column: users.district_id';
    ELSE
        RAISE NOTICE '❌ MISSING Column: users.district_id';
    END IF;
    
    SELECT EXISTS(
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'tickets' 
        AND column_name = 'district_id'
    ) INTO v_exists;
    IF v_exists THEN
        RAISE NOTICE '✅ Column: tickets.district_id';
    ELSE
        RAISE NOTICE '❌ MISSING Column: tickets.district_id';
    END IF;
    
    SELECT EXISTS(
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'tickets' 
        AND column_name = 'service_catalog_id'
    ) INTO v_exists;
    IF v_exists THEN
        RAISE NOTICE '✅ Column: tickets.service_catalog_id';
    ELSE
        RAISE NOTICE '❌ MISSING Column: tickets.service_catalog_id';
    END IF;
    
    SELECT EXISTS(
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'section_code'
    ) INTO v_exists;
    IF v_exists THEN
        RAISE NOTICE '✅ Column: ticket_categories.section_code';
    ELSE
        RAISE NOTICE '❌ MISSING Column: ticket_categories.section_code';
    END IF;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Template schema ready for new tenants!';
    RAISE NOTICE '========================================';
END $$;
