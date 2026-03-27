// =====================================================
// SYSTEM ADMINS MANAGEMENT API
// =====================================================
// Endpoints for managing platform administrators
// Protected: Requires system_admins permissions
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { errorResponse, sanitizeInput } from '@/lib/security/api-helpers'
import type { CreateSystemAdminRequest } from '@/lib/types/system-admin'

/**
 * GET /api/admin/system-admins
 * List all system administrators
 */
export const GET = withPermissionCheck(
  'system_admins.view',
  async (request) => {
    try {
      const supabase = createSupabaseAdminClient()
      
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

      // Enrich admins with assigned tenant count
      let enrichedAdmins = admins || []
      try {
        const adminIds = enrichedAdmins.map((a: { id: string }) => a.id)
        if (adminIds.length > 0) {
          const { data: counts } = await supabase
            .from('system_admin_tenant_assignments')
            .select('admin_id')

          if (counts) {
            const countMap: Record<string, number> = {}
            for (const row of counts) {
              countMap[row.admin_id] = (countMap[row.admin_id] || 0) + 1
            }
            enrichedAdmins = enrichedAdmins.map((a: { id: string; admin_level: string }) => ({
              ...a,
              assigned_tenant_count: a.admin_level === 'super_admin' ? null : (countMap[a.id] || 0),
            }))
          }
        }
      } catch {
        // If table doesn't exist yet (migration not applied), skip enrichment
      }

      return NextResponse.json({
        success: true,
        data: enrichedAdmins,
        count: enrichedAdmins?.length || 0
      })

    } catch (error) {
      console.error('List system admins error:', error)
      return errorResponse(error, 500)
    }
  },
  { logAccess: true }
)

/**
 * POST /api/admin/system-admins
 * Create a new system administrator
 */
export const POST = withPermissionCheck(
  'system_admins.create',
  async (request, { admin}) => {
    try {
      const supabase = createSupabaseAdminClient()
      
      const body: CreateSystemAdminRequest = await request.json()

      // Validate required fields
      if (!body.full_name || !body.email) {
        return NextResponse.json(
          { error: 'Missing required fields: full_name, email' },
          { status: 400 }
        )
      }

      let authUserId = body.auth_user_id

      // If auth_user_id is not provided, create a new auth user
      if (!authUserId) {
        // Generate a temporary password if not provided (in a real app, we'd send an invite)
        // For now, we'll set a default one or require it in the body if we want to set it
        // Better approach: generate a random password and let them reset it, or send magic link
        // For this implementation, we'll assume we want to create the user with a known password or random one
        
        const tempPassword = body.password || Math.random().toString(36).slice(-12) + "A1!"
        
        const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
          email: body.email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: {
            full_name: body.full_name
          }
        })

        if (authError || !authUser.user) {
          console.error('Failed to create auth user:', authError)
          return NextResponse.json(
            { error: 'Failed to create user account', details: authError?.message },
            { status: 400 }
          )
        }

        authUserId = authUser.user.id
      }

      // Sanitize inputs
      const sanitizedEmail = sanitizeInput(body.email.toLowerCase().trim())
      const sanitizedName = sanitizeInput(body.full_name)

      // Call database function
      const { data, error } = await supabase
        .rpc('create_system_admin', {
          auth_user_id_param: authUserId,
          full_name_param: sanitizedName,
          email_param: sanitizedEmail,
          admin_level_param: body.admin_level || 'admin',
          created_by_param: admin.auth_user_id
        })
        .single()

      if (error || !data) {
        console.error('Error creating system admin:', error)
        // If we created a user but failed to make them admin, we might want to clean up
        // But for now, let's just return the error
        return errorResponse(error, 500)
      }

      const result = data as { success: boolean; admin_id?: string; message: string }

      if (!result.success) {
        return NextResponse.json(
          { error: result.message },
          { status: 400 }
        )
      }

      // Log the activity
      await supabase.rpc('log_admin_activity', {
        admin_id_param: admin.id,
        action_param: 'SYSTEM_ADMIN_CREATED',
        resource_type_param: 'system_admins',
        resource_id_param: result.admin_id,
        details_param: {
          created_admin_email: sanitizedEmail,
          created_admin_level: body.admin_level || 'admin',
          created_new_auth_user: !body.auth_user_id
        },
        success_param: true
      })

      return NextResponse.json({
        success: true,
        admin_id: result.admin_id,
        message: result.message,
        created_user: !body.auth_user_id // Flag to indicate we created a new user
      }, { status: 201 })

    } catch (error) {
      console.error('Create system admin error:', error)
      return errorResponse(error, 500)
    }
  },
  { logAccess: true }
)
