import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for creating a ticket
const createTicketSchema = z.object({
    subject: z.string().min(2, 'Subject must be at least 2 characters').max(255),
    description: z.string().optional(),
    status: z.enum(['open', 'in_progress', 'pending', 'resolved', 'closed']).default('open'),
    priority_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    category_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    requester_id: z.string().uuid('Must be a valid UUID'),
    assignee_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    team_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    source: z.enum(['web', 'email', 'api', 'chat', 'phone']).default('web'),
    tags: z.array(z.string()).optional(),
    metadata: z.record(z.unknown()).optional(),
    due_date: z.string().datetime().optional().nullable(),
    sla_deadline: z.string().datetime().optional().nullable(),
    // Phase 2: District and Service Catalog support
    district_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    service_catalog_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
})

// Validation schema for query parameters
const querySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    search: z.string().nullish(),
    status: z.enum(['open', 'in_progress', 'pending', 'resolved', 'closed']).nullish(),
    priority_id: z.string().uuid().nullish(),
    category_id: z.string().uuid().nullish(),
    assignee_id: z.string().uuid().nullish(),
    team_id: z.string().uuid().nullish(),
    source: z.enum(['web', 'email', 'api', 'chat', 'phone']).nullish(),
})

/**
 * GET /api/admin/tenants/[id]/tickets
 * Get all tickets from tenant's isolated schema with extensive filtering
 * 
 * Query params:
 * - limit: number (1-100, default 50)
 * - offset: number (default 0)
 * - search: string (searches subject, description, ticket_number)
 * - status: enum (open, in_progress, pending, resolved, closed)
 * - priority_id: UUID
 * - category_id: UUID
 * - assignee_id: UUID
 * - team_id: UUID
 * - source: enum (web, email, api, chat, phone)
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const { searchParams } = new URL(request.url)
        
        // Validate and parse query parameters
        const queryParams = querySchema.parse({
            limit: searchParams.get('limit'),
            offset: searchParams.get('offset'),
            search: searchParams.get('search'),
            status: searchParams.get('status'),
            priority_id: searchParams.get('priority_id'),
            category_id: searchParams.get('category_id'),
            assignee_id: searchParams.get('assignee_id'),
            team_id: searchParams.get('team_id'),
            source: searchParams.get('source'),
        })
        
        console.log('🔍 Fetching tenant tickets:', {
            tenantId,
            params: queryParams,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()
        
        // Call the database function
        const { data, error } = await supabase.rpc('admin_get_tenant_tickets', {
            tenant_id_param: tenantId,
            limit_param: queryParams.limit,
            offset_param: queryParams.offset,
            search_param: queryParams.search || null,
            status_filter: queryParams.status || null,
            priority_filter: queryParams.priority_id || null,
            category_filter: queryParams.category_id || null,
            assignee_filter: queryParams.assignee_id || null,
            team_filter: queryParams.team_id || null,
            source_filter: queryParams.source || null,
        })
        
        if (error) {
            console.error('❌ Error fetching tenant tickets:', error)
            return NextResponse.json(
                { error: 'Failed to fetch tickets', details: error.message },
                { status: 500 }
            )
        }
        
        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch tickets' },
                { status: 404 }
            )
        }
        
        console.log('✅ Fetched tenant tickets:', {
            count: data.tickets?.length || 0,
            total: data.total,
            page: data.page
        })
        
        return NextResponse.json(data)
        
    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/tickets:', error)
        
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
})

/**
 * POST /api/admin/tenants/[id]/tickets
 * Create a new ticket in tenant's isolated schema
 * 
 * Body:
 * - subject: string (required, 2-255 chars)
 * - description: string (optional)
 * - status: enum (optional, default 'open')
 * - priority_id: UUID (optional)
 * - category_id: UUID (optional)
 * - requester_id: UUID (required)
 * - assignee_id: UUID (optional)
 * - team_id: UUID (optional)
 * - source: enum (optional, default 'web')
 * - tags: string[] (optional)
 * - metadata: object (optional)
 * - due_date: datetime (optional)
 * - sla_deadline: datetime (optional)
 */
export const POST = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        
        // Validate request body
        const validated = createTicketSchema.parse(body)
        
        console.log('➕ Creating tenant ticket:', {
            tenantId,
            subject: validated.subject,
            requester_id: validated.requester_id,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()
        
        // Call the database function
        const { data, error } = await supabase.rpc('admin_create_tenant_ticket', {
            tenant_id_param: tenantId,
            ticket_data: validated as Record<string, unknown>,
        })
        
        if (error) {
            console.error('❌ Error creating tenant ticket:', error)
            return NextResponse.json(
                { error: 'Failed to create ticket', details: error.message },
                { status: 500 }
            )
        }
        
        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to create ticket' },
                { status: 400 }
            )
        }
        
        console.log('✅ Created tenant ticket:', {
            ticketId: data.ticket?.id,
            ticketNumber: data.ticket?.ticket_number
        })
        
        return NextResponse.json(data, { status: 201 })
        
    } catch (error) {
        console.error('❌ Unexpected error in POST /api/admin/tenants/[id]/tickets:', error)
        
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
})
