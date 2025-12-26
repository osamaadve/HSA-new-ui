import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

interface ChatRequest {
  message: string
  tenant_id: string
  session_id?: string
  ticket_id?: string
  user_id: string
  context?: {
    tenant_name?: string
    user_role?: string
  }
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
  
  if (!response.ok) throw new Error(`Embedding failed: ${await response.text()}`)
  const data = await response.json()
  return data.embedding.values
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { 
      message, 
      tenant_id, 
      session_id, 
      ticket_id, 
      user_id,
      context 
    }: ChatRequest = await req.json()

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // 1. Get or create session
    let currentSessionId = session_id
    if (!currentSessionId) {
      const { data: newSession, error: sessErr } = await supabase.rpc('create_chat_session', {
        p_tenant_id: tenant_id,
        p_user_id: user_id,
        p_ticket_id: ticket_id || null,
      })
      if (sessErr) throw new Error(`Session creation failed: ${sessErr.message}`)
      currentSessionId = newSession?.session_id
    }

    // 2. Get tenant info
    const { data: tenant } = await supabase
      .from('tenants')
      .select('name, subdomain')
      .eq('id', tenant_id)
      .single()

    // 3. Search knowledge base with query embedding
    const queryEmbedding = await generateEmbedding(message)
    
    const { data: matches, error: searchErr } = await supabase.rpc('search_knowledge_base', {
      p_tenant_id: tenant_id,
      p_query_embedding: JSON.stringify(queryEmbedding),
      p_match_count: 5,
      p_match_threshold: 0.7,
    })

    // 4. Get chat history
    const { data: history } = await supabase.rpc('get_chat_history', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_limit: 10,
    })

    // 5. Build knowledge context from matches
    const knowledgeContext = matches?.length > 0
      ? `\nRELEVANT KNOWLEDGE BASE:\n${matches.map((m: any, i: number) => 
          `[${i + 1}. ${m.article_title}]\n${m.chunk_text}`
        ).join('\n\n')}\n`
      : ''

    // 6. Build conversation history for Gemini (reverse since get_chat_history returns DESC)
    const conversationHistory = (history || [])
      .slice()
      .reverse()
      .map((h: any) => ({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: h.content }]
      }))

    // 7. Build system instruction
    const systemInstruction = `You are a helpful support assistant for ${tenant?.name || context?.tenant_name || 'our company'}.
${knowledgeContext}
INSTRUCTIONS:
- Answer using knowledge base when relevant
- Cite sources: "According to [Source]..."
- If unsure, offer to create a support ticket
- Be helpful, professional, and concise
- Respond in the same language as the user's message`

    // 8. Call Gemini for response
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [
            ...conversationHistory,
            { role: 'user', parts: [{ text: message }] }
          ],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1000,
          },
        }),
      }
    )

    if (!geminiResponse.ok) {
      throw new Error(`Gemini API error: ${await geminiResponse.text()}`)
    }

    const geminiData = await geminiResponse.json()
    const assistantMessage = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || 
      'Sorry, I could not generate a response.'

    // 9. Build sources for storage
    const sources = matches?.map((m: any) => ({
      article_id: m.article_id,
      title: m.article_title,
      similarity: m.similarity,
    })) || []

    // 10. Store user message
    await supabase.rpc('store_chat_message', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: 'user',
      p_content: message,
    })

    // 11. Store assistant response
    await supabase.rpc('store_chat_message', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: 'assistant',
      p_content: assistantMessage,
      p_sources: sources.length > 0 ? sources : null,
    })

    return new Response(
      JSON.stringify({
        message: assistantMessage,
        sources,
        session_id: currentSessionId,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Chat RAG error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
