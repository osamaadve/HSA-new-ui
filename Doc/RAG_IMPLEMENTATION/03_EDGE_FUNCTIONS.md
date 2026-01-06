# ⚡ Edge Functions for RAG

**Step 3 of 7** | Estimated Time: 4-6 hours

> **Note:** These functions follow your existing patterns from `ai-chat/index.ts` - inline CORS headers, same Supabase client setup.

---

## Functions to Create

| Function             | Purpose                                             |
| -------------------- | --------------------------------------------------- |
| `generate-embedding` | Convert text → vector                               |
| `ingest-document`    | Full pipeline: Docling → Chunk → Embed → Store      |
| `knowledge-search`   | Vector similarity search                            |
| `ai-chat-rag`        | Enhanced chat with RAG (extends existing `ai-chat`) |

---

## Existing Functions Reference

Your project already has these edge functions:

- `ai-chat` - Basic Gemini chat (will extend this pattern)
- `auto-assignment` - Ticket auto-assignment
- `sla-management` - SLA tracking
- `provision-tenant` - Tenant provisioning

---

## CORS Headers Pattern

Your existing functions use inline CORS headers (same pattern as `ai-chat/index.ts`):

```typescript
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};
```

---

## 1. Generate Embedding

Create: `supabase/functions/generate-embedding/index.ts`

```typescript
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY")!;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { text } = await req.json();
    if (!text) throw new Error("Text required");

    const isArray = Array.isArray(text);
    const texts = isArray ? text : [text];

    // Gemini embedding API endpoint
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: { parts: [{ text: texts[0] }] },
        }),
      }
    );

    if (!response.ok) throw new Error(await response.text());

    const data = await response.json();

    // For single text
    if (!isArray) {
      return new Response(
        JSON.stringify({
          embedding: data.embedding.values,
          dimensions: 768,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // For batch - make multiple requests
    const embeddings = await Promise.all(
      texts.map(async (t: string) => {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "models/text-embedding-004",
              content: { parts: [{ text: t }] },
            }),
          }
        );
        const d = await res.json();
        return d.embedding.values;
      })
    );

    return new Response(JSON.stringify({ embeddings, dimensions: 768 }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
```

---

## 2. Ingest Document

Create: `supabase/functions/ingest-document/index.ts`

```typescript
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY")!;
const DOCLING_SERVICE_URL = Deno.env.get("DOCLING_SERVICE_URL")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface IngestRequest {
  file_path: string;
  tenant_id: string;
  article_title: string;
  category?: string;
  tags?: string[];
  user_id: string;
}

// Chunk markdown by sections
function chunkMarkdown(markdown: string, maxTokens = 500): string[] {
  const sections = markdown.split(/(?=^#{1,3}\s)/m);
  const chunks: string[] = [];

  for (const section of sections) {
    if (section.length > maxTokens * 4) {
      const paragraphs = section.split(/\n\n+/);
      let current = "";
      for (const para of paragraphs) {
        if ((current + para).length > maxTokens * 4) {
          if (current) chunks.push(current.trim());
          current = para;
        } else {
          current += "\n\n" + para;
        }
      }
      if (current) chunks.push(current.trim());
    } else if (section.trim()) {
      chunks.push(section.trim());
    }
  }
  return chunks.filter((c) => c.length > 100);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const {
      file_path,
      tenant_id,
      article_title,
      category,
      tags,
      user_id,
    }: IngestRequest = await req.json();
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Download file from Storage
    const { data: fileData, error: dlErr } = await supabase.storage
      .from("knowledge")
      .download(file_path);
    if (dlErr) throw dlErr;

    // 2. Send to Docling
    const formData = new FormData();
    formData.append("file", fileData, file_path.split("/").pop());

    const docResponse = await fetch(`${DOCLING_SERVICE_URL}/parse`, {
      method: "POST",
      body: formData,
    });
    const { markdown, metadata, success, error } = await docResponse.json();
    if (!success) throw new Error(error || "Docling failed");

    // 3. Create article record
    const { data: article, error: artErr } = await supabase.rpc(
      "create_knowledge_article",
      {
        p_tenant_id: tenant_id,
        p_title: article_title,
        p_content: markdown,
        p_category: category || null,
        p_tags: tags || [],
        p_source_file_path: file_path,
        p_source_file_name: metadata?.filename,
        p_source_file_type: metadata?.file_type,
        p_metadata: metadata || {},
        p_user_id: user_id,
      }
    );
    if (artErr) throw artErr;
    if (!article.success) throw new Error(article.error);

    // 4. Chunk the markdown
    const chunks = chunkMarkdown(markdown);

    // 5. Generate embeddings using Gemini
    const embeddings = await Promise.all(
      chunks.map(async (chunk, index) => {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "models/text-embedding-004",
              content: { parts: [{ text: chunk }] },
            }),
          }
        );
        const data = await resp.json();
        return {
          chunk_index: index,
          chunk_text: chunk,
          embedding: JSON.stringify(data.embedding.values),
          chunk_tokens: Math.ceil(chunk.length / 4),
        };
      })
    );

    // 6. Store embeddings
    const { data: stored, error: storeErr } = await supabase.rpc(
      "store_knowledge_embeddings",
      {
        p_tenant_id: tenant_id,
        p_article_id: article.id,
        p_embeddings: embeddings,
      }
    );
    if (storeErr) throw storeErr;

    return new Response(
      JSON.stringify({
        success: true,
        article_id: article.id,
        chunks_created: chunks.length,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Ingest error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
```

---

## 3. Knowledge Search

Create: `supabase/functions/knowledge-search/index.ts`

```typescript
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const {
      query,
      tenant_id,
      match_count = 5,
      match_threshold = 0.7,
    } = await req.json();

    // Generate query embedding using Gemini
    const embResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: { parts: [{ text: query }] },
        }),
      }
    );
    const embData = await embResponse.json();
    const queryEmbedding = embData.embedding.values;

    // Search knowledge base
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: matches, error } = await supabase.rpc(
      "search_knowledge_base",
      {
        p_tenant_id: tenant_id,
        p_query_embedding: JSON.stringify(queryEmbedding),
        p_match_count: match_count,
        p_match_threshold: match_threshold,
      }
    );
    if (error) throw error;

    return new Response(JSON.stringify({ matches }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
```

---

## 4. AI Chat with RAG

Create: `supabase/functions/ai-chat-rag/index.ts`

```typescript
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface ChatRequest {
  message: string;
  tenant_id: string;
  session_id?: string;
  ticket_id?: string;
  user_id: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { message, tenant_id, session_id, ticket_id, user_id }: ChatRequest =
      await req.json();
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Get or create session
    let currentSessionId = session_id;
    if (!currentSessionId) {
      const { data: newSession } = await supabase.rpc("create_chat_session", {
        p_tenant_id: tenant_id,
        p_user_id: user_id,
        p_ticket_id: ticket_id,
      });
      currentSessionId = newSession?.session_id;
    }

    // 2. Get tenant info
    const { data: tenant } = await supabase
      .from("tenants")
      .select("name, subdomain")
      .eq("id", tenant_id)
      .single();

    // 3. Search knowledge base
    const searchResp = await fetch(
      `${SUPABASE_URL}/functions/v1/knowledge-search`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: message, tenant_id, match_count: 5 }),
      }
    );
    const { matches } = await searchResp.json();

    // 4. Get chat history
    const { data: history } = await supabase.rpc("get_chat_history", {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_limit: 10,
    });

    // 5. Build knowledge context
    const knowledgeContext =
      matches?.length > 0
        ? `\nRELEVANT KNOWLEDGE BASE:\n${matches
            .map(
              (m: any, i: number) =>
                `[${i + 1}. ${m.article_title}]\n${m.chunk_text}`
            )
            .join("\n\n")}\n`
        : "";

    // 6. Build system prompt
    const systemPrompt = `You are a helpful support assistant for ${
      tenant?.name || "our company"
    }.
${knowledgeContext}
INSTRUCTIONS:
- Answer using knowledge base when relevant
- Cite sources: "According to [Source]..."
- If unsure, offer to escalate to human support
- Be helpful and professional
- Keep responses concise`;

    // 7. Build messages
    const messages = [
      { role: "system", content: systemPrompt },
      ...(history?.map((h: any) => ({ role: h.role, content: h.content })) ||
        []),
      { role: "user", content: message },
    ];

    // 8. Generate response using Gemini
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [
            ...(history?.map((h: any) => ({
              role: h.role === "user" ? "user" : "model",
              parts: [{ text: h.content }],
            })) || []),
            { role: "user", parts: [{ text: message }] },
          ],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1000,
          },
        }),
      }
    );
    const geminiData = await geminiResponse.json();
    const assistantMessage =
      geminiData.candidates?.[0]?.content?.parts?.[0]?.text ||
      "Sorry, I could not generate a response.";

    // 9. Store messages
    const sources = matches?.map((m: any) => ({
      article_id: m.article_id,
      title: m.article_title,
      similarity: m.similarity,
    }));

    await supabase.rpc("store_chat_message", {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: "user",
      p_content: message,
    });

    await supabase.rpc("store_chat_message", {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: "assistant",
      p_content: assistantMessage,
      p_sources: sources,
    });

    return new Response(
      JSON.stringify({
        message: assistantMessage,
        sources: sources || [],
        session_id: currentSessionId,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Chat error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
```

---

## Deploy Functions

```bash
# Set secrets
supabase secrets set GEMINI_API_KEY=sk-...
supabase secrets set DOCLING_SERVICE_URL=https://your-docling.railway.app

# Deploy all functions
supabase functions deploy generate-embedding
supabase functions deploy ingest-document
supabase functions deploy knowledge-search
supabase functions deploy ai-chat-rag
```

---

## Test Functions

```bash
# Test embedding
curl -X POST https://your-project.supabase.co/functions/v1/generate-embedding \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"text": "How do I reset my password?"}'

# Test knowledge search
curl -X POST https://your-project.supabase.co/functions/v1/knowledge-search \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"query": "password reset", "tenant_id": "your-tenant-id"}'
```

---

**Next:** [04_API_ROUTES.md](./04_API_ROUTES.md) - Next.js API routes
