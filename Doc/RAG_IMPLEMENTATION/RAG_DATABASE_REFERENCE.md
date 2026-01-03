# RAG System Database Reference

> **Complete Database Reference for AI Assistants**  
> Last Updated: 2025-12-23  
> Source: Live production database + AI_SCHEMA_REFERENCE.sql  
> Verified against: supabase/AI_SCHEMA_REFERENCE.sql, edge functions, API routes

This document provides complete database schema and RPC function references for the RAG (Retrieval-Augmented Generation) Knowledge Base system.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Tables](#tables)
3. [RPC Functions - Complete List](#rpc-functions---complete-list)
4. [Edge Functions](#edge-functions)
5. [API Routes](#api-routes)
6. [UI Components](#ui-components)
7. [Environment Variables](#environment-variables)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         PUBLIC SCHEMA (RPC)                         │
├─────────────────────────────────────────────────────────────────────┤
│  Knowledge Base           │  Chat System           │  Analytics     │
│  ─────────────────────    │  ──────────────────    │  ───────────   │
│  create_knowledge_article │  create_chat_session   │  get_chat_     │
│  update_knowledge_article │  store_chat_message    │    analytics   │
│  delete_knowledge_article │  add_chat_message      │  get_chat_     │
│  get_knowledge_article    │  get_chat_history      │    daily_stats │
│  list_knowledge_articles  │  get_session_messages  │  get_chat_     │
│  search_knowledge_base    │  end_chat_session      │    peak_hours  │
│  store_knowledge_         │  update_message_       │  get_agent_    │
│    embeddings             │    feedback            │    chat_stats  │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      TENANT SCHEMA (Tables)                         │
│                      e.g., tenant_nojomarwa                         │
├─────────────────────────────────────────────────────────────────────┤
│  knowledge_articles  │  knowledge_embeddings  │  chat_sessions     │
│  chat_messages       │  suggested_questions   │  chat_handoffs     │
│  chat_attachments    │  messaging_channels    │  widget_config     │
└─────────────────────────────────────────────────────────────────────┘
```

**Key Points:**

- All RPC functions are in `public` schema with `SECURITY DEFINER`
- All tables are in tenant-specific schemas (e.g., `tenant_nojomarwa`)
- Vector embeddings use **768 dimensions** (Gemini text-embedding-004)
- Chat model: `gemini-2.0-flash`

---

## Tables

### knowledge_articles

Stores knowledge base articles for RAG.

```sql
CREATE TABLE tenant_{name}.knowledge_articles (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    title character varying NOT NULL,
    content text NOT NULL,
    summary text,                                -- Optional summary
    category character varying,
    tags text[] DEFAULT '{}'::text[],
    source_file_path text,                       -- Original file if imported
    source_file_name character varying,
    source_file_type character varying,          -- 'pdf', 'docx', etc.
    metadata jsonb DEFAULT '{}'::jsonb,
    is_published boolean DEFAULT true,
    is_processing boolean DEFAULT false,         -- Currently being processed
    processing_error text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),

    CONSTRAINT knowledge_articles_pkey PRIMARY KEY (id)
);
```

### knowledge_embeddings

Stores vector chunks for semantic search.

```sql
CREATE TABLE tenant_{name}.knowledge_embeddings (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    article_id uuid NOT NULL,
    chunk_index integer NOT NULL,                -- Order within article (0-based)
    chunk_text text NOT NULL,
    chunk_tokens integer,                        -- Token count for context management
    embedding vector(768),                       -- Gemini text-embedding-004
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now(),

    CONSTRAINT knowledge_embeddings_pkey PRIMARY KEY (id),
    CONSTRAINT knowledge_embeddings_article_id_fkey
        FOREIGN KEY (article_id) REFERENCES knowledge_articles(id)
);

-- Critical vector similarity index
CREATE INDEX ON knowledge_embeddings
    USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
```

**Important:** Gemini text-embedding-004 produces **768-dimensional** vectors.

### chat_sessions

Chat conversation sessions.

```sql
CREATE TABLE tenant_{name}.chat_sessions (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid,                                -- Can be null for anonymous chats
    ticket_id uuid,                              -- Linked ticket (if created from chat)
    title character varying,
    metadata jsonb DEFAULT '{}'::jsonb,
    channel character varying DEFAULT 'web',     -- 'web', 'whatsapp', 'telegram'
    started_at timestamp with time zone DEFAULT now(),
    ended_at timestamp with time zone,
    last_message_at timestamp with time zone DEFAULT now(),

    CONSTRAINT chat_sessions_pkey PRIMARY KEY (id),
    CONSTRAINT chat_sessions_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT chat_sessions_ticket_id_fkey
        FOREIGN KEY (ticket_id) REFERENCES tickets(id)
);
```

### chat_messages

Individual messages in sessions.

```sql
CREATE TABLE tenant_{name}.chat_messages (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL,
    role character varying NOT NULL
        CHECK (role IN ('user', 'assistant', 'system')),
    content text NOT NULL,
    sources jsonb,                               -- KB sources used [{article_id, title, similarity}]
    embedding vector(768),                       -- Optional: for semantic search in chat
    metadata jsonb DEFAULT '{}'::jsonb,
    feedback character varying
        CHECK (feedback IN ('positive', 'negative')),
    feedback_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),

    CONSTRAINT chat_messages_pkey PRIMARY KEY (id),
    CONSTRAINT chat_messages_session_id_fkey
        FOREIGN KEY (session_id) REFERENCES chat_sessions(id)
);
```

### chat_attachments

File attachments in chat.

```sql
CREATE TABLE tenant_{name}.chat_attachments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    message_id uuid,
    session_id uuid,
    file_name text NOT NULL,
    file_path text NOT NULL,
    file_type text,
    file_size integer,
    created_at timestamp with time zone DEFAULT now(),

    CONSTRAINT chat_attachments_pkey PRIMARY KEY (id),
    CONSTRAINT chat_attachments_message_id_fkey
        FOREIGN KEY (message_id) REFERENCES chat_messages(id),
    CONSTRAINT chat_attachments_session_id_fkey
        FOREIGN KEY (session_id) REFERENCES chat_sessions(id)
);
```

### chat_handoff_requests

Human agent handoff from AI chat.

```sql
CREATE TABLE tenant_{name}.chat_handoff_requests (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL,
    status character varying DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
    assigned_agent_id uuid,
    requested_at timestamp with time zone DEFAULT now(),
    accepted_at timestamp with time zone,
    declined_at timestamp with time zone,
    priority character varying DEFAULT 'normal'
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    reason text,
    metadata jsonb DEFAULT '{}'::jsonb,

    CONSTRAINT chat_handoff_requests_pkey PRIMARY KEY (id),
    CONSTRAINT chat_handoff_requests_session_id_fkey
        FOREIGN KEY (session_id) REFERENCES chat_sessions(id),
    CONSTRAINT chat_handoff_requests_assigned_agent_id_fkey
        FOREIGN KEY (assigned_agent_id) REFERENCES users(id)
);
```

### suggested_questions

Pre-configured widget questions.

```sql
CREATE TABLE tenant_{name}.suggested_questions (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    question text NOT NULL,
    category character varying,
    display_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),

    CONSTRAINT suggested_questions_pkey PRIMARY KEY (id)
);
```

### messaging_channels

Multi-channel integration config.

```sql
CREATE TABLE tenant_{name}.messaging_channels (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    channel_type character varying NOT NULL,     -- 'whatsapp', 'telegram', 'sms'
    provider character varying NOT NULL,         -- 'twilio', 'vonage', etc.
    is_enabled boolean DEFAULT false,
    config jsonb DEFAULT '{}'::jsonb,            -- Provider-specific settings
    webhook_secret text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),

    CONSTRAINT messaging_channels_pkey PRIMARY KEY (id)
);
```

### widget_config

Chat widget customization.

```sql
CREATE TABLE tenant_{name}.widget_config (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_enabled boolean DEFAULT true,
    allowed_domains text[] DEFAULT '{}'::text[],
    primary_color character varying DEFAULT '#3B82F6',
    greeting_message text DEFAULT 'مرحباً! كيف يمكنني مساعدتك؟',
    position character varying DEFAULT 'bottom-right',
    logo_url text,
    custom_css text,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),

    CONSTRAINT widget_config_pkey PRIMARY KEY (id)
);
```

---

## RPC Functions - Complete List

All functions use `SECURITY DEFINER` and route to the correct tenant schema.

### Knowledge Base Functions

| Function                     | Parameters                                                                                                                                                                                                | Returns                                                                                                      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `create_knowledge_article`   | `p_tenant_id uuid, p_title varchar, p_content text, p_category varchar, p_tags text[], p_source_file_path text, p_source_file_name varchar, p_source_file_type varchar, p_metadata jsonb, p_user_id uuid` | `jsonb`                                                                                                      |
| `update_knowledge_article`   | `p_tenant_id uuid, p_article_id uuid, p_updates jsonb, p_user_id uuid`                                                                                                                                    | `jsonb`                                                                                                      |
| `delete_knowledge_article`   | `p_tenant_id uuid, p_article_id uuid`                                                                                                                                                                     | `jsonb`                                                                                                      |
| `get_knowledge_article`      | `p_tenant_id uuid, p_article_id uuid`                                                                                                                                                                     | `jsonb`                                                                                                      |
| `list_knowledge_articles`    | `p_tenant_id uuid, p_category varchar, p_search text, p_include_unpublished boolean, p_limit integer, p_offset integer`                                                                                   | `TABLE(article_id, title, category, tags, is_published, is_processing, chunk_count, created_at, updated_at)` |
| `search_knowledge_base`      | `p_tenant_id uuid, p_query_embedding vector, p_match_count integer, p_match_threshold double precision`                                                                                                   | `TABLE(article_id, article_title, article_category, chunk_index, chunk_text, similarity)`                    |
| `store_knowledge_embeddings` | `p_tenant_id uuid, p_article_id uuid, p_embeddings jsonb`                                                                                                                                                 | `jsonb`                                                                                                      |

### Chat Session Functions

| Function                      | Parameters                                                            | Returns                                                           |
| ----------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `create_chat_session`         | `p_tenant_id uuid, p_user_id uuid, p_ticket_id uuid, p_title varchar` | `jsonb {success, session_id}`                                     |
| `end_chat_session`            | `p_tenant_id uuid, p_session_id uuid`                                 | `boolean`                                                         |
| `find_session_by_external_id` | `p_tenant_id uuid, p_external_id text, p_channel text`                | `TABLE(id, status, created_at)`                                   |
| `get_ticket_chat_history`     | `p_tenant_id uuid, p_ticket_id uuid`                                  | `TABLE(message_id, role, content, sources, feedback, created_at)` |

### Chat Message Functions

| Function                  | Parameters                                                                                                                          | Returns                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `store_chat_message`      | `p_tenant_id uuid, p_session_id uuid, p_role varchar, p_content text, p_sources jsonb, p_metadata jsonb`                            | `jsonb {success, message_id}`                             |
| `add_chat_message`        | `p_tenant_id uuid, p_session_id uuid, p_role text, p_content text, p_sources jsonb, p_feedback text`                                | `uuid`                                                    |
| `get_chat_history`        | `p_tenant_id uuid, p_session_id uuid, p_limit integer`                                                                              | `TABLE(id, role, content, sources, created_at)`           |
| `get_session_messages`    | `p_tenant_id uuid, p_session_id uuid, p_limit integer`                                                                              | `TABLE(id, role, content, sources, feedback, created_at)` |
| `update_message_feedback` | `p_tenant_id uuid, p_message_id uuid, p_feedback varchar`                                                                           | `jsonb`                                                   |
| `save_chat_attachment`    | `p_tenant_id uuid, p_session_id uuid, p_message_id uuid, p_file_name text, p_file_path text, p_file_type text, p_file_size integer` | `jsonb`                                                   |

### Suggested Questions Functions

| Function                    | Parameters                                                                                       | Returns                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `get_suggested_questions`   | `p_tenant_id uuid, p_category varchar, p_limit integer`                                          | `TABLE(id, question, category, display_order)` |
| `create_suggested_question` | `p_tenant_id uuid, p_question text, p_category varchar, p_display_order integer, p_user_id uuid` | `jsonb`                                        |
| `update_suggested_question` | `p_tenant_id uuid, p_question_id uuid, p_updates jsonb`                                          | `jsonb`                                        |
| `delete_suggested_question` | `p_tenant_id uuid, p_question_id uuid`                                                           | `jsonb`                                        |

### Analytics Functions

| Function               | Parameters                                             | Returns                                                                                        |
| ---------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `get_chat_analytics`   | `p_tenant_id uuid, p_start_date date, p_end_date date` | `jsonb`                                                                                        |
| `get_chat_daily_stats` | `p_tenant_id uuid, p_start_date date, p_end_date date` | `TABLE(date, session_count, message_count)`                                                    |
| `get_chat_peak_hours`  | `p_tenant_id uuid, p_start_date date, p_end_date date` | `TABLE(day_of_week, hour_of_day, session_count)`                                               |
| `get_agent_chat_stats` | `p_tenant_id uuid, p_start_date date, p_end_date date` | `TABLE(agent_id, agent_name, handoffs_accepted, handoffs_declined, avg_response_time_seconds)` |

### Migration/Setup Functions

| Function                                 | Parameters           | Returns | Purpose                              |
| ---------------------------------------- | -------------------- | ------- | ------------------------------------ |
| `add_rag_tables_to_schema`               | `p_schema_name text` | `jsonb` | Add RAG tables to a schema           |
| `add_rag_tables_to_all_schemas`          | -                    | `jsonb` | Add RAG tables to all tenant schemas |
| `add_suggested_questions_to_schema`      | `p_schema_name text` | `jsonb` | Add suggested_questions table        |
| `add_suggested_questions_to_all_schemas` | -                    | `jsonb` | Add to all schemas                   |
| `add_chat_feedback_to_schema`            | `p_schema_name text` | `jsonb` | Add feedback column                  |
| `add_chat_feedback_to_all_schemas`       | -                    | `jsonb` | Add to all schemas                   |

### AI Chatbot Category Functions (NEW)

| Function                          | Parameters                                | Returns | Purpose                                           |
| --------------------------------- | ----------------------------------------- | ------- | ------------------------------------------------- |
| `get_categories_for_ai_context`   | `p_tenant_id uuid`                        | `jsonb` | Get hierarchical categories for AI system prompt  |
| `get_subcategory_details`         | `p_tenant_id uuid, p_subcategory_id uuid` | `jsonb` | Get detailed subcategory info for ticket creation |
| `format_categories_for_ai_prompt` | `p_tenant_id uuid`                        | `text`  | Get formatted text of categories for AI prompts   |

---

## Edge Functions

Location: `supabase/functions/`

| Function             | Purpose                                     | Key RPC Calls                                                                                                             |
| -------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `ai-chat-rag`        | Main RAG chat with Gemini + Ticket Analysis | `create_chat_session`, `search_knowledge_base`, `get_chat_history`, `store_chat_message`, `get_categories_for_ai_context` |
| `generate-embedding` | Generate 768-dim embeddings                 | Gemini API                                                                                                                |
| `ingest-document`    | Parse & embed documents                     | Docling service, `store_knowledge_embeddings`                                                                             |
| `knowledge-search`   | Search wrapper                              | `search_knowledge_base`                                                                                                   |

### ai-chat-rag Request/Response

```typescript
// Request
interface ChatRequest {
  message: string;
  tenant_id: string;
  session_id?: string; // Optional, creates new if not provided
  ticket_id?: string; // Optional, for ticket context
  user_id: string;
  analyze_for_ticket?: boolean; // NEW: Enable ticket problem analysis
  context?: {
    tenant_name?: string;
    user_role?: string;
  };
}

// Response
interface ChatResponse {
  message: string;
  sources: Array<{
    article_id: string;
    title: string;
    similarity: number;
  }>;
  session_id: string;
  // NEW: AI ticket suggestion when analyze_for_ticket is enabled
  ticket_suggestion?: {
    should_create_ticket: boolean;
    confidence: number; // 0-1
    subject: string;
    description: string;
    category_id: string;
    category_name: string;
    subcategory_id: string;
    subcategory_name: string;
    priority_id: string | null;
    priority_name: string | null;
    problem_summary: string;
    reasoning: string;
  } | null;
}
```

---

## API Routes

Location: `apps/admin/app/api/`

### Knowledge Base Management (`/api/manager/knowledge/`)

| Route                                  | Method | Purpose         |
| -------------------------------------- | ------ | --------------- |
| `/api/manager/knowledge/articles`      | GET    | List articles   |
| `/api/manager/knowledge/articles`      | POST   | Create article  |
| `/api/manager/knowledge/articles/[id]` | GET    | Get article     |
| `/api/manager/knowledge/articles/[id]` | PUT    | Update article  |
| `/api/manager/knowledge/articles/[id]` | DELETE | Delete article  |
| `/api/manager/knowledge/upload`        | POST   | Upload document |

### Chat System (`/api/chat/`)

| Route                        | Method | Purpose                 |
| ---------------------------- | ------ | ----------------------- |
| `/api/chat/rag`              | POST   | Non-streaming chat      |
| `/api/chat/rag/stream`       | POST   | Streaming chat (SSE)    |
| `/api/chat/suggestions`      | GET    | Get suggested questions |
| `/api/chat/feedback`         | POST   | Submit message feedback |
| `/api/chat/handoff`          | POST   | Request human agent     |
| `/api/chat/create-ticket`    | POST   | Create ticket from chat |
| `/api/chat/upload`           | POST   | Upload attachment       |
| `/api/chat/summarize`        | POST   | Summarize conversation  |
| `/api/chat/email-transcript` | POST   | Email chat transcript   |

### Agent Knowledge Access

| Route                   | Method | Purpose              |
| ----------------------- | ------ | -------------------- |
| `/api/agent/knowledge/` | GET    | Search KB for agents |

---

## UI Components

Location: `apps/admin/components/chat/`

| Component                  | Purpose                                           |
| -------------------------- | ------------------------------------------------- |
| `chat-widget.tsx`          | Main floating chat widget with streaming          |
| `chat-message.tsx`         | Message with markdown, sources, feedback          |
| `typing-indicator.tsx`     | Animated typing dots                              |
| `suggestion-chips.tsx`     | Clickable suggested questions                     |
| `create-ticket-dialog.tsx` | Manual ticket creation dialog                     |
| `ticket-preview-card.tsx`  | **NEW:** AI-suggested ticket preview with actions |
| `file-upload.tsx`          | Upload file attachments                           |
| `agent-kb-search.tsx`      | Agent KB search panel                             |

### ChatWidget Integration

```tsx
// apps/admin/app/(customer)/layout.tsx
import { ChatWidget } from "@/components/chat/chat-widget";

// At end of layout:
<ChatWidget position="bottom-right" />;
```

---

## Environment Variables

Edge function secrets (via `supabase secrets set`):

| Variable                    | Description              | Required            |
| --------------------------- | ------------------------ | ------------------- |
| `GEMINI_API_KEY`            | Google AI API key        | ✅                  |
| `SUPABASE_URL`              | Supabase project URL     | ✅ Auto-set         |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key         | ✅ Auto-set         |
| `DOCLING_SERVICE_URL`       | Document parsing service | For document upload |

---

## Vector Search Details

### Embedding Model

- **Model:** `text-embedding-004`
- **Dimensions:** 768
- **API:** `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent`

### Chat Model

- **Model:** `gemini-2.0-flash`
- **API:** `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent`

### Similarity Search Query

```sql
-- Using cosine distance with pgvector
SELECT
    ka.id as article_id,
    ka.title as article_title,
    ke.chunk_text,
    1 - (ke.embedding <=> $query_embedding) AS similarity
FROM tenant_{name}.knowledge_embeddings ke
JOIN tenant_{name}.knowledge_articles ka ON ke.article_id = ka.id
WHERE ka.is_published = true
ORDER BY ke.embedding <=> $query_embedding
LIMIT 5;
```

---

## Common Patterns

### Creating an Article via RPC

```typescript
const { data, error } = await supabase.rpc("create_knowledge_article", {
  p_tenant_id: tenantId,
  p_title: "Getting Started Guide",
  p_content: "Full article content...",
  p_category: "FAQ",
  p_tags: ["getting-started", "help"],
  p_source_file_path: null,
  p_source_file_name: null,
  p_source_file_type: null,
  p_metadata: null,
  p_user_id: userId,
});
// Returns: { success: true, article_id: 'uuid' }
```

### Searching Knowledge Base

```typescript
// Generate embedding first
const { data: embeddingData } = await supabase.functions.invoke(
  "generate-embedding",
  {
    body: { text: "How do I reset my password?", tenant_id: tenantId },
  }
);

// Then search
const { data: results } = await supabase.rpc("search_knowledge_base", {
  p_tenant_id: tenantId,
  p_query_embedding: embeddingData.embedding,
  p_match_count: 5,
  p_match_threshold: 0.7,
});
```

### Using the Streaming Chat API

```typescript
const response = await fetch("/api/chat/rag/stream", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    message: "User question here",
    session_id: sessionId, // Optional
  }),
});

const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  const chunk = decoder.decode(value);
  const lines = chunk.split("\n");

  for (const line of lines) {
    if (line.startsWith("data: ")) {
      const data = JSON.parse(line.slice(6));
      if (data.text) setStreamingContent(data.text);
      if (data.done) console.log("Complete!", data.sources);
    }
  }
}
```

---

## Related Documentation

- `Doc/RAG_IMPLEMENTATION/` - Full implementation guides
- `supabase/AI_SCHEMA_REFERENCE.sql` - Complete tenant schema reference
- `supabase/functions/ai-chat-rag/index.ts` - Main edge function source

---

_This reference is for AI assistants building RAG system enhancements. Always verify current function signatures using the `export_rag_reference.sql` script before making changes._
