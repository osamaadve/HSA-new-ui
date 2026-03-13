-- =====================================================
-- Migration: Session Reopen After Template Send
-- =====================================================
-- Problem: When an agent sends a WhatsApp Business template to a customer
-- whose session has expired (>30min timeout), and the customer replies,
-- a NEW session is created — losing the context of the template conversation.
--
-- Fix: Add `last_template_sent_at` to chat_sessions. When a customer replies
-- and the session is expired BUT a template was sent recently (within 48h),
-- REOPEN the same session instead of creating a new one.
-- =====================================================

-- Step 1: Add last_template_sent_at column to chat_sessions in template schema
ALTER TABLE IF EXISTS template.chat_sessions
    ADD COLUMN IF NOT EXISTS last_template_sent_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

COMMENT ON COLUMN template.chat_sessions.last_template_sent_at IS
    'Timestamp of last WhatsApp Business template sent in this session. Used to reopen sessions when customer replies after template door-opener.';

-- Step 2: Add the column to all existing tenant schemas
DO $$
DECLARE
    tenant RECORD;
BEGIN
    FOR tenant IN SELECT schema_name FROM public.tenants WHERE schema_name IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr')
    LOOP
        EXECUTE format(
            'ALTER TABLE IF EXISTS %I.chat_sessions ADD COLUMN IF NOT EXISTS last_template_sent_at TIMESTAMP WITH TIME ZONE DEFAULT NULL',
            tenant.schema_name
        );
    END LOOP;
END;
$$;

-- Step 3: Update the template schema create_whatsapp_session function
CREATE OR REPLACE FUNCTION template.create_whatsapp_session(
    p_contact_id uuid,
    p_session_timeout_minutes integer DEFAULT 30
)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_session_id UUID;
    v_is_new BOOLEAN := FALSE;
    v_user_id UUID;
    v_current_session UUID;
    v_last_activity TIMESTAMP WITH TIME ZONE;
    v_last_template_sent TIMESTAMP WITH TIME ZONE;
    v_ended_at TIMESTAMP WITH TIME ZONE;
    v_template_session UUID;
BEGIN
    -- Get contact info
    SELECT wc.current_session_id, wc.user_id
    INTO v_current_session, v_user_id
    FROM template.whatsapp_contacts wc
    WHERE wc.id = p_contact_id;

    -- Check if current session is still valid
    IF v_current_session IS NOT NULL THEN
        SELECT cs.last_message_at, cs.last_template_sent_at, cs.ended_at
        INTO v_last_activity, v_last_template_sent, v_ended_at
        FROM template.chat_sessions cs
        WHERE cs.id = v_current_session;

        -- Case 1: Session still within timeout — reuse directly
        IF v_last_activity IS NOT NULL AND v_ended_at IS NULL AND
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            UPDATE template.chat_sessions
            SET last_message_at = now()
            WHERE id = v_current_session;

            v_session_id := v_current_session;

        -- Case 2: Current session has a recent template — reopen it
        ELSIF v_last_template_sent IS NOT NULL AND
              v_last_template_sent > (now() - interval '48 hours') THEN
            UPDATE template.chat_sessions
            SET ended_at = NULL,
                last_message_at = now(),
                metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
                    'reopened_after_template', true,
                    'reopened_at', now()::text,
                    'template_sent_at', v_last_template_sent::text
                )
            WHERE id = v_current_session;

            v_session_id := v_current_session;
            v_is_new := FALSE;

        ELSE
            -- Session truly expired — end it if not already ended
            IF v_ended_at IS NULL THEN
                UPDATE template.chat_sessions
                SET ended_at = now()
                WHERE id = v_current_session;
            END IF;

            -- Case 3 FALLBACK: current_session_id might not match the session where
            -- the template was sent (agent sends template from UI into an old session,
            -- but current_session_id was already changed to a different session).
            -- Search for ANY session for this contact with a recent template send.
            SELECT cs.id INTO v_template_session
            FROM template.chat_sessions cs
            WHERE cs.whatsapp_contact_id = p_contact_id
              AND cs.last_template_sent_at IS NOT NULL
              AND cs.last_template_sent_at > (now() - interval '48 hours')
              AND cs.id != v_current_session
            ORDER BY cs.last_template_sent_at DESC
            LIMIT 1;

            IF v_template_session IS NOT NULL THEN
                -- Reopen this template session
                UPDATE template.chat_sessions
                SET ended_at = NULL,
                    last_message_at = now(),
                    metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
                        'reopened_after_template', true,
                        'reopened_at', now()::text
                    )
                WHERE id = v_template_session;

                -- Point current_session_id to the reopened session
                UPDATE template.whatsapp_contacts
                SET current_session_id = v_template_session, updated_at = now()
                WHERE id = p_contact_id;

                v_session_id := v_template_session;
                v_is_new := FALSE;
            ELSE
                v_current_session := NULL;
            END IF;
        END IF;
    END IF;

    -- Create new session if needed
    IF v_current_session IS NULL AND v_session_id IS NULL THEN
        INSERT INTO template.chat_sessions (
            user_id,
            channel,
            whatsapp_contact_id,
            started_at,
            last_message_at,
            metadata
        ) VALUES (
            v_user_id,
            'whatsapp',
            p_contact_id,
            now(),
            now(),
            jsonb_build_object('source', 'whatsapp', 'contact_id', p_contact_id::text)
        )
        RETURNING id INTO v_session_id;

        -- Update contact with new session
        UPDATE template.whatsapp_contacts
        SET
            current_session_id = v_session_id,
            total_sessions = total_sessions + 1,
            updated_at = now()
        WHERE id = p_contact_id;

        v_is_new := TRUE;
    END IF;

    RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;
END;
$function$;

-- Step 4: Update all active tenant schemas with the new function
-- Using individual CREATE OR REPLACE statements to avoid dollar-quoting issues
-- in dynamic SQL. Each tenant gets the exact same logic as the template function.
DO $$
DECLARE
    tenant RECORD;
BEGIN
    FOR tenant IN SELECT schema_name FROM public.tenants WHERE schema_name IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr')
    LOOP
        EXECUTE format($fmt$
            CREATE OR REPLACE FUNCTION %I.create_whatsapp_session(
                p_contact_id uuid,
                p_session_timeout_minutes integer DEFAULT 30
            )
            RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $fn$
            DECLARE
                v_session_id UUID;
                v_is_new BOOLEAN := FALSE;
                v_user_id UUID;
                v_current_session UUID;
                v_last_activity TIMESTAMP WITH TIME ZONE;
                v_last_template_sent TIMESTAMP WITH TIME ZONE;
                v_ended_at TIMESTAMP WITH TIME ZONE;
                v_template_session UUID;
            BEGIN
                -- Get contact info
                SELECT wc.current_session_id, wc.user_id
                INTO v_current_session, v_user_id
                FROM %I.whatsapp_contacts wc
                WHERE wc.id = p_contact_id;

                -- Check if current session is still valid
                IF v_current_session IS NOT NULL THEN
                    SELECT cs.last_message_at, cs.last_template_sent_at, cs.ended_at
                    INTO v_last_activity, v_last_template_sent, v_ended_at
                    FROM %I.chat_sessions cs
                    WHERE cs.id = v_current_session;

                    -- Case 1: Session still within timeout — reuse directly
                    IF v_last_activity IS NOT NULL AND v_ended_at IS NULL AND
                       v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
                        UPDATE %I.chat_sessions
                        SET last_message_at = now()
                        WHERE id = v_current_session;

                        v_session_id := v_current_session;

                    -- Case 2: Current session has a recent template — reopen it
                    ELSIF v_last_template_sent IS NOT NULL AND
                          v_last_template_sent > (now() - interval '48 hours') THEN
                        UPDATE %I.chat_sessions
                        SET ended_at = NULL,
                            last_message_at = now(),
                            metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
                                'reopened_after_template', true,
                                'reopened_at', now()::text,
                                'template_sent_at', v_last_template_sent::text
                            )
                        WHERE id = v_current_session;

                        v_session_id := v_current_session;
                        v_is_new := FALSE;

                    ELSE
                        -- Session truly expired — end it if not already ended
                        IF v_ended_at IS NULL THEN
                            UPDATE %I.chat_sessions
                            SET ended_at = now()
                            WHERE id = v_current_session;
                        END IF;

                        -- Case 3 FALLBACK: Search for ANY session for this contact
                        -- with a recent template send (handles case where current_session_id
                        -- doesn't match the session where the template was actually sent)
                        SELECT cs.id INTO v_template_session
                        FROM %I.chat_sessions cs
                        WHERE cs.whatsapp_contact_id = p_contact_id
                          AND cs.last_template_sent_at IS NOT NULL
                          AND cs.last_template_sent_at > (now() - interval '48 hours')
                          AND cs.id != v_current_session
                        ORDER BY cs.last_template_sent_at DESC
                        LIMIT 1;

                        IF v_template_session IS NOT NULL THEN
                            -- Reopen this template session
                            UPDATE %I.chat_sessions
                            SET ended_at = NULL,
                                last_message_at = now(),
                                metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
                                    'reopened_after_template', true,
                                    'reopened_at', now()::text
                                )
                            WHERE id = v_template_session;

                            -- Point current_session_id to the reopened session
                            UPDATE %I.whatsapp_contacts
                            SET current_session_id = v_template_session, updated_at = now()
                            WHERE id = p_contact_id;

                            v_session_id := v_template_session;
                            v_is_new := FALSE;
                        ELSE
                            v_current_session := NULL;
                        END IF;
                    END IF;
                END IF;

                -- Create new session if needed
                IF v_current_session IS NULL AND v_session_id IS NULL THEN
                    INSERT INTO %I.chat_sessions (
                        user_id,
                        channel,
                        whatsapp_contact_id,
                        started_at,
                        last_message_at,
                        metadata
                    ) VALUES (
                        v_user_id,
                        'whatsapp',
                        p_contact_id,
                        now(),
                        now(),
                        jsonb_build_object('source', 'whatsapp', 'contact_id', p_contact_id::text)
                    )
                    RETURNING id INTO v_session_id;

                    UPDATE %I.whatsapp_contacts
                    SET
                        current_session_id = v_session_id,
                        total_sessions = total_sessions + 1,
                        updated_at = now()
                    WHERE id = p_contact_id;

                    v_is_new := TRUE;
                END IF;

                RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;
            END;
            $fn$;
        $fmt$,
            tenant.schema_name,   -- 1: function schema
            tenant.schema_name,   -- 2: whatsapp_contacts
            tenant.schema_name,   -- 3: chat_sessions SELECT
            tenant.schema_name,   -- 4: chat_sessions UPDATE (case 1)
            tenant.schema_name,   -- 5: chat_sessions UPDATE (case 2)
            tenant.schema_name,   -- 6: chat_sessions UPDATE (case 3 - end expired)
            tenant.schema_name,   -- 7: chat_sessions SELECT fallback
            tenant.schema_name,   -- 8: chat_sessions UPDATE (reopen template session)
            tenant.schema_name,   -- 9: whatsapp_contacts UPDATE (point to reopened)
            tenant.schema_name,   -- 10: chat_sessions INSERT
            tenant.schema_name    -- 11: whatsapp_contacts UPDATE (new session)
        );
    END LOOP;
END;
$$;

-- Step 5: Public router function remains the same (it delegates to tenant schema)
-- No change needed for public.create_whatsapp_session
