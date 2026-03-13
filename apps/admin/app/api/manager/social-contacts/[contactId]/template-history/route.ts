import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Contact Template Messages History API
// =====================================================
// GET /api/manager/social-contacts/[contactId]/template-history
// Returns template messages sent to a specific contact
// =====================================================

export const GET = withManagerContext(async (request, context, routeParams) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Extract contactId from params (Next.js 15 style)
    const paramsObj = routeParams?.params
    const resolvedParams = paramsObj instanceof Promise ? await paramsObj : paramsObj
    const contactId = (resolvedParams as { contactId?: string } | undefined)?.contactId

    if (!contactId) {
      return NextResponse.json(
        { error: 'Contact ID is required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const offset = parseInt(searchParams.get('offset') || '0')

    // First, resolve the contact to get phone number
    // contactId could be a whatsapp_contact_id or we need to look it up
    let phoneNumber: string | null = null
    let whatsappContactId: string | null = null

    // Try to get contact info from social_contacts view
    const { data: contactData } = await supabase.rpc('execute_sql', {
      sql: `
        SELECT phone, contact_id, platform 
        FROM ${context.schemaName}.social_contacts 
        WHERE contact_id = $1
        LIMIT 1
      `,
      params: [contactId],
    })

    if (contactData && contactData.length > 0) {
      const contact = contactData[0]
      phoneNumber = contact.phone
      if (contact.platform === 'whatsapp') {
        whatsappContactId = contact.contact_id
      }
    }

    // Get template message history
    const { data: history, error: historyError } = await supabase.rpc(
      'get_contact_template_history',
      {
        p_tenant_id: context.tenantId,
        p_phone_number: phoneNumber,
        p_whatsapp_contact_id: whatsappContactId,
        p_limit: limit,
        p_offset: offset,
      }
    )

    if (historyError) {
      console.error('Error fetching template history:', historyError)
      return NextResponse.json(
        { error: 'Failed to fetch template history', details: historyError.message },
        { status: 500 }
      )
    }

    // Get stats for the contact
    const { data: stats, error: statsError } = await supabase.rpc(
      'get_contact_template_stats',
      {
        p_tenant_id: context.tenantId,
        p_phone_number: phoneNumber,
        p_whatsapp_contact_id: whatsappContactId,
      }
    )

    if (statsError) {
      console.error('Error fetching template stats:', statsError)
    }

    return NextResponse.json({
      data: history || [],
      stats: stats?.[0] || null,
      meta: {
        limit,
        offset,
        contact_id: contactId,
        phone_number: phoneNumber,
      },
    })
  } catch (error) {
    console.error('Contact template history API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
