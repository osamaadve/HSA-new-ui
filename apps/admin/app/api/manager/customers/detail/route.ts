import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Customer Detail API (G33)
// =====================================================
// GET /api/manager/customers/detail?platform=whatsapp&contact_id=uuid
// Returns everything for the customer detail panel in a single call.
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const platform = searchParams.get('platform')
    const contactId = searchParams.get('contact_id')

    if (!platform || !contactId) {
      return NextResponse.json(
        { error: 'platform and contact_id query params required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('get_customer_detail', {
      p_tenant_id: context.tenantId,
      p_platform: platform,
      p_contact_id: contactId,
    })

    if (error) {
      console.error('Customer detail API error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch customer detail', details: error.message },
        { status: 500 }
      )
    }

    if (!data || (Array.isArray(data) && data.length === 0)) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 })
    }

    const detail = Array.isArray(data) ? data[0] : data

    return NextResponse.json({ data: detail })
  } catch (error) {
    console.error('Customer detail API exception:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
