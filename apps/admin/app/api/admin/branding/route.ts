import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/branding
 * 
 * Fetch platform branding configuration (singleton row).
 * Publicly readable — needed by login page, landing page, etc.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data, error } = await supabase
      .from('platform_branding')
      .select('*')
      .limit(1)
      .single()

    if (error) {
      console.error('[Branding API] GET error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch branding configuration' },
        { status: 500 }
      )
    }

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    })
  } catch (error) {
    console.error('[Branding API] Unexpected error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/admin/branding
 * 
 * Update platform branding configuration.
 * Requires authentication (system_admin role enforced at RLS level).
 */
export async function PUT(request: NextRequest) {
  try {
    // Extract auth token from cookies
    const authHeader = request.headers.get('authorization')

    // Create authenticated client
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Verify the user is authenticated and has system_admin role
    let userId: string | null = null

    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7)
      const { data: { user }, error } = await supabase.auth.getUser(token)
      if (error || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
      userId = user.id
    } else {
      // Try to get session from cookie-based auth
      const { createServerComponentClient } = await import('@supabase/auth-helpers-nextjs')
      const { cookies } = await import('next/headers')
      const cookieStore = cookies()
      const authClient = createServerComponentClient({ cookies: () => cookieStore })
      const { data: { session } } = await authClient.auth.getSession()
      
      if (!session?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
      userId = session.user.id
    }

    // Check system_admin role
    const { data: adminUser, error: adminError } = await supabase
      .from('system_admins')
      .select('id, admin_level')
      .eq('auth_user_id', userId)
      .eq('is_active', true)
      .eq('status', 'active')
      .single()

    if (adminError || !adminUser) {
      return NextResponse.json(
        { error: 'Forbidden: system admin access required' },
        { status: 403 }
      )
    }

    // Parse request body
    const body = await request.json()

    // Remove fields that should not be directly updated
    delete body.id
    delete body.created_at
    delete body.updated_at

    // Add audit fields
    body.updated_by = userId

    // Get the singleton row ID
    const { data: existing, error: fetchError } = await supabase
      .from('platform_branding')
      .select('id')
      .limit(1)
      .single()

    if (fetchError || !existing) {
      return NextResponse.json(
        { error: 'Branding configuration not found. Run the migration to create it.' },
        { status: 404 }
      )
    }

    // Update the singleton row
    const { data, error: updateError } = await supabase
      .from('platform_branding')
      .update(body)
      .eq('id', existing.id)
      .select()
      .single()

    if (updateError) {
      console.error('[Branding API] PUT error:', updateError)
      return NextResponse.json(
        { error: 'Failed to update branding configuration' },
        { status: 500 }
      )
    }

    // Revalidate caches to ensure new data is fetched immediately
    const { revalidatePath } = await import('next/cache')
    revalidatePath('/api/admin/branding')
    revalidatePath('/', 'layout') // Revalidate everything so the UI updates

    return NextResponse.json(data)
  } catch (error) {
    console.error('[Branding API] Unexpected error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
