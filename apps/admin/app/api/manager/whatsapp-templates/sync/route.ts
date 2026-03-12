import { NextResponse } from 'next/server'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// WhatsApp Templates Sync API
// =====================================================
// POST /api/manager/whatsapp-templates/sync - Trigger sync from Meta
// =====================================================

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

export const POST = withManagerContext(async (request, context) => {
  try {
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const forceRefresh = body.force_refresh === true

    // Call the sync edge function
    const syncUrl = `${SUPABASE_URL}/functions/v1/whatsapp-template-sync`

    const syncResponse = await fetch(syncUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({
        tenant_id: context.tenantId,
        force_refresh: forceRefresh,
      }),
    })

    const syncResult = await syncResponse.json()

    if (!syncResponse.ok || !syncResult.success) {
      return NextResponse.json({
        success: false,
        error: syncResult.errors?.[0] || 'Sync failed',
        details: syncResult,
      }, { status: syncResponse.status >= 400 ? syncResponse.status : 500 })
    }

    return NextResponse.json({
      success: true,
      synced_count: syncResult.synced_count,
      new_count: syncResult.new_count,
      updated_count: syncResult.updated_count,
      removed_count: syncResult.removed_count,
    })
  } catch (error) {
    console.error('Sync WhatsApp templates API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
