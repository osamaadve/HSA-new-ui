// =====================================================
// PERMISSIONS DEFINITIONS API
// =====================================================
// Endpoints for retrieving permission definitions and roles
// Protected: Requires authenticated admin
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

/**
 * GET /api/admin/permissions
 * Get all permission definitions and optionally system roles
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const GET = withSuperAdminContext(async (request, _context) => {
  try {
    const supabase = createSupabaseAdminClient()

    // Get query parameters
    const { searchParams } = new URL(request.url)
    const includeRoles = searchParams.get('include_roles') === 'true'
    const category = searchParams.get('category') || undefined
    const includeInactive = searchParams.get('include_inactive') === 'true'

    // Get permission definitions
    const { data: permissions, error: permError } = await supabase
      .rpc('get_permission_definitions', {
        category_filter: category || null,
        include_inactive: includeInactive
      })

    if (permError) {
      console.error('Error fetching permission definitions:', permError)
      return errorResponse(permError, 500)
    }

    // Optionally get system roles
    let roles = null
    if (includeRoles) {
      const { data: rolesData, error: rolesError } = await supabase
        .rpc('get_system_roles', {
          include_inactive: includeInactive
        })

      if (rolesError) {
        console.error('Error fetching system roles:', rolesError)
      } else {
        roles = rolesData
      }
    }

    // Group permissions by category
    const groupedPermissions = (permissions || []).reduce((acc: Record<string, typeof permissions>, perm: {
      category: string
      category_ar: string
      key: string
      name: string
      name_ar: string
      description: string
      description_ar: string
      sort_order: number
      is_active: boolean
    }) => {
      const cat = perm.category
      if (!acc[cat]) {
        acc[cat] = {
          category: perm.category,
          category_ar: perm.category_ar,
          permissions: []
        }
      }
      acc[cat].permissions.push({
        key: perm.key,
        name: perm.name,
        name_ar: perm.name_ar,
        description: perm.description,
        description_ar: perm.description_ar,
        sort_order: perm.sort_order,
        is_active: perm.is_active
      })
      return acc
    }, {} as Record<string, typeof permissions>)

    return NextResponse.json({
      success: true,
      data: {
        permissions: permissions || [],
        grouped: Object.values(groupedPermissions),
        roles: roles
      }
    })

  } catch (error) {
    console.error('Get permissions error:', error)
    return errorResponse(error, 500)
  }
})
