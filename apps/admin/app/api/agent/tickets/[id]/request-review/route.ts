import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// =====================================================
// Agent Request Manager Review API
// =====================================================
// POST /api/agent/tickets/[id]/request-review - Request manager review
// =====================================================

const requestReviewSchema = z.object({
  reason: z.string().min(10, 'Reason must be at least 10 characters')
})

export const POST = withAgentContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Extract ticket ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    // URL is /api/agent/tickets/[id]/request-review
    const ticketId = pathParts[pathParts.length - 2]

    if (!context.tenantId || !ticketId) {
      return NextResponse.json(
        { error: 'Tenant context and ticket ID required' },
        { status: 400 }
      )
    }

    // Parse and validate request body
    const body = await request.json().catch(() => ({}))
    const validation = requestReviewSchema.safeParse(body)
    
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const { reason } = validation.data

    // Call the request_manager_review RPC function
    const { data, error } = await supabase.rpc('request_manager_review', {
      p_ticket_id: ticketId,
      p_reason: reason
    })

    if (error) {
      console.error('Error requesting manager review:', error)
      return NextResponse.json(
        { error: 'Failed to request manager review', details: error.message },
        { status: 500 }
      )
    }

    // Check if request was successful
    if (data && !data.success) {
      return NextResponse.json(
        { error: data.error || 'Failed to request manager review' },
        { status: 400 }
      )
    }

    console.log('📋 Manager review requested:', {
      ticketId,
      agentId: context.userId,
      reason
    })

    return NextResponse.json({
      success: true,
      message: data?.message || 'Manager review requested successfully'
    })

  } catch (error) {
    console.error('Request manager review API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
