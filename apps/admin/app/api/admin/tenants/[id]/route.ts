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

    // Call database function to update tenant
    const { data: result, error } = await supabase.rpc('update_tenant', {
      tenant_id_param: tenantId,
      name_param: validatedData.name || null,
      status_param: validatedData.status || null,
      subscription_tier_param: validatedData.subscription_tier || null,
      settings_param: validatedData.settings || null,
      requesting_user_id: context.userId,
    })

    if (error) {
      console.error('Failed to update tenant:', error)
      return NextResponse.json(
        { error: 'Failed to update tenant', details: error.message },
        { status: 500 }
      )
    }

    // Check if function call was successful
    if (!result || !result.success) {
      return NextResponse.json(
        { error: result?.error || 'Update failed' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      tenant: result.tenant,
      message: result.message || `Tenant updated successfully`,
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
 * Delete a tenant (soft delete with safety checks)
 * System admin only
 */
export const DELETE = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = params.params.id

    // Check for force delete flag
    const { searchParams } = new URL(request.url)
    const forceDelete = searchParams.get('force') === 'true'

    // Call database function to delete tenant
    const { data: result, error } = await supabase.rpc('delete_tenant', {
      tenant_id_param: tenantId,
      force_delete: forceDelete,
      requesting_user_id: context.userId,
    })

    if (error) {
      console.error('Failed to delete tenant:', error)
      return NextResponse.json(
        { error: 'Failed to delete tenant', details: error.message },
        { status: 500 }
      )
    }

    // Check if function call was successful
    if (!result || !result.success) {
      return NextResponse.json(
        { 
          error: result?.error || 'Delete failed',
          tenant: result?.tenant || null,
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: result.message || 'Tenant deleted successfully',
      details: result.details,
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

    // Call database function to get tenant details
    const { data: result, error } = await supabase.rpc('get_tenant_by_id', {
      tenant_id_param: tenantId,
      requesting_user_id: context.userId,
    })

    if (error) {
      console.error('Failed to fetch tenant:', error)
      return NextResponse.json(
        { error: 'Failed to fetch tenant', details: error.message },
        { status: 500 }
      )
    }

    // Check if function call was successful
    if (!result || !result.success) {
      return NextResponse.json(
        { error: result?.error || 'Tenant not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      tenant: result.tenant,
    })

  } catch (error: any) {
    console.error('Get tenant error:', error)
    
    return NextResponse.json(
      { error: 'Failed to fetch tenant' },
      { status: 500 }
    )
  }
})
