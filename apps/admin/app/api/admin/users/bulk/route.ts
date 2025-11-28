// =====================================================
// HSA BULK USER MANAGEMENT API
// =====================================================
// API routes for bulk user operations
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

interface BulkInviteRequest {
  emails: string[]
  role: string
  tenantId?: string
  expiresInHours?: number
}

interface BulkDeactivateRequest {
  userIds: string[]
  tenantId?: string
}

/**
 * POST /api/admin/users/bulk/invite
 * Create bulk invitations for multiple users (managers and above)
 */
export const POST = withManagerContext(async (request, context) => {
  try {
    // Manager context automatically validated
    
    const body: BulkInviteRequest = await request.json()
    
    // Validate input
    if (!body.emails || !Array.isArray(body.emails) || body.emails.length === 0) {
      return NextResponse.json(
        { error: 'Emails array is required and cannot be empty' },
        { status: 400 }
      )
    }

    if (!body.role) {
      return NextResponse.json(
        { error: 'Role is required' },
        { status: 400 }
      )
    }

    // Validate role
    const validRoles = ['system_admin', 'support_manager', 'support_agent', 'customer']
    if (!validRoles.includes(body.role)) {
      return NextResponse.json(
        { error: 'Invalid role specified' },
        { status: 400 }
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    const invalidEmails = body.emails.filter(email => !emailRegex.test(email.trim()))
    
    if (invalidEmails.length > 0) {
      return NextResponse.json(
        { error: 'Invalid email addresses found', invalidEmails },
        { status: 400 }
      )
    }

    // Limit bulk operations to prevent abuse
    if (body.emails.length > 100) {
      return NextResponse.json(
        { error: 'Bulk invite limited to 100 emails per request' },
        { status: 400 }
      )
    }

    const targetTenantId = body.tenantId || context.tenantId
    
    // System admins can create invitations across tenants
    if (context.userRole !== 'system_admin' && targetTenantId !== context.tenantId) {
      return NextResponse.json(
        { error: 'Cannot create invitations for other tenants' },
        { status: 403 }
      )
    }

    const supabase = createSupabaseAdminClient()
    
    const { data: result, error } = await supabase.rpc('create_bulk_tenant_invitations', {
      tenant_id_param: targetTenantId,
      user_emails: body.emails.map(email => email.trim()),
      user_role: body.role,
      invited_by_param: context.userId,
      expires_in_hours: body.expiresInHours || 168 // 7 days default
    })

    if (error) {
      console.error('Failed to create bulk invitations:', error)
      return NextResponse.json(
        { error: 'Failed to create bulk invitations', details: error.message },
        { status: 500 }
      )
    }

    const bulkResult = result[0]
    if (!bulkResult.success) {
      return NextResponse.json(
        { error: bulkResult.message },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: `Created ${bulkResult.created_count} invitations, ${bulkResult.failed_count} failed`,
      data: {
        createdCount: bulkResult.created_count,
        failedCount: bulkResult.failed_count,
        invitationCodes: bulkResult.invitation_codes,
        failedEmails: bulkResult.failed_emails,
        tenantId: targetTenantId,
        role: body.role
      }
    })

  } catch (error) {
    console.error('Bulk invite error:', error)
    return NextResponse.json(
      { error: 'Failed to create bulk invitations' },
      { status: 500 }
    )
  }
})

/**
 * DELETE /api/admin/users/bulk
 * Bulk deactivate multiple users (managers and above)
 */
export const DELETE = withManagerContext(async (request, context) => {
  try {
    // Manager context automatically validated
    
    const body: BulkDeactivateRequest = await request.json()
    
    // Validate input
    if (!body.userIds || !Array.isArray(body.userIds) || body.userIds.length === 0) {
      return NextResponse.json(
        { error: 'User IDs array is required and cannot be empty' },
        { status: 400 }
      )
    }

    // Limit bulk operations
    if (body.userIds.length > 50) {
      return NextResponse.json(
        { error: 'Bulk deactivate limited to 50 users per request' },
        { status: 400 }
      )
    }

    const targetTenantId = body.tenantId || context.tenantId
    
    // System admins can deactivate users across tenants
    if (context.userRole !== 'system_admin' && targetTenantId !== context.tenantId) {
      return NextResponse.json(
        { error: 'Cannot deactivate users in other tenants' },
        { status: 403 }
      )
    }

    const supabase = createSupabaseAdminClient()
    let successCount = 0
    let failedCount = 0
    const results = []

    // Process each user individually for better error handling
    for (const userId of body.userIds) {
      try {
        const { data: result, error } = await supabase.rpc('deactivate_tenant_user', {
          target_user_id: userId,
          tenant_id_param: targetTenantId,
          requesting_user_id: context.userId
        })

        if (error || !result[0]?.success) {
          failedCount++
          results.push({
            userId,
            success: false,
            error: error?.message || result[0]?.message || 'Unknown error'
          })
        } else {
          successCount++
          results.push({
            userId,
            success: true
          })
        }
      } catch (err) {
        failedCount++
        results.push({
          userId,
          success: false,
          error: 'Processing error'
        })
      }
    }

    return NextResponse.json({
      success: true,
      message: `Deactivated ${successCount} users, ${failedCount} failed`,
      data: {
        successCount,
        failedCount,
        results,
        tenantId: targetTenantId
      }
    })

  } catch (error) {
    console.error('Bulk deactivate error:', error)
    return NextResponse.json(
      { error: 'Failed to bulk deactivate users' },
      { status: 500 }
    )
  }
})
