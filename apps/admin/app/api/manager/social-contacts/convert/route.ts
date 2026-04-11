import { NextResponse } from 'next/server'

import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Social Contact Convert API
// =====================================================
// POST /api/manager/social-contacts/convert
//   Single: { contact_id, platform, email, full_name? }
//   Bulk:   { contacts: [{ contact_id, platform, email, full_name? }, ...] }
// =====================================================

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export const POST = withManagerContext(async (request, context) => {
  try {
    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const body = await request.json()

    // Build the request for the edge function
    const edgeFunctionBody = {
      tenant_id: context.tenantId,
      created_by: context.userId || undefined,
      ...body,
    }

    // Call the convert-contact-to-user edge function
    const response = await fetch(
      `${SUPABASE_URL}/functions/v1/convert-contact-to-user`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify(edgeFunctionBody),
      }
    )

    const result = await response.json()

    return NextResponse.json(result, { status: response.status })
  } catch (error) {
    console.error('Social contact convert API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
