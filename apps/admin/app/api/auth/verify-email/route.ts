import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'

interface VerifyEmailRequest {
  token: string
  type: string
}

/**
 * POST /api/auth/verify-email
 * Verify user email with token
 */
export async function POST(request: NextRequest) {
  try {
    const body: VerifyEmailRequest = await request.json()
    
    if (!body.token || body.type !== 'signup') {
      return NextResponse.json(
        { error: 'Invalid token or token type' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    try {
      // Verify the email confirmation token
      const { data: verifyData, error: verifyError } = await supabaseAdmin.auth.verifyOtp({
        token_hash: body.token,
        type: 'signup'
      })

      if (verifyError || !verifyData.user) {
        console.error('Email verification error:', verifyError)
        
        if (verifyError?.message?.includes('expired')) {
          return NextResponse.json(
            { error: 'Verification link has expired. Please request a new one.' },
            { status: 400 }
          )
        }
        
        return NextResponse.json(
          { error: 'Invalid or expired verification link' },
          { status: 400 }
        )
      }

      // Update user's email_confirmed_at if not already set
      if (!verifyData.user.email_confirmed_at) {
        const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
          verifyData.user.id,
          { email_confirm: true }
        )

        if (updateError) {
          console.error('Error confirming email:', updateError)
        }
      }

      // Log the email verification for security auditing
      try {
        await supabaseAdmin
          .from('audit_logs')
          .insert({
            action: 'email_verified',
            table_name: 'auth.users',
            user_id: verifyData.user.id,
            ip_address: request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       request.ip,
            changes: {
              user_id: verifyData.user.id,
              email: verifyData.user.email,
              verified_at: new Date().toISOString(),
              user_agent: request.headers.get('user-agent')
            }
          })
      } catch (auditError) {
        console.error('Audit log error:', auditError)
        // Don't fail the request for audit logging issues
      }

      // Check if user has tenant mappings and activate them
      try {
        const { data: tenantMappings } = await supabaseAdmin
          .from('user_tenant_mappings')
          .select('tenant_id, tenant:tenants!inner(name, schema_name)')
          .eq('auth_user_id', verifyData.user.id)

        if (tenantMappings && tenantMappings.length > 0) {
          // Update user status in tenant schemas to active
          for (const mapping of tenantMappings) {
            try {
              await supabaseAdmin
                .from('users')
                .update({ 
                  status: 'active',
                  email_verified: true,
                  updated_at: new Date().toISOString()
                })
                .eq('id', verifyData.user.id)
            } catch (tenantUpdateError) {
              console.error('Error updating user in tenant schema:', tenantUpdateError)
              // Continue with other mappings
            }
          }
        }
      } catch (mappingError) {
        console.error('Error processing tenant mappings:', mappingError)
        // Don't fail verification for mapping issues
      }

      return NextResponse.json({
        success: true,
        message: 'Email verified successfully',
        user: {
          id: verifyData.user.id,
          email: verifyData.user.email,
          email_confirmed: true,
          email_confirmed_at: verifyData.user.email_confirmed_at || new Date().toISOString()
        }
      })

    } catch (authError) {
      console.error('Authentication error during email verification:', authError)
      return NextResponse.json(
        { error: 'Invalid or expired verification token' },
        { status: 400 }
      )
    }

  } catch (error) {
    console.error('Verify email error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred during verification' },
      { status: 500 }
    )
  }
}
