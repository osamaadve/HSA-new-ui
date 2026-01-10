-- Migration: Add team_settings column and update status control functions
-- Date: 2026-01-10

-- ============================================================================
-- 1. Function to add team_settings column if not exists
-- ============================================================================

CREATE OR REPLACE FUNCTION add_team_settings_column(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format('
        DO $inner$
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_schema = %L 
                AND table_name = ''teams'' 
                AND column_name = ''status_permissions''
            ) THEN
                ALTER TABLE %I.teams 
                ADD COLUMN status_permissions JSONB DEFAULT ''{"allow_agent_pending": true, "allow_agent_close": false}''::jsonb;
            END IF;
        END $inner$;
    ', schema_name, schema_name);
END;
$$ LANGUAGE plpgsql;

-- Apply to all tenants
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name FROM public.tenants WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF tenant_record.schema_name != 'tenant_nojomarwa' THEN
            PERFORM add_team_settings_column(tenant_record.schema_name);
        END IF;
    END LOOP;
END $$;

-- ============================================================================
-- 2. Function to get team status permissions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_team_status_permissions(
    p_tenant_id TEXT,
    p_team_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_permissions JSONB;
BEGIN
    EXECUTE format('
        SELECT COALESCE(status_permissions, ''{"allow_agent_pending": true, "allow_agent_close": false}''::jsonb)
        FROM %I.teams
        WHERE id = $1
    ', p_tenant_id)
    INTO v_permissions
    USING p_team_id;
    
    RETURN COALESCE(v_permissions, '{"allow_agent_pending": true, "allow_agent_close": false}'::jsonb);
END;
$$;

-- ============================================================================
-- 3. Function to update team status permissions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_team_status_permissions(
    p_tenant_id TEXT,
    p_team_id UUID,
    p_permissions JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_result JSONB;
BEGIN
    EXECUTE format('
        UPDATE %I.teams
        SET status_permissions = $1,
            updated_at = NOW()
        WHERE id = $2
        RETURNING status_permissions
    ', p_tenant_id)
    INTO v_result
    USING p_permissions, p_team_id;
    
    RETURN jsonb_build_object(
        'success', true,
        'permissions', v_result
    );
END;
$$;

-- ============================================================================
-- 4. Update transition_ticket_status to check team permissions
-- ============================================================================

CREATE OR REPLACE FUNCTION update_transition_with_team_permissions(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format('
        CREATE OR REPLACE FUNCTION %I.transition_ticket_status(
            p_ticket_id UUID,
            p_new_status TEXT,
            p_actor_role TEXT DEFAULT ''agent'',
            p_reason TEXT DEFAULT NULL,
            p_user_id UUID DEFAULT NULL
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_current_status TEXT;
            v_ticket_record RECORD;
            v_old_status TEXT;
            v_allowed BOOLEAN := false;
            v_message TEXT;
            v_assignee_id UUID;
            v_team_id UUID;
            v_team_permissions JSONB;
            v_allow_agent_pending BOOLEAN;
            v_allow_agent_close BOOLEAN;
        BEGIN
            -- Get current ticket info with team
            SELECT t.id, t.status, t.assignee_id, t.team_id
            INTO v_ticket_record
            FROM %I.tickets t
            WHERE t.id = p_ticket_id;
            
            IF v_ticket_record.id IS NULL THEN
                RETURN jsonb_build_object(
                    ''success'', false,
                    ''error'', ''التذكرة غير موجودة''
                );
            END IF;
            
            v_current_status := v_ticket_record.status;
            v_old_status := v_current_status;
            v_assignee_id := v_ticket_record.assignee_id;
            v_team_id := v_ticket_record.team_id;
            
            -- Get team permissions
            IF v_team_id IS NOT NULL THEN
                SELECT COALESCE(status_permissions, ''{"allow_agent_pending": true, "allow_agent_close": false}''::jsonb)
                INTO v_team_permissions
                FROM %I.teams WHERE id = v_team_id;
            ELSE
                v_team_permissions := ''{"allow_agent_pending": true, "allow_agent_close": false}''::jsonb;
            END IF;
            
            v_allow_agent_pending := COALESCE((v_team_permissions->>''allow_agent_pending'')::boolean, true);
            v_allow_agent_close := COALESCE((v_team_permissions->>''allow_agent_close'')::boolean, false);
            
            -- Same status = no change needed
            IF v_current_status = p_new_status THEN
                RETURN jsonb_build_object(
                    ''success'', true,
                    ''message'', ''الحالة لم تتغير''
                );
            END IF;
            
            -- ========== AGENT RESTRICTIONS ==========
            IF p_actor_role = ''agent'' THEN
                -- 1. CLOSED tickets are READ-ONLY for agents
                IF v_current_status = ''closed'' THEN
                    RETURN jsonb_build_object(
                        ''success'', false,
                        ''error'', ''التذاكر المغلقة للقراءة فقط. لا يمكن تغيير حالتها.''
                    );
                END IF;
                
                -- 2. SOLVED tickets cannot be changed by agent
                IF v_current_status = ''solved'' THEN
                    RETURN jsonb_build_object(
                        ''success'', false,
                        ''error'', ''لا يمكن للموظف تغيير حالة التذكرة المحلولة. يجب انتظار تقييم العميل.''
                    );
                END IF;
                
                -- 3. Cannot revert to OPEN
                IF p_new_status = ''open'' AND v_current_status != ''open'' THEN
                    RETURN jsonb_build_object(
                        ''success'', false,
                        ''error'', ''لا يمكن للموظف إعادة التذكرة إلى حالة مفتوحة''
                    );
                END IF;
                
                -- 4. Cannot reopen CLOSED
                IF v_current_status = ''closed'' AND p_new_status != ''closed'' THEN
                    RETURN jsonb_build_object(
                        ''success'', false,
                        ''error'', ''لا يمكن للموظف إعادة فتح التذاكر المغلقة''
                    );
                END IF;
                
                -- 5. Check PENDING permission from team settings
                IF p_new_status = ''pending'' AND NOT v_allow_agent_pending THEN
                    RETURN jsonb_build_object(
                        ''success'', false,
                        ''error'', ''لا يُسمح للموظفين في هذا الفريق بتعليق التذاكر. تواصل مع المدير.''
                    );
                END IF;
                
                -- 6. Check CLOSE permission from team settings
                IF p_new_status = ''closed'' AND NOT v_allow_agent_close THEN
                    RETURN jsonb_build_object(
                        ''success'', false,
                        ''error'', ''لا يُسمح للموظفين في هذا الفريق بإغلاق التذاكر. تواصل مع المدير.''
                    );
                END IF;
                
                -- 7. PENDING requires reason
                IF p_new_status = ''pending'' THEN
                    IF p_reason IS NULL OR LENGTH(TRIM(p_reason)) < 10 THEN
                        RETURN jsonb_build_object(
                            ''success'', false,
                            ''error'', ''يجب تقديم سبب التعليق (10 أحرف على الأقل)''
                        );
                    END IF;
                END IF;
                
                -- 8. SOLVED requires summary
                IF p_new_status = ''solved'' THEN
                    IF p_reason IS NULL OR LENGTH(TRIM(p_reason)) < 30 THEN
                        RETURN jsonb_build_object(
                            ''success'', false,
                            ''error'', ''يجب تقديم ملخص الحل (30 حرف على الأقل)''
                        );
                    END IF;
                END IF;
            END IF;
            
            -- ========== CLIENT RESTRICTIONS ==========
            IF p_actor_role = ''client'' THEN
                -- Client can only transition from solved
                IF v_current_status != ''solved'' THEN
                    RETURN jsonb_build_object(
                        ''success'', false,
                        ''error'', ''لا يمكن للعميل تغيير حالة التذكرة إلا بعد الحل''
                    );
                END IF;
                
                -- Client can accept (close) or reject (reopen)
                IF p_new_status = ''closed'' THEN
                    v_allowed := true;
                ELSIF p_new_status = ''in_progress'' THEN
                    IF p_reason IS NULL OR LENGTH(TRIM(p_reason)) < 20 THEN
                        RETURN jsonb_build_object(
                            ''success'', false,
                            ''error'', ''يجب تقديم سبب رفض الحل (20 حرف على الأقل)''
                        );
                    END IF;
                    v_allowed := true;
                ELSE
                    RETURN jsonb_build_object(
                        ''success'', false,
                        ''error'', ''يمكن للعميل فقط قبول الحل أو رفضه''
                    );
                END IF;
            END IF;
            
            -- ========== MANAGER has all permissions ==========
            IF p_actor_role = ''manager'' THEN
                v_allowed := true;
                
                -- But still needs reason for reopening closed
                IF v_current_status = ''closed'' AND p_new_status != ''closed'' THEN
                    IF p_reason IS NULL OR LENGTH(TRIM(p_reason)) < 10 THEN
                        RETURN jsonb_build_object(
                            ''success'', false,
                            ''error'', ''يجب تقديم سبب إعادة فتح التذكرة المغلقة''
                        );
                    END IF;
                END IF;
            END IF;
            
            -- For agent, check allowed transitions
            IF p_actor_role = ''agent'' THEN
                v_allowed := CASE
                    WHEN v_current_status = ''open'' AND p_new_status = ''in_progress'' THEN true
                    WHEN v_current_status = ''in_progress'' AND p_new_status IN (''pending'', ''solved'') THEN true
                    WHEN v_current_status = ''pending'' AND p_new_status IN (''in_progress'', ''solved'') THEN true
                    ELSE false
                END;
            END IF;
            
            IF NOT v_allowed THEN
                RETURN jsonb_build_object(
                    ''success'', false,
                    ''error'', format(''انتقال الحالة من %%s إلى %%s غير مسموح'', v_current_status, p_new_status)
                );
            END IF;
            
            -- Update the ticket
            UPDATE %I.tickets
            SET status = p_new_status,
                updated_at = NOW(),
                solved_at = CASE WHEN p_new_status = ''solved'' THEN NOW() ELSE solved_at END,
                closed_at = CASE WHEN p_new_status = ''closed'' THEN NOW() ELSE closed_at END,
                resolution_summary = CASE WHEN p_new_status = ''solved'' THEN COALESCE(p_reason, resolution_summary) ELSE resolution_summary END
            WHERE id = p_ticket_id;
            
            -- Log to pending notifications if agent sets to pending
            IF p_actor_role = ''agent'' AND p_new_status = ''pending'' AND v_allow_agent_pending THEN
                INSERT INTO %I.pending_status_notifications (
                    id, ticket_id, agent_id, reason, team_id, created_at
                ) VALUES (
                    gen_random_uuid(), p_ticket_id, p_user_id, p_reason, v_team_id, NOW()
                );
            END IF;
            
            RETURN jsonb_build_object(
                ''success'', true,
                ''old_status'', v_old_status,
                ''new_status'', p_new_status,
                ''message'', ''تم تغيير الحالة بنجاح''
            );
        END;
        $func$;
    ', schema_name, schema_name, schema_name, schema_name, schema_name);
END;
$$ LANGUAGE plpgsql;

-- Apply to all tenants
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name FROM public.tenants WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF tenant_record.schema_name != 'tenant_nojomarwa' THEN
            PERFORM update_transition_with_team_permissions(tenant_record.schema_name);
        END IF;
    END LOOP;
END $$;

-- Cleanup helper functions
DROP FUNCTION IF EXISTS add_team_settings_column(TEXT);
DROP FUNCTION IF EXISTS update_transition_with_team_permissions(TEXT);
