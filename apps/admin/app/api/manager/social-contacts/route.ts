import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Social Contacts API
// =====================================================
// GET /api/manager/social-contacts - List unified social contacts
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const platform = searchParams.get('platform') || undefined
    const search = searchParams.get('search') || undefined
    const authStatus = searchParams.get('auth_status') || undefined
    const hasUser = searchParams.get('has_user') !== null
      ? searchParams.get('has_user') === 'true'
      : undefined
    const minMessages = searchParams.get('min_messages')
      ? parseInt(searchParams.get('min_messages')!)
      : undefined
    const activeSince = searchParams.get('active_since') || undefined
    const page = Math.max(parseInt(searchParams.get('page') || '1'), 1)
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const sortBy = searchParams.get('sort_by') || 'last_message_at'
    const sortDir = searchParams.get('sort_dir') || 'desc'

    // Get contacts
    const { data: contacts, error: contactError } = await supabase.rpc(
      'get_social_contacts',
      {
        p_tenant_id: context.tenantId,
        p_platform: platform || null,
        p_search: search || null,
        p_auth_status: authStatus || null,
        p_has_user: hasUser ?? null,
        p_min_messages: minMessages ?? null,
        p_active_since: activeSince || null,
        p_page: page,
        p_limit: limit,
        p_sort_by: sortBy,
        p_sort_dir: sortDir,
      }
    )

    if (contactError) {
      console.error('Error fetching social contacts:', contactError)
      return NextResponse.json(
        { error: 'Failed to fetch contacts', details: contactError.message },
        { status: 500 }
      )
    }

    // Get total count for pagination
    const { data: totalCount, error: countError } = await supabase.rpc(
      'count_social_contacts',
      {
        p_tenant_id: context.tenantId,
        p_platform: platform || null,
        p_search: search || null,
        p_auth_status: authStatus || null,
        p_has_user: hasUser ?? null,
        p_min_messages: minMessages ?? null,
        p_active_since: activeSince || null,
      }
    )

    if (countError) {
      console.error('Error counting social contacts:', countError)
    }

    const total = typeof totalCount === 'number' ? totalCount : 0

    return NextResponse.json({
      data: contacts || [],
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Social contacts API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
