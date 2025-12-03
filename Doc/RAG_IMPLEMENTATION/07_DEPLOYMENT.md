# 🚀 Deployment & Testing Guide

**Step 7 of 7** | Final Step

---

## Pre-Deployment Checklist

```
□ Database migration applied
□ Docling service deployed and tested
□ Edge functions deployed
□ API routes created
□ Admin UI components built
□ Chat widget integrated
□ Environment variables set
```

---

## Environment Variables

### Supabase Edge Functions Secrets

```bash
# Set via CLI
supabase secrets set OPENAI_API_KEY=sk-your-openai-key
supabase secrets set DOCLING_SERVICE_URL=https://your-docling.railway.app
```

### Next.js Environment

```bash
# apps/admin/.env.local
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-key
```

---

## Deployment Steps

### 1. Apply Database Migration

```bash
# Via Supabase CLI
supabase db push

# Or paste SQL in Supabase Dashboard → SQL Editor
```

### 2. Create Storage Bucket

In Supabase Dashboard:

1. Go to **Storage**
2. Create bucket: `knowledge`
3. Set to **Private**

Or via SQL:

```sql
INSERT INTO storage.buckets (id, name, public)
VALUES ('knowledge', 'knowledge', false);
```

### 3. Deploy Docling Service

```bash
# Railway
railway login
railway init
railway up

# Get URL
railway domain
```

### 4. Deploy Edge Functions

```bash
supabase functions deploy generate-embedding
supabase functions deploy ingest-document
supabase functions deploy knowledge-search
supabase functions deploy ai-chat-rag
```

### 5. Deploy Next.js App

```bash
# Build
npm run build

# Deploy (Vercel example)
vercel --prod
```

---

## Testing Guide

### Test 1: Docling Service

```bash
# Health check
curl https://your-docling.railway.app/health

# Expected: {"status": "healthy", "version": "1.0.0"}
```

```bash
# Parse a PDF
curl -X POST https://your-docling.railway.app/parse \
  -F "file=@test-document.pdf"

# Expected: {"success": true, "markdown": "...", "metadata": {...}}
```

### Test 2: Embedding Generation

```bash
curl -X POST https://your-project.supabase.co/functions/v1/generate-embedding \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"text": "How do I reset my password?"}'

# Expected: {"embedding": [0.0123, -0.0456, ...]}
```

### Test 3: Document Ingestion

1. Upload a test PDF via Admin UI
2. Check article created in database
3. Verify chunks generated

```sql
-- Check articles
SELECT * FROM tenant_xxx.knowledge_articles;

-- Check embeddings
SELECT article_id, chunk_index, LEFT(chunk_text, 50)
FROM tenant_xxx.knowledge_embeddings;
```

### Test 4: Knowledge Search

```bash
curl -X POST https://your-project.supabase.co/functions/v1/knowledge-search \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "password reset",
    "tenant_id": "your-tenant-uuid"
  }'

# Expected: {"matches": [{article_title: "...", chunk_text: "...", similarity: 0.89}]}
```

### Test 5: RAG Chat

```bash
curl -X POST https://your-project.supabase.co/functions/v1/ai-chat-rag \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "message": "How do I reset my password?",
    "tenant_id": "your-tenant-uuid",
    "user_id": "your-user-uuid"
  }'

# Expected: {"message": "To reset your password...", "sources": [...], "session_id": "..."}
```

### Test 6: Full E2E Flow

1. **Upload Document**

   - Go to Admin → Knowledge Base
   - Upload a PDF with FAQ content
   - Wait for processing (check is_processing = false)

2. **Verify Indexing**

   - Check article appears in list
   - View article → see chunks

3. **Test Chat**
   - Open customer portal
   - Click chat widget
   - Ask a question from your uploaded doc
   - Verify answer uses KB content
   - Check sources are displayed

---

## Monitoring

### Supabase Dashboard

- **Edge Functions** → Logs: Check for errors
- **Database** → Check table sizes
- **Storage** → Check file uploads

### Key Metrics to Track

| Metric             | Where              | Target          |
| ------------------ | ------------------ | --------------- |
| Embedding latency  | Edge function logs | < 500ms         |
| Search latency     | Edge function logs | < 200ms         |
| Chat response time | Edge function logs | < 3s            |
| KB search accuracy | Manual testing     | > 80% relevance |

### Error Handling

```sql
-- Check for failed ingestions
SELECT id, title, processing_error
FROM tenant_xxx.knowledge_articles
WHERE is_processing = true OR processing_error IS NOT NULL;
```

---

## Cost Monitoring

### OpenAI Usage

Track in [platform.openai.com/usage](https://platform.openai.com/usage):

- Embedding tokens used
- GPT-4 tokens used
- Daily/monthly costs

### Set Spending Limits

1. OpenAI Dashboard → Billing → Usage Limits
2. Set monthly limit (e.g., $50)
3. Set email alert threshold

---

## Troubleshooting

### Issue: "Tenant not found"

```sql
-- Verify tenant exists
SELECT id, schema_name FROM public.tenants WHERE id = 'your-tenant-id';

-- Verify schema has tables
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'tenant_xxx';
```

### Issue: Empty search results

1. Check articles are published: `is_published = true`
2. Check processing complete: `is_processing = false`
3. Verify embeddings exist:

```sql
SELECT COUNT(*) FROM tenant_xxx.knowledge_embeddings;
```

4. Try lowering threshold in search (0.5 instead of 0.7)

### Issue: Docling parsing fails

1. Check file format is supported
2. Check file size (< 50MB recommended)
3. Check Docling service logs on Railway

### Issue: Chat response too slow

1. Check OpenAI API status
2. Reduce `match_count` (3 instead of 5)
3. Limit conversation history (5 instead of 10)

---

## Production Checklist

```
□ All secrets set in production
□ CORS configured for production domain
□ Rate limiting enabled
□ Error monitoring setup (Sentry)
□ Backups configured
□ Load tested with expected traffic
□ Documentation for support team
□ User guide for customers
```

---

## Success Metrics

After deployment, measure:

| Metric            | Target | How to Measure           |
| ----------------- | ------ | ------------------------ |
| Response accuracy | >85%   | Manual review sample     |
| User satisfaction | >4/5   | Feedback survey          |
| Deflection rate   | >30%   | Tickets created vs chats |
| Avg response time | <3s    | Edge function logs       |

---

## 🎉 Congratulations!

You've successfully implemented RAG for your multi-tenant ticketing system!

### What You Built

- ✅ Per-tenant knowledge base with vector search
- ✅ Document parsing (PDF, DOCX, etc.)
- ✅ AI chatbot with company-specific knowledge
- ✅ Source citations for transparency
- ✅ Admin UI for knowledge management
- ✅ Customer chat widget

### Next Steps

1. **Train your team** on uploading KB articles
2. **Monitor quality** of AI responses
3. **Iterate** based on common questions
4. **Expand** knowledge base coverage

---

## Quick Reference

| Component       | URL/Location                             |
| --------------- | ---------------------------------------- |
| Docling Service | https://your-docling.railway.app         |
| Edge Functions  | Supabase Dashboard → Functions           |
| Storage         | Supabase Dashboard → Storage → knowledge |
| Admin UI        | /knowledge-base                          |
| Chat Widget     | Customer portal pages                    |

---

**Documentation Complete!** 📚

For questions or issues, check:

- Supabase Edge Function logs
- OpenAI API dashboard
- Docling service logs
