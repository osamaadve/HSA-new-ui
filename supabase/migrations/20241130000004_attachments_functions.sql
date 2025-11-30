-- =====================================================
-- Attachments Management Functions
-- =====================================================
-- Migration: 20241130000004_attachments_functions.sql
-- Purpose: Create database functions for file attachments metadata
-- Dependencies: template schema (attachments table)
-- Note: Actual file storage is handled by Supabase Storage
-- =====================================================

-- =====================================================
-- 1. LIST ATTACHMENTS
-- =====================================================
-- List attachments with filtering
CREATE OR REPLACE FUNCTION list_attachments(
    p_tenant_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
) RETURNS TABLE (
    id UUID,
    filename VARCHAR,
    original_filename VARCHAR,
    file_size BIGINT,
    mime_type VARCHAR,
    storage_path TEXT,
    ticket_id UUID,
    message_id UUID,
    uploaded_by UUID,
    is_public BOOLEAN,
    created_at TIMESTAMPTZ,
    uploader_name VARCHAR,
    uploader_email VARCHAR,
    ticket_number VARCHAR,
    total_count BIGINT
) AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
    v_ticket_id UUID;
    v_message_id UUID;
    v_sort_by TEXT;
    v_sort_order TEXT;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Parse pagination
    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
    v_offset := (v_page - 1) * v_limit;

    -- Parse filters
    v_ticket_id := (p_filters->>'ticket_id')::UUID;
    v_message_id := (p_filters->>'message_id')::UUID;
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    -- Return results with role-based filtering
    RETURN QUERY EXECUTE format('
        SELECT 
            a.id,
            a.filename,
            a.original_filename,
            a.file_size,
            a.mime_type,
            a.storage_path,
            a.ticket_id,
            a.message_id,
            a.uploaded_by,
            a.is_public,
            a.created_at,
            u.name as uploader_name,
            u.email as uploader_email,
            t.ticket_number,
            COUNT(*) OVER() as total_count
        FROM %I.attachments a
        INNER JOIN %I.users u ON a.uploaded_by = u.id
        LEFT JOIN %I.tickets t ON a.ticket_id = t.id
        WHERE ($1 IS NULL OR a.ticket_id = $1)
          AND ($2 IS NULL OR a.message_id = $2)
          AND (
            -- Role-based filtering
            $3 = ''system_admin'' OR
            $3 = ''support_manager'' OR
            ($3 = ''support_agent'' AND (a.uploaded_by = $4 OR t.assignee_id = $4 OR t.team_id IN (SELECT team_id FROM %I.users WHERE id = $4))) OR
            ($3 = ''customer'' AND (a.uploaded_by = $4 OR t.customer_id = $4))
          )
        ORDER BY %I %s
        LIMIT $5 OFFSET $6
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_sort_by, v_sort_order)
    USING 
        v_ticket_id,
        v_message_id,
        p_user_role,
        p_user_id,
        v_limit,
        v_offset;

    -- Clear context
    PERFORM clear_tenant_context();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 2. CREATE ATTACHMENT
-- =====================================================
-- Store attachment metadata after file upload
CREATE OR REPLACE FUNCTION create_attachment(
    p_tenant_id UUID,
    p_attachment_data JSONB,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_attachment_id UUID;
    v_filename VARCHAR;
    v_original_filename VARCHAR;
    v_file_size BIGINT;
    v_mime_type VARCHAR;
    v_storage_path TEXT;
    v_ticket_id UUID;
    v_message_id UUID;
    v_is_public BOOLEAN;
    v_result JSONB;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Extract data
    v_filename := p_attachment_data->>'filename';
    v_original_filename := p_attachment_data->>'original_filename';
    v_file_size := (p_attachment_data->>'file_size')::BIGINT;
    v_mime_type := p_attachment_data->>'mime_type';
    v_storage_path := p_attachment_data->>'storage_path';
    v_ticket_id := (p_attachment_data->>'ticket_id')::UUID;
    v_message_id := (p_attachment_data->>'message_id')::UUID;
    v_is_public := COALESCE((p_attachment_data->>'is_public')::BOOLEAN, false);

    -- Validate required fields
    IF v_filename IS NULL OR v_storage_path IS NULL THEN
        RAISE EXCEPTION 'Filename and storage_path are required';
    END IF;

    -- Validate file size (max 50MB)
    IF v_file_size > 52428800 THEN
        RAISE EXCEPTION 'File size exceeds maximum allowed (50MB)';
    END IF;

    -- Validate ticket access if specified
    IF v_ticket_id IS NOT NULL THEN
        PERFORM set_config('search_path', '', true); -- optional: ensure no schema collision
        EXECUTE format('PERFORM 1 FROM %I.tickets WHERE id = $1', v_schema_name) USING v_ticket_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Ticket not found: %', v_ticket_id;
        END IF;
    END IF;

    v_attachment_id := gen_random_uuid();

    -- Insert attachment metadata
    EXECUTE format('
        INSERT INTO %I.attachments (
            id, filename, original_filename, file_size, mime_type,
            storage_path, ticket_id, message_id, uploaded_by, 
            is_public, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
        RETURNING jsonb_build_object(
            ''id'', id,
            ''filename'', filename,
            ''original_filename'', original_filename,
            ''file_size'', file_size,
            ''mime_type'', mime_type,
            ''storage_path'', storage_path,
            ''ticket_id'', ticket_id,
            ''message_id'', message_id,
            ''uploaded_by'', uploaded_by,
            ''is_public'', is_public,
            ''created_at'', created_at
        )
    ', v_schema_name)
    INTO v_result
    USING 
        v_attachment_id,
        v_filename,
        v_original_filename,
        v_file_size,
        v_mime_type,
        v_storage_path,
        v_ticket_id,
        v_message_id,
        p_user_id,
        v_is_public;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'CREATE_ATTACHMENT',
        'attachments',
        v_attachment_id,
        jsonb_build_object(
            'filename', v_filename,
            'file_size', v_file_size,
            'ticket_id', v_ticket_id
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 3. GET ATTACHMENT
-- =====================================================
-- Get single attachment metadata
CREATE OR REPLACE FUNCTION get_attachment(
    p_tenant_id UUID,
    p_attachment_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
    v_uploaded_by UUID;
    v_ticket_customer UUID;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get attachment with details
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', a.id,
            ''filename'', a.filename,
            ''original_filename'', a.original_filename,
            ''file_size'', a.file_size,
            ''mime_type'', a.mime_type,
            ''storage_path'', a.storage_path,
            ''ticket_id'', a.ticket_id,
            ''message_id'', a.message_id,
            ''uploaded_by'', a.uploaded_by,
            ''is_public'', a.is_public,
            ''created_at'', a.created_at,
            ''uploader'', jsonb_build_object(
                ''id'', u.id,
                ''name'', u.name,
                ''email'', u.email
            ),
            ''ticket'', CASE WHEN t.id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', t.id,
                    ''ticket_number'', t.ticket_number,
                    ''title'', t.title,
                    ''customer_id'', t.customer_id
                )
                ELSE NULL
            END
        )
        FROM %I.attachments a
        INNER JOIN %I.users u ON a.uploaded_by = u.id
        LEFT JOIN %I.tickets t ON a.ticket_id = t.id
        WHERE a.id = $1
    ', v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_attachment_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'Attachment not found: %', p_attachment_id;
    END IF;

    -- Check permissions
    v_uploaded_by := (v_result->>'uploaded_by')::UUID;
    v_ticket_customer := (v_result->'ticket'->>'customer_id')::UUID;

    IF p_user_role = 'customer' AND v_uploaded_by != p_user_id AND v_ticket_customer != p_user_id THEN
        RAISE EXCEPTION 'Access denied: Not your attachment';
    END IF;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. DELETE ATTACHMENT
-- =====================================================
-- Delete attachment metadata (file deletion handled separately)
CREATE OR REPLACE FUNCTION delete_attachment(
    p_tenant_id UUID,
    p_attachment_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_filename VARCHAR;
    v_storage_path TEXT;
    v_uploaded_by UUID;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get attachment info and check permissions
    EXECUTE format('
        SELECT filename, storage_path, uploaded_by 
        FROM %I.attachments 
        WHERE id = $1
    ', v_schema_name) 
    INTO v_filename, v_storage_path, v_uploaded_by 
    USING p_attachment_id;

    IF v_filename IS NULL THEN
        RAISE EXCEPTION 'Attachment not found: %', p_attachment_id;
    END IF;

    -- Check permissions: only uploader or admin can delete
    IF p_user_role NOT IN ('system_admin', 'support_manager') AND v_uploaded_by != p_user_id THEN
        RAISE EXCEPTION 'Access denied: You can only delete your own attachments';
    END IF;

    -- Delete attachment record
    EXECUTE format('
        DELETE FROM %I.attachments WHERE id = $1
    ', v_schema_name) 
    USING p_attachment_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'DELETE_ATTACHMENT',
        'attachments',
        p_attachment_id,
        jsonb_build_object(
            'filename', v_filename,
            'storage_path', v_storage_path
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Attachment deleted successfully',
        'attachment_id', p_attachment_id,
        'storage_path', v_storage_path
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- Grant execute permissions
-- =====================================================
GRANT EXECUTE ON FUNCTION list_attachments(UUID, UUID, VARCHAR, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION create_attachment(UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_attachment(UUID, UUID, UUID, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_attachment(UUID, UUID, UUID, VARCHAR) TO authenticated;

-- =====================================================
-- Comments for documentation
-- =====================================================
COMMENT ON FUNCTION list_attachments IS 'List attachments with role-based filtering';
COMMENT ON FUNCTION create_attachment IS 'Create attachment metadata after file upload';
COMMENT ON FUNCTION get_attachment IS 'Get single attachment with permission check';
COMMENT ON FUNCTION delete_attachment IS 'Delete attachment metadata with permission check';
