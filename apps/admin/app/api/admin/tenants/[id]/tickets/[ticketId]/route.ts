import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for updating a ticket
const updateTicketSchema = z.object({
    subject: z.string().min(2, 'Subject must be at least 2 characters').max(255).optional(),
    description: z.string().optional(),
    status: z.enum(['open', 'in_progress', 'pending', 'resolved', 'closed']).optional(),
    priority_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    category_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    assignee_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    team_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    tags: z.array(z.string()).optional(),
    metadata: z.record(z.unknown()).optional(),
    due_date: z.string().datetime().optional().nullable(),
    sla_deadline: z.string().datetime().optional().nullable(),
    // Phase 2: District and Service Catalog support
    district_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    service_catalog_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
})

/**
 * GET /api/admin/tenants/[id]/tickets/[ticketId]
 * Get a single ticket's details from tenant's isolated schema
 * Includes full details: priority, category, requester, assignee, team, messages, attachments
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const ticketId = (routeParams as RouteParams)?.params?.ticketId
        
        console.log('🔍 Fetching tenant ticket:', {
            tenantId,
            ticketId,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_ticket_by_id', {
            tenant_id_param: tenantId,
            ticket_id_param: ticketId
        })

        if (error) {
            console.error('❌ Error fetching tenant ticket:', error)
            return NextResponse.json(
                { error: 'Failed to fetch ticket details', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Ticket not found' },
                { status: 404 }
            )
        }

        console.log('✅ Fetched tenant ticket:', { 
            ticketId: data.ticket?.id,
            ticketNumber: data.ticket?.ticket_number,
            messageCount: data.ticket?.messages?.length || 0,
            attachmentCount: data.ticket?.attachments?.length || 0
        })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/tickets/[ticketId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/tickets/[ticketId]
 * Update a ticket's details in tenant's isolated schema
 * Auto-sets timestamps based on status changes
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const ticketId = (routeParams as RouteParams)?.params?.ticketId

        // Parse and validate request body
        const body = await request.json()
        const validated = updateTicketSchema.parse(body)

        console.log('✏️ Updating tenant ticket:', {
            tenantId,
            ticketId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_tenant_ticket', {
            tenant_id_param: tenantId,
            ticket_id_param: ticketId,
            ticket_data: validated as Record<string, unknown>
        })

        if (error) {
            console.error('❌ Error updating tenant ticket:', error)
            return NextResponse.json(
                { error: 'Failed to update ticket', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update ticket' },
                { status: 400 }
            )
        }

        console.log('✅ Updated tenant ticket:', { 
            ticketId,
            newStatus: data.ticket?.status
        })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/tickets/[ticketId]:', error)

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Validation failed', details: error.errors },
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

/**
 * DELETE /api/admin/tenants/[id]/tickets/[ticketId]
 * Close/delete a ticket from tenant's isolated schema
 * 
 * Query params:
 * - hard: boolean (if true, permanently delete; default: soft delete/close)
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const ticketId = (routeParams as RouteParams)?.params?.ticketId
        const { searchParams } = new URL(request.url)
        const hardDelete = searchParams.get('hard') === 'true'

        console.log('🗑️ Deleting tenant ticket:', {
            tenantId,
            ticketId,
            hardDelete,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_tenant_ticket', {
            tenant_id_param: tenantId,
            ticket_id_param: ticketId,
            hard_delete: hardDelete
        })

        if (error) {
            console.error('❌ Error deleting tenant ticket:', error)
            return NextResponse.json(
                { error: 'Failed to delete ticket', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to delete ticket' },
                { status: 400 }
            )
        }

        console.log('✅ Deleted tenant ticket:', { ticketId, hardDelete })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/tickets/[ticketId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
