import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp?: string
}

interface ChatRequest {
  message: string
  conversation_id?: string
  ticket_id?: string
  user_id: string
  context?: {
    tenant_name?: string
    user_role?: string
    ticket_context?: any
  }
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { message, conversation_id, ticket_id, user_id, context }: ChatRequest = await req.json()
    
    if (!message || !user_id) {
      return new Response(
        JSON.stringify({ error: 'Message and user_id are required' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Create Supabase admin client
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // Build conversation context
    let conversationHistory: ChatMessage[] = []
    
    // Get previous messages if conversation_id exists
    if (conversation_id) {
      try {
        const { data: previousMessages } = await supabaseAdmin
          .from('chat_messages')
          .select('role, content, created_at')
          .eq('conversation_id', conversation_id)
          .order('created_at', { ascending: true })
          .limit(20) // Limit context to last 20 messages

        if (previousMessages) {
          conversationHistory = previousMessages.map(msg => ({
            role: msg.role as 'user' | 'assistant',
            content: msg.content,
            timestamp: msg.created_at
          }))
        }
      } catch (error) {
        console.warn('Could not fetch conversation history:', error)
      }
    }

    // Get ticket context if ticket_id provided
    let ticketContext = ''
    if (ticket_id) {
      try {
        const { data: ticket } = await supabaseAdmin
          .from('tickets')
          .select(`
            id, title, description, status, 
            priority:ticket_priorities(name),
            category:ticket_categories(name),
            assignee:users(name, role),
            customer:users(name, email)
          `)
          .eq('id', ticket_id)
          .single()

        if (ticket) {
          ticketContext = `
Current Ticket Context:
- ID: ${ticket.id}
- Title: ${ticket.title}
- Status: ${ticket.status}
- Priority: ${ticket.priority?.name || 'Unknown'}
- Category: ${ticket.category?.name || 'Unknown'}
- Description: ${ticket.description || 'No description'}
- Assignee: ${ticket.assignee?.name || 'Unassigned'}
- Customer: ${ticket.customer?.name || 'Unknown'} (${ticket.customer?.email || ''})
`
        }
      } catch (error) {
        console.warn('Could not fetch ticket context:', error)
      }
    }

    // Build system prompt with tenant-specific context
    const systemPrompt = `You are an AI support assistant for ${context?.tenant_name || 'the support system'}. 

Your role:
- Help users resolve technical issues and questions
- Provide helpful guidance for using the support system
- Suggest relevant knowledge base articles
- Escalate complex issues to human agents when needed
- Maintain a professional, helpful, and empathetic tone

Current user role: ${context?.user_role || 'Unknown'}
${ticketContext}

Guidelines:
- Be concise but thorough in your responses
- Ask clarifying questions when needed
- Suggest escalation to human agents for complex issues
- Reference knowledge base articles when relevant
- Always be polite and professional
- If you don't know something, admit it and suggest getting help from a human agent

Remember: You are representing ${context?.tenant_name || 'the company'} - maintain their brand and values.`

    // Prepare messages for OpenAI API
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory,
      { role: 'user', content: message }
    ]

    // Call OpenAI API
    const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${Deno.env.get('OPENAI_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4', // Use GPT-4 for better responses
        messages: messages.map(msg => ({
          role: msg.role,
          content: msg.content
        })),
        max_tokens: 1000,
        temperature: 0.7,
        presence_penalty: 0.1,
        frequency_penalty: 0.1,
      }),
    })

    if (!openaiResponse.ok) {
      const errorData = await openaiResponse.json()
      console.error('OpenAI API error:', errorData)
      
      return new Response(
        JSON.stringify({ 
          error: 'AI service temporarily unavailable',
          message: 'Our AI assistant is currently unavailable. Please contact a human agent for assistance.'
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    const aiData = await openaiResponse.json()
    const aiMessage = aiData.choices?.[0]?.message?.content

    if (!aiMessage) {
      return new Response(
        JSON.stringify({ 
          error: 'No response from AI',
          message: 'Sorry, I could not generate a response. Please try again or contact a human agent.'
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Generate conversation ID if not provided
    const finalConversationId = conversation_id || crypto.randomUUID()

    // Store the conversation in the database
    try {
      // Store user message
      await supabaseAdmin
        .from('chat_messages')
        .insert({
          conversation_id: finalConversationId,
          user_id: user_id,
          ticket_id: ticket_id || null,
          role: 'user',
          content: message,
          metadata: {
            context: context,
            timestamp: new Date().toISOString()
          }
        })

      // Store AI response
      await supabaseAdmin
        .from('chat_messages')
        .insert({
          conversation_id: finalConversationId,
          user_id: user_id,
          ticket_id: ticket_id || null,
          role: 'assistant',
          content: aiMessage,
          metadata: {
            model: 'gpt-4',
            tokens_used: aiData.usage?.total_tokens || 0,
            timestamp: new Date().toISOString()
          }
        })
    } catch (dbError) {
      console.error('Error storing chat messages:', dbError)
      // Continue anyway - user still gets the response
    }

    // Analyze if escalation is needed based on AI response
    const needsEscalation = aiMessage.toLowerCase().includes('contact') || 
                           aiMessage.toLowerCase().includes('human agent') ||
                           aiMessage.toLowerCase().includes('escalate')

    // Check for knowledge base suggestions
    const suggestionsMatch = aiMessage.match(/knowledge base|documentation|guide|tutorial/i)
    const hasKnowledgeBaseSuggestion = Boolean(suggestionsMatch)

    return new Response(
      JSON.stringify({
        success: true,
        conversation_id: finalConversationId,
        message: aiMessage,
        metadata: {
          tokens_used: aiData.usage?.total_tokens || 0,
          model: 'gpt-4',
          needs_escalation: needsEscalation,
          has_kb_suggestion: hasKnowledgeBaseSuggestion,
          confidence: aiData.choices?.[0]?.finish_reason === 'stop' ? 'high' : 'medium'
        },
        suggestions: needsEscalation ? {
          action: 'escalate',
          message: 'Would you like me to connect you with a human agent?'
        } : hasKnowledgeBaseSuggestion ? {
          action: 'knowledge_base',
          message: 'Check out our knowledge base for more detailed guides.'
        } : null
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('Unexpected error in AI chat:', error)
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        message: 'Sorry, something went wrong. Please try again or contact support.'
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})
