-- =====================================================
-- MIGRATION: RAG Core RPC Functions (Part 1 of 2)
-- Version: 20251225000000
-- Purpose: Knowledge Base CRUD, Vector Search, Chat Core
-- =====================================================

-- =====================================================
-- SECTION 1: KNOWLEDGE BASE CRUD FUNCTIONS
-- =====================================================

-- 1.1 create_knowledge_article
DROP FUNCTION IF EXISTS public.create_knowledge_article(uuid, varchar, text, varchar, text[], text, varchar, varchar, jsonb, uuid);

CREATE OR REPLACE FUNCTION public.create_knowledge_article(
    p_tenant_id uuid, p_title varchar, p_content text, p_category varchar DEFAULT NULL,
    p_tags text[] DEFAULT ARRAY[]::text[], p_source_file_path text DEFAULT NULL,
    p_source_file_name varchar DEFAULT NULL, p_source_file_type varchar DEFAULT NULL,
    p_metadata jsonb DEFAULT '{}'::jsonb, p_user_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_article_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;

    EXECUTE format('INSERT INTO %I.knowledge_articles (title, content, category, tags, source_file_path, source_file_name, source_file_type, metadata, created_by, updated_by, is_processing) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, true) RETURNING id', v_schema)
    INTO v_article_id USING p_title, p_content, p_category, p_tags, p_source_file_path, p_source_file_name, p_source_file_type, p_metadata, p_user_id;

    RETURN jsonb_build_object('success', true, 'id', v_article_id, 'article_id', v_article_id, 'title', p_title);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.create_knowledge_article(uuid, varchar, text, varchar, text[], text, varchar, varchar, jsonb, uuid) TO authenticated, service_role;

-- 1.2 update_knowledge_article
DROP FUNCTION IF EXISTS public.update_knowledge_article(uuid, uuid, jsonb, uuid);

CREATE OR REPLACE FUNCTION public.update_knowledge_article(
    p_tenant_id uuid, p_article_id uuid, p_updates jsonb, p_user_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_updated integer;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;

    EXECUTE format('UPDATE %I.knowledge_articles SET title = COALESCE($1->>''title'', title), content = COALESCE($1->>''content'', content), summary = COALESCE($1->>''summary'', summary), category = COALESCE($1->>''category'', category), tags = COALESCE(CASE WHEN $1 ? ''tags'' THEN ARRAY(SELECT jsonb_array_elements_text($1->''tags'')) ELSE NULL END, tags), is_published = COALESCE(($1->>''is_published'')::boolean, is_published), is_processing = COALESCE(($1->>''is_processing'')::boolean, is_processing), processing_error = CASE WHEN $1 ? ''processing_error'' THEN $1->>''processing_error'' ELSE processing_error END, updated_by = $2, updated_at = NOW() WHERE id = $3', v_schema)
    USING p_updates, p_user_id, p_article_id;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN RETURN jsonb_build_object('success', false, 'error', 'Article not found'); END IF;
    RETURN jsonb_build_object('success', true, 'article_id', p_article_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.update_knowledge_article(uuid, uuid, jsonb, uuid) TO authenticated, service_role;

-- 1.3 delete_knowledge_article
DROP FUNCTION IF EXISTS public.delete_knowledge_article(uuid, uuid);

CREATE OR REPLACE FUNCTION public.delete_knowledge_article(p_tenant_id uuid, p_article_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_deleted integer;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('DELETE FROM %I.knowledge_embeddings WHERE article_id = $1', v_schema) USING p_article_id;
    EXECUTE format('DELETE FROM %I.knowledge_articles WHERE id = $1', v_schema) USING p_article_id;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    IF v_deleted = 0 THEN RETURN jsonb_build_object('success', false, 'error', 'Article not found'); END IF;
    RETURN jsonb_build_object('success', true, 'deleted_id', p_article_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.delete_knowledge_article(uuid, uuid) TO authenticated, service_role;

-- 1.4 get_knowledge_article
DROP FUNCTION IF EXISTS public.get_knowledge_article(uuid, uuid);

CREATE OR REPLACE FUNCTION public.get_knowledge_article(p_tenant_id uuid, p_article_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_article jsonb; v_chunks jsonb;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;

    EXECUTE format('SELECT jsonb_build_object(''id'', id, ''title'', title, ''content'', content, ''summary'', summary, ''category'', category, ''tags'', tags, ''source_file_path'', source_file_path, ''source_file_name'', source_file_name, ''source_file_type'', source_file_type, ''metadata'', metadata, ''is_published'', is_published, ''is_processing'', is_processing, ''processing_error'', processing_error, ''created_at'', created_at, ''updated_at'', updated_at) FROM %I.knowledge_articles WHERE id = $1', v_schema)
    INTO v_article USING p_article_id;
    IF v_article IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Article not found'); END IF;

    EXECUTE format('SELECT COALESCE(jsonb_agg(jsonb_build_object(''id'', id, ''chunk_index'', chunk_index, ''chunk_text'', chunk_text, ''chunk_tokens'', chunk_tokens) ORDER BY chunk_index), ''[]''::jsonb) FROM %I.knowledge_embeddings WHERE article_id = $1', v_schema)
    INTO v_chunks USING p_article_id;

    RETURN jsonb_build_object('success', true, 'article', v_article, 'chunks', v_chunks, 'chunk_count', jsonb_array_length(v_chunks));
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_knowledge_article(uuid, uuid) TO authenticated, service_role;

-- 1.5 list_knowledge_articles
DROP FUNCTION IF EXISTS public.list_knowledge_articles(uuid, varchar, text, boolean, integer, integer);

CREATE OR REPLACE FUNCTION public.list_knowledge_articles(
    p_tenant_id uuid, p_category varchar DEFAULT NULL, p_search text DEFAULT NULL,
    p_include_unpublished boolean DEFAULT false, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0
)
RETURNS TABLE(article_id uuid, title varchar, category varchar, tags text[], is_published boolean, is_processing boolean, chunk_count bigint, created_at timestamptz, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;
    RETURN QUERY EXECUTE format('SELECT ka.id, ka.title, ka.category, ka.tags, ka.is_published, ka.is_processing, COUNT(ke.id), ka.created_at, ka.updated_at FROM %I.knowledge_articles ka LEFT JOIN %I.knowledge_embeddings ke ON ke.article_id = ka.id WHERE ($1 IS NULL OR ka.category = $1) AND ($2 IS NULL OR ka.title ILIKE ''%%'' || $2 || ''%%'') AND ($3 = true OR ka.is_published = true) GROUP BY ka.id ORDER BY ka.updated_at DESC LIMIT $4 OFFSET $5', v_schema, v_schema)
    USING p_category, p_search, p_include_unpublished, p_limit, p_offset;
END; $function$;

GRANT EXECUTE ON FUNCTION public.list_knowledge_articles(uuid, varchar, text, boolean, integer, integer) TO authenticated, service_role;

-- =====================================================
-- SECTION 2: VECTOR EMBEDDINGS & SEARCH
-- =====================================================

-- 2.1 store_knowledge_embeddings
DROP FUNCTION IF EXISTS public.store_knowledge_embeddings(uuid, uuid, jsonb);

CREATE OR REPLACE FUNCTION public.store_knowledge_embeddings(p_tenant_id uuid, p_article_id uuid, p_embeddings jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_embed jsonb; v_inserted integer := 0;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;

    EXECUTE format('DELETE FROM %I.knowledge_embeddings WHERE article_id = $1', v_schema) USING p_article_id;

    FOR v_embed IN SELECT * FROM jsonb_array_elements(p_embeddings) LOOP
        EXECUTE format('INSERT INTO %I.knowledge_embeddings (article_id, chunk_index, chunk_text, chunk_tokens, embedding, metadata) VALUES ($1, $2, $3, $4, $5::vector(768), $6)', v_schema)
        USING p_article_id, (v_embed->>'chunk_index')::integer, v_embed->>'chunk_text', (v_embed->>'chunk_tokens')::integer, v_embed->>'embedding', COALESCE(v_embed->'metadata', '{}'::jsonb);
        v_inserted := v_inserted + 1;
    END LOOP;

    EXECUTE format('UPDATE %I.knowledge_articles SET is_processing = false, processing_error = NULL, updated_at = NOW() WHERE id = $1', v_schema) USING p_article_id;
    RETURN jsonb_build_object('success', true, 'article_id', p_article_id, 'embeddings_stored', v_inserted);
EXCEPTION WHEN OTHERS THEN
    BEGIN EXECUTE format('UPDATE %I.knowledge_articles SET is_processing = false, processing_error = $1 WHERE id = $2', v_schema) USING SQLERRM, p_article_id; EXCEPTION WHEN OTHERS THEN END;
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.store_knowledge_embeddings(uuid, uuid, jsonb) TO authenticated, service_role;

-- 2.2 search_knowledge_base (Vector similarity search)
DROP FUNCTION IF EXISTS public.search_knowledge_base(uuid, text, integer, double precision);

CREATE OR REPLACE FUNCTION public.search_knowledge_base(
    p_tenant_id uuid, p_query_embedding text, p_match_count integer DEFAULT 5, p_match_threshold double precision DEFAULT 0.7
)
RETURNS TABLE(article_id uuid, article_title varchar, article_category varchar, chunk_index integer, chunk_text text, similarity double precision)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_embedding vector(768);
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;
    v_embedding := p_query_embedding::vector(768);
    RETURN QUERY EXECUTE format('SELECT ka.id, ka.title, ka.category, ke.chunk_index, ke.chunk_text, (1 - (ke.embedding <=> $1))::double precision FROM %I.knowledge_embeddings ke JOIN %I.knowledge_articles ka ON ke.article_id = ka.id WHERE ka.is_published = true AND ke.embedding IS NOT NULL AND (1 - (ke.embedding <=> $1)) >= $2 ORDER BY ke.embedding <=> $1 LIMIT $3', v_schema, v_schema)
    USING v_embedding, p_match_threshold, p_match_count;
END; $function$;

GRANT EXECUTE ON FUNCTION public.search_knowledge_base(uuid, text, integer, double precision) TO authenticated, service_role;

-- =====================================================
-- SECTION 3: CHAT SESSION & MESSAGE FUNCTIONS
-- =====================================================

-- 3.1 create_chat_session (REPLACE with jsonb return)
DROP FUNCTION IF EXISTS public.create_chat_session(uuid, uuid, uuid, text);
DROP FUNCTION IF EXISTS public.create_chat_session(uuid, uuid, uuid, text, text);

CREATE OR REPLACE FUNCTION public.create_chat_session(
    p_tenant_id uuid, p_user_id uuid DEFAULT NULL, p_ticket_id uuid DEFAULT NULL, p_channel text DEFAULT 'web', p_title text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_session_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('INSERT INTO %I.chat_sessions (user_id, ticket_id, channel, title, started_at, last_message_at) VALUES ($1, $2, $3, $4, NOW(), NOW()) RETURNING id', v_schema)
    INTO v_session_id USING p_user_id, p_ticket_id, p_channel, p_title;
    RETURN jsonb_build_object('success', true, 'session_id', v_session_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.create_chat_session(uuid, uuid, uuid, text, text) TO authenticated, service_role;

-- 3.2 store_chat_message (REPLACE with jsonb return)
DROP FUNCTION IF EXISTS public.store_chat_message(uuid, uuid, text, text, jsonb);
DROP FUNCTION IF EXISTS public.store_chat_message(uuid, uuid, text, text, jsonb, jsonb);

CREATE OR REPLACE FUNCTION public.store_chat_message(
    p_tenant_id uuid, p_session_id uuid, p_role text, p_content text, p_sources jsonb DEFAULT NULL, p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_message_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('INSERT INTO %I.chat_messages (session_id, role, content, sources, metadata) VALUES ($1, $2, $3, $4, $5) RETURNING id', v_schema)
    INTO v_message_id USING p_session_id, p_role, p_content, p_sources, p_metadata;
    EXECUTE format('UPDATE %I.chat_sessions SET last_message_at = NOW() WHERE id = $1', v_schema) USING p_session_id;
    RETURN jsonb_build_object('success', true, 'message_id', v_message_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.store_chat_message(uuid, uuid, text, text, jsonb, jsonb) TO authenticated, service_role;

-- 3.3 get_chat_history
DROP FUNCTION IF EXISTS public.get_chat_history(uuid, uuid, integer);

CREATE OR REPLACE FUNCTION public.get_chat_history(p_tenant_id uuid, p_session_id uuid, p_limit integer DEFAULT 10)
RETURNS TABLE(id uuid, role varchar, content text, sources jsonb, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;
    RETURN QUERY EXECUTE format('SELECT cm.id, cm.role::varchar, cm.content, cm.sources, cm.created_at FROM %I.chat_messages cm WHERE cm.session_id = $1 ORDER BY cm.created_at DESC LIMIT $2', v_schema)
    USING p_session_id, p_limit;
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_chat_history(uuid, uuid, integer) TO authenticated, service_role;

-- 3.4 get_ticket_chat_history
DROP FUNCTION IF EXISTS public.get_ticket_chat_history(uuid, uuid);

CREATE OR REPLACE FUNCTION public.get_ticket_chat_history(p_tenant_id uuid, p_ticket_id uuid)
RETURNS TABLE(message_id uuid, role varchar, content text, sources jsonb, feedback varchar, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;
    RETURN QUERY EXECUTE format('SELECT cm.id, cm.role::varchar, cm.content, cm.sources, cm.feedback::varchar, cm.created_at FROM %I.chat_messages cm JOIN %I.chat_sessions cs ON cm.session_id = cs.id WHERE cs.ticket_id = $1 ORDER BY cm.created_at ASC', v_schema, v_schema)
    USING p_ticket_id;
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_ticket_chat_history(uuid, uuid) TO authenticated, service_role;

-- 3.5 update_message_feedback
DROP FUNCTION IF EXISTS public.update_message_feedback(uuid, uuid, varchar);

CREATE OR REPLACE FUNCTION public.update_message_feedback(p_tenant_id uuid, p_message_id uuid, p_feedback varchar)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_updated integer;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    IF p_feedback NOT IN ('positive', 'negative') THEN RETURN jsonb_build_object('success', false, 'error', 'Invalid feedback value'); END IF;
    EXECUTE format('UPDATE %I.chat_messages SET feedback = $1, feedback_at = NOW() WHERE id = $2', v_schema) USING p_feedback, p_message_id;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN RETURN jsonb_build_object('success', false, 'error', 'Message not found'); END IF;
    RETURN jsonb_build_object('success', true, 'message_id', p_message_id, 'feedback', p_feedback);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.update_message_feedback(uuid, uuid, varchar) TO authenticated, service_role;

-- Verification
DO $$ BEGIN RAISE NOTICE 'Part 1 Complete: Core RAG functions created'; END $$;
