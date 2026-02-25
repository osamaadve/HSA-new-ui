import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Create Ticket from Chat API
// POST /api/chat/create-ticket - Create ticket with chat context
// =====================================================

export const POST = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()
    const serverSupabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    const {
      session_id,
      subject,
      description,
      priority_id,
      category_id,
      additional_context,
      // NEW: AI analysis metadata
      ai_analysis,
      // NEW: Civil Services fields
      district_id,
      service_catalog_id,
    } = await request.json()

    if (!session_id) {
      return NextResponse.json(
        { error: 'Session ID required' },
        { status: 400 }
      )
    }

    if (!subject || !priority_id || !category_id) {
      return NextResponse.json(
        { error: 'Subject, priority_id, and category_id are required' },
        { status: 400 }
      )
    }

    // Get chat history to include in ticket
    const { data: chatHistory } = await supabase.rpc('get_chat_history', {
      p_tenant_id: context.tenantId,
      p_session_id: session_id,
      p_limit: 50,
    })

    // Build transcript summary
    let transcript = ''
    if (chatHistory && chatHistory.length > 0) {
      transcript = '\n\n---\n**Chat Transcript:**\n\n'
      chatHistory.forEach((msg: { role: string; content: string; created_at: string }) => {
        const role = msg.role === 'user' ? '👤 Customer' : '🤖 AI Assistant'
        const time = new Date(msg.created_at).toLocaleTimeString()
        transcript += `**${role}** (${time}):\n${msg.content}\n\n`
      })
    }

    // Combine description with transcript
    const fullDescription = (description || '') + (additional_context || '') + transcript

    // --- LOGIC CHAIN START ---

    // 1. Fetch category defaults
    const { data: category } = await supabase
      .from("ticket_categories")
      .select("default_priority_id, default_team_id")
      .eq("id", category_id)
      .single();

    // 2. Fetch settings
    const { data: settings } = await supabase
      .from("ticket_settings")
      .select("priority_mode, auto_assign_on_create")
      .single();

    let finalPriorityId = priority_id;
    // For chat, we honor the LLM's suggested priority if provided? 
    // Or if Mode is Auto, we strictly use category?
    // Let's assume: If LLM (via chat) provides it, treat it like "Manual" input.
    // But if Priority Mode is strictly Auto, we override it.
    if (settings?.priority_mode === 'auto' && category?.default_priority_id) {
      finalPriorityId = category.default_priority_id;
    } else if (!finalPriorityId && category?.default_priority_id) {
      finalPriorityId = category.default_priority_id;
    }

    const finalTeamId = category?.default_team_id || null;

    // --- LOGIC CHAIN END ---


    // Create ticket using existing RPC
    const { data, error } = await serverSupabase.rpc('create_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_data: {
        subject: subject.trim(),
        description: fullDescription.trim(),
        priority_id: finalPriorityId,
        category_id,
        requester_id: context.userId,
        team_id: finalTeamId,
        district_id: district_id || null,           // NEW: Civil Services district
        service_catalog_id: service_catalog_id || null,  // NEW: Civil Services service
        source: 'chat',
        chat_session_id: session_id,
        metadata: {
          created_from_chat: true,
          chat_session_id: session_id,
          chat_message_count: chatHistory?.length || 0,
          // NEW: Include AI analysis metadata if available
          ai_assisted: !!ai_analysis,
          ai_confidence: ai_analysis?.confidence,
          ai_reasoning: ai_analysis?.reasoning,
        },
      },
      p_user_id: context.userId,
    })

    if (error) {
      console.error('Ticket creation error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Failed to create ticket' },
        { status: 500 }
      )
    }

    // Trigger auto-assignment if enabled
    if (settings?.auto_assign_on_create && finalTeamId && data?.id) {
      try {
        await supabase.functions.invoke("auto-assignment", {
          body: { ticket_id: data.id, team_id: finalTeamId },
        });
      } catch (assignError) {
        console.warn("Auto-assignment trigger failed:", assignError);
      }
    }

    return NextResponse.json({
      success: true,
      ticket: data,
    })

  } catch (error: unknown) {
    console.error('Create ticket from chat error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
})
