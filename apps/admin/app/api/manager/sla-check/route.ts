import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// SLA Check API
// =====================================================
// POST /api/manager/sla-check - Manually trigger SLA check
// GET /api/manager/sla-check - Get SLA status for tenant
// =====================================================

interface SlaTicket {
  ticket_id: string
  ticket_number: string
  subject: string
  sla_deadline: string
  minutes_remaining: number
  is_breach: boolean
}

// POST - Manually trigger SLA notification check
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Call the trigger function
    const { data, error } = await supabase.rpc('trigger_sla_check')

    if (error) {
      console.error('Error triggering SLA check:', error)
      return NextResponse.json(
        { error: 'Failed to trigger SLA check' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'تم تنفيذ فحص SLA بنجاح',
      data
    })

  } catch (error) {
    console.error('SLA check API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// GET - Get current SLA status for tenant's tickets
export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Get tickets approaching or past SLA deadline
    const { data, error } = await supabase.rpc('check_sla_deadlines', {
      p_tenant_id: context.tenantId,
      p_warning_minutes: 60 // Show tickets within 1 hour of deadline
    })

    if (error) {
      console.error('Error checking SLA deadlines:', error)
      return NextResponse.json(
        { error: 'Failed to check SLA status' },
        { status: 500 }
      )
    }

    // Categorize results
    const tickets = data || []
    const breached = tickets.filter((t: SlaTicket) => t.is_breach)
    const warnings = tickets.filter((t: SlaTicket) => !t.is_breach)

    return NextResponse.json({
      data: {
        total: tickets.length,
        breached: breached.length,
        warning: warnings.length,
        tickets: tickets.map((t: SlaTicket) => ({
          id: t.ticket_id,
          ticket_number: t.ticket_number,
          subject: t.subject,
          sla_deadline: t.sla_deadline,
          minutes_remaining: t.minutes_remaining,
          is_breach: t.is_breach,
          status: t.is_breach ? 'خرق SLA' : 
                  t.minutes_remaining <= 30 ? 'تحذير عاجل' : 'تحذير'
        }))
      }
    })

  } catch (error) {
    console.error('SLA status API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
