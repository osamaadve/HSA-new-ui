import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Social Contact Detail API
// =====================================================
// GET /api/manager/social-contacts/[contactId] - Get contact detail
// =====================================================

export const GET = withManagerContext(async (request, context, routeParams) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const platform = searchParams.get('platform')

    // Extract contactId from routeParams properly
    const params = routeParams?.params as { contactId?: string } | undefined
    const contactId = params?.contactId

    if (!platform || !contactId) {
      return NextResponse.json(
        { error: 'platform and contactId are required' },
        { status: 400 }
      )
    }

    // Get contact detail
    const { data: contactDetail, error: detailError } = await supabase.rpc(
      'get_social_contact_detail',
      {
        p_tenant_id: context.tenantId,
        p_platform: platform,
        p_contact_id: contactId,
      }
    )

    if (detailError) {
      console.error('Error fetching contact detail:', detailError)
      return NextResponse.json(
        { error: 'Failed to fetch contact detail', details: detailError.message },
        { status: 500 }
      )
    }

    if (!contactDetail || contactDetail.length === 0) {
      return NextResponse.json(
        { error: 'Contact not found' },
        { status: 404 }
      )
    }

    // Get contact interests
    const { data: interests } = await supabase.rpc(
      'get_contact_interests',
      {
        p_tenant_id: context.tenantId,
        p_platform: platform,
        p_contact_id: contactId,
      }
    )

    return NextResponse.json({
      data: contactDetail[0],
      interests: interests || [],
    })
  } catch (error) {
    console.error('Social contact detail API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
