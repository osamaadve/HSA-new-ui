import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// =====================================================
// Channel Status API
// =====================================================
// GET  /api/manager/channel-status?tenantId=xxx - Get all messaging channel statuses
// PUT  /api/manager/channel-status              - Update a specific channel config
// Returns flat array of channel statuses (GET) or success (PUT)
// =====================================================

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  if (!supabaseKey) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY')
  return { supabase: createClient(supabaseUrl, supabaseKey) }
}

export async function GET(req: NextRequest) {
  try {
    const { supabase } = getAdminClient()

    const tenantId = req.nextUrl.searchParams.get('tenantId')
    if (!tenantId) {
      return NextResponse.json({ error: 'tenantId query param required' }, { status: 400 })
    }

    // Use public-schema RPC (avoids PGRST106 — tenant schemas aren't in PostgREST exposed schemas)
    const { data: channels, error: channelsError } = await supabase
      .rpc('get_channel_statuses', { p_tenant_id: tenantId })

    if (channelsError) {
      console.error('Error fetching channel statuses:', channelsError)
      return NextResponse.json({ error: 'Failed to fetch channel statuses' }, { status: 500 })
    }

    return NextResponse.json(channels || [])
  } catch (error) {
    console.error('Channel status GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { supabase } = getAdminClient()
    const body = await req.json()

    const { tenant_id, channel_type, is_enabled, config, auth_settings, rate_limits } = body
    if (!tenant_id || !channel_type) {
      return NextResponse.json({ error: 'tenant_id and channel_type required' }, { status: 400 })
    }

    // Use public-schema RPC (avoids PGRST106)
    const { error } = await supabase.rpc('update_channel_status', {
      p_tenant_id: tenant_id,
      p_channel_type: channel_type,
      p_is_enabled: typeof is_enabled === 'boolean' ? is_enabled : null,
      p_config: config || null,
      p_auth_settings: auth_settings || null,
      p_rate_limits: rate_limits || null,
    })

    if (error) {
      console.error('Error updating channel config:', error)
      return NextResponse.json({ error: 'Failed to update channel config' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Channel status PUT error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
