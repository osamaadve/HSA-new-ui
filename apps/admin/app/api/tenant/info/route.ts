import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

// =====================================================
// Tenant Info API
// =====================================================
// GET /api/tenant/info - Get current user's tenant information
// =====================================================

export const GET = withAuthenticatedContext(async (_request, context) => {
  try {
    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'No tenant context' },
        { status: 400 }
      )
    }

    const supabase = await createSupabaseServerClient()

    // Get tenant information from public.tenants table
    const { data: tenant, error } = await supabase
      .from('tenants')
      .select('id, name, subdomain, status, subscription_tier, settings')
      .eq('id', context.tenantId)
      .single()

    if (error || !tenant) {
      console.error('Error fetching tenant info:', error)
      return NextResponse.json(
        { error: 'Tenant not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      id: tenant.id,
      name: tenant.name,
      subdomain: tenant.subdomain,
      status: tenant.status,
      subscription_tier: tenant.subscription_tier,
      settings: tenant.settings
    })

  } catch (error) {
    console.error('Tenant info API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
