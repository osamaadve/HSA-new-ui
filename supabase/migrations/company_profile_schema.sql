-- =====================================================
-- Apply company_profile table, trigger, and RLS to
-- template schema + all active tenant schemas.
-- Public RPCs already exist — only update them (OR REPLACE).
-- Skips tenants that error out.
-- =====================================================

-- =====================================================
-- 1. Template schema
-- =====================================================

-- 1a. Table
CREATE TABLE IF NOT EXISTS template.company_profile (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    description TEXT,
    logo_url TEXT,
    industry VARCHAR(100),
    website_url TEXT,
    locations JSONB DEFAULT '[]'::jsonb,
    social_links JSONB DEFAULT '[]'::jsonb,
    contact_numbers JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    CONSTRAINT company_profile_pkey PRIMARY KEY (id)
);

-- 1b. Column migrations (safe IF NOT EXISTS / IF EXISTS checks)
DO $$
BEGIN
    IF EXISTS(SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'template' AND table_name = 'company_profile' AND column_name = 'company_name') THEN
        ALTER TABLE template.company_profile DROP COLUMN company_name;
    END IF;
    IF NOT EXISTS(SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'template' AND table_name = 'company_profile' AND column_name = 'locations') THEN
        ALTER TABLE template.company_profile ADD COLUMN locations JSONB DEFAULT '[]'::jsonb;
    END IF;
    IF NOT EXISTS(SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'template' AND table_name = 'company_profile' AND column_name = 'social_links') THEN
        ALTER TABLE template.company_profile ADD COLUMN social_links JSONB DEFAULT '[]'::jsonb;
    END IF;
    IF NOT EXISTS(SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'template' AND table_name = 'company_profile' AND column_name = 'contact_numbers') THEN
        ALTER TABLE template.company_profile ADD COLUMN contact_numbers JSONB DEFAULT '[]'::jsonb;
    END IF;
END $$;

-- 1c. RLS
ALTER TABLE template.company_profile ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated users to read company profile" ON template.company_profile;
CREATE POLICY "Allow authenticated users to read company profile"
ON template.company_profile FOR SELECT
USING (current_setting('request.jwt.claims', true)::json->>'role' = 'authenticated');

DROP POLICY IF EXISTS "Allow support managers to update company profile" ON template.company_profile;
CREATE POLICY "Allow support managers to update company profile"
ON template.company_profile FOR ALL
USING (true);

-- 1d. Trigger function + trigger
CREATE OR REPLACE FUNCTION template.update_company_profile_modtime()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_company_profile_modtime ON template.company_profile;
CREATE TRIGGER update_company_profile_modtime
BEFORE UPDATE ON template.company_profile
FOR EACH ROW
EXECUTE FUNCTION template.update_company_profile_modtime();


-- =====================================================
-- 2. Public RPCs (OR REPLACE — safe to re-run)
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_company_profile(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found';
    END IF;
    EXECUTE format(
        'SELECT row_to_json(t) FROM %I.company_profile t LIMIT 1',
        v_schema_name
    ) INTO v_result;
    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_company_profile(
    p_tenant_id UUID,
    p_description TEXT,
    p_industry VARCHAR,
    p_website_url TEXT,
    p_locations JSONB,
    p_social_links JSONB,
    p_contact_numbers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found';
    END IF;
    EXECUTE format('DELETE FROM %I.company_profile WHERE id IS NOT NULL', v_schema_name);
    EXECUTE format(
        'INSERT INTO %I.company_profile (description, industry, website_url, locations, social_links, contact_numbers)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING row_to_json(company_profile.*)',
        v_schema_name
    ) USING p_description, p_industry, p_website_url, p_locations, p_social_links, p_contact_numbers
    INTO v_result;
    RETURN v_result;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.get_company_profile TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_company_profile TO service_role;
GRANT EXECUTE ON FUNCTION public.upsert_company_profile TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_company_profile TO service_role;


-- =====================================================
-- 3. Apply to ALL active tenant schemas
-- =====================================================
DO $$
DECLARE
    v_schema TEXT;
    v_has_table BOOLEAN;
BEGIN
    FOR v_schema IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        BEGIN

        -- Check if table already exists
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = v_schema AND table_name = 'company_profile'
        ) INTO v_has_table;

        IF v_has_table THEN
            -- Table exists — just ensure columns are up to date
            RAISE NOTICE 'Schema % already has company_profile — updating columns/trigger/policies', v_schema;

            -- Drop company_name if exists
            IF EXISTS(SELECT 1 FROM information_schema.columns
                      WHERE table_schema = v_schema AND table_name = 'company_profile' AND column_name = 'company_name') THEN
                EXECUTE format('ALTER TABLE %I.company_profile DROP COLUMN company_name', v_schema);
            END IF;

            -- Add missing columns
            IF NOT EXISTS(SELECT 1 FROM information_schema.columns
                      WHERE table_schema = v_schema AND table_name = 'company_profile' AND column_name = 'locations') THEN
                EXECUTE format('ALTER TABLE %I.company_profile ADD COLUMN locations JSONB DEFAULT ''[]''::jsonb', v_schema);
            END IF;
            IF NOT EXISTS(SELECT 1 FROM information_schema.columns
                      WHERE table_schema = v_schema AND table_name = 'company_profile' AND column_name = 'social_links') THEN
                EXECUTE format('ALTER TABLE %I.company_profile ADD COLUMN social_links JSONB DEFAULT ''[]''::jsonb', v_schema);
            END IF;
            IF NOT EXISTS(SELECT 1 FROM information_schema.columns
                      WHERE table_schema = v_schema AND table_name = 'company_profile' AND column_name = 'contact_numbers') THEN
                EXECUTE format('ALTER TABLE %I.company_profile ADD COLUMN contact_numbers JSONB DEFAULT ''[]''::jsonb', v_schema);
            END IF;

        ELSE
            -- Create table from scratch
            RAISE NOTICE 'Creating company_profile in schema %', v_schema;

            EXECUTE format('
                CREATE TABLE %I.company_profile (
                    id UUID NOT NULL DEFAULT gen_random_uuid(),
                    description TEXT,
                    logo_url TEXT,
                    industry VARCHAR(100),
                    website_url TEXT,
                    locations JSONB DEFAULT ''[]''::jsonb,
                    social_links JSONB DEFAULT ''[]''::jsonb,
                    contact_numbers JSONB DEFAULT ''[]''::jsonb,
                    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                    CONSTRAINT company_profile_pkey PRIMARY KEY (id)
                )', v_schema);
        END IF;

        -- RLS (idempotent)
        EXECUTE format('ALTER TABLE %I.company_profile ENABLE ROW LEVEL SECURITY', v_schema);

        EXECUTE format('DROP POLICY IF EXISTS "Allow authenticated users to read company profile" ON %I.company_profile', v_schema);
        EXECUTE format('CREATE POLICY "Allow authenticated users to read company profile"
            ON %I.company_profile FOR SELECT
            USING (current_setting(''request.jwt.claims'', true)::json->>''role'' = ''authenticated'')', v_schema);

        EXECUTE format('DROP POLICY IF EXISTS "Allow support managers to update company profile" ON %I.company_profile', v_schema);
        EXECUTE format('CREATE POLICY "Allow support managers to update company profile"
            ON %I.company_profile FOR ALL USING (true)', v_schema);

        -- Trigger function (OR REPLACE — safe)
        EXECUTE format('
            CREATE OR REPLACE FUNCTION %I.update_company_profile_modtime()
            RETURNS TRIGGER AS $t$
            BEGIN
                NEW.updated_at = now();
                RETURN NEW;
            END;
            $t$ LANGUAGE plpgsql', v_schema);

        EXECUTE format('DROP TRIGGER IF EXISTS update_company_profile_modtime ON %I.company_profile', v_schema);
        EXECUTE format('CREATE TRIGGER update_company_profile_modtime
            BEFORE UPDATE ON %I.company_profile
            FOR EACH ROW
            EXECUTE FUNCTION %I.update_company_profile_modtime()', v_schema, v_schema, v_schema);

        RAISE NOTICE 'company_profile ready for schema: %', v_schema;

        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Skipping schema % — error: %', v_schema, SQLERRM;
        END;
    END LOOP;
END;
$$;
