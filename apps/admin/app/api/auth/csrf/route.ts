import { NextResponse } from 'next/server'
import { setCSRFToken, getCSRFToken } from '@/lib/security/csrf'

// =====================================================
// NOTE: NO CONTEXT WRAPPER - BY DESIGN
// =====================================================
// This route does NOT use withAuthenticatedContext because:
// - It's a public endpoint for generating CSRF tokens
// - Called before user authentication
// - Required for login/register forms to work
// =====================================================

/**
 * GET /api/auth/csrf
 * Generate and return CSRF token for client-side use
 */
export async function GET() {
  try {
    // Try to get existing token first
    let token = await getCSRFToken()
    
    // If no token exists, create a new one
    if (!token) {
      token = await setCSRFToken()
    }

    return NextResponse.json({
      token,
      success: true
    })
  } catch (error) {
    console.error('CSRF token generation error:', error)
    return NextResponse.json(
      { error: 'Failed to generate CSRF token' },
      { status: 500 }
    )
  }
}
