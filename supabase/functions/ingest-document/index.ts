import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')!
const DOCLING_SERVICE_URL = Deno.env.get('DOCLING_SERVICE_URL') || ''
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

interface IngestRequest {
  file_path: string
  tenant_id: string
  article_title: string
  category?: string
  tags?: string[]
  user_id: string
}

// Chunk text by paragraphs/sections (optimized for Gemini)
function chunkText(text: string, maxChars = 2000): string[] {
  const sections = text.split(/(?=^#{1,3}\s)/m)
  const chunks: string[] = []

  for (const section of sections) {
    if (section.length > maxChars) {
      // Split long sections by paragraphs
      const paragraphs = section.split(/\n\n+/)
      let current = ''
      
      for (const para of paragraphs) {
        if ((current + para).length > maxChars) {
          if (current.trim()) chunks.push(current.trim())
          current = para
        } else {
          current += '\n\n' + para
        }
      }
      if (current.trim()) chunks.push(current.trim())
    } else if (section.trim()) {
      chunks.push(section.trim())
    }
  }
  
  // Filter out very small chunks (< 100 chars)
  return chunks.filter(c => c.length > 100)
}

// Generate embedding using Gemini
async function generateEmbedding(text: string): Promise<number[]> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${GEMINI_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'models/text-embedding-004',
        content: { parts: [{ text }] },
      }),
    }
  )
  
  if (!response.ok) {
    throw new Error(`Gemini embedding failed: ${await response.text()}`)
  }
  
  const data = await response.json()
  return data.embedding.values
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { file_path, tenant_id, article_title, category, tags, user_id }: IngestRequest = await req.json()
    
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // 1. Download file from Storage
    const { data: fileData, error: dlErr } = await supabase.storage
      .from('knowledge')
      .download(file_path)
    
    if (dlErr) throw new Error(`Download failed: ${dlErr.message}`)

    let markdown: string
    let metadata: any = {}

    // 2. Parse document (via Docling if available, otherwise handle text directly)
    if (DOCLING_SERVICE_URL) {
      const formData = new FormData()
      formData.append('file', fileData, file_path.split('/').pop())

      const docResponse = await fetch(`${DOCLING_SERVICE_URL}/parse`, {
        method: 'POST',
        body: formData,
      })
      
      const docResult = await docResponse.json()
      if (!docResult.success) {
        throw new Error(docResult.error || 'Document parsing failed')
      }
      markdown = docResult.markdown
      metadata = docResult.metadata || {}
    } else {
      // Fallback: treat as plain text if no Docling service
      markdown = await fileData.text()
      metadata = { 
        filename: file_path.split('/').pop(),
        file_type: fileData.type || 'text/plain',
        size: fileData.size
      }
    }

    // 3. Create article record
    const { data: article, error: artErr } = await supabase.rpc('create_knowledge_article', {
      p_tenant_id: tenant_id,
      p_title: article_title,
      p_content: markdown,
      p_category: category || null,
      p_tags: tags || [],
      p_source_file_path: file_path,
      p_source_file_name: metadata?.filename || file_path.split('/').pop(),
      p_source_file_type: metadata?.file_type,
      p_metadata: metadata || {},
      p_user_id: user_id,
    })
    
    if (artErr) throw new Error(`Create article failed: ${artErr.message}`)
    if (!article.success) throw new Error(article.error)

    // 4. Chunk the content
    const chunks = chunkText(markdown)
    console.log(`Created ${chunks.length} chunks from document`)

    // 5. Generate embeddings for each chunk (Gemini 768 dimensions)
    const embeddings = []
    for (let i = 0; i < chunks.length; i++) {
      const embedding = await generateEmbedding(chunks[i])
      embeddings.push({
        chunk_index: i,
        chunk_text: chunks[i],
        embedding: JSON.stringify(embedding),
        chunk_tokens: Math.ceil(chunks[i].length / 4), // Rough token estimate
      })
    }

    // 6. Store embeddings
    const { data: stored, error: storeErr } = await supabase.rpc('store_knowledge_embeddings', {
      p_tenant_id: tenant_id,
      p_article_id: article.id,
      p_embeddings: embeddings,
    })
    
    if (storeErr) throw new Error(`Store embeddings failed: ${storeErr.message}`)

    return new Response(
      JSON.stringify({
        success: true,
        article_id: article.id,
        chunks_created: chunks.length,
        title: article.title,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Ingest error:', error)
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
