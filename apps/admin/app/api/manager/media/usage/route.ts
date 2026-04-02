import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// GET /api/manager/media/usage — Get storage usage stats
export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase.rpc('get_tenant_storage_usage', {
      p_tenant_id: context.tenantId,
    })

    if (error) {
      console.error('[Media Usage API] error:', error)
      return NextResponse.json({ error: 'Failed to get storage usage' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to get storage usage' }, { status: 400 })
    }

    return NextResponse.json({ data: result.data })
  } catch (error) {
    console.error('[Media Usage API] GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
