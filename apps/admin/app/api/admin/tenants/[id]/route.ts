import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schemas
const updateTenantSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  status: z.enum(['active', 'suspended', 'inactive']).optional(),
  subscription_tier: z.enum(['starter', 'professional', 'enterprise']).optional(),
  settings: z.record(z.any()).optional(),
})

/**
 * PUT /api/admin/tenants/[id]
 * Update tenant information (system admin only)
 */
export const PUT = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = params.params.id
    
    // Parse and validate request body
    const body = await request.json()
    const validatedData = updateTenantSchema.parse(body)

    // Check if tenant exists
    const { data: existingTenant, error: fetchError } = await supabase
      .from('tenants')
      .select('id, name, subdomain, status')
      .eq('id', tenantId)
      .single()

    if (fetchError || !existingTenant) {
      return NextResponse.json(
        { error: 'Tenant not found' },
        { status: 404 }
      )
    }

    // Build update object
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    }

    if (validatedData.name) {
      updates.name = validatedData.name
    }

    if (validatedData.status) {
      updates.status = validatedData.status
    }

    if (validatedData.subscription_tier) {
      updates.subscription_tier = validatedData.subscription_tier
    }

    if (validatedData.settings) {
      updates.settings = validatedData.settings
    }

    // Update tenant
    const { data: updatedTenant, error: updateError } = await supabase
      .from('tenants')
      .update(updates)
      .eq('id', tenantId)
      .select(`
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
        status,
        settings,
        created_at,
        updated_at
      `)
      .single()

    if (updateError) {
      console.error('Failed to update tenant:', updateError)
      return NextResponse.json(
        { error: 'Failed to update tenant', details: updateError.message },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      tenant: updatedTenant,
      message: `Tenant "${updatedTenant.name}" updated successfully`,
    })

  } catch (error: any) {
    console.error('Update tenant error:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.errors },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to update tenant' },
      { status: 500 }
    )
  }
})

/**
 * DELETE /api/admin/tenants/[id]
 * Delete a tenant and all associated data (system admin only)
 * WARNING: This is a destructive operation
 */
export const DELETE = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = params.params.id

    // Check if tenant exists
    const { data: tenant, error: fetchError } = await supabase
      .from('tenants')
      .select('id, name, subdomain, schema_name, status')
      .eq('id', tenantId)
      .single()

    if (fetchError || !tenant) {
      return NextResponse.json(
        { error: 'Tenant not found' },
        { status: 404 }
      )
    }

    // Safety check: prevent deletion of active tenants without explicit confirmation
    const { searchParams } = new URL(request.url)
    const forceDelete = searchParams.get('force') === 'true'

    if (tenant.status === 'active' && !forceDelete) {
      return NextResponse.json(
        { 
          error: 'Cannot delete active tenant',
          message: 'Tenant must be suspended or inactive before deletion. Use ?force=true to override.',
          tenant: {
            id: tenant.id,
            name: tenant.name,
            status: tenant.status,
          }
        },
        { status: 400 }
      )
    }

    // Get user count for logging
    const { count: userCount } = await supabase
      .from('tenant_users')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)

    // Soft delete: Mark tenant as deleted (recommended approach)
    // Hard delete would require dropping the schema and cascading deletes
    const { error: deleteError } = await supabase
      .from('tenants')
      .update({
        status: 'deleted',
        deleted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', tenantId)

    if (deleteError) {
      console.error('Failed to delete tenant:', deleteError)
      return NextResponse.json(
        { error: 'Failed to delete tenant', details: deleteError.message },
        { status: 500 }
      )
    }

    // Log the deletion for audit purposes
    console.log(`Tenant deleted by admin ${context.userId}:`, {
      tenantId,
      tenantName: tenant.name,
      subdomain: tenant.subdomain,
      schemaName: tenant.schema_name,
      userCount: userCount || 0,
      deletedAt: new Date().toISOString(),
      deletedBy: context.userId,
    })

    return NextResponse.json({
      success: true,
      message: `Tenant "${tenant.name}" deleted successfully`,
      details: {
        tenantId,
        name: tenant.name,
        subdomain: tenant.subdomain,
        usersAffected: userCount || 0,
      },
    })

  } catch (error: any) {
    console.error('Delete tenant error:', error)
    
    return NextResponse.json(
      { error: 'Failed to delete tenant' },
      { status: 500 }
    )
  }
})

/**
 * GET /api/admin/tenants/[id]
 * Get detailed information about a specific tenant (system admin only)
 */
export const GET = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = params.params.id

    // Fetch tenant with extended information
    const { data: tenant, error: tenantError } = await supabase
      .from('tenants')
      .select(`
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
        status,
        settings,
        features,
        created_at,
        updated_at,
        deleted_at
      `)
      .eq('id', tenantId)
      .single()

    if (tenantError || !tenant) {
      return NextResponse.json(
        { error: 'Tenant not found' },
        { status: 404 }
      )
    }

    // Get user count
    const { count: userCount } = await supabase
      .from('tenant_users')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)

    // Get ticket count (if using schema-based queries, this might need adjustment)
    let ticketCount = 0
    try {
      await supabase.rpc('set_tenant_context_schema', {
        p_tenant_id: tenantId,
        p_user_id: context.userId,
        p_user_role: context.userRole,
      })
      
      const { count } = await supabase
        .from('tickets')
        .select('*', { count: 'exact', head: true })
      
      ticketCount = count || 0
    } catch (error) {
      // If schema context fails, just set ticket count to 0
      ticketCount = 0
    }

    return NextResponse.json({
      success: true,
      tenant: {
        ...tenant,
        user_count: userCount || 0,
        ticket_count: ticketCount || 0,
      },
    })

  } catch (error: any) {
    console.error('Get tenant error:', error)
    
    return NextResponse.json(
      { error: 'Failed to fetch tenant' },
      { status: 500 }
    )
  }
})
