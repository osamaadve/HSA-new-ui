-- Add unique constraints for platform contact IDs in contact_list_members
-- Required for ON CONFLICT upsert operations when recognizing contacts

-- Function to add constraints to a specific schema
CREATE OR REPLACE FUNCTION public.add_contact_list_member_platform_constraints(p_schema_name text)
RETURNS void AS $$
DECLARE
    v_constraint_exists boolean;
BEGIN
    -- WhatsApp contact unique per list
    SELECT EXISTS(SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = p_schema_name AND constraint_name = 'list_members_whatsapp_unique') INTO v_constraint_exists;
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.contact_list_members ADD CONSTRAINT list_members_whatsapp_unique UNIQUE (list_id, whatsapp_contact_id)', p_schema_name);
    END IF;
    
    -- Messenger contact unique per list
    SELECT EXISTS(SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = p_schema_name AND constraint_name = 'list_members_messenger_unique') INTO v_constraint_exists;
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.contact_list_members ADD CONSTRAINT list_members_messenger_unique UNIQUE (list_id, messenger_contact_id)', p_schema_name);
    END IF;
    
    -- Instagram contact unique per list
    SELECT EXISTS(SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = p_schema_name AND constraint_name = 'list_members_instagram_unique') INTO v_constraint_exists;
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.contact_list_members ADD CONSTRAINT list_members_instagram_unique UNIQUE (list_id, instagram_contact_id)', p_schema_name);
    END IF;
    
    -- Telegram contact unique per list
    SELECT EXISTS(SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = p_schema_name AND constraint_name = 'list_members_telegram_unique') INTO v_constraint_exists;
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.contact_list_members ADD CONSTRAINT list_members_telegram_unique UNIQUE (list_id, telegram_contact_id)', p_schema_name);
    END IF;
    
    -- TikTok contact unique per list
    SELECT EXISTS(SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = p_schema_name AND constraint_name = 'list_members_tiktok_unique') INTO v_constraint_exists;
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.contact_list_members ADD CONSTRAINT list_members_tiktok_unique UNIQUE (list_id, tiktok_contact_id)', p_schema_name);
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Apply to template schema
SELECT public.add_contact_list_member_platform_constraints('template');

-- Apply to all tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name FROM public.tenants WHERE schema_name IS NOT NULL
    LOOP
        PERFORM public.add_contact_list_member_platform_constraints(tenant_record.schema_name);
        RAISE NOTICE 'Added platform constraints to %', tenant_record.schema_name;
    END LOOP;
END $$;

-- Clean up helper function
DROP FUNCTION public.add_contact_list_member_platform_constraints(text);
