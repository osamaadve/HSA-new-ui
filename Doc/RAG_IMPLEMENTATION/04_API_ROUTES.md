# 🛣️ API Routes

**Step 4 of 7** | Estimated Time: 2-3 hours

> **Note:** These routes follow your existing patterns using `withSchemaContext` and `createSupabaseAdminClient`.

---

## Routes to Create

| Route                          | Method         | Purpose         |
| ------------------------------ | -------------- | --------------- |
| `/api/knowledge/upload`        | POST           | Upload document |
| `/api/knowledge/articles`      | GET            | List articles   |
| `/api/knowledge/articles/[id]` | GET/PUT/DELETE | Manage article  |
| `/api/chat/rag`                | POST           | Chat with RAG   |

---

## 1. Upload Document

Create: `apps/admin/app/api/knowledge/upload/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase";
import { withSchemaContext } from "@/lib/api/with-schema-context";

// POST - Upload and ingest document
export const POST = withSchemaContext(
  async (request, context) => {
    try {
      const supabase = createSupabaseAdminClient();

      if (!context.tenantId || !context.userId) {
        return NextResponse.json(
          { error: "Tenant and user context required" },
          { status: 400 }
        );
      }

      // Parse form data
      const formData = await request.formData();
      const file = formData.get("file") as File;
      const title = formData.get("title") as string;
      const category = formData.get("category") as string | null;
      const tags = formData.get("tags") as string | null;

      if (!file || !title) {
        return NextResponse.json(
          { error: "File and title required" },
          { status: 400 }
        );
      }

      // Upload to Storage
      const fileName = `${Date.now()}-${file.name}`;
      const filePath = `tenant/${context.tenantId}/knowledge/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("knowledge")
        .upload(filePath, file);

      if (uploadError) {
        return NextResponse.json(
          { error: uploadError.message },
          { status: 500 }
        );
      }

      // Trigger ingestion via Edge Function
      const { data, error } = await supabase.functions.invoke(
        "ingest-document",
        {
          body: {
            file_path: filePath,
            tenant_id: context.tenantId,
            article_title: title,
            category: category || undefined,
            tags: tags ? tags.split(",").map((t) => t.trim()) : [],
            user_id: context.userId,
          },
        }
      );

      if (error) {
        console.error("Ingestion error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        article_id: data.article_id,
        chunks_created: data.chunks_created,
      });
    } catch (error: any) {
      console.error("Upload API error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  },
  {
    requireContext: true,
    validate: false,
    allowedRoles: ["system_admin", "support_manager"], // Only managers can upload KB
  }
);
```

---

## 2. List Articles

Create: `apps/admin/app/api/knowledge/articles/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase";
import { withSchemaContext } from "@/lib/api/with-schema-context";

// GET - List knowledge articles
export const GET = withSchemaContext(
  async (request, context) => {
    try {
      const supabase = createSupabaseAdminClient();

      if (!context.tenantId) {
        return NextResponse.json(
          { error: "Tenant context required" },
          { status: 400 }
        );
      }

      const { searchParams } = new URL(request.url);
      const category = searchParams.get("category");
      const search = searchParams.get("search");
      const limit = parseInt(searchParams.get("limit") || "50");
      const offset = parseInt(searchParams.get("offset") || "0");

      const { data, error } = await supabase.rpc("list_knowledge_articles", {
        p_tenant_id: context.tenantId,
        p_category: category,
        p_search: search,
        p_include_unpublished: context.userRole !== "customer",
        p_limit: limit,
        p_offset: offset,
      });

      if (error) {
        console.error("Error fetching articles:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ articles: data || [] });
    } catch (error: any) {
      console.error("Knowledge articles API error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  },
  {
    requireContext: true,
    validate: false,
    allowedRoles: [
      "system_admin",
      "support_manager",
      "support_agent",
      "customer",
    ],
  }
);
```

---

## 3. Single Article Operations

Create: `apps/admin/app/api/knowledge/articles/[id]/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase";
import { withSchemaContext } from "@/lib/api/with-schema-context";

// GET - Get single article
export const GET = withSchemaContext(
  async (request, context, { params }) => {
    try {
      const supabase = createSupabaseAdminClient();

      const { data, error } = await supabase.rpc("get_knowledge_article", {
        p_tenant_id: context.tenantId,
        p_article_id: params.id,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      if (!data.success) {
        return NextResponse.json({ error: data.error }, { status: 404 });
      }

      return NextResponse.json(data.article);
    } catch (error: any) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  },
  {
    requireContext: true,
    validate: false,
    allowedRoles: ["system_admin", "support_manager", "support_agent"],
  }
);

// PUT - Update article
export const PUT = withSchemaContext(
  async (request, context, { params }) => {
    try {
      const supabase = createSupabaseAdminClient();
      const updates = await request.json();

      const { data, error } = await supabase.rpc("update_knowledge_article", {
        p_tenant_id: context.tenantId,
        p_article_id: params.id,
        p_updates: updates,
        p_user_id: context.userId,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json(data);
    } catch (error: any) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  },
  {
    requireContext: true,
    validate: false,
    allowedRoles: ["system_admin", "support_manager"],
  }
);

// DELETE - Delete article
export const DELETE = withSchemaContext(
  async (request, context, { params }) => {
    try {
      const supabase = createSupabaseAdminClient();

      const { data, error } = await supabase.rpc("delete_knowledge_article", {
        p_tenant_id: context.tenantId,
        p_article_id: params.id,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json(data);
    } catch (error: any) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  },
  {
    requireContext: true,
    validate: false,
    allowedRoles: ["system_admin", "support_manager"],
  }
);
```

---

## 4. RAG Chat API

Create: `apps/admin/app/api/chat/rag/route.ts`

> **Note:** This extends your existing `/api/chat` endpoint. Create as a separate route to preserve backward compatibility with your existing `ai-chat` function.

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase";
import { withSchemaContext } from "@/lib/api/with-schema-context";

// POST - Chat with RAG (Knowledge Base enhanced)
export const POST = withSchemaContext(
  async (request, context) => {
    try {
      const supabase = createSupabaseAdminClient();

      if (!context.tenantId || !context.userId) {
        return NextResponse.json(
          { error: "Tenant and user context required" },
          { status: 400 }
        );
      }

      const { message, conversation_id, ticket_id } = await request.json();

      if (!message) {
        return NextResponse.json(
          { error: "Message required" },
          { status: 400 }
        );
      }

      // Call RAG-enhanced chat function
      const { data, error } = await supabase.functions.invoke("ai-chat-rag", {
        body: {
          message,
          tenant_id: context.tenantId,
          conversation_id, // Match existing ai-chat pattern
          ticket_id,
          user_id: context.userId,
          context: {
            user_role: context.userRole,
          },
        },
      });

      if (error) {
        console.error("RAG chat error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json(data);
    } catch (error: any) {
      console.error("Chat API error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  },
  {
    requireContext: true,
    validate: false,
    allowedRoles: [
      "system_admin",
      "support_manager",
      "support_agent",
      "customer",
    ],
  }
);
```

---

## Storage Bucket Setup

Create the storage bucket in Supabase Dashboard or via migration:

```sql
-- Create storage bucket for knowledge base files
INSERT INTO storage.buckets (id, name, public)
VALUES ('knowledge', 'knowledge', false)
ON CONFLICT (id) DO NOTHING;

-- RLS policy for knowledge bucket
CREATE POLICY "Tenant users can upload knowledge files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'knowledge' AND
  (storage.foldername(name))[1] = 'tenant' AND
  (storage.foldername(name))[2] = (
    SELECT tenant_id::text FROM public.user_profiles
    WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Tenant users can read knowledge files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'knowledge' AND
  (storage.foldername(name))[1] = 'tenant' AND
  (storage.foldername(name))[2] = (
    SELECT tenant_id::text FROM public.user_profiles
    WHERE user_id = auth.uid()
  )
);
```

---

**Next:** [05_ADMIN_UI.md](./05_ADMIN_UI.md) - Knowledge base management UI
