// =====================================================
// TENANT SIGNUP API — Public endpoint for customer self-registration
// =====================================================
// Allows customers to create accounts from tenant landing pages.
// Creates Supabase auth user, user_tenant_mapping, and tenant schema user.
// Respects auth_settings (allow_signup, signup_requires_approval, etc.)
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSecurity, errorResponse, getClientIP, sanitizeInput } from '@/lib/security/api-helpers'

interface TenantSignupRequest {
  email: string
  password: string
  name: string
  tenantSlug: string
}

/**
 * POST /api/public/auth/tenant-signup
 * Customer self-registration from tenant landing page
 */
async function handleTenantSignup(request: NextRequest) {
  try {
    const body: TenantSignupRequest = await request.json()
    const { email, password, name, tenantSlug } = body

    // Validate required fields
    if (!email || !password || !name) {
      return NextResponse.json(
        { error: 'Name, email, and password are required' },
        { status: 400 }
      )
    }
    if (!tenantSlug) {
      return NextResponse.json(
        { error: 'Tenant identifier is required' },
        { status: 400 }
      )
    }

    // Basic password validation
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters' },
        { status: 400 }
      )
    }

    const sanitizedEmail = sanitizeInput(email.toLowerCase().trim())
    const sanitizedName = sanitizeInput(name.trim())
    const sanitizedSlug = sanitizeInput(tenantSlug.toLowerCase().trim())
    const ipAddress = getClientIP(request)
    const userAgent = request.headers.get('user-agent') || 'Unknown'

    const supabase = createSupabaseAdminClient()

    // ── Step 1: Resolve tenant and check auth_settings ──
    const { data: tenantData, error: tenantError } = await supabase
      .from('tenants')
      .select('id, name, subdomain, schema_name, status')
      .eq('subdomain', sanitizedSlug)
      .single()

    if (tenantError || !tenantData) {
      return NextResponse.json(
        { error: 'Organization not found' },
        { status: 404 }
      )
    }

    if (tenantData.status !== 'active') {
      return NextResponse.json(
        { error: 'This organization is not accepting new registrations' },
        { status: 403 }
      )
    }

    // Fetch landing page config to check auth_settings
    const { data: lpConfig } = await supabase
      .from('landing_page_configs')
      .select('auth_settings')
      .eq('tenant_id', tenantData.id)
      .single()

    const authSettings = lpConfig?.auth_settings as {
      allow_signup?: boolean
      signup_requires_approval?: boolean
      signup_default_role?: string
    } | null

    if (!authSettings?.allow_signup) {
      return NextResponse.json(
        { error: 'Self-registration is not enabled for this organization' },
        { status: 403 }
      )
    }

    const defaultRole = authSettings.signup_default_role || 'customer'
    const requiresApproval = authSettings.signup_requires_approval || false

    // ── Step 2: Create Supabase auth user ──
    // Note: Duplicate email check is handled by Supabase auth (returns error if exists)
    console.log('📝 Tenant signup attempt:', {
      email: sanitizedEmail,
      tenant: sanitizedSlug,
      ipAddress
    })

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: sanitizedEmail,
      password,
      email_confirm: !requiresApproval, // Auto-confirm if no approval needed
      user_metadata: {
        name: sanitizedName,
        tenant_id: tenantData.id,
        role: defaultRole
      },
      app_metadata: {
        tenant_id: tenantData.id,
        schema_name: tenantData.schema_name,
        tenant_role: defaultRole,
        tenant_verified: !requiresApproval,
        role_weight: defaultRole === 'customer' ? 1 : 2,
        signup_source: 'landing_page'
      }
    })

    if (authError) {
      console.error('❌ Tenant signup auth error:', authError)

      // Handle duplicate email
      if (authError.message?.includes('already been registered') || authError.message?.includes('already exists')) {
        return NextResponse.json(
          { error: 'An account with this email already exists. Please log in instead.' },
          { status: 409 }
        )
      }

      return NextResponse.json(
        { error: authError.message || 'Failed to create account' },
        { status: 400 }
      )
    }

    const user = authData.user
    if (!user) {
      return NextResponse.json(
        { error: 'Failed to create user account' },
        { status: 500 }
      )
    }

    // ── Step 4: Create tenant user via RPC (3-layer: schema.users + user_tenant_mapping + audit) ──
    const { data: rpcResult, error: rpcError } = await supabase.rpc('admin_create_tenant_user', {
      tenant_id_param: tenantData.id,
      user_data: {
        auth_user_id: user.id,
        email: sanitizedEmail,
        full_name: sanitizedName,
        phone: null,
        role: defaultRole,
        team_id: null,
        district_id: null,
        avatar_url: null,
        is_active: !requiresApproval,
      }
    })

    if (rpcError || !rpcResult?.success) {
      console.error('Failed to create tenant user (3-layer):', rpcError || rpcResult?.error)
      // Cleanup: delete auth user since tenant record failed
      try {
        await supabase.auth.admin.deleteUser(user.id)
        console.log('🗑️ Cleaned up auth user after tenant user creation failure')
      } catch (cleanupError) {
        console.error('Failed to cleanup auth user:', cleanupError)
      }
      return NextResponse.json(
        { error: rpcResult?.error || 'Failed to create user account' },
        { status: 500 }
      )
    }

    // ── Step 6: Auto-login if no approval required ──
    let session = null
    if (!requiresApproval) {
      try {
        const { data: loginData } = await supabase.auth.signInWithPassword({
          email: sanitizedEmail,
          password
        })
        session = loginData?.session || null

        if (session) {
          // Create persistent session
          await supabase.rpc('create_persistent_session', {
            session_id_param: session.access_token,
            user_id_param: user.id,
            tenant_id_param: tenantData.id,
            device_info_param: JSON.stringify({
              userAgent,
              platform: request.headers.get('sec-ch-ua-platform') || 'Unknown',
              mobile: request.headers.get('sec-ch-ua-mobile') === '?1'
            }),
            ip_address_param: ipAddress,
            expires_in_hours_param: (authSettings as Record<string, unknown>)?.default_session_hours as number || 24
          })
        }
      } catch (loginError) {
        console.error('Auto-login after signup failed:', loginError)
        // Non-fatal — user can log in manually
      }
    }

    // ── Step 7: Audit log ──
    try {
      await supabase.from('audit_logs').insert({
        user_id: user.id,
        action: 'TENANT_USER_SIGNUP',
        table_name: 'auth.users',
        record_id: user.id,
        changes: {
          ip_address: ipAddress,
          user_agent: userAgent,
          tenant_id: tenantData.id,
          tenant_slug: sanitizedSlug,
          role: defaultRole,
          requires_approval: requiresApproval,
          source: 'landing_page'
        }
      })
    } catch (auditError) {
      console.error('Failed to log audit event:', auditError)
    }

    console.log('✅ Tenant signup successful:', {
      userId: user.id,
      email: sanitizedEmail,
      tenant: sanitizedSlug,
      role: defaultRole,
      requiresApproval,
      autoLogin: !!session
    })

    return NextResponse.json({
      success: true,
      autoLogin: !!session,
      session,
      requiresApproval,
      user: {
        id: user.id,
        email: user.email,
        name: sanitizedName,
        role: defaultRole,
        tenant_id: tenantData.id,
        tenant_slug: tenantData.subdomain
      },
      message: requiresApproval
        ? 'Account created! A manager will review and activate your account.'
        : 'Account created successfully!'
    })

  } catch (error) {
    console.error('Tenant signup error:', error)
    return errorResponse(error, 500)
  }
}

// ✅ SECURITY: Rate-limited + CSRF-protected
export const POST = withSecurity(handleTenantSignup, {
  rateLimit: {
    limit: 3,
    windowMs: 15 * 60 * 1000 // 3 signups per 15 minutes per IP
  },
  csrf: true
})
