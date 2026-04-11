import { NextResponse } from 'next/server'

/**
 * Debug endpoint to check environment variable configuration
 * Returns masked values to avoid exposing sensitive data
 */
export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  
  // Check for hidden characters
  const keyHasHiddenChars = supabaseAnonKey 
    ? supabaseAnonKey !== supabaseAnonKey.trim() || /[\r\n\t]/.test(supabaseAnonKey)
    : false
  
  // Test Supabase REST API connection with anon key
  let restApiTest = 'NOT TESTED'
  let authApiTest = 'NOT TESTED'
  
  if (supabaseUrl && supabaseAnonKey) {
    const trimmedKey = supabaseAnonKey.trim()
    
    // Test REST API
    try {
      const restResponse = await fetch(`${supabaseUrl}/rest/v1/`, {
        headers: {
          'apikey': trimmedKey,
          'Authorization': `Bearer ${trimmedKey}`
        }
      })
      restApiTest = restResponse.ok 
        ? 'SUCCESS' 
        : `FAILED: ${restResponse.status} ${restResponse.statusText}`
    } catch (error) {
      restApiTest = `ERROR: ${error instanceof Error ? error.message : 'Unknown'}`
    }
    
    // Test Auth API (this is what fails during login)
    try {
      const authResponse = await fetch(`${supabaseUrl}/auth/v1/settings`, {
        headers: {
          'apikey': trimmedKey,
          'Authorization': `Bearer ${trimmedKey}`
        }
      })
      const authBody = await authResponse.text()
      authApiTest = authResponse.ok 
        ? 'SUCCESS' 
        : `FAILED: ${authResponse.status} - ${authBody.substring(0, 100)}`
    } catch (error) {
      authApiTest = `ERROR: ${error instanceof Error ? error.message : 'Unknown'}`
    }
  }
  
  return NextResponse.json({
    environment: process.env.NODE_ENV,
    vercel: !!process.env.VERCEL,
    supabase: {
      url: supabaseUrl ? `${supabaseUrl.substring(0, 30)}...` : 'NOT SET',
      anonKey: supabaseAnonKey 
        ? `${supabaseAnonKey.trim().substring(0, 20)}...${supabaseAnonKey.trim().substring(supabaseAnonKey.trim().length - 10)}` 
        : 'NOT SET',
      anonKeyLength: supabaseAnonKey?.length || 0,
      anonKeyTrimmedLength: supabaseAnonKey?.trim().length || 0,
      hasHiddenChars: keyHasHiddenChars,
      serviceRoleKey: serviceRoleKey ? 'SET (hidden)' : 'NOT SET',
      restApiTest,
      authApiTest,
    },
    timestamp: new Date().toISOString()
  })
}
