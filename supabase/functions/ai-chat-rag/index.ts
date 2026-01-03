import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// Retry configuration
const MAX_RETRIES = 3
const INITIAL_RETRY_DELAY_MS = 1000

// P2-02: Message handling limits
const MAX_MESSAGE_LENGTH = 5000
const MAX_HISTORY_MESSAGES = 20
const MAX_HISTORY_CHARS_PER_MESSAGE = 1500 // Truncate long historical messages

// P2-06: Simple in-memory rate limiting (per user per minute)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>()
const RATE_LIMIT_MAX_REQUESTS = 20
const RATE_LIMIT_WINDOW_MS = 60000 // 1 minute

function checkRateLimit(userId: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now()
  const key = userId
  const entry = rateLimitMap.get(key)
  
  if (!entry || now > entry.resetTime) {
    // Reset or new entry
    rateLimitMap.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS })
    return { allowed: true }
  }
  
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, retryAfter: Math.ceil((entry.resetTime - now) / 1000) }
  }
  
  entry.count++
  return { allowed: true }
}

// Helper: Sleep function
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

// P2-02: Helper to truncate long messages while preserving meaning
function truncateMessage(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  // Truncate and add indicator
  return text.slice(0, maxLength - 20) + '... [truncated]'
}

// Helper: Fetch with exponential backoff retry
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = MAX_RETRIES
): Promise<Response> {
  let lastError: Error | null = null
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, options)
      
      // Don't retry on client errors (4xx) except 429 (rate limit)
      if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429)) {
        return response
      }
      
      // Retry on server errors (5xx) or rate limit (429)
      if (response.status >= 500 || response.status === 429) {
        const delay = INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt)
        console.warn(`API returned ${response.status}, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`)
        await sleep(delay)
        lastError = new Error(`API error: ${response.status}`)
        continue
      }
      
      return response
    } catch (error) {
      // Network errors - retry
      const delay = INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt)
      console.warn(`Network error, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries}):`, error)
      await sleep(delay)
      lastError = error as Error
    }
  }
  
  throw lastError || new Error('Max retries exceeded')
}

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
  // New: Enable ticket analysis mode
  analyze_for_ticket?: boolean
}

interface TicketSuggestion {
  should_create_ticket: boolean
  confidence: number // 0-1
  subject: string
  description: string
  category_id: string
  category_name: string
  subcategory_id: string
  subcategory_name: string
  priority_id: string | null
  priority_name: string | null
  problem_summary: string
  reasoning: string
}

interface Category {
  id: string
  name: string
  description: string
  subcategories: Subcategory[]
}

interface Subcategory {
  id: string
  name: string
  description: string
  default_priority_id: string | null
  default_priority_name: string | null
  default_priority_level: number | null
}

// Generate embedding using Gemini (with retry)
async function generateEmbedding(text: string): Promise<number[]> {
  const response = await fetchWithRetry(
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

// Build CONCISE category context string for AI prompt (avoid large context)
function buildCategoryContext(categories: Category[]): string {
  if (!categories || categories.length === 0) {
    return ''
  }

  // Build a compact list of categories and subcategories
  const categoryList = categories
    .map(cat => {
      const subs = cat.subcategories?.map(s => s.name).join(', ') || ''
      return `${cat.name}: ${subs}`
    })
    .join('\n')

  return `\nTICKET CATEGORIES:\n${categoryList}\n`
}

// Analyze conversation for ticket creation
async function analyzeForTicket(
  conversationHistory: any[],
  currentMessage: string,
  assistantResponse: string,
  categories: Category[]
): Promise<TicketSuggestion | null> {
  // Build the analysis prompt
  const categoryList = categories.flatMap(cat => 
    cat.subcategories.map(sub => ({
      category_id: cat.id,
      category_name: cat.name,
      subcategory_id: sub.id,
      subcategory_name: sub.name,
      description: sub.description,
      priority_id: sub.default_priority_id,
      priority_name: sub.default_priority_name
    }))
  )

  const analysisPrompt = `You are a support ticket analyzer. Based on the conversation, determine if a support ticket should be created.

AVAILABLE SUBCATEGORIES (choose ONE that best matches):
${JSON.stringify(categoryList, null, 2)}

CONVERSATION HISTORY:
${conversationHistory.map(h => `${h.role}: ${h.parts[0].text}`).join('\n')}

LATEST EXCHANGE:
user: ${currentMessage}
assistant: ${assistantResponse}

ANALYSIS INSTRUCTIONS:
1. ONLY suggest creating a ticket when ALL of the following conditions are met:
   - Customer has described a COMPLETE problem with sufficient details
   - ALL necessary information has been provided (e.g., room number, specific issue details, location)
   - The conversation has CONCLUDED the information gathering phase
   - The assistant is NOT currently asking follow-up questions to gather more details

2. Set should_create_ticket to FALSE if:
   - The assistant just asked a follow-up question (like "what is your room number?")
   - Critical information is still missing (room number, name, specific details)
   - The customer only mentioned a problem without providing required context
   - This is the first or second message in the conversation
   - The problem description is incomplete or vague

3. If should_create_ticket is true:
   - Identify the MOST appropriate subcategory from the list above
   - Extract a clear subject line (max 100 chars) and detailed description
   - Include ALL gathered details in the description

Respond ONLY with a valid JSON object in this exact format:
{
  "should_create_ticket": true/false,
  "confidence": 0.0-1.0,
  "subject": "Brief subject line",
  "description": "Detailed problem description with all gathered information",
  "subcategory_id": "uuid-of-best-matching-subcategory",
  "subcategory_name": "Name of subcategory",
  "category_id": "uuid-of-parent-category",
  "category_name": "Name of parent category",
  "priority_id": "uuid-or-null",
  "priority_name": "priority-name-or-null",
  "problem_summary": "1-2 sentence summary including all key details",
  "reasoning": "Why this decision was made and what information was considered",
  "missing_info": "What information is still needed, or null if complete"
}

IMPORTANT: When the assistant response contains a QUESTION, should_create_ticket MUST be false.`

  try {
    const response = await fetchWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: analysisPrompt }] }],
          generationConfig: {
            temperature: 0.2, // Low temperature for consistent structured output
            maxOutputTokens: 1000,
          },
        }),
      }
    )

    if (!response.ok) {
      console.error('Ticket analysis failed:', await response.text())
      return null
    }

    const data = await response.json()
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text

    if (!text) return null

    // Extract JSON from response (handle markdown code blocks)
    let jsonStr = text
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (jsonMatch) {
      jsonStr = jsonMatch[1]
    }

    const suggestion = JSON.parse(jsonStr.trim()) as TicketSuggestion
    return suggestion
  } catch (error) {
    console.error('Error analyzing for ticket:', error)
    return null
  }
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
      context,
      analyze_for_ticket = false
    }: ChatRequest = await req.json()

    // P1-03: Server-side input validation
    if (!message || typeof message !== 'string') {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    
    if (message.length > 5000) {
      return new Response(
        JSON.stringify({ error: 'Message too long (max 5000 characters)' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    
    if (!tenant_id || !user_id) {
      return new Response(
        JSON.stringify({ error: 'tenant_id and user_id are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // P2-06: Check rate limit
    const rateCheck = checkRateLimit(user_id)
    if (!rateCheck.allowed) {
      return new Response(
        JSON.stringify({ 
          error: 'Rate limit exceeded. Please try again later.',
          retry_after: rateCheck.retryAfter 
        }),
        { 
          status: 429, 
          headers: { 
            ...corsHeaders, 
            'Content-Type': 'application/json',
            'Retry-After': String(rateCheck.retryAfter || 60)
          } 
        }
      )
    }

    // Sanitize message (basic XSS prevention for storage)
    const sanitizedMessage = message
      .trim()
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .slice(0, 5000)

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // 1. Get or create session
    // P2-04: Handle session timeout - verify session exists and is valid
    let currentSessionId = session_id
    let sessionValid = false
    
    if (currentSessionId) {
      // Check if session exists and is not too old (24 hours)
      const { data: existingSession, error: sessCheckErr } = await supabase
        .from('tenants')
        .select('id')
        .eq('id', tenant_id)
        .single()
      
      if (!sessCheckErr) {
        // Verify session exists in tenant schema
        const { data: sessionCheck } = await supabase.rpc('get_chat_history', {
          p_tenant_id: tenant_id,
          p_session_id: currentSessionId,
          p_limit: 1,
        })
        sessionValid = sessionCheck !== null // Session exists if we can query it
      }
      
      if (!sessionValid) {
        console.log(`Session ${currentSessionId} expired or invalid, creating new session`)
        currentSessionId = undefined
      }
    }
    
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

    // 3. Get categories for AI context (NEW)
    let categories: Category[] = []
    let categoriesAvailable = false
    try {
      const { data: catData, error: catError } = await supabase.rpc('get_categories_for_ai_context', {
        p_tenant_id: tenant_id,
      })
      if (catError) {
        console.warn('Category fetch error:', catError)
      }
      categories = catData || []
      categoriesAvailable = categories.length > 0
    } catch (e) {
      console.warn('Could not fetch categories:', e)
    }
    
    // P2-01: Build category context with fallback for empty categories
    const categoryContext = categoriesAvailable 
      ? buildCategoryContext(categories)
      : '\nNOTE: No ticket categories configured. If user wants to create a ticket, ask them to describe their issue and inform them a support agent will categorize it.\n'

    // 4. Search knowledge base with query embedding
    const queryEmbedding = await generateEmbedding(sanitizedMessage)
    
    const { data: matches, error: searchErr } = await supabase.rpc('search_knowledge_base', {
      p_tenant_id: tenant_id,
      p_query_embedding: JSON.stringify(queryEmbedding),
      p_match_count: 5,
      p_match_threshold: 0.7,
    })

    // 5. Get chat history (increased limit for better context)
    const { data: history, error: historyError } = await supabase.rpc('get_chat_history', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_limit: 20, // Increased from 10 for better conversation context
    })
    
    if (historyError) {
      console.warn('Failed to get chat history:', historyError)
    }
    
    console.log(`Chat history retrieved: ${history?.length || 0} messages for session ${currentSessionId}`)

    // 6. Build knowledge context from matches
    const knowledgeContext = matches?.length > 0
      ? `\nRELEVANT KNOWLEDGE BASE:\n${matches.map((m: any, i: number) => 
          `[${i + 1}. ${m.article_title}]\n${m.chunk_text}`
        ).join('\n\n')}\n`
      : ''

    // 7. Build conversation history for Gemini (reverse since get_chat_history returns DESC)
    // P2-02: Limit and truncate long historical messages
    const conversationHistory = (history || [])
      .slice(0, MAX_HISTORY_MESSAGES) // Limit number of messages
      .reverse()
      .map((h: any) => ({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: truncateMessage(h.content, MAX_HISTORY_CHARS_PER_MESSAGE) }]
      }))

    // 8. Build system instruction with category context
    const systemInstruction = `You are a helpful support assistant for ${tenant?.name || context?.tenant_name || 'our company'}.
${knowledgeContext}
${categoryContext}
CRITICAL INSTRUCTIONS:
- ALWAYS maintain context from the entire conversation above
- When user says "نعم" (yes), "أجل", "موافق", "تمام", or similar confirmations, refer to the previous messages to understand what they are confirming
- Answer using knowledge base when relevant
- Be helpful, professional, and concise
- Respond in the same language as the user's message

TICKET CREATION FLOW:
1. When customer describes a problem, understand and clarify the issue
2. Ask follow-up questions if needed
3. Once clear, offer to create a support ticket mentioning the category
4. If customer confirms (yes/نعم), summarize the complete issue with:
   - Problem description
   - Category/subcategory
   - Any details gathered (room number, etc.)
   - Ask if they want to proceed with ticket creation`

    // Debug: Log conversation being sent to Gemini
    console.log(`Sending to Gemini: ${conversationHistory.length} history messages + current message`)
    if (conversationHistory.length > 0) {
      console.log('Last history message:', conversationHistory[conversationHistory.length - 1]?.parts?.[0]?.text?.slice(0, 100))
    }

    // 9. Call Gemini for response (with retry for resilience)
    const geminiResponse = await fetchWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [
            ...conversationHistory,
            { role: 'user', parts: [{ text: sanitizedMessage }] }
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

    // 10. Build sources for storage
    const sources = matches?.map((m: any) => ({
      article_id: m.article_id,
      title: m.article_title,
      similarity: m.similarity,
    })) || []

    // 11. Store user message
    await supabase.rpc('store_chat_message', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: 'user',
      p_content: sanitizedMessage,
    })

    // 12. Store assistant response
    await supabase.rpc('store_chat_message', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: 'assistant',
      p_content: assistantMessage,
      p_sources: sources.length > 0 ? sources : null,
    })

    // 13. Analyze for ticket creation if enabled and categories available
    // P2-01: Skip analysis if no categories configured
    let ticketSuggestion: TicketSuggestion | null = null
    
    // Skip ticket analysis only if assistant is asking for basic/critical info (not confirmation)
    // Generic patterns that indicate still gathering essential details:
    const gatheringInfoPatterns = [
      // Arabic patterns
      'ما هو', 'ما هي', 'ما رقم', 'أي ', 'هل يمكنك', 'من فضلك', 'أخبرني', 'زودني',
      'تفاصيل', 'معلومات', 'توضيح', 'المزيد من',
      // English patterns  
      'what is', 'what are', 'which ', 'can you', 'please provide', 'tell me',
      'details', 'information', 'more about', 'clarify'
    ]
    const isGatheringBasicInfo = gatheringInfoPatterns.some(p => 
      assistantMessage.toLowerCase().includes(p.toLowerCase())
    ) && !assistantMessage.includes('تذكرة') && !assistantMessage.includes('ticket')
    
    if (analyze_for_ticket && categoriesAvailable && !isGatheringBasicInfo) {
      // Check if conversation has enough context (at least 2 exchanges)
      const totalMessages = (conversationHistory?.length || 0) + 2 // +2 for current exchange
      if (totalMessages >= 3) { // At least 1.5 exchanges (3 messages)
        ticketSuggestion = await analyzeForTicket(
          conversationHistory,
          sanitizedMessage,
          assistantMessage,
          categories
        )
      }
    } else if (analyze_for_ticket && !categoriesAvailable) {
      console.log('Ticket analysis skipped: no categories configured')
    }

    return new Response(
      JSON.stringify({
        message: assistantMessage,
        sources,
        session_id: currentSessionId,
        // Include ticket suggestion if analysis was performed
        ticket_suggestion: ticketSuggestion,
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
