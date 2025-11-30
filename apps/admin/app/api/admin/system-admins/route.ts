// =====================================================
// SYSTEM ADMINS MANAGEMENT API
// =====================================================
// Endpoints for managing platform administrators
// Protected: Requires super_admin role
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse, sanitizeInput } from '@/lib/security/api-helpers'
import type { CreateSystemAdminRequest, UpdateSystemAdminRequest } from '@/lib/types/system-admin'

/**
 * GET /api/admin/system-admins
 * List all system administrators
 */
export const GET = withSuperAdminContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()
    
    // Context already validates super admin access
    // Get query parameters
    const { searchParams } = new URL(request.url)
    const includeInactive = searchParams.get('include_inactive') === 'true'
    const adminLevelFilter = searchParams.get('admin_level') as string | null

    // Call database function
    const { data: admins, error } = await supabase
      .rpc('list_system_admins', {
        include_inactive: includeInactive,
        admin_level_filter: adminLevelFilter
      })

    if (error) {
      console.error('Error listing system admins:', error)
      return errorResponse(error, 500)
    }

    return NextResponse.json({
      success: true,
      data: admins,
      count: admins?.length || 0
    })

  } catch (error) {
    console.error('List system admins error:', error)
    return errorResponse(error, 500)
  }
})

/**
 * POST /api/admin/system-admins
 * Create a new system administrator
 */
export const POST = withSuperAdminContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()
    
    // Context already validates super admin access
    const body: CreateSystemAdminRequest = await request.json()

    // Validate required fields
    if (!body.auth_user_id || !body.full_name || !body.email) {
      return NextResponse.json(
        { error: 'Missing required fields: auth_user_id, full_name, email' },
        { status: 400 }
      )
    }

    // Sanitize inputs
    const sanitizedEmail = sanitizeInput(body.email.toLowerCase().trim())
    const sanitizedName = sanitizeInput(body.full_name)

    // Call database function
    const { data, error } = await supabase
      .rpc('create_system_admin', {
        auth_user_id_param: body.auth_user_id,
        full_name_param: sanitizedName,
        email_param: sanitizedEmail,
        admin_level_param: body.admin_level || 'admin',
        created_by_param: context.userId
      })
      .single()

    if (error || !data) {
      console.error('Error creating system admin:', error)
      return errorResponse(error, 500)
    }

    const result = data as { success: boolean; admin_id?: string; message: string }

    if (!result.success) {
      return NextResponse.json(
        { error: result.message },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      admin_id: result.admin_id,
      message: result.message
    }, { status: 201 })

  } catch (error) {
    console.error('Create system admin error:', error)
    return errorResponse(error, 500)
  }
})
