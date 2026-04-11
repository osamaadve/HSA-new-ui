import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// WhatsApp Templates API
// =====================================================
// GET /api/manager/whatsapp-templates - List templates
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status') || undefined
    const category = searchParams.get('category') || undefined
    const search = searchParams.get('search') || undefined
    const activeOnly = searchParams.get('active_only') !== 'false'

    const { data, error } = await supabase.rpc('get_whatsapp_templates', {
      p_tenant_id: context.tenantId,
      p_status: status || null,
      p_category: category || null,
      p_search: search || null,
      p_active_only: activeOnly,
    })

    if (error) {
      console.error('Error listing WhatsApp templates:', error)
      return NextResponse.json({ error: 'Failed to list templates', details: error.message }, { status: 500 })
    }

    const templates = data || []
    const lastSyncedAt = templates.length > 0
      ? templates.reduce((latest: string | null, t: { last_synced_at: string }) =>
          !latest || t.last_synced_at > latest ? t.last_synced_at : latest, null)
      : null

    return NextResponse.json({
      templates,
      meta: {
        total: templates.length,
        last_synced_at: lastSyncedAt,
      },
    })
  } catch (error) {
    console.error('List WhatsApp templates API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
