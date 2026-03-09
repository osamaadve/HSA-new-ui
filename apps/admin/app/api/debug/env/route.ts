import { NextResponse } from 'next/server'

/**
 * Debug endpoint to check environment variable configuration
 * Returns masked values to avoid exposing sensitive data
 */
export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  
  return NextResponse.json({
    environment: process.env.NODE_ENV,
    vercel: !!process.env.VERCEL,
    supabase: {
      url: supabaseUrl ? `${supabaseUrl.substring(0, 30)}...` : 'NOT SET',
      anonKey: supabaseAnonKey 
        ? `${supabaseAnonKey.substring(0, 20)}...${supabaseAnonKey.substring(supabaseAnonKey.length - 10)}` 
        : 'NOT SET',
      anonKeyLength: supabaseAnonKey?.length || 0,
      serviceRoleKey: serviceRoleKey ? 'SET (hidden)' : 'NOT SET',
    },
    timestamp: new Date().toISOString()
  })
}
