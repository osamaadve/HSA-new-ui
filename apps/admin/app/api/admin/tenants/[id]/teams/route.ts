import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schema for escalation settings
const escalationSettingsSchema = z.object({
    allow_agent_escalation: z.boolean().optional(),
    allowed_target_teams: z.array(z.string().uuid()).optional(),
    require_manager_approval: z.boolean().optional(),
    auto_assign_on_receive: z.boolean().optional(),
    notify_on_incoming_escalation: z.array(z.enum(['manager', 'all_agents'])).optional(),
})

// Validation schema for creating a team
const createTeamSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(255),
    description: z.string().optional(),
    manager_id: z.string().uuid('Valid manager ID required'),
    settings: z.record(z.unknown()).optional(),
    escalation_settings: escalationSettingsSchema.optional(),
    is_active: z.boolean().optional(),
})

// Validation schema for updating a team (all fields optional except name validation)
const updateTeamSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(255).optional(),
    description: z.string().optional(),
    manager_id: z.string().uuid('Valid manager ID required').optional(),
    settings: z.record(z.unknown()).optional(),
    escalation_settings: escalationSettingsSchema.optional(),
    is_active: z.boolean().optional(),
})

// Validation schema for query parameters
const querySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    search: z.string().nullish(),
    status: z.enum(['true', 'false']).nullish(),
})

/**
 * GET /api/admin/tenants/[id]/teams
 * Get all teams from tenant's isolated schema
 * 
 * Query params:
 * - limit: number (1-100, default 50)
 * - offset: number (default 0)
 * - search: string (searches name and description)
 * - status: boolean (is_active filter)
 * 
 * Requires: tenant_settings.teams permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.teams',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const { searchParams } = new URL(request.url)
        
        // Validate and parse query parameters (use undefined for missing values to trigger defaults)
        const queryParams = querySchema.parse({
            limit: searchParams.get('limit') ?? undefined,
            offset: searchParams.get('offset') ?? undefined,
            search: searchParams.get('search'),
            status: searchParams.get('status'),
        })
        
        console.log('🔍 Fetching tenant teams:', {
            tenantId,
            params: queryParams,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()
        
        // Call the database function
        const { data, error } = await supabase.rpc('admin_get_tenant_teams', {
            tenant_id_param: tenantId,
            limit_param: queryParams.limit,
            offset_param: queryParams.offset,
            search_param: queryParams.search || null,
            status_filter: queryParams.status === 'true' ? true : queryParams.status === 'false' ? false : null,
        })
        
        if (error) {
            console.error('❌ Error fetching tenant teams:', error)
            return NextResponse.json(
                { error: 'Failed to fetch teams', details: error.message },
                { status: 500 }
            )
        }
        
        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch teams' },
                { status: 404 }
            )
        }
        
        console.log('✅ Fetched tenant teams:', {
            count: data.teams?.length || 0,
            total: data.total,
            page: data.page
        })
        
        return NextResponse.json(data)
        
    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/teams:', error)
        
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Invalid query parameters', details: error.errors },
                { status: 400 }
            )
        }
        
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}),
{ logAccess: true }
)

/**
 * POST /api/admin/tenants/[id]/teams
 * Create a new team in tenant's isolated schema
 * 
 * Body:
 * - name: string (required, 2-255 chars)
 * - description: string (optional)
 * - manager_id: string UUID (required, must be a support_manager)
 * - settings: object (optional)
 * - escalation_settings: object (optional) {
 *     allow_agent_escalation: boolean,
 *     allowed_target_teams: string[],
 *     require_manager_approval: boolean,
 *     auto_assign_on_receive: boolean,
 *     notify_on_incoming_escalation: ('manager' | 'all_agents')[]
 *   }
 * - is_active: boolean (optional, default true)
 * 
 * Requires: tenant_settings.teams permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.teams',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        
        // Validate request body
        const validated = createTeamSchema.parse(body)
        
        console.log('➕ Creating tenant team:', {
            tenantId,
            name: validated.name,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()
        
        // Call the database function
        const { data, error } = await supabase.rpc('admin_create_tenant_team', {
            tenant_id_param: tenantId,
            team_data: validated as Record<string, unknown>,
        })
        
        if (error) {
            console.error('❌ Error creating tenant team:', error)
            return NextResponse.json(
                { error: 'Failed to create team', details: error.message },
                { status: 500 }
            )
        }
        
        if (!data || !data.success) {
            const statusCode = data?.error?.includes('already exists') ? 409 : 400
            return NextResponse.json(
                { error: data?.error || 'Failed to create team' },
                { status: statusCode }
            )
        }
        
        console.log('✅ Created tenant team:', {
            teamId: data.team?.id,
            name: validated.name
        })
        
        return NextResponse.json(data, { status: 201 })
        
    } catch (error) {
        console.error('❌ Unexpected error in POST /api/admin/tenants/[id]/teams:', error)
        
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Invalid request body', details: error.errors },
                { status: 400 }
            )
        }
        
        if (error instanceof SyntaxError) {
            return NextResponse.json(
                { error: 'Invalid JSON in request body' },
                { status: 400 }
            )
        }
        
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}),
{ logAccess: true }
)
