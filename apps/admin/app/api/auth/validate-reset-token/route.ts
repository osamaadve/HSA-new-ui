import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'

// =====================================================
// NOTE: NO CONTEXT WRAPPER - BY DESIGN
// =====================================================
// This route does NOT use withAuthenticatedContext because:
// - User is validating reset token before authentication
// - Token-based validation from password reset flow
// - Called from reset password page before user logs in
// =====================================================

interface ValidateTokenRequest {
  token: string
  type: string
}

/**
 * POST /api/auth/validate-reset-token
 * Validate password reset token without consuming it
 */
export async function POST(request: NextRequest) {
  try {
    const body: ValidateTokenRequest = await request.json()
    
    if (!body.token || body.type !== 'recovery') {
      return NextResponse.json(
        { 
          valid: false, 
          message: 'Invalid token or token type' 
        },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    try {
      // Verify token by attempting to decode it
      // Note: This is a simplified validation - in a real implementation,
      // you might want to check token expiry and other factors
      
      // For Supabase, we can validate by checking if the token format is correct
      // and hasn't been used yet. Since we can't validate without consuming,
      // we'll do a basic format check
      
      const tokenParts = body.token.split('.')
      if (tokenParts.length !== 3) {
        return NextResponse.json({
          valid: false,
          message: 'Invalid token format'
        })
      }

      // Try to decode the JWT payload to check basic validity
      try {
        const payload = JSON.parse(atob(tokenParts[1]))
        
        // Check if token is expired
        const now = Math.floor(Date.now() / 1000)
        if (payload.exp && payload.exp < now) {
          return NextResponse.json({
            valid: false,
            message: 'Reset token has expired'
          })
        }

        // Check if it's a recovery token
        if (payload.aud !== 'authenticated' || !payload.recovery_sent_at) {
          return NextResponse.json({
            valid: false,
            message: 'Invalid recovery token'
          })
        }

        return NextResponse.json({
          valid: true,
          message: 'Token is valid'
        })

      } catch (decodeError) {
        return NextResponse.json({
          valid: false,
          message: 'Invalid token format'
        })
      }

    } catch (error) {
      console.error('Token validation error:', error)
      return NextResponse.json({
        valid: false,
        message: 'Unable to validate token'
      })
    }

  } catch (error) {
    console.error('Validate reset token error:', error)
    return NextResponse.json(
      { 
        valid: false, 
        message: 'An unexpected error occurred' 
      },
      { status: 500 }
    )
  }
}
