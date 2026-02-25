import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'

// =====================================================
// Widget Config API
// GET /api/widget/config - Get widget config and validate domain
// =====================================================

export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseAdminClient()
    
    const { searchParams } = new URL(request.url)
    const tenantId = searchParams.get('tenant_id')
    const domain = searchParams.get('domain')

    if (!tenantId) {
      return NextResponse.json(
        { error: 'tenant_id required' },
        { status: 400 }
      )
    }

    // Get widget config
    const { data: config, error } = await supabase.rpc('get_widget_config', {
      p_tenant_id: tenantId,
    })

    if (error) {
      console.error('Widget config error:', error)
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      )
    }

    if (config?.error) {
      return NextResponse.json(
        { error: config.error },
        { status: 404 }
      )
    }

    // Check domain authorization
    const allowedDomains = config?.allowed_domains || []
    let authorized = true

    if (domain && allowedDomains.length > 0) {
      // Check if domain matches any in allowed list
      authorized = allowedDomains.some((allowed: string) => {
        // Support wildcards like *.example.com
        if (allowed.startsWith('*.')) {
          const baseDomain = allowed.slice(2)
          return domain === baseDomain || domain.endsWith('.' + baseDomain)
        }
        return domain === allowed
      })
    }

    // Also allow localhost for development
    if (domain && (domain === 'localhost' || domain.startsWith('127.'))) {
      authorized = true
    }

    return NextResponse.json({
      authorized,
      config: authorized ? {
        isEnabled: config.is_enabled,
        primaryColor: config.primary_color,
        greetingMessage: config.greeting_message,
        position: config.position,
        logoUrl: config.logo_url,
      } : null,
    })

  } catch (error: unknown) {
    console.error('Widget config API error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
