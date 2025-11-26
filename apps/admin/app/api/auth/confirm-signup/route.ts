import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'

interface ConfirmSignupRequest {
  access_token: string
  refresh_token?: string
}

interface TenantMapping {
  tenant_id: string
  tenant_role: string
  tenant: {
    name: string
    schema_name: string
    status: string
  }[]
}

/**
 * POST /api/auth/confirm-signup
 * Confirm user signup via Supabase confirmation URL
 */
export async function POST(request: NextRequest) {
  try {
    const body: ConfirmSignupRequest = await request.json()
    
    if (!body.access_token) {
      return NextResponse.json(
        { error: 'Access token is required' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    try {
      // Set the session using the provided tokens
      const { data: sessionData, error: sessionError } = await supabaseAdmin.auth.setSession({
        access_token: body.access_token,
        refresh_token: body.refresh_token || ''
      })

      if (sessionError || !sessionData.user) {
        console.error('Session creation error:', sessionError)
        return NextResponse.json(
          { error: 'Invalid confirmation tokens' },
          { status: 400 }
        )
      }

      const user = sessionData.user

      // Update user's email confirmation status if not already confirmed
      if (!user.email_confirmed_at) {
        const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
          user.id,
          { 
            email_confirm: true,
            user_metadata: {
              ...user.user_metadata,
              email_confirmed: true,
              confirmed_at: new Date().toISOString()
            }
          }
        )

        if (updateError) {
          console.error('Error updating email confirmation:', updateError)
        }
      }

      // Log the signup confirmation for security auditing
      try {
        await supabaseAdmin
          .from('audit_logs')
          .insert({
            action: 'signup_confirmed',
            table_name: 'auth.users',
            user_id: user.id,
            ip_address: request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       request.ip,
            changes: {
              user_id: user.id,
              email: user.email,
              confirmed_at: new Date().toISOString(),
              user_agent: request.headers.get('user-agent'),
              confirmation_method: 'email_link'
            }
          })
      } catch (auditError) {
        console.error('Audit log error:', auditError)
        // Don't fail the request for audit logging issues
      }

      // Activate user in tenant schemas if they have mappings
      try {
        const { data: tenantMappings }: { data: TenantMapping[] | null } = await supabaseAdmin
          .from('user_tenant_mappings')
          .select(`
            tenant_id, 
            tenant_role,
            tenant:tenants!inner(name, schema_name, status)
          `)
          .eq('auth_user_id', user.id)
          .eq('is_active', true)

        if (tenantMappings && tenantMappings.length > 0) {
          // Update user status in each tenant schema
          for (const mapping of tenantMappings) {
            const tenantInfo = mapping.tenant[0] // Get first (and should be only) tenant
            if (tenantInfo && tenantInfo.status === 'active') {
              try {
                // Set tenant context and update user
                await supabaseAdmin.rpc('set_tenant_context', {
                  tenant_schema_name: tenantInfo.schema_name
                })

                await supabaseAdmin
                  .from('users')
                  .update({ 
                    status: 'active',
                    email_verified: true,
                    updated_at: new Date().toISOString()
                  })
                  .eq('id', user.id)
              } catch (tenantUpdateError) {
                console.error('Error updating user in tenant schema:', tenantUpdateError)
                // Continue with other mappings
              }
            }
          }
        }
      } catch (mappingError) {
        console.error('Error processing tenant mappings:', mappingError)
        // Don't fail confirmation for mapping issues
      }

      return NextResponse.json({
        success: true,
        message: 'Signup confirmed successfully',
        user: {
          id: user.id,
          email: user.email,
          email_confirmed: true,
          email_confirmed_at: user.email_confirmed_at || new Date().toISOString(),
          created_at: user.created_at
        },
        session: {
          access_token: sessionData.session?.access_token,
          refresh_token: sessionData.session?.refresh_token,
          expires_at: sessionData.session?.expires_at
        }
      })

    } catch (authError) {
      console.error('Authentication error during signup confirmation:', authError)
      return NextResponse.json(
        { error: 'Invalid confirmation link or tokens' },
        { status: 400 }
      )
    }

  } catch (error) {
    console.error('Confirm signup error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred during confirmation' },
      { status: 500 }
    )
  }
}
