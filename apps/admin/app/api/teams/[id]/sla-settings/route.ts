import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext, getRouteId } from '@/lib/api/with-schema-context'

// GET /api/teams/[id]/sla-settings - Get team SLA settings
export const GET = withManagerContext(async (request: NextRequest, context, params) => {
    try {
        const teamId = getRouteId(params)
        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('get_team_sla_settings', {
            p_team_id: teamId,
            p_tenant_id: context.tenantId
        })

        if (error) {
            console.error('Error fetching team SLA settings:', error)
            return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Team not found' }, { status: 404 })
        }

        return NextResponse.json(data.data)
    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})

// PUT /api/teams/[id]/sla-settings - Update team SLA settings
export const PUT = withManagerContext(async (request: NextRequest, context, params) => {
    try {
        const teamId = getRouteId(params)
        const body = await request.json()
        const supabase = await createSupabaseServerClient()

        // Build settings object
        const settings: Record<string, unknown> = {}
        
        if (body.use_team_sla_settings !== undefined) {
            settings.use_team_sla_settings = body.use_team_sla_settings
        }
        if (body.working_hours !== undefined) {
            settings.working_hours = body.working_hours
        }
        if (body.holidays !== undefined) {
            settings.holidays = body.holidays
        }
        if (body.timezone !== undefined) {
            settings.timezone = body.timezone
        }

        const { data, error } = await supabase.rpc('update_team_sla_settings', {
            p_team_id: teamId,
            p_tenant_id: context.tenantId,
            p_settings: settings
        })

        if (error) {
            console.error('Error updating team SLA settings:', error)
            return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Update failed' }, { status: 400 })
        }

        return NextResponse.json({ success: true, settings: data.settings })
    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})

// POST /api/teams/[id]/sla-settings - Copy tenant settings to team
export const POST = withManagerContext(async (request: NextRequest, context, params) => {
    try {
        const teamId = getRouteId(params)
        const supabase = await createSupabaseServerClient()

        // Get tenant business settings
        const { data: tenantData, error: tenantError } = await supabase.rpc(
            'get_tenant_business_settings_for_team',
            { p_tenant_id: context.tenantId }
        )

        if (tenantError || !tenantData?.success) {
            console.error('Error fetching tenant settings:', tenantError)
            return NextResponse.json({ error: 'Failed to fetch tenant settings' }, { status: 500 })
        }

        // Copy to team settings
        const settings = {
            use_team_sla_settings: true,
            working_hours: tenantData.data.working_hours,
            holidays: tenantData.data.holidays,
            timezone: tenantData.data.timezone
        }

        const { data, error } = await supabase.rpc('update_team_sla_settings', {
            p_team_id: teamId,
            p_tenant_id: context.tenantId,
            p_settings: settings
        })

        if (error) {
            console.error('Error copying settings:', error)
            return NextResponse.json({ error: 'Failed to copy settings' }, { status: 500 })
        }

        return NextResponse.json({ 
            success: true, 
            message: 'Copied tenant settings to team',
            settings: data.settings 
        })
    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})

