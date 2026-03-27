// =====================================================
// ES GLOBAL USER MANAGEMENT API
// =====================================================
// Cross-tenant user management for system administrators
// Allows viewing and managing users across all tenants
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withPermissionCheck, assertTenantAccess } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// =====================================================
// VALIDATION SCHEMAS
// =====================================================

const createUserSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email format'),
  role: z.enum(['customer', 'support_agent', 'support_manager', 'system_admin']),
  tenant_id: z.string().uuid().optional(),
  phone: z.string().optional(),
  avatar_url: z.string().url().optional(),
  password: z.string().min(8).optional()
}).refine(
  (data) => data.role === 'system_admin' || data.tenant_id,
  { message: 'tenant_id is required unless role is system_admin', path: ['tenant_id'] }
)

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function sanitizeInput(input: string): string {
  return input.trim().replace(/[<>"']/g, '')
}



/**
 * GET /api/admin/users
 * List all users across all tenants (system admin only)
 * Supports search, filtering, and pagination
 * Requires: global_users.view permission
 */
export const GET = withPermissionCheck(
  'global_users.view',
  async (request, { admin, supabase: permissionSupabase }) => {
    try {
      const { searchParams } = new URL(request.url)
      const page = parseInt(searchParams.get('page') || '1')
      const limit = parseInt(searchParams.get('limit') || '25')
      const search = searchParams.get('search') || ''
      const roleFilter = searchParams.get('role') || ''
      const statusFilter = searchParams.get('status') || ''
      const tenantIdFilter = searchParams.get('tenant_id') || ''
      const sortBy = searchParams.get('sort_by') || 'created_at'
      const sortOrder = searchParams.get('sort_order') || 'desc'

      const supabase = createSupabaseAdminClient()
      
      // Build filters object
      const filters: Record<string, unknown> = {}
      if (roleFilter) filters.role = roleFilter
      if (statusFilter) {
        // Convert status filter to is_active boolean
        filters.is_active = statusFilter === 'active' ? true : statusFilter === 'inactive' ? false : null
      }
      if (tenantIdFilter) filters.tenant_id = tenantIdFilter
      if (sortBy) filters.sort_by = sortBy
      if (sortOrder) filters.sort_order = sortOrder

      // Build pagination object
      const pagination = { page, limit }

      // Use database function for listing users
      const { data: result, error } = await supabase.rpc('list_global_users', {
        p_requesting_user_id: admin.auth_user_id,
        p_filters: filters,
        p_pagination: pagination,
        p_tenant_ids: admin.assigned_tenant_ids
      })

      if (error) {
        console.error('Failed to fetch users:', error)
        return NextResponse.json(
          { error: 'Failed to retrieve users', details: error.message },
          { status: 500 }
        )
      }

      // Get auth user details for all users (for email and metadata)
      const { data: authData } = await supabase.auth.admin.listUsers()
      const authUsersMap = new Map(authData?.users?.map(u => [u.id, u]) || [])

      // Combine data with auth user information
      const users = (result.users || []).map((user: { id: string; user_id: string; role: string; is_active: boolean; tenant_id?: string; tenant_name?: string; last_login?: string; created_at: string; updated_at?: string }) => {
        const authUser = authUsersMap.get(user.user_id)
        
        // Apply search filter on frontend (auth.users data not available in DB function)
        if (search) {
          const searchLower = search.toLowerCase()
          const nameMatch = authUser?.user_metadata?.name?.toLowerCase().includes(searchLower)
          const emailMatch = authUser?.email?.toLowerCase().includes(searchLower)
          if (!nameMatch && !emailMatch) return null
        }

        return {
          id: user.id,
          auth_user_id: user.user_id,
          name: authUser?.user_metadata?.name || authUser?.email || 'Unknown',
          email: authUser?.email || '',
          role: user.role,
          status: user.is_active ? 'active' : 'inactive', // Map boolean to status string
          tenant_id: user.tenant_id,
          tenant_name: user.tenant_name,
          avatar_url: authUser?.user_metadata?.avatar_url || null,
          phone: authUser?.user_metadata?.phone || null,
          last_login: user.last_login,
          created_at: user.created_at,
          updated_at: user.updated_at
        }
      }).filter((u: Record<string, unknown> | null) => u !== null) // Remove filtered out users

      return NextResponse.json({
        users,
        pagination: result.pagination
      })

    } catch (error) {
      console.error('Global user list error:', error)
      return NextResponse.json(
        { error: 'Failed to retrieve users' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * POST /api/admin/users
 * Create a new user in the system (system admin only)
 * Requires: global_users.manage permission
 */
export const POST = withPermissionCheck(
  'global_users.manage',
  async (request, { admin, supabase: permissionSupabase }) => {
    try {
      const body = await request.json()
      
      // Validate input
      const validation = createUserSchema.safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: 'Validation error', details: validation.error.errors },
          { status: 400 }
        )
      }

      const validatedData = validation.data
      const supabase = createSupabaseAdminClient()

      // Check if email already exists
      const { data: existingAuthUsers } = await supabase.auth.admin.listUsers()
      const emailExists = existingAuthUsers?.users?.some(u => u.email === validatedData.email)
      
      if (emailExists) {
        return NextResponse.json(
          { error: 'Email already exists' },
          { status: 409 }
        )
      }

      // If tenant_id provided, verify it exists and admin has access
      if (validatedData.tenant_id) {
        // Tenant scoping: verify admin can create users in this tenant
        const accessDenied = assertTenantAccess(admin, validatedData.tenant_id)
        if (accessDenied) return accessDenied

        const { data: tenant } = await supabase
          .from('tenants')
          .select('id')
          .eq('id', validatedData.tenant_id)
          .single()
        
        if (!tenant) {
          return NextResponse.json(
            { error: 'Tenant not found' },
            { status: 404 }
          )
        }
      }

      // Generate password if not provided
      const password = validatedData.password || Math.random().toString(36).slice(-12) + 'A1!'
      const sendResetEmail = !validatedData.password

      // Sanitize inputs
      const sanitizedName = sanitizeInput(validatedData.name)
      const sanitizedEmail = sanitizeInput(validatedData.email.toLowerCase())

      // Create auth user
      const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
        email: sanitizedEmail,
        password,
        email_confirm: true,
        user_metadata: {
          name: sanitizedName,
          phone: validatedData.phone || null,
          avatar_url: validatedData.avatar_url || null
        }
      })

      if (authError || !authUser.user) {
        console.error('Failed to create auth user:', authError)
        return NextResponse.json(
          { error: 'Failed to create user account', details: authError?.message },
          { status: 400 }
        )
      }

      // Create user mapping using database function
      if (validatedData.tenant_id || validatedData.role !== 'system_admin') {
        const { error: mappingError } = await supabase.rpc('create_global_user_mapping', {
          p_requesting_user_id: admin.auth_user_id,
          p_user_id: authUser.user.id,
          p_tenant_id: validatedData.tenant_id || null,
          p_role: validatedData.role
        })

        if (mappingError) {
          console.error('Failed to create user mapping:', mappingError)
          // Cleanup auth user
          await supabase.auth.admin.deleteUser(authUser.user.id)
          return NextResponse.json(
            { error: 'Failed to create user mapping', details: mappingError.message },
            { status: 500 }
          )
        }
      }
      
      // Create system admin entry if role is system_admin
      if (validatedData.role === 'system_admin') {
        const { error: adminError } = await supabase
          .from('system_admins')
          .insert({
            auth_user_id: authUser.user.id,
            full_name: sanitizedName,
            email: sanitizedEmail,
            admin_level: 'admin',
            is_active: true,
            status: 'active',
            permissions: ['read', 'write', 'delete'],
            created_at: new Date().toISOString()
          })

        if (adminError) {
          console.error('Failed to create system admin:', adminError)
          await supabase.auth.admin.deleteUser(authUser.user.id)
          return NextResponse.json(
            { error: 'Failed to create system admin', details: adminError.message },
            { status: 500 }
          )
        }
      }

      // Send password reset email if password was auto-generated
      if (sendResetEmail) {
        try {
          await supabase.auth.resetPasswordForEmail(sanitizedEmail)
        } catch (error) {
          console.error('Failed to send password reset email:', error)
          // Don't fail the request, just log
        }
      }

      // Audit logging is handled by create_global_user_mapping function

      return NextResponse.json({
        user: {
          id: authUser.user.id,
          name: sanitizedName,
          email: sanitizedEmail,
          role: validatedData.role,
          status: 'active',
          tenant_id: validatedData.tenant_id || null,
          created_at: authUser.user.created_at
        }
      }, { status: 201 })

    } catch (error) {
      console.error('User creation error:', error)
      return NextResponse.json(
        { error: 'Failed to create user' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)
