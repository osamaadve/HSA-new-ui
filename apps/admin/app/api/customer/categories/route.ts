import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

// =====================================================
// Customer Categories API
// =====================================================
// GET /api/customer/categories - Get active categories for ticket form
// =====================================================

export const GET = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const sectionCode = searchParams.get('section_code')  // NEW: filter by section

    // Get active categories from tenant schema
    const { data, error } = await supabase.rpc('list_ticket_categories', {
      p_tenant_id: context.tenantId,
      p_filters: { 
        is_active: true,
        section_code: sectionCode || null  // NEW: section filter
      },
      p_pagination: { page: 1, limit: 100 }
    })

    if (error) {
      console.error('Error fetching categories:', error)
      return NextResponse.json(
        { error: 'Failed to fetch categories' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: data || []
    })

  } catch (error) {
    console.error('Categories API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
