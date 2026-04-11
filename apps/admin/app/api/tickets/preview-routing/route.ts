import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

// =====================================================
// Ticket Routing Preview API
// =====================================================
// POST /api/tickets/preview-routing - Preview auto-routing result
// Returns predicted team/agent assignment without creating ticket
// =====================================================

export const POST = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { category_id, district_id, service_catalog_id, priority_id } = body

    if (!category_id) {
      return NextResponse.json(
        { error: 'category_id is required for routing preview' },
        { status: 400 }
      )
    }

    // Call the preview_ticket_routing RPC function
    const { data, error } = await supabase.rpc('preview_ticket_routing', {
      p_tenant_id: context.tenantId,
      p_category_id: category_id,
      p_district_id: district_id || null,
      p_service_catalog_id: service_catalog_id || null,
      p_priority_id: priority_id || null
    })

    if (error) {
      console.error('Routing preview error:', error)
      return NextResponse.json(
        { error: 'Failed to preview routing', details: error.message },
        { status: 500 }
      )
    }

    // Return routing preview with human-readable info
    return NextResponse.json({
      success: true,
      preview: {
        // Suggested routing
        suggested_team_id: data?.team_id || null,
        suggested_team_name: data?.team_name || null,
        suggested_agent_id: data?.agent_id || null,
        suggested_agent_name: data?.agent_name || null,
        
        // Routing method used (district_match, service_match, category_default, round_robin)
        routing_method: data?.routing_method || 'manual',
        routing_reason: data?.routing_reason || 'No auto-routing rules matched',
        
        // Confidence score (0-100)
        confidence: data?.confidence || 0,
        
        // Additional routing details
        details: {
          district_matched: data?.district_matched || false,
          service_matched: data?.service_matched || false,
          category_default_used: data?.category_default_used || false,
          available_agents_count: data?.available_agents_count || 0
        }
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
