import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'

/**
 * GET /api/admin/auth-users/search
 * Search auth users by email
 * 
 * Query params:
 * - q: search query (email)
 * - limit: number of results (default 10)
 */
export const GET = withSystemAdminContext(async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get('q') || ''
    const limit = parseInt(searchParams.get('limit') || '10')
    
    if (!query || query.length < 2) {
      return NextResponse.json({ users: [] })
    }
    
    const supabase = createSupabaseAdminClient()
    
    // Search auth users by email
    const { data: { users }, error } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: limit
    })
    
    if (error) {
      console.error('❌ Error searching auth users:', error)
      return NextResponse.json(
        { error: 'Failed to search users', details: error.message },
        { status: 500 }
      )
    }
    
    // Filter users by email query
    const filteredUsers = users
      .filter(user => user.email?.toLowerCase().includes(query.toLowerCase()))
      .slice(0, limit)
      .map(user => ({
        id: user.id,
        email: user.email,
        name: user.user_metadata?.name || user.user_metadata?.full_name || '',
        created_at: user.created_at
      }))
    
    return NextResponse.json({ users: filteredUsers })
    
  } catch (error) {
    console.error('❌ Unexpected error in GET /api/admin/auth-users/search:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
