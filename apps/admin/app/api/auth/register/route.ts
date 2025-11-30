// =====================================================
// HSA TENANT-AWARE REGISTRATION API
// =====================================================
// API route for secure tenant-aware user registration
// with invitation validation and proper tenant mapping
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth/middleware-utils'
import { withSecurity, errorResponse, isValidEmail, getClientIP, sanitizeInput } from '@/lib/security/api-helpers'
import { recordLoginAttempt } from '@/lib/security/account-lockout'

interface RegistrationRequest {
  email: string
  password: string
  name: string
  invitationCode?: string
  tenantId?: string
  role?: string
}

interface InvitationRegistrationRequest {
  invitationCode: string
  email: string
  password: string
  name: string
}

/**
 * POST /api/auth/register
 * Handle user registration with tenant context and rate limiting
 */
async function handleRegistration(request: NextRequest) {
  try {
    const body: RegistrationRequest | InvitationRegistrationRequest = await request.json()

    // Check if this is invitation-based registration
    if ('invitationCode' in body && body.invitationCode) {
      return await handleInvitationRegistration(body as InvitationRegistrationRequest, request)
    } else {
      return await handleDirectRegistration(body as RegistrationRequest)
    }
  } catch (error) {
    return errorResponse(error, 500)
  }
}

/**
 * Helper function to get role weight for JWT claims
 */
function getRoleWeight(role: string): number {
  const roleHierarchy: Record<string, number> = {
    system_admin: 4,
    support_manager: 3,
    support_agent: 2,
    customer: 1
  }
  return roleHierarchy[role] || 1
}

// ✅ SECURITY: Export rate-limited + CSRF-protected handler
export const POST = withSecurity(handleRegistration, {
  rateLimit: { limit: 5, windowMs: 60 * 60 * 1000 }, // 5 registrations per hour per IP
  csrf: true // Enable CSRF protection
})

/**
 * Handle registration with invitation code
 */
async function handleInvitationRegistration(data: InvitationRegistrationRequest, request: NextRequest) {
  const supabaseAdmin = createSupabaseAdminClient()

  // Validate input
  if (!data.invitationCode || !data.email || !data.password || !data.name) {
    return NextResponse.json(
      { error: 'Missing required fields' },
      { status: 400 }
    )
  }

  // ✅ EDGE CASE: Validate password strength
  if (data.password.length < 8) {
    return NextResponse.json(
      { error: 'Password must be at least 8 characters long' },
      { status: 400 }
    )
  }

  const hasUpperCase = /[A-Z]/.test(data.password)
  const hasLowerCase = /[a-z]/.test(data.password)
  const hasNumbers = /\d/.test(data.password)
  
  if (!hasUpperCase || !hasLowerCase || !hasNumbers) {
    return NextResponse.json(
      { error: 'Password must contain uppercase, lowercase, and numeric characters' },
      { status: 400 }
    )
  }

  // Validate invitation code
  const { data: invitationValidation, error: validationError } = await supabaseAdmin
    .rpc('validate_invitation_code', {
      invitation_code_param: data.invitationCode,
      email_param: data.email
    })

  if (validationError) {
    console.error('Invitation validation error:', validationError)
    return NextResponse.json(
      { error: 'Failed to validate invitation' },
      { status: 500 }
    )
  }

  const validation = invitationValidation[0]
  if (!validation?.is_valid) {
    return NextResponse.json(
      { error: validation?.message || 'Invalid invitation' },
      { status: 400 }
    )
  }

  // ✅ EDGE CASE: Check if email already exists
  const { data: existingUser } = await supabaseAdmin.auth.admin.listUsers()
  const userExists = existingUser?.users?.some(u => u.email === data.email)
  
  if (userExists) {
    return NextResponse.json(
      { 
        error: 'Email already registered',
        message: 'An account with this email already exists. Please login instead.'
      },
      { status: 400 }
    )
  }

  // Create auth user
  const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: data.email,
    password: data.password,
    email_confirm: true, // Auto-confirm for invited users
    user_metadata: {
      name: data.name,
      invited_to_tenant: validation.tenant_id,
      invitation_code: data.invitationCode
    }
  })

  if (authError || !authUser.user) {
    console.error('Auth user creation error:', authError)
    return NextResponse.json(
      { error: authError?.message || 'Failed to create user account' },
      { status: 400 }
    )
  }

  // Complete registration with invitation
  const { data: registrationResult, error: registrationError } = await supabaseAdmin
    .rpc('complete_invited_registration', {
      invitation_code_param: data.invitationCode,
      auth_user_id_param: authUser.user.id,
      email_param: data.email,
      name_param: data.name
    })

  if (registrationError) {
    console.error('Registration completion error:', registrationError)
    
    // Clean up auth user if tenant registration failed
    await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
    
    return NextResponse.json(
      { error: 'Failed to complete registration' },
      { status: 500 }
    )
  }

  const result = registrationResult[0]
  if (!result?.success) {
    // Clean up auth user if tenant registration failed
    await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
    
    return NextResponse.json(
      { error: result?.message || 'Registration failed' },
      { status: 400 }
    )
  }

  // ✅ AUTO-LOGIN: Create session if user was created successfully
  const ipAddress = request.headers.get('x-forwarded-for') || 
                   request.headers.get('x-real-ip') || 
                   request.ip || 'unknown'
  const userAgent = request.headers.get('user-agent') || 'Unknown'
  
  try {
    // ✅ SCHEMA ISOLATION: Update user's JWT app_metadata with schema context
    try {
      await supabaseAdmin.auth.admin.updateUserById(authUser.user.id, {
        app_metadata: {
          tenant_id: result.tenant_id,
          schema_name: result.schema_name,
          tenant_role: result.user_role,
          tenant_verified: true,
          role_weight: getRoleWeight(result.user_role || 'customer'),
          registered_at: new Date().toISOString()
        }
      })
    } catch (metadataError) {
      console.error('Failed to update user metadata:', metadataError)
      // Continue anyway - metadata can be synced on next login
    }

    // Create session for auto-login
    const { data: sessionData, error: sessionError } = await supabaseAdmin.auth.signInWithPassword({
      email: data.email,
      password: data.password
    })

    if (sessionData?.session) {
      // Create persistent session
      await supabaseAdmin.rpc('create_persistent_session', {
        session_id_param: sessionData.session.access_token,
        user_id_param: authUser.user.id,
        tenant_id_param: result.tenant_id,
        device_info_param: JSON.stringify({ userAgent }),
        ip_address_param: ipAddress,
        expires_in_hours_param: 24
      })

      // Record successful registration as successful login attempt
      recordLoginAttempt(data.email, ipAddress, true, userAgent)

      // Return with session for auto-login
      return NextResponse.json({
        success: true,
        message: 'Registration completed successfully',
        autoLogin: true,
        session: sessionData.session,
        user: {
          id: authUser.user.id,
          email: data.email,
          name: data.name
        },
        tenant: {
          id: result.tenant_id,
          schema_name: result.schema_name,
          role: result.user_role
        }
      })
    }
  } catch (sessionErr) {
    console.error('Failed to create session after registration:', sessionErr)
  }

  // If session creation fails, still return success but without auto-login
  return NextResponse.json({
    success: true,
    message: 'Registration completed successfully',
    user: {
      id: authUser.user.id,
      email: data.email,
      name: data.name
    },
    tenant: {
      id: result.tenant_id,
      schema_name: result.schema_name,
      role: result.user_role
    }
  })
}

/**
 * Handle direct registration (admin creating users)
 */
async function handleDirectRegistration(data: RegistrationRequest) {
  try {
    // Require authentication for direct registration
    const { tenant, user } = requireAuth()
    
    // Check if user has permission to create users
    if (!['system_admin', 'support_manager'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions to create users' },
        { status: 403 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    // Validate input
    if (!data.email || !data.password || !data.name) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // ✅ EDGE CASE: Validate password strength
    if (data.password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long' },
        { status: 400 }
      )
    }

    const hasUpperCase = /[A-Z]/.test(data.password)
    const hasLowerCase = /[a-z]/.test(data.password)
    const hasNumbers = /\d/.test(data.password)
    
    if (!hasUpperCase || !hasLowerCase || !hasNumbers) {
      return NextResponse.json(
        { error: 'Password must contain uppercase, lowercase, and numeric characters' },
        { status: 400 }
      )
    }

    // Use tenant from middleware context or provided tenantId
    const targetTenantId = data.tenantId || tenant.id
    const userRole = data.role || 'customer'

    // Validate email domain if restrictions exist
    const { data: domainValid, error: domainError } = await supabaseAdmin
      .rpc('validate_email_domain', {
        tenant_id_param: targetTenantId,
        email_param: data.email
      })

    if (domainError) {
      console.error('Domain validation error:', domainError)
      return NextResponse.json(
        { error: 'Failed to validate email domain' },
        { status: 500 }
      )
    }

    if (!domainValid) {
      return NextResponse.json(
        { error: 'Email domain is not allowed for this tenant' },
        { status: 400 }
      )
    }

    // Create auth user
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        name: data.name,
        tenant_id: targetTenantId,
        created_by: user.id
      }
    })

    if (authError || !authUser.user) {
      console.error('Auth user creation error:', authError)
      return NextResponse.json(
        { error: authError?.message || 'Failed to create user account' },
        { status: 400 }
      )
    }

    // Create user in tenant schema
    const { data: tenantUserResult, error: tenantUserError } = await supabaseAdmin
      .rpc('create_tenant_user', {
        tenant_id_param: targetTenantId,
        auth_user_id_param: authUser.user.id,
        email_param: data.email,
        name_param: data.name,
        role_param: userRole
      })

    if (tenantUserError) {
      console.error('Tenant user creation error:', tenantUserError)
      
      // Clean up auth user if tenant user creation failed
      await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
      
      return NextResponse.json(
        { error: 'Failed to create user in tenant' },
        { status: 500 }
      )
    }

    const result = tenantUserResult[0]
    if (!result?.success) {
      // Clean up auth user if tenant user creation failed
      await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
      
      return NextResponse.json(
        { error: result?.message || 'Failed to create tenant user' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'User created successfully',
      user: {
        id: authUser.user.id,
        email: data.email,
        name: data.name,
        role: userRole
      },
      tenant: {
        id: targetTenantId,
        schema_name: result.schema_name
      }
    })

  } catch (error) {
    if (error instanceof Error && error.message.includes('Authentication required')) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }
    
    throw error
  }
}

/**
 * GET /api/auth/register/validate-invitation?code=xxx&email=xxx
 * Validate invitation code without using it
 */
async function handleValidateInvitation(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const invitationCode = searchParams.get('code')
    const email = searchParams.get('email')

    if (!invitationCode || !email) {
      return NextResponse.json(
        { error: 'Missing invitation code or email' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    const { data: validation, error } = await supabaseAdmin
      .rpc('validate_invitation_code', {
        invitation_code_param: invitationCode,
        email_param: email
      })

    if (error) {
      console.error('Invitation validation error:', error)
      return NextResponse.json(
        { error: 'Failed to validate invitation' },
        { status: 500 }
      )
    }

    const result = validation[0]
    
    return NextResponse.json({
      valid: result?.is_valid || false,
      message: result?.message,
      tenant: result?.is_valid ? {
        id: result.tenant_id,
        name: result.tenant_name,
        schema_name: result.schema_name
      } : null,
      role: result?.user_role
    })

  } catch (error) {
    console.error('Invitation validation error:', error)
    return NextResponse.json(
      { error: 'Failed to validate invitation' },
      { status: 500 }
    )
  }
}

// ✅ SECURITY: Export rate-limited handler for invitation validation
export const GET = withSecurity(handleValidateInvitation, {
  rateLimit: { limit: 20, windowMs: 60 * 1000 }, // 20 validations per minute
  csrf: false // GET requests don't need CSRF protection
})
