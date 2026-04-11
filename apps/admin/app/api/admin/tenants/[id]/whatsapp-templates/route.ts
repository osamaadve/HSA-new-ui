import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * GET /api/admin/tenants/[id]/whatsapp-templates
 * Fetch WhatsApp templates for a tenant (admin context)
 * Requires: tenant_settings.landing_pages permission
 * 
 * Query params:
 *   status   - Filter by status (e.g. APPROVED)
 *   category - Filter by category (e.g. AUTHENTICATION)
 */
export const GET = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, _context, routeParams) => {
      const tenantId = getRouteId(routeParams)
      if (!tenantId) {
        return NextResponse.json({ error: 'Tenant ID required' }, { status: 400 })
      }

      const supabase = createSupabaseAdminClient()

      try {
        const { searchParams } = new URL(request.url)
        const status = searchParams.get('status') || null
        const category = searchParams.get('category') || null
        const search = searchParams.get('search') || null
        const activeOnly = searchParams.get('active_only') !== 'false'

        const { data, error } = await supabase.rpc('get_whatsapp_templates', {
          p_tenant_id: tenantId,
          p_status: status,
          p_category: category,
          p_search: search,
          p_active_only: activeOnly,
        })

        if (error) {
          console.error('Error listing WhatsApp templates (admin):', error)
          return NextResponse.json(
            { error: 'Failed to list templates', details: error.message },
            { status: 500 }
          )
        }

        return NextResponse.json({
          templates: data || [],
          meta: { total: (data || []).length },
        })
      } catch (error) {
        console.error('Admin WhatsApp templates API error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
      }
    }
  )
)
