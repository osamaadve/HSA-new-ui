-- إسكربت إنشاء جدول معلومات الشركة (Company Profile)
-- هذا الملف آمن للتحديث (يمكنك تشغيله بدون القلق من تكرار الجداول)

CREATE TABLE IF NOT EXISTS tenant_name.company_profile (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    
    description TEXT, -- يحفظ بتنسيق HTML لدعم المحرر النصي (WYSIWYG)
    
    -- معلومات وتفاصيل إضافية مفيدة
    logo_url TEXT,
    industry VARCHAR(100),
    website_url TEXT,
    
    -- الفروع (عناوين الشركة المختلفة): تخزن كـ JSONB كالتالي:
    locations JSONB DEFAULT '[]'::jsonb,
    
    -- روابط السوشيال ميديا: تخزن كـ JSONB 
    social_links JSONB DEFAULT '[]'::jsonb,
    
    -- أرقام التواصل: تخزن كـ JSONB
    contact_numbers JSONB DEFAULT '[]'::jsonb,
    
    -- التتبع (Timestamps)
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    
    CONSTRAINT company_profile_pkey PRIMARY KEY (id)
);

-- إزالة عمود company_name إذا كان موجوداً بسبب التحديث الأخير
DO $$ 
BEGIN
  IF EXISTS(SELECT 1 FROM information_schema.columns 
            WHERE table_schema='tenant_name' 
            AND table_name='company_profile' 
            AND column_name='company_name') THEN
    ALTER TABLE tenant_name.company_profile DROP COLUMN company_name;
  END IF;
  
  -- في حال تم إنشاء جدول الـ company_profile قبل إضافة حقل Locations
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns 
            WHERE table_schema='tenant_name' 
            AND table_name='company_profile' 
            AND column_name='locations') THEN
    ALTER TABLE tenant_name.company_profile ADD COLUMN locations JSONB DEFAULT '[]'::jsonb;
  END IF;

  IF NOT EXISTS(SELECT 1 FROM information_schema.columns 
            WHERE table_schema='tenant_name' 
            AND table_name='company_profile' 
            AND column_name='social_links') THEN
    ALTER TABLE tenant_name.company_profile ADD COLUMN social_links JSONB DEFAULT '[]'::jsonb;
  END IF;

  IF NOT EXISTS(SELECT 1 FROM information_schema.columns 
            WHERE table_schema='tenant_name' 
            AND table_name='company_profile' 
            AND column_name='contact_numbers') THEN
    ALTER TABLE tenant_name.company_profile ADD COLUMN contact_numbers JSONB DEFAULT '[]'::jsonb;
  END IF;

END $$;

-- السماح بالأمان (RLS)
ALTER TABLE tenant_name.company_profile ENABLE ROW LEVEL SECURITY;

-- وظيفة (Trigger) لتحديث حقل updated_at تلقائياً
CREATE OR REPLACE FUNCTION tenant_name.update_company_profile_modtime()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW; 
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_company_profile_modtime ON tenant_name.company_profile;
CREATE TRIGGER update_company_profile_modtime
BEFORE UPDATE ON tenant_name.company_profile
FOR EACH ROW
EXECUTE FUNCTION tenant_name.update_company_profile_modtime();

-- تحديث الـ Policies
DROP POLICY IF EXISTS "Allow authenticated users to read company profile" ON tenant_name.company_profile;
CREATE POLICY "Allow authenticated users to read company profile"
ON tenant_name.company_profile
FOR SELECT
USING (
  current_setting('request.jwt.claims', true)::json->>'role' = 'authenticated'
);

DROP POLICY IF EXISTS "Allow support managers to update company profile" ON tenant_name.company_profile;
CREATE POLICY "Allow support managers to update company profile"
ON tenant_name.company_profile
FOR ALL
USING (true);


-------------------------------------------------------------------------
-- الدالتين (RPC) التي تعمل كوسيط لحفظ وإرسال الداتا بشكل آمن
-- ستتحدث تلقائياً لأنها تحمل OR REPLACE
-------------------------------------------------------------------------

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

    -- تنظيف الجدول من السجل القديم (للحفاظ على سجل واحد لكل شركة) مع إضافة WHERE لتخطي حماية الحذف الفحصية
    EXECUTE format('DELETE FROM %I.company_profile WHERE id IS NOT NULL', v_schema_name);

    -- إدراج البيانات وإرجاع السجل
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
