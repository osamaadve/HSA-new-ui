// =====================================================
// UPDATE TENANT USER NAME API
// =====================================================
// Called after phone OTP signup when a new user provides
// their name. Requires an authenticated session.
// Updates both auth.users metadata and tenant schema user.
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase'
import { withSecurity, errorResponse } from '@/lib/security/api-helpers'

async function handleUpdateName(request: NextRequest) {
  try {
    // Read session from cookies
    const supabase = await createSupabaseServerClient()
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()

    if (sessionError || !session) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const userId = session.user.id
    const tenantId = session.user.app_metadata?.tenant_id

    if (!tenantId) {
      return NextResponse.json(
        { error: 'No tenant context found in session' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const name = (body.name || '').trim()

    if (!name || name.length < 2 || name.length > 100) {
      return NextResponse.json(
        { error: 'الاسم مطلوب (2-100 حرف)' },
        { status: 400 }
      )
    }

    const admin = createSupabaseAdminClient()

    // 1. Update auth.users user_metadata
    await admin.auth.admin.updateUserById(userId, {
      user_metadata: { name, full_name: name }
    })

    // 2. Update tenant schema users.full_name via RPC
    const { error: rpcError } = await admin.rpc('update_tenant_user_name', {
      p_user_id: userId,
      p_tenant_id: tenantId,
      p_full_name: name,
    })

    if (rpcError) {
      console.error('Failed to update tenant user name:', rpcError)
      return NextResponse.json(
        { error: 'فشل تحديث الاسم' },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Update tenant user name error:', error)
    return errorResponse(error, 500)
  }
}

export const POST = withSecurity(handleUpdateName, {
  rateLimit: {
    limit: 10,
    windowMs: 5 * 60 * 1000,
  },
  csrf: true,
})
