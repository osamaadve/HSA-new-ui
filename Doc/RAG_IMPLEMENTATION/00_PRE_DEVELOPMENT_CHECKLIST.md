# ⚠️ Pre-Development Checklist

**MUST READ BEFORE STARTING RAG IMPLEMENTATION**

---

## 🚨 Critical Issues to Address

### Issue 1: Missing `chat_messages` Table

Your existing `ai-chat/index.ts` queries a `chat_messages` table that **does not exist** in any migration!

**Current state:**

```typescript
// supabase/functions/ai-chat/index.ts:65
.from('chat_messages')  // ❌ This table doesn't exist!
```

**Solution Options:**

**Option A (Recommended):** The RAG migration creates proper chat tables. Your existing `ai-chat` function likely needs fixing anyway.

**Option B:** Create a minimal `chat_messages` table for the existing function first.

---

### Issue 2: User ID Field Pattern

**Your existing pattern** (template.users):

```sql
id UUID PRIMARY KEY,
auth_user_id UUID NOT NULL,  -- Links to auth.users
```

**RAG docs use:**

```sql
user_id UUID REFERENCES users(id),  -- Links to tenant schema users
```

**Solution:** Update RAG migration to use `auth_user_id` pattern OR reference the local tenant `users.id`.

**Recommended:** Keep referencing `users(id)` (local tenant user) since chat sessions are tenant-scoped. The migration is correct.

---

### Issue 3: Clone Schema Data Tables

The `clone_schema` function specifies which tables get seed data copied:

```sql
-- Current: supabase/migrations/20241128000008_clone_schema_function.sql:50
data_tables TEXT[] := ARRAY['ticket_priorities', 'ticket_categories'];
```

**No action needed:** Knowledge articles should NOT be copied to new tenants (they're tenant-specific content).

---

## ✅ Pre-Development Checklist

### Before Starting

```
□ 1. Decide on chat table strategy:
     □ Option A: Use new RAG chat tables (recommended)
     □ Option B: Keep separate tables for basic chat vs RAG chat

□ 2. Verify Supabase Pro plan (required for pgvector)
     □ Check: Dashboard → Settings → Subscription

□ 3. Get Gemini API key
     □ Create at: aistudio.google.com/apikey
     □ Enable models: text-embedding-004, gemini-1.5-flash

□ 4. Prepare Docling hosting
     □ Create Railway/Render account
     □ Prepare repository for Docling service
```

### Environment Setup

```
□ 5. Set Supabase secrets:
     supabase secrets set GEMINI_API_KEY=your-gemini-key
     supabase secrets set DOCLING_SERVICE_URL=https://...

□ 6. Create storage bucket:
     □ Supabase Dashboard → Storage → New bucket: "knowledge"
     □ Set to Private
```

---

## 📋 Updated Migration Sequence

Apply migrations in this order:

### Step 1: Create Storage Bucket

```sql
-- Run in Supabase SQL Editor FIRST
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'knowledge',
  'knowledge',
  false,
  52428800,  -- 50MB max
  ARRAY['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'text/html', 'text/plain', 'text/markdown']
)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Authenticated users can upload to knowledge bucket"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'knowledge');

CREATE POLICY "Authenticated users can read from knowledge bucket"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'knowledge');

CREATE POLICY "Service role full access to knowledge bucket"
ON storage.objects FOR ALL
TO service_role
USING (bucket_id = 'knowledge');
```

### Step 2: Apply RAG Migration

Use the migration from `01_DATABASE.md` with filename:

```
supabase/migrations/20241204000001_knowledge_base_rag.sql
```

### Step 3: Deploy Docling Service

Follow `02_DOCLING_SERVICE.md`

### Step 4: Deploy Edge Functions

Follow `03_EDGE_FUNCTIONS.md`

---

## 🔍 Verification Queries

After applying migrations, verify setup:

```sql
-- Check pgvector extension
SELECT * FROM pg_extension WHERE extname = 'vector';

-- Check template tables exist
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'template'
AND table_name LIKE 'knowledge%' OR table_name LIKE 'chat%';

-- Expected: knowledge_articles, knowledge_embeddings, chat_sessions, chat_messages

-- Check functions exist
SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name LIKE '%knowledge%';

-- Expected: create_knowledge_article, store_knowledge_embeddings,
--           search_knowledge_base, list_knowledge_articles, etc.

-- Check storage bucket
SELECT * FROM storage.buckets WHERE id = 'knowledge';
```

---

## ⚡ Quick Decision Matrix

| Question                                   | Recommendation                              |
| ------------------------------------------ | ------------------------------------------- |
| Keep existing ai-chat function?            | Yes, create separate `ai-chat-rag` function |
| Which chat tables to use?                  | New ones from RAG migration (more complete) |
| Update existing ai-chat to use new tables? | Optional, can be done later                 |
| Copy knowledge data on tenant clone?       | No, each tenant has unique KB               |

---

## 🎯 Recommended Implementation Order

```
Week 1:
├── Day 1: Storage bucket + Database migration
├── Day 2: Deploy Docling service + test
├── Day 3: Edge functions (generate-embedding, ingest-document)
├── Day 4: Edge functions (knowledge-search, ai-chat-rag)
└── Day 5: Test full ingestion pipeline

Week 2:
├── Day 1-2: API routes
├── Day 3-4: Admin UI (knowledge base management)
├── Day 5: Chat widget
└── Day 6: Testing + fixes
```

---

## 📝 Notes on Existing Code

### Existing ai-chat Function

Your current `ai-chat/index.ts`:

- ✅ Has correct CORS pattern
- ✅ Has Gemini integration
- ✅ Has conversation context
- ❌ Uses non-existent `chat_messages` table
- ❌ No knowledge base search

### What RAG Adds

The new `ai-chat-rag` function:

- ✅ Vector similarity search on knowledge base
- ✅ Retrieves relevant chunks before Gemini call
- ✅ Adds source citations to responses
- ✅ Uses proper tenant-scoped tables
- ✅ Preserves conversation history

---

## 🚀 Ready to Start?

Once you've:

1. ✅ Reviewed this checklist
2. ✅ Decided on chat table strategy
3. ✅ Set up Supabase Pro + Gemini API key
4. ✅ Created storage bucket

**Proceed to:** `01_DATABASE.md` → Apply the migration

---

## Questions?

Key files to reference:

- Existing AI chat: `supabase/functions/ai-chat/index.ts`
- Template schema: `supabase/migrations/20241128000007_template_schema.sql`
- Clone function: `supabase/migrations/20241128000008_clone_schema_function.sql`
