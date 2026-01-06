import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// =====================================================
// Process Escalation Request API (Manager)
// =====================================================
// POST - Approve or reject an escalation request
// =====================================================

const processRequestSchema = z.object({
  action: z.enum(['approve', 'reject']),
  notes: z.string().optional()
})

export const POST = withManagerContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Extract request ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    const requestId = pathParts[pathParts.length - 1]

    if (!requestId) {
      return NextResponse.json(
        { error: 'Request ID required' },
        { status: 400 }
      )
    }

    // Parse and validate body
    const body = await request.json().catch(() => ({}))
    const validation = processRequestSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    // Call public wrapper RPC with tenant_id
    const { data, error } = await supabase.rpc('process_escalation_request', {
      tenant_id_param: context.tenantId,
      p_request_id: requestId,
      p_action: validation.data.action,
      p_notes: validation.data.notes || null
    })

    if (error) {
      console.error('Error processing escalation request:', error)
      return NextResponse.json(
        { error: 'Failed to process request', details: error.message },
        { status: 500 }
      )
    }

    if (data && !data.success) {
      return NextResponse.json(
        { error: data.error || 'Failed to process request' },
        { status: 400 }
      )
    }

    console.log(`✅ Escalation request ${requestId} ${validation.data.action}d`)

    return NextResponse.json({
      success: true,
      action: data?.action,
      message: validation.data.action === 'approve'
        ? 'تمت الموافقة على التصعيد بنجاح'
        : 'تم رفض طلب التصعيد',
      escalation_result: data?.escalation_result
    })

  } catch (error) {
    console.error('Process escalation request API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
