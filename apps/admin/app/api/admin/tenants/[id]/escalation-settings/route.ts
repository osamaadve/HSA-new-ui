import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// =====================================================
// Admin Escalation Settings API
// =====================================================
// GET /api/admin/tenants/[id]/escalation-settings - Get global escalation settings
// PATCH /api/admin/tenants/[id]/escalation-settings - Update global escalation settings
// =====================================================

const updateSettingsSchema = z.object({
  // Manual escalation settings
  escalation_enabled: z.boolean().optional(),
  require_escalation_reason: z.boolean().optional(),
  notify_source_manager_on_escalation: z.boolean().optional(),
  max_escalations_per_ticket: z.number().int().min(1).max(10).optional(),
  escalation_cooldown_hours: z.number().int().min(0).max(168).optional(),
  allowed_escalation_matrix: z.object({
    allowed_paths: z.array(z.object({
      from: z.string().uuid(),
      to: z.array(z.string().uuid())
    }))
  }).optional(),
  // Auto-escalation settings (moved from business_settings)
  auto_escalation_enabled: z.boolean().optional(),
  auto_escalation_thresholds: z.object({
    response_threshold_hours: z.number().min(1).max(168),
    resolution_threshold_hours: z.number().min(1).max(720),
    warning_percent: z.number().min(0).max(100),
    critical_percent: z.number().min(0).max(100)
  }).optional(),
  notify_requester_on_escalation: z.boolean().optional()
})

/**
 * GET /api/admin/tenants/[id]/escalation-settings
 * Get global escalation settings
 * Requires: tenant_settings.escalations permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.escalations',
  withSystemAdminContext(async (
  request: NextRequest,
  context,
  routeParams
) => {
  try {
    const tenantId = getRouteId(routeParams)
    
    if (!tenantId) {
      return NextResponse.json(
        { error: 'Tenant ID required' },
        { status: 400 }
      )
    }

    const supabase = createSupabaseAdminClient()

    // Call the admin RPC function to get escalation settings for the tenant
    const { data, error } = await supabase.rpc('admin_get_tenant_escalation_settings', {
      tenant_id_param: tenantId
    })

    if (error) {
      console.error('Error getting escalation settings:', error)
      return NextResponse.json(
        { error: 'Failed to get escalation settings', details: error.message },
        { status: 500 }
      )
    }

    if (data && !data.success) {
      return NextResponse.json(
        { error: data.error || 'Failed to get escalation settings' },
        { status: data.error === 'Insufficient permissions' ? 403 : 400 }
      )
    }

    return NextResponse.json({
      success: true,
      settings: data?.settings || {}
    })

  } catch (error) {
    console.error('Get escalation settings API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}),
{ logAccess: true }
)

/**
 * PATCH /api/admin/tenants/[id]/escalation-settings
 * Update global escalation settings
 * Requires: tenant_settings.escalations permission
 */
export const PATCH = withPermissionCheck(
  'tenant_settings.escalations',
  withSystemAdminContext(async (
  request: NextRequest,
  context,
  routeParams
) => {
  try {
    const tenantId = getRouteId(routeParams)
    
    if (!tenantId) {
      return NextResponse.json(
        { error: 'Tenant ID required' },
        { status: 400 }
      )
    }

    const supabase = createSupabaseAdminClient()

    // Parse and validate request body
    const body = await request.json().catch(() => ({}))
    const validation = updateSettingsSchema.safeParse(body)
    
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    // Call the admin RPC function to update escalation settings for the tenant
    const { data, error } = await supabase.rpc('admin_update_tenant_escalation_settings', {
      tenant_id_param: tenantId,
      p_settings: validation.data
    })

    if (error) {
      console.error('Error updating escalation settings:', error)
      return NextResponse.json(
        { error: 'Failed to update escalation settings', details: error.message },
        { status: 500 }
      )
    }

    if (data && !data.success) {
      return NextResponse.json(
        { error: data.error || 'Failed to update escalation settings' },
        { status: data.error === 'Only system admins can update global settings' ? 403 : 400 }
      )
    }

    console.log('⚙️ Escalation settings updated:', {
      tenantId,
      updates: Object.keys(validation.data)
    })

    return NextResponse.json({
      success: true,
      message: data?.message || 'Escalation settings updated successfully'
    })

  } catch (error) {
    console.error('Update escalation settings API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}),
{ logAccess: true }
)
