import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

interface SearchRequest {
  query: string
  tenant_id: string
  match_count?: number
  match_threshold?: number
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { 
      query, 
      tenant_id, 
      match_count = 5, 
      match_threshold = 0.7 
    }: SearchRequest = await req.json()

    if (!query || !tenant_id) {
      throw new Error('Query and tenant_id required')
    }

    // 1. Generate embedding for the query using Gemini
    const embResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: { parts: [{ text: query }] },
        }),
      }
    )

    if (!embResponse.ok) {
      throw new Error(`Gemini embedding failed: ${await embResponse.text()}`)
    }

    const embData = await embResponse.json()
    const queryEmbedding = embData.embedding.values

    // 2. Search knowledge base via RPC
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    
    const { data: matches, error } = await supabase.rpc('search_knowledge_base', {
      p_tenant_id: tenant_id,
      p_query_embedding: JSON.stringify(queryEmbedding),
      p_match_count: match_count,
      p_match_threshold: match_threshold,
    })

    if (error) throw new Error(`Search failed: ${error.message}`)

    return new Response(
      JSON.stringify({ 
        matches: matches || [],
        query,
        match_count: matches?.length || 0
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Search error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
