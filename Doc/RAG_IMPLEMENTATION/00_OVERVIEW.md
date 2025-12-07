# 🧠 RAG Knowledge Base Implementation Guide

**Complete Guide for Implementing AI-Powered Knowledge Base with RAG**

**Project:** HSA Multi-Tenant Ticketing System  
**Feature:** Retrieval-Augmented Generation (RAG) for Customer Chatbot  
**Date:** December 2025  
**Estimated Time:** 16-24 hours

---

## 📑 Documentation Structure

| File                              | Content                                     |
| --------------------------------- | ------------------------------------------- |
| `00_PRE_DEVELOPMENT_CHECKLIST.md` | ⚠️ **READ FIRST** - Critical issues & setup |
| `00_OVERVIEW.md`                  | This file - Overview & Architecture         |
| `01_DATABASE.md`                  | Database migrations & functions             |
| `02_DOCLING_SERVICE.md`           | Docling setup & deployment                  |
| `03_EDGE_FUNCTIONS.md`            | Supabase Edge Functions                     |
| `04_API_ROUTES.md`                | Next.js API routes                          |
| `05_ADMIN_UI.md`                  | Knowledge base management UI                |
| `06_CHAT_WIDGET.md`               | Customer chat component                     |
| `07_DEPLOYMENT.md`                | Deployment & testing guide                  |

---

## 🎯 What is RAG?

**Retrieval-Augmented Generation (RAG)** enhances AI chatbots by:

1. **Retrieving** relevant information from a knowledge base
2. **Augmenting** the LLM prompt with this context
3. **Generating** accurate, company-specific responses

### Benefits for HSA

| Without RAG          | With RAG                  |
| -------------------- | ------------------------- |
| Generic AI responses | Company-specific answers  |
| No product knowledge | Knows your documentation  |
| Can't cite sources   | Provides references       |
| Same for all tenants | Per-tenant knowledge base |

---

## 🏗 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         HSA RAG ARCHITECTURE                                 │
└─────────────────────────────────────────────────────────────────────────────┘

                              INGESTION FLOW
                    (Manager uploads documentation)

   ┌─────────┐    ┌──────────────┐    ┌──────────────┐    ┌─────────────────┐
   │ Upload  │───▶│   Supabase   │───▶│   DOCLING    │───▶│ Gemini Embed    │
   │ PDF/DOC │    │   Storage    │    │  PDF → MD    │    │ text → vector   │
   └─────────┘    └──────────────┘    └──────────────┘    └────────┬────────┘
                                                                   │
                                                                   ▼
                                                          ┌─────────────────┐
                                                          │    pgvector     │
                                                          │ (per-tenant)    │
                                                          └─────────────────┘

                               QUERY FLOW
                    (Customer asks question)

   ┌──────────┐    ┌──────────────┐    ┌──────────────┐    ┌────────────────┐
   │ Customer │───▶│ Embed Query  │───▶│  pgvector    │───▶│Gemini + Context│
   │ Question │    │   (Gemini)   │    │  Search      │    │                │
   └──────────┘    └──────────────┘    └──────────────┘    └───────┬────────┘
                                                                   │
                                                                   ▼
                                                          ┌────────────────┐
                                                          │ Answer + Sources│
                                                          └────────────────┘
```

---

## 📦 Components Required

### 1. Vector Database (pgvector)

- Built into Supabase Pro
- Stores 768-dimension embeddings (Gemini)
- Per-tenant schema isolation

### 2. Document Parser (Docling)

- Converts PDF, DOCX, PPTX → Markdown
- Self-hosted Python service
- OCR support for scanned documents

### 3. Embedding Model (Gemini)

- `text-embedding-004` (768 dimensions)
- Converts text → vectors
- $0.02 / 1M tokens

### 4. LLM (Gemini 1.5 Flash)

- Generates responses with context
- Your existing `ai-chat` function enhanced
- Used with retrieved knowledge

---

## 🔄 Data Flow Diagrams

### Ingestion Pipeline

```
┌────────────┐
│   Upload   │  Supported: PDF, DOCX, PPTX, HTML, Images
│   File     │
└─────┬──────┘
      │
      ▼
┌────────────┐
│  Supabase  │  Path: tenant/{id}/knowledge/{file}
│  Storage   │
└─────┬──────┘
      │
      ▼
┌────────────────────────────────────────────────────────────────┐
│                      DOCLING SERVICE                            │
│                                                                 │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────────────┐   │
│  │ Document    │──▶│ Layout      │──▶│ Export to           │   │
│  │ Detection   │   │ Analysis    │   │ Markdown            │   │
│  │             │   │ • Headers   │   │                     │   │
│  │ • PDF       │   │ • Tables    │   │ Clean, structured   │   │
│  │ • OCR       │   │ • Lists     │   │ text output         │   │
│  └─────────────┘   └─────────────┘   └─────────────────────┘   │
└────────────────────────────────────────┬───────────────────────┘
                                         │
                                         ▼
┌────────────────────────────────────────────────────────────────┐
│                      CHUNKING                                   │
│                                                                 │
│  Split by sections/paragraphs                                   │
│  • Max: 500 tokens (~2000 chars)                                │
│  • Overlap: 50 tokens                                           │
│  • Min: 100 tokens (filter noise)                               │
│                                                                 │
│  # Product Guide                                                │
│  ## Getting Started  ──────▶  Chunk 1                           │
│  ## Account Setup    ──────▶  Chunk 2                           │
│  ## Troubleshooting  ──────▶  Chunk 3                           │
└────────────────────────────────────────┬───────────────────────┘
                                         │
                                         ▼
┌────────────────────────────────────────────────────────────────┐
│                   GEMINI EMBEDDINGS                             │
│                                                                 │
│  Model: text-embedding-004                                  │
│  Dimensions: 768                                               │
│                                                                 │
│  "To begin using..." → [0.0231, -0.0142, 0.0089, ...]          │
└────────────────────────────────────────┬───────────────────────┘
                                         │
                                         ▼
┌────────────────────────────────────────────────────────────────┐
│                      PGVECTOR                                   │
│                   (Per-Tenant Schema)                           │
│                                                                 │
│  tenant_acme.knowledge_embeddings                               │
│  ┌────────┬────────────┬──────────────────────────────────┐    │
│  │ id     │ chunk_text │ embedding                        │    │
│  ├────────┼────────────┼──────────────────────────────────┤    │
│  │ uuid-1 │ "To begin" │ [0.0231, -0.0142, ...]           │    │
│  │ uuid-2 │ "Create.." │ [0.0156, 0.0234, ...]            │    │
│  └────────┴────────────┴──────────────────────────────────┘    │
└────────────────────────────────────────────────────────────────┘
```

### Query Pipeline

```
Customer: "How do I reset my password?"
                    │
                    ▼
┌────────────────────────────────────────────────────────────────┐
│ STEP 1: EMBED QUERY                                            │
│                                                                │
│  "How do I reset my password?"                                 │
│              │                                                 │
│              ▼                                                 │
│  Gemini text-embedding-004                                      │
│              │                                                 │
│              ▼                                                 │
│  [0.0312, -0.0198, 0.0267, ...] (768 dims)                    │
└────────────────────────────────────────┬───────────────────────┘
                                         │
                                         ▼
┌────────────────────────────────────────────────────────────────┐
│ STEP 2: VECTOR SIMILARITY SEARCH                               │
│                                                                │
│  SELECT chunk_text, 1 - (embedding <=> query) as similarity    │
│  FROM tenant_acme.knowledge_embeddings                         │
│  WHERE similarity > 0.7                                        │
│  ORDER BY similarity DESC                                      │
│  LIMIT 5                                                       │
│                                                                │
│  Results:                                                      │
│  ┌─────────┬──────────────────────────────────────────────┐   │
│  │ 0.92    │ "To reset password, click Forgot Password..."│   │
│  │ 0.87    │ "Password requirements: min 8 chars..."      │   │
│  │ 0.81    │ "If you don't receive reset email..."        │   │
│  └─────────┴──────────────────────────────────────────────┘   │
└────────────────────────────────────────┬───────────────────────┘
                                         │
                                         ▼
┌────────────────────────────────────────────────────────────────┐
│ STEP 3: AUGMENTED PROMPT                                       │
│                                                                │
│  SYSTEM: You are support assistant for ACME Corp.              │
│                                                                │
│  KNOWLEDGE BASE CONTEXT:                                       │
│  [Source: Password Guide]                                      │
│  To reset password, click Forgot Password on login page...     │
│                                                                │
│  [Source: Account Security]                                    │
│  Password requirements: minimum 8 characters...                │
│                                                                │
│  USER: How do I reset my password?                             │
└────────────────────────────────────────┬───────────────────────┘
                                         │
                                         ▼
┌────────────────────────────────────────────────────────────────┐
│ STEP 4: GEMINI RESPONSE                                         │
│                                                                │
│  "To reset your password:                                      │
│   1. Go to login page                                          │
│   2. Click 'Forgot Password'                                   │
│   3. Enter your email                                          │
│   4. Check inbox for reset link                                │
│                                                                │
│   Note: New password must be 8+ chars with uppercase,          │
│   number, and special character.                               │
│                                                                │
│   📚 Sources: Password Guide, Account Security"                │
└────────────────────────────────────────────────────────────────┘
```

---

## 💰 Cost Analysis

| Service               | Cost                | Notes                 |
| --------------------- | ------------------- | --------------------- |
| **Supabase Pro**      | $25/mo              | Includes pgvector     |
| **Gemini Embeddings** | Free tier           | Included in API quota |
| **Gemini 1.5 Flash**  | Free tier available | Included in API quota |
| **Docling Host**      | $5-10/mo            | Railway/Render        |
| **Total Estimated**   | **~$35-45/mo**      | For moderate usage    |

### Cost Optimization Tips

1. **Cache embeddings** - Don't re-embed unchanged content
2. **Use Gemini Flash** for simple queries
3. **Limit history** to last 10 messages
4. **Batch embedding requests**

---

## ✅ Implementation Checklist

```
□ Phase 1: Database (2-3 hours)
  □ Enable pgvector extension
  □ Create knowledge_articles table
  □ Create knowledge_embeddings table
  □ Create chat tables
  □ Create RPC functions
  □ Add to template schema

□ Phase 2: Docling Service (2-3 hours)
  □ Create Dockerfile
  □ Create FastAPI service
  □ Deploy to Railway/Render
  □ Test document parsing

□ Phase 3: Edge Functions (4-6 hours)
  □ generate-embedding function
  □ ingest-document function
  □ knowledge-search function
  □ ai-chat-rag function

□ Phase 4: API Routes (2-3 hours)
  □ POST /api/knowledge/upload
  □ GET /api/knowledge/articles
  □ POST /api/chat

□ Phase 5: Admin UI (4-6 hours)
  □ Knowledge base page
  □ Upload component
  □ Article list
  □ Article editor

□ Phase 6: Chat Widget (3-4 hours)
  □ Chat bubble component
  □ Chat window
  □ Message display
  □ Source citations

□ Phase 7: Testing (2-3 hours)
  □ Upload test documents
  □ Test search accuracy
  □ Test chat responses
```

---

## 🔗 Integration with Existing Project

This documentation is designed to integrate with your existing HSA codebase:

| Existing Pattern              | RAG Uses Same |
| ----------------------------- | ------------- |
| `createSupabaseAdminClient()` | ✅ Yes        |
| `withSchemaContext()` wrapper | ✅ Yes        |
| Inline CORS in edge functions | ✅ Yes        |
| `conversation_id` in chat     | ✅ Yes        |
| Multi-tenant schema isolation | ✅ Yes        |

### Extends Existing Functions

- `ai-chat/index.ts` → New `ai-chat-rag/index.ts` adds KB search
- Existing chat tables → New `knowledge_articles`, `knowledge_embeddings`

---

## 🚀 Quick Start

1. **Apply database migration** → See `01_DATABASE.md`
2. **Deploy Docling service** → See `02_DOCLING_SERVICE.md`
3. **Deploy edge functions** → See `03_EDGE_FUNCTIONS.md`
4. **Create API routes** → See `04_API_ROUTES.md`
5. **Build Admin UI** → See `05_ADMIN_UI.md`
6. **Add Chat Widget** → See `06_CHAT_WIDGET.md`

---

## 🔐 Security Considerations

- **API Keys:** Store in Supabase secrets, never in code
- **Tenant Isolation:** All queries scoped to tenant schema
- **Rate Limiting:** Limit chat requests per user
- **Content Filtering:** Sanitize uploaded documents
- **Access Control:** Only managers can upload KB articles

---

**Next:** [01_DATABASE.md](./01_DATABASE.md) - Database setup and migrations
