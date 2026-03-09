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
  
  // Test Supabase connection with anon key
  let supabaseTestResult = 'NOT TESTED'
  if (supabaseUrl && supabaseAnonKey) {
    try {
      const testResponse = await fetch(`${supabaseUrl}/rest/v1/`, {
        headers: {
          'apikey': supabaseAnonKey.trim(),
          'Authorization': `Bearer ${supabaseAnonKey.trim()}`
        }
      })
      supabaseTestResult = testResponse.ok 
        ? 'SUCCESS' 
        : `FAILED: ${testResponse.status} ${testResponse.statusText}`
    } catch (error) {
      supabaseTestResult = `ERROR: ${error instanceof Error ? error.message : 'Unknown'}`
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
      connectionTest: supabaseTestResult,
    },
    timestamp: new Date().toISOString()
  })
}
