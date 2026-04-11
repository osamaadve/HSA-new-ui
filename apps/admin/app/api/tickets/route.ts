import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import {
  withAuthenticatedContext,
  withAgentContext,
  withSystemAdminContext
} from '@/lib/api/with-schema-context'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Tickets API using Database Functions
// =====================================================
// Uses: list_tickets(), create_ticket(), update_ticket(), delete_ticket()
// Benefits: Audit logging, validation, role-based filtering
// =====================================================

// GET /api/tickets - List tickets with filtering and pagination
export const GET = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    const search = searchParams.get('search')
    const status = searchParams.get('status')
    const priority = searchParams.get('priority')
    const category = searchParams.get('category')
    const assignee = searchParams.get('assignee')
    const team = searchParams.get('team')
    const district = searchParams.get('district')
    const source = searchParams.get('source')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    const sortBy = searchParams.get('sortBy') || 'created_at'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // For system admins, we need to handle cross-tenant queries differently
    if (context.userRole === 'system_admin' && !context.tenantId) {
      return NextResponse.json(
        {
          data: [],
          totalCount: 0,
          page,
          totalPages: 0,
          message: 'System admin cross-tenant ticket listing not yet implemented'
        },
        { status: 200 }
      )
    }

    // Call RPC function with role-based filtering  
    const { data, error } = await supabase.rpc('list_tickets', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
      p_user_role: context.userRole,
      p_filters: {
        search: search || null,
        status: status || null,
        priority: priority || null,
        category: category || null,
        assignee: assignee === 'unassigned' ? null : (assignee || null),
        team: team || null,
        district: district || null,
        source: source || null,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        sortBy,
        sortOrder
      },
      p_pagination: {
        page,
        limit
      }
    })

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch tickets' },
        { status: 500 }
      )
    }

    const tickets = data || []
    const total = tickets.length > 0 ? tickets[0].total_count : 0
    const hasMore = (page * limit) < total

    return NextResponse.json({
      data: tickets.map(({ ticket_id, ticket_status, ...ticket }: { total_count: number; ticket_id: string; ticket_status: string;[key: string]: unknown }) => ({
        id: ticket_id,
        status: ticket_status,
        ...ticket
      })),
      meta: {
        total,
        page,
        limit,
        hasMore,
        totalPages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// POST /api/tickets - Create new ticket
export const POST = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const {
      subject,
      description,
      priority_id: inputPriorityId,
      category_id,
      requester_id,
      assignee_id,
      team_id: inputTeamId,
      district_id,           // NEW: Services district
      service_catalog_id,    // NEW: Services service
      source = 'web',
      tags = [],
      metadata = {}
    } = body

    // Validation
    if (!subject || !category_id) {
      return NextResponse.json(
        { error: 'Subject and category_id are required' },
        { status: 400 }
      )
    }

    // Check permissions
    if (context.userRole === 'customer' && requester_id && requester_id !== context.userId) {
      return NextResponse.json(
        { error: 'Customers can only create tickets for themselves' },
        { status: 403 }
      )
    }

    // Set requester_id if not provided
    const finalRequesterId = requester_id || (context.userRole === 'customer' ? context.userId : null)

    if (!finalRequesterId) {
      return NextResponse.json(
        { error: 'requester_id is required when creating tickets' },
        { status: 400 }
      )
    }

    // --- LOGIC CHAIN START ---

    // 1. Fetch category with its default mappings
    const { data: category, error: catError } = await supabase
      .from("ticket_categories")
      .select("id, name, parent_id, default_priority_id, default_team_id")
      .eq("id", category_id)
      .single();

    if (catError || !category) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    // 2. Fetch ticket settings for priority mode
    // We try to fetch, if it fails (table missing in phase 1), we fallback to manual/raw behavior
    const { data: settings } = await supabase
      .from("ticket_settings")
      .select("priority_mode, allow_priority_override_roles, auto_assign_on_create")
      .single();

    // 3. Determine final priority based on mode
    let finalPriorityId = inputPriorityId;
    const priorityMode = settings?.priority_mode || 'manual'; // Default to manual if settings missing

    switch (priorityMode) {
      case "auto":
        // Always use category's default priority
        if (category.default_priority_id) {
          finalPriorityId = category.default_priority_id;
        }
        break;
      case "semi_auto":
        // Use provided priority if allowed, otherwise default
        if (!inputPriorityId) {
          finalPriorityId = category.default_priority_id;
        } else if (
          // If user role is NOT in override list, enforce default
          // Note: If allow_priority_override_roles is null/undefined, assume no overrides allowed
          settings?.allow_priority_override_roles &&
          !settings.allow_priority_override_roles.includes(context.userRole)
        ) {
          finalPriorityId = category.default_priority_id;
        }
        break;
      case "manual":
      default:
        // Require priority_id if not derived or explicitly needed
        if (!finalPriorityId && !category.default_priority_id) {
          // If we can't derive it and none is provided, it's an error
          // But existing clients might verify this valid priority_id.
          // We'll let the DB validate foreign key if null.
        }
        break;
    }

    // Ensure we have a priority if the logic requires it.
    if (!finalPriorityId && category.default_priority_id) {
      finalPriorityId = category.default_priority_id;
    }

    if (!finalPriorityId) {
      return NextResponse.json(
        { error: 'priority_id is required' },
        { status: 400 }
      )
    }


    // 4. Determine final team based on category default
    // If team is manually specified, we might keep it, or enforce category default?
    // Usually manual override is allowed for agents, but for logic chain, category drives it.
    // Let's assume inputTeamId takes precedence if user has permission, but let's default to category details.
    const finalTeamId = inputTeamId || category.default_team_id;

    // --- LOGIC CHAIN END ---

    // Call RPC function
    const { data, error } = await supabase.rpc('create_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_data: {
        subject: subject.trim(),
        description: description?.trim(),
        priority_id: finalPriorityId,
        category_id,
        requester_id: finalRequesterId,
        assignee_id: assignee_id || null,
        team_id: finalTeamId || null,
        district_id: district_id || null,           // NEW: Services district
        service_catalog_id: service_catalog_id || null,  // NEW: Services service
        source,
        tags,
        metadata: {
          ...metadata,
          created_by: context.userId,
          created_by_role: context.userRole,
          priority_mode_used: priorityMode,
          auto_derived_priority: finalPriorityId !== inputPriorityId
        }
      },
      p_user_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('Invalid priority')) {
        return NextResponse.json(
          { error: 'Invalid priority_id' },
          { status: 400 }
        )
      }
      if (error.message?.includes('Invalid or inactive category')) {
        return NextResponse.json(
          { error: 'Invalid category_id' },
          { status: 400 }
        )
      }
      if (error.message?.includes('at least 5 characters')) {
        return NextResponse.json(
          { error: 'Subject must be at least 5 characters long' },
          { status: 400 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to create ticket' },
        { status: 500 }
      )
    }

    // 6. If auto_assign_on_create is enabled, trigger assignment
    if (settings?.auto_assign_on_create && !assignee_id && finalTeamId && data?.id) {
      // Trigger background function (fire and forget inside endpoint, or await?)
      // Usually invoke returns quickly.
      try {
        await supabase.functions.invoke("auto-assignment", {
          body: { ticket_id: data.id, team_id: finalTeamId },
        });
      } catch (assignError) {
        console.warn("Auto-assignment trigger failed:", assignError);
      }
    }

    // 7. NEW: Auto-routing integration (Phase 5J)
    // If ticket has district/service, try auto-routing to find best team/agent
    if (data?.id && (district_id || service_catalog_id) && !assignee_id) {
      try {
        const { data: routingResult, error: routingError } = await supabase.rpc('auto_route_ticket', {
          p_tenant_id: context.tenantId,
          p_ticket_id: data.id
        });

        if (!routingError && routingResult?.success) {
          console.log(`[Auto-Routing] Ticket ${data.ticket_number} routed:`, {
            team: routingResult.assigned_team_name,
            agent: routingResult.assigned_agent_name,
            method: routingResult.routing_method
          });
        }
      } catch (routeError) {
        console.warn("Auto-routing failed (non-critical):", routeError);
      }
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_TICKET_CREATE,
      tableName: 'tickets',
      recordId: data?.id,
      changes: { role: context.userRole, status: 'success', subject: subject?.trim(), category_id, priority_id: finalPriorityId },
    })

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// PATCH /api/tickets - Bulk update tickets
export const PATCH = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const { ticket_ids, updates } = body

    if (!ticket_ids || !Array.isArray(ticket_ids) || ticket_ids.length === 0) {
      return NextResponse.json(
        { error: 'ticket_ids array is required' },
        { status: 400 }
      )
    }

    if (!updates || Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'updates object is required' },
        { status: 400 }
      )
    }

    // Update each ticket using RPC
    const results = await Promise.all(
      ticket_ids.map(async (ticketId) => {
        const { data, error } = await supabase.rpc('update_ticket', {
          p_tenant_id: context.tenantId,
          p_ticket_id: ticketId,
          p_updates: updates,
          p_user_id: context.userId
        })
        return { ticketId, data, error }
      })
    )

    // Check for errors
    const errors = results.filter(r => r.error)
    if (errors.length > 0) {
      console.error('Some updates failed:', errors)
      return NextResponse.json(
        {
          error: 'Some tickets failed to update',
          details: errors.map(e => ({ ticketId: e.ticketId, error: e.error?.message || 'Unknown error' }))
        },
        { status: 500 }
      )
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_TICKET_BULK_UPDATE,
      tableName: 'tickets',
      changes: { role: context.userRole, status: 'success', ticket_ids, updated_fields: Object.keys(updates) },
    })

    return NextResponse.json({
      data: results.map(r => r.data),
      message: `Updated ${results.length} tickets`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// DELETE /api/tickets - Bulk delete (close) tickets
export const DELETE = withSystemAdminContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const { ticket_ids } = body

    if (!ticket_ids || !Array.isArray(ticket_ids) || ticket_ids.length === 0) {
      return NextResponse.json(
        { error: 'ticket_ids array is required' },
        { status: 400 }
      )
    }

    // Delete each ticket using RPC
    const results = await Promise.all(
      ticket_ids.map(async (ticketId) => {
        const { data, error } = await supabase.rpc('delete_ticket', {
          p_tenant_id: context.tenantId,
          p_ticket_id: ticketId,
          p_user_id: context.userId
        })
        return { ticketId, data, error }
      })
    )

    // Check for errors
    const errors = results.filter(r => r.error)
    if (errors.length > 0) {
      console.error('Some deletions failed:', errors)
      return NextResponse.json(
        {
          error: 'Some tickets failed to delete',
          details: errors.map(e => ({ ticketId: e.ticketId, error: e.error?.message || 'Unknown error' }))
        },
        { status: 500 }
      )
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_TICKET_BULK_DELETE,
      tableName: 'tickets',
      changes: { role: context.userRole, status: 'success', ticket_ids, count: results.length },
    })

    return NextResponse.json({
      data: results.map(r => r.data),
      message: `Deleted ${results.length} tickets`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
