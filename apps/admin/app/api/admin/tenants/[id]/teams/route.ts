import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for creating a team
const createTeamSchema = z.object({
    name: z.string().min(2),
    description: z.string().optional(),
    settings: z.record(z.any()).optional(),
})

/**
 * GET /api/admin/tenants/[id]/teams
 * List all teams for a specific tenant
 */
export const GET = withSystemAdminContext(async (request, context, params) => {
    try {
        const tenantId = params.params.id
        const supabase = await createSupabaseServerClient()

        // Get query parameters
        const { searchParams } = new URL(request.url)
        const page = parseInt(searchParams.get('page') || '1')
        const limit = Math.min(parseInt(searchParams.get('limit') || '10'), 50)
        const search = searchParams.get('search') || ''
        const isActive = searchParams.get('is_active')

        // Use database function for listing teams
        const { data: result, error } = await supabase.rpc('list_teams', {
            p_tenant_id: tenantId,
            p_filters: {
                search: search || null,
                is_active: isActive ? isActive === 'true' : null,
            },
            p_pagination: {
                page: page,
                limit: limit
            }
        })

        if (error) {
            console.error('Error fetching tenant teams:', error)
            return NextResponse.json(
                { error: 'Failed to fetch tenant teams' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            teams: result || [],
            pagination: {
                page,
                limit,
                total: result?.[0]?.total_count || 0
            }
        })

    } catch (error) {
        console.error('Tenant teams list error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * POST /api/admin/tenants/[id]/teams
 * Create a new team in the tenant
 */
export const POST = withSystemAdminContext(async (request, context, params) => {
    try {
        const tenantId = params.params.id
        const supabase = await createSupabaseServerClient()

        // Parse and validate request body
        const body = await request.json()
        const validatedData = createTeamSchema.parse(body)

        // Use database function for creating team
        const { data: result, error } = await supabase.rpc('create_team', {
            p_tenant_id: tenantId,
            p_team_data: validatedData,
            p_user_id: context.userId
        })

        if (error) {
            console.error('Error creating tenant team:', error)
            return NextResponse.json(
                { error: error.message || 'Failed to create team' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            team: result
        }, { status: 201 })

    } catch (error) {
        console.error('Create tenant team error:', error)

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Validation failed', details: error.errors },
                { status: 400 }
            )
        }

        return NextResponse.json(
            { error: 'Failed to create team' },
            { status: 500 }
        )
    }
})
