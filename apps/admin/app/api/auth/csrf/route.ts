import { NextResponse } from 'next/server'
import { setCSRFToken, getCSRFToken } from '@/lib/security/csrf'

/**
 * GET /api/auth/csrf
 * Generate and return CSRF token for client-side use
 */
export async function GET() {
  try {
    // Try to get existing token first
    let token = getCSRFToken()
    
    // If no token exists, create a new one
    if (!token) {
      token = setCSRFToken()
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
