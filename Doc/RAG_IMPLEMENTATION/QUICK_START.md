# 🚀 RAG System - Complete Setup Guide

**Created:** December 13, 2025  
**Purpose:** Step-by-step setup from scratch  
**Estimated Time:** 30-60 minutes

---

## 📋 Prerequisites Checklist

Before starting, ensure you have:

```
□ Supabase CLI installed (supabase --version)
□ Node.js 18+ installed (node --version)
□ Supabase project created
□ Google AI Studio account (aistudio.google.com)
□ Gemini API key generated
```

---

## 🔑 Step 1: Get Your API Keys

### 1.1 Gemini API Key

1. Go to [aistudio.google.com](https://aistudio.google.com)
2. Click **Get API Key**
3. Create a key for your project
4. Copy and save it securely

### 1.2 Supabase Keys

From Supabase Dashboard → Settings → API:

```
SUPABASE_URL         = https://xxxx.supabase.co
SUPABASE_ANON_KEY    = eyJ...
SUPABASE_SERVICE_KEY = eyJ... (secret - service_role)
```

---

## 📦 Step 2: Apply Database Migrations

### 2.1 Link Supabase Project

```powershell
cd d:\Projects\Web\HSA

# Link to your project
supabase link --project-ref YOUR_PROJECT_REF
```

### 2.2 Apply All Migrations

```powershell
# This applies ALL migrations in order
supabase db push
```

**Migrations that will be applied:**

| #   | Migration                                | Purpose                  |
| --- | ---------------------------------------- | ------------------------ |
| 1   | `20241207000001_knowledge_base_rag.sql`  | KB tables + embeddings   |
| 2   | `20241214000001_chat_feedback.sql`       | Feedback columns         |
| 3   | `20241214000002_suggested_questions.sql` | Suggestions table        |
| 4   | `20241214000003_chat_handoff.sql`        | Handoff requests         |
| 5   | `20241214000004_chat_analytics.sql`      | Analytics functions      |
| 6   | `20241214000005_multichannel.sql`        | Widget config + channels |

### 2.3 Verify Migration Success

```sql
-- Run in Supabase SQL Editor
SELECT * FROM pg_extension WHERE extname = 'vector';
-- Should show pgvector installed

-- Check template has tables
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'template'
AND table_name LIKE 'knowledge%' OR table_name LIKE 'chat%';
```

---

## 🔐 Step 3: Set Supabase Secrets

```powershell
# Set Gemini API Key
supabase secrets set GEMINI_API_KEY=YOUR_GEMINI_API_KEY_HERE

# Set Docling URL (use placeholder if not deploying Docling)
supabase secrets set DOCLING_SERVICE_URL=http://localhost:8000

# Verify secrets are set
supabase secrets list
```

---

## ⚡ Step 4: Deploy Edge Functions

### 4.1 Deploy All Functions

```powershell
cd d:\Projects\Web\HSA

# Deploy each function
supabase functions deploy generate-embedding
supabase functions deploy ingest-document
supabase functions deploy knowledge-search
supabase functions deploy ai-chat-rag

# Verify deployment
supabase functions list
```

### 4.2 Expected Output

```
┌───────────────────────┬────────┬───────────────────┐
│ NAME                  │ STATUS │ UPDATED           │
├───────────────────────┼────────┼───────────────────┤
│ generate-embedding    │ active │ 2025-12-13 ...    │
│ ingest-document       │ active │ 2025-12-13 ...    │
│ knowledge-search      │ active │ 2025-12-13 ...    │
│ ai-chat-rag           │ active │ 2025-12-13 ...    │
└───────────────────────┴────────┴───────────────────┘
```

---

## 📁 Step 5: Create Storage Bucket

```sql
-- Run in Supabase SQL Editor
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('knowledge', 'knowledge', false, 52428800)
ON CONFLICT (id) DO NOTHING;

-- Create chat-attachments bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('chat-attachments', 'chat-attachments', true, 10485760)
ON CONFLICT (id) DO NOTHING;
```

Or via Dashboard:

1. Go to **Storage** → **New bucket**
2. Name: `knowledge`, Private: ✓
3. Create another: `chat-attachments`, Public: ✓

---

## 🖥️ Step 6: Configure Next.js App

### 6.1 Environment Variables

Create/update `apps/admin/.env.local`:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_KEY

# Gemini (for server-side)
GEMINI_API_KEY=YOUR_GEMINI_API_KEY

# Optional: Docling
DOCLING_SERVICE_URL=http://localhost:8000
```

### 6.2 Install Dependencies

```powershell
cd d:\Projects\Web\HSA\apps\admin

# Install chat enhancement dependencies
npm install react-markdown remark-gfm react-syntax-highlighter @radix-ui/react-tooltip
npm install -D @types/react-syntax-highlighter
```

---

## 🧪 Step 7: Test the Setup

### 7.1 Test Edge Function

```powershell
# Test embedding generation
curl -X POST "$env:SUPABASE_URL/functions/v1/generate-embedding" `
  -H "Authorization: Bearer $env:SUPABASE_ANON_KEY" `
  -H "Content-Type: application/json" `
  -d '{"text": "Hello world"}'
```

Expected: `{"embedding": [0.123, -0.456, ...]}`

### 7.2 Start Dev Server

```powershell
cd d:\Projects\Web\HSA\apps\admin
npm run dev
```

### 7.3 Test Chat Widget

1. Open http://localhost:3000
2. Log in as any user
3. Click the chat bubble (bottom right)
4. Send a message
5. Should get AI response

---

## 🐛 Step 8: Troubleshooting

### "Function not found"

```powershell
# Redeploy
supabase functions deploy ai-chat-rag --no-verify-jwt
```

### "GEMINI_API_KEY not set"

```powershell
# Verify secret is set
supabase secrets list

# Re-set if needed
supabase secrets set GEMINI_API_KEY=your-key
```

### "No chat_sessions table"

```powershell
# Re-push migrations
supabase db push

# Or apply to specific tenant manually
SELECT template.add_rag_tables_to_schema('tenant_YOUR_TENANT_ID');
```

### "Embedding dimension mismatch"

Ensure using 768 dimensions (Gemini `text-embedding-004`)

---

## ✅ Setup Complete Checklist

```
□ Migrations applied (supabase db push)
□ Secrets set (GEMINI_API_KEY, DOCLING_SERVICE_URL)
□ Edge functions deployed (4 functions)
□ Storage buckets created (knowledge, chat-attachments)
□ Environment variables configured
□ Dependencies installed
□ Chat widget works
```

---

## 📌 Quick Reference

| Item                 | Value                             |
| -------------------- | --------------------------------- |
| **Supabase Project** | Settings → General → Reference ID |
| **Edge Functions**   | Dashboard → Edge Functions        |
| **Secrets**          | `supabase secrets list`           |
| **Migrations**       | `supabase/migrations/` folder     |
| **Chat Widget**      | `components/chat/chat-widget.tsx` |

---

## 🎯 Next Steps

After setup is complete:

1. **Upload test document** at `/knowledge-base`
2. **Test chat** with questions from that document
3. **Configure suggested questions** for your tenants
4. **Add Knowledge Base link** to manager navigation

---

## 💡 Optional: Start Docling Locally

For document parsing (PDF, DOCX):

```powershell
cd d:\Projects\Web\HSA\services\docling
.\run.bat
```

Verify at http://localhost:8000/health

---

**Setup Complete!** 🎉
