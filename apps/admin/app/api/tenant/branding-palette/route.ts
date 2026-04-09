import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

// =====================================================
// Tenant Branding Palette API
// =====================================================
// GET /api/tenant/branding-palette
// Returns the tenant's landing page color palette (Layer 3)
// for use by TenantBrandingOverride in manager/agent/customer shells.
//
// Reads from landing_page_configs: color_primary, color_secondary,
// color_accent, color_background — the 4-color palette that tenants
// configure in their landing page editor.
// =====================================================

export const GET = withAuthenticatedContext(async (_request, context) => {
  try {
    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'No tenant context' },
        { status: 400 }
      )
    }

    const supabase = createSupabaseAdminClient()

    // Fetch only the color columns from the published (or latest) landing page config
    const { data, error } = await supabase
      .from('landing_page_configs')
      .select('color_primary, color_secondary, color_accent, color_background')
      .eq('tenant_id', context.tenantId)
      .order('status', { ascending: false }) // 'published' sorts before 'draft'
      .limit(1)
      .single()

    if (error || !data) {
      // No landing page config — return empty palette (use platform defaults)
      return NextResponse.json({ palette: null })
    }

    return NextResponse.json({
      palette: {
        primary: data.color_primary,
        secondary: data.color_secondary,
        accent: data.color_accent,
        background: data.color_background,
      }
    })

  } catch (error) {
    console.error('Branding palette API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
