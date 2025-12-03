# 📦 Database Setup for RAG

**Step 1 of 7** | Estimated Time: 2-3 hours

> ⚠️ **Read `00_PRE_DEVELOPMENT_CHECKLIST.md` first!**

---

## Overview

This migration creates:

- pgvector extension for vector similarity search
- Knowledge articles table (stores documents)
- Knowledge embeddings table (stores vector chunks)
- Chat sessions and messages tables (fixes missing tables from existing ai-chat)
- Multi-tenant RPC functions

### Important Notes

1. **Creates chat tables** that your existing `ai-chat` function needs but doesn't have
2. **Adds to template schema** so new tenants get these tables automatically
3. **Existing tenants** need manual table creation (see bottom of file)

---

## Migration File

Create: `supabase/migrations/20241204000001_knowledge_base_rag.sql`

```sql
-- ============================================================================
-- KNOWLEDGE BASE RAG IMPLEMENTATION
-- Multi-tenant knowledge base with vector embeddings
-- ============================================================================

-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================================
-- TEMPLATE SCHEMA TABLES (will be cloned per tenant)
-- ============================================================================

SET search_path TO template;

-- Knowledge Articles
CREATE TABLE IF NOT EXISTS knowledge_articles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(500) NOT NULL,
    content TEXT NOT NULL,
    summary TEXT,
    category VARCHAR(100),
    tags TEXT[] DEFAULT '{}',
    source_file_path TEXT,
    source_file_name VARCHAR(255),
    source_file_type VARCHAR(50),
    metadata JSONB DEFAULT '{}',
    is_published BOOLEAN DEFAULT true,
    is_processing BOOLEAN DEFAULT false,
    processing_error TEXT,
    created_by UUID,
    updated_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_knowledge_articles_category ON knowledge_articles(category);
CREATE INDEX idx_knowledge_articles_published ON knowledge_articles(is_published);
CREATE INDEX idx_knowledge_articles_tags ON knowledge_articles USING GIN(tags);

-- Knowledge Embeddings (vector chunks)
CREATE TABLE IF NOT EXISTS knowledge_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    article_id UUID NOT NULL REFERENCES knowledge_articles(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    chunk_text TEXT NOT NULL,
    chunk_tokens INTEGER,
    embedding vector(1536),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_knowledge_embeddings_article ON knowledge_embeddings(article_id);
CREATE INDEX idx_knowledge_embeddings_vector ON knowledge_embeddings
    USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- Chat Sessions
CREATE TABLE IF NOT EXISTS chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ticket_id UUID REFERENCES tickets(id) ON DELETE SET NULL,
    title VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    last_message_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_chat_sessions_user ON chat_sessions(user_id);
CREATE INDEX idx_chat_sessions_ticket ON chat_sessions(ticket_id);

-- Chat Messages
CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    sources JSONB,
    embedding vector(1536),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_chat_messages_session ON chat_messages(session_id);
CREATE INDEX idx_chat_messages_created ON chat_messages(created_at);

-- ============================================================================
-- PUBLIC SCHEMA FUNCTIONS
-- ============================================================================

SET search_path TO public;

-- Create Knowledge Article
CREATE OR REPLACE FUNCTION create_knowledge_article(
    p_tenant_id UUID,
    p_title VARCHAR(500),
    p_content TEXT,
    p_category VARCHAR(100) DEFAULT NULL,
    p_tags TEXT[] DEFAULT '{}',
    p_source_file_path TEXT DEFAULT NULL,
    p_source_file_name VARCHAR(255) DEFAULT NULL,
    p_source_file_type VARCHAR(50) DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}',
    p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_article RECORD;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.knowledge_articles (
            title, content, category, tags, source_file_path,
            source_file_name, source_file_type, metadata, is_processing, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)
        RETURNING *
    ', v_schema) INTO v_article
    USING p_title, p_content, p_category, p_tags, p_source_file_path,
          p_source_file_name, p_source_file_type, p_metadata, p_user_id;

    RETURN jsonb_build_object('success', true, 'id', v_article.id, 'title', v_article.title);
END;
$$;

-- Store Knowledge Embeddings (Batch)
CREATE OR REPLACE FUNCTION store_knowledge_embeddings(
    p_tenant_id UUID,
    p_article_id UUID,
    p_embeddings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_emb JSONB;
    v_count INTEGER := 0;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    FOR v_emb IN SELECT * FROM jsonb_array_elements(p_embeddings)
    LOOP
        EXECUTE format('
            INSERT INTO %I.knowledge_embeddings (article_id, chunk_index, chunk_text, embedding, chunk_tokens)
            VALUES ($1, $2, $3, $4::vector, $5)
        ', v_schema)
        USING p_article_id, (v_emb->>'chunk_index')::INT, v_emb->>'chunk_text',
              v_emb->>'embedding', (v_emb->>'chunk_tokens')::INT;
        v_count := v_count + 1;
    END LOOP;

    EXECUTE format('UPDATE %I.knowledge_articles SET is_processing = false, updated_at = NOW() WHERE id = $1', v_schema)
    USING p_article_id;

    RETURN jsonb_build_object('success', true, 'embeddings_created', v_count);
END;
$$;

-- Search Knowledge Base (Vector Similarity)
CREATE OR REPLACE FUNCTION search_knowledge_base(
    p_tenant_id UUID,
    p_query_embedding vector(1536),
    p_match_count INTEGER DEFAULT 5,
    p_match_threshold FLOAT DEFAULT 0.7
)
RETURNS TABLE (
    article_id UUID,
    article_title VARCHAR(500),
    article_category VARCHAR(100),
    chunk_index INTEGER,
    chunk_text TEXT,
    similarity FLOAT
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT ka.id, ka.title, ka.category, ke.chunk_index, ke.chunk_text,
               (1 - (ke.embedding <=> $1))::FLOAT as similarity
        FROM %I.knowledge_embeddings ke
        JOIN %I.knowledge_articles ka ON ka.id = ke.article_id
        WHERE ka.is_published = true AND ka.is_processing = false
          AND (1 - (ke.embedding <=> $1)) > $2
        ORDER BY ke.embedding <=> $1
        LIMIT $3
    ', v_schema, v_schema)
    USING p_query_embedding, p_match_threshold, p_match_count;
END;
$$;

-- List Knowledge Articles
CREATE OR REPLACE FUNCTION list_knowledge_articles(
    p_tenant_id UUID,
    p_category VARCHAR(100) DEFAULT NULL,
    p_search TEXT DEFAULT NULL,
    p_include_unpublished BOOLEAN DEFAULT false,
    p_limit INTEGER DEFAULT 50,
    p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
    id UUID, title VARCHAR(500), category VARCHAR(100), tags TEXT[],
    is_published BOOLEAN, is_processing BOOLEAN, chunk_count BIGINT,
    created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT ka.id, ka.title, ka.category, ka.tags, ka.is_published, ka.is_processing,
               COUNT(ke.id) as chunk_count, ka.created_at, ka.updated_at
        FROM %I.knowledge_articles ka
        LEFT JOIN %I.knowledge_embeddings ke ON ke.article_id = ka.id
        WHERE ($1 IS NULL OR ka.category = $1)
          AND ($2 IS NULL OR ka.title ILIKE ''%%'' || $2 || ''%%'')
          AND ($3 OR ka.is_published = true)
        GROUP BY ka.id ORDER BY ka.updated_at DESC
        LIMIT $4 OFFSET $5
    ', v_schema, v_schema)
    USING p_category, p_search, p_include_unpublished, p_limit, p_offset;
END;
$$;

-- Get Knowledge Article
CREATE OR REPLACE FUNCTION get_knowledge_article(p_tenant_id UUID, p_article_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
    v_article JSONB;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', ka.id, ''title'', ka.title, ''content'', ka.content,
            ''category'', ka.category, ''tags'', ka.tags, ''is_published'', ka.is_published,
            ''is_processing'', ka.is_processing, ''metadata'', ka.metadata,
            ''created_at'', ka.created_at, ''updated_at'', ka.updated_at,
            ''chunks'', (SELECT jsonb_agg(jsonb_build_object(
                ''chunk_index'', ke.chunk_index, ''chunk_text'', ke.chunk_text
            ) ORDER BY ke.chunk_index) FROM %I.knowledge_embeddings ke WHERE ke.article_id = ka.id)
        ) FROM %I.knowledge_articles ka WHERE ka.id = $1
    ', v_schema, v_schema) INTO v_article USING p_article_id;

    IF v_article IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Article not found');
    END IF;
    RETURN jsonb_build_object('success', true, 'article', v_article);
END;
$$;

-- Update Knowledge Article
CREATE OR REPLACE FUNCTION update_knowledge_article(
    p_tenant_id UUID, p_article_id UUID, p_updates JSONB, p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        UPDATE %I.knowledge_articles SET
            title = COALESCE($1->>''title'', title),
            content = COALESCE($1->>''content'', content),
            category = COALESCE($1->>''category'', category),
            is_published = COALESCE(($1->>''is_published'')::BOOLEAN, is_published),
            updated_by = $3, updated_at = NOW()
        WHERE id = $2 RETURNING id
    ', v_schema) INTO v_id USING p_updates, p_article_id, p_user_id;

    IF v_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Article not found');
    END IF;
    RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

-- Delete Knowledge Article
CREATE OR REPLACE FUNCTION delete_knowledge_article(p_tenant_id UUID, p_article_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_deleted BOOLEAN;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('DELETE FROM %I.knowledge_articles WHERE id = $1 RETURNING true', v_schema)
    INTO v_deleted USING p_article_id;

    IF v_deleted IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Article not found');
    END IF;
    RETURN jsonb_build_object('success', true);
END;
$$;

-- Create Chat Session
CREATE OR REPLACE FUNCTION create_chat_session(
    p_tenant_id UUID, p_user_id UUID, p_ticket_id UUID DEFAULT NULL, p_title VARCHAR(255) DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_session RECORD;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.chat_sessions (user_id, ticket_id, title)
        VALUES ($1, $2, COALESCE($3, ''New Conversation''))
        RETURNING *
    ', v_schema) INTO v_session USING p_user_id, p_ticket_id, p_title;

    RETURN jsonb_build_object('success', true, 'session_id', v_session.id);
END;
$$;

-- Store Chat Message
CREATE OR REPLACE FUNCTION store_chat_message(
    p_tenant_id UUID, p_session_id UUID, p_role VARCHAR(20),
    p_content TEXT, p_sources JSONB DEFAULT NULL, p_metadata JSONB DEFAULT '{}'
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_msg RECORD;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.chat_messages (session_id, role, content, sources, metadata)
        VALUES ($1, $2, $3, $4, $5) RETURNING *
    ', v_schema) INTO v_msg USING p_session_id, p_role, p_content, p_sources, p_metadata;

    EXECUTE format('UPDATE %I.chat_sessions SET last_message_at = NOW() WHERE id = $1', v_schema)
    USING p_session_id;

    RETURN jsonb_build_object('success', true, 'message_id', v_msg.id);
END;
$$;

-- Get Chat History
CREATE OR REPLACE FUNCTION get_chat_history(p_tenant_id UUID, p_session_id UUID, p_limit INTEGER DEFAULT 20)
RETURNS TABLE (id UUID, role VARCHAR(20), content TEXT, sources JSONB, created_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT cm.id, cm.role, cm.content, cm.sources, cm.created_at
        FROM %I.chat_messages cm WHERE cm.session_id = $1
        ORDER BY cm.created_at ASC LIMIT $2
    ', v_schema) USING p_session_id, p_limit;
END;
$$;

-- Grant Permissions
GRANT EXECUTE ON FUNCTION create_knowledge_article TO authenticated;
GRANT EXECUTE ON FUNCTION store_knowledge_embeddings TO service_role;
GRANT EXECUTE ON FUNCTION search_knowledge_base TO authenticated;
GRANT EXECUTE ON FUNCTION list_knowledge_articles TO authenticated;
GRANT EXECUTE ON FUNCTION get_knowledge_article TO authenticated;
GRANT EXECUTE ON FUNCTION update_knowledge_article TO authenticated;
GRANT EXECUTE ON FUNCTION delete_knowledge_article TO authenticated;
GRANT EXECUTE ON FUNCTION create_chat_session TO authenticated;
GRANT EXECUTE ON FUNCTION store_chat_message TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION get_chat_history TO authenticated;
```

---

## Apply Migration

```bash
# Via Supabase CLI
supabase db push

# Or via Supabase Dashboard SQL Editor
# Copy and paste the migration SQL
```

---

## Verify Installation

```sql
-- Check pgvector is enabled
SELECT * FROM pg_extension WHERE extname = 'vector';

-- Check tables exist in template
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'template' AND table_name LIKE 'knowledge%';

-- Check functions exist
SELECT routine_name FROM information_schema.routines
WHERE routine_schema = 'public' AND routine_name LIKE '%knowledge%';
```

---

## Add Tables to Existing Tenants

The migration only updates the `template` schema. For **existing tenants**, run this for each tenant schema:

```sql
-- Replace 'tenant_xxx' with actual tenant schema name
-- Run for each existing tenant

DO $$
DECLARE
    v_schema TEXT := 'tenant_xxx';  -- CHANGE THIS
BEGIN
    -- Create knowledge_articles
    EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.knowledge_articles (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title VARCHAR(500) NOT NULL,
            content TEXT NOT NULL,
            summary TEXT,
            category VARCHAR(100),
            tags TEXT[] DEFAULT ''{}'',
            source_file_path TEXT,
            source_file_name VARCHAR(255),
            source_file_type VARCHAR(50),
            metadata JSONB DEFAULT ''{}'',
            is_published BOOLEAN DEFAULT true,
            is_processing BOOLEAN DEFAULT false,
            processing_error TEXT,
            created_by UUID,
            updated_by UUID,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        )', v_schema);

    -- Create knowledge_embeddings
    EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.knowledge_embeddings (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            article_id UUID NOT NULL REFERENCES %I.knowledge_articles(id) ON DELETE CASCADE,
            chunk_index INTEGER NOT NULL,
            chunk_text TEXT NOT NULL,
            chunk_tokens INTEGER,
            embedding vector(1536),
            metadata JSONB DEFAULT ''{}'',
            created_at TIMESTAMPTZ DEFAULT NOW()
        )', v_schema, v_schema);

    -- Create chat_sessions
    EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.chat_sessions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID REFERENCES %I.users(id) ON DELETE SET NULL,
            ticket_id UUID REFERENCES %I.tickets(id) ON DELETE SET NULL,
            title VARCHAR(255),
            metadata JSONB DEFAULT ''{}'',
            started_at TIMESTAMPTZ DEFAULT NOW(),
            ended_at TIMESTAMPTZ,
            last_message_at TIMESTAMPTZ DEFAULT NOW()
        )', v_schema, v_schema, v_schema);

    -- Create chat_messages
    EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.chat_messages (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            session_id UUID NOT NULL REFERENCES %I.chat_sessions(id) ON DELETE CASCADE,
            role VARCHAR(20) NOT NULL CHECK (role IN (''user'', ''assistant'', ''system'')),
            content TEXT NOT NULL,
            sources JSONB,
            embedding vector(1536),
            metadata JSONB DEFAULT ''{}'',
            created_at TIMESTAMPTZ DEFAULT NOW()
        )', v_schema, v_schema);

    -- Create indexes
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_ke_article ON %I.knowledge_embeddings(article_id)',
        replace(v_schema, 'tenant_', ''), v_schema);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_ke_vector ON %I.knowledge_embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100)',
        replace(v_schema, 'tenant_', ''), v_schema);

    RAISE NOTICE 'Created RAG tables for schema: %', v_schema;
END $$;
```

### Script to Update All Existing Tenants

```sql
-- Run this to add tables to ALL existing tenants
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        -- Execute the table creation for each tenant
        RAISE NOTICE 'Processing tenant: %', tenant_record.schema_name;

        -- Add your table creation logic here (copy from above)
        -- Or call a helper function
    END LOOP;
END $$;
```

---

**Next:** [02_DOCLING_SERVICE.md](./02_DOCLING_SERVICE.md) - Setting up document parsing
