import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Get Contact Tier API
// =====================================================
// GET /api/manager/social-contacts/[contactId]/tier?platform=whatsapp
// =====================================================

export const GET = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const resolvedParams = params?.params as { contactId?: string } | undefined
    const contactId = resolvedParams?.contactId
    if (!contactId) {
      return NextResponse.json({ error: 'Contact ID required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const platform = searchParams.get('platform')
    if (!platform) {
      return NextResponse.json({ error: 'platform query param required' }, { status: 400 })
    }

    // 1. Check tier via RPC
    const { data: tierData } = await supabase.rpc('get_contact_ai_tier', {
      p_tenant_id: context.tenantId,
      p_platform: platform,
      p_contact_id: contactId,
    })

    // 2. Check if contact has a linked user_id (Layer 3)
    const contactTable = `${platform}_contacts`
    const { data: contactInfo } = await supabase.rpc('execute_sql', {
      sql: `
        SELECT 
          c.user_id, c.total_messages, c.last_message_at,
          u.full_name AS user_name, u.email AS user_email
        FROM ${context.schemaName}.${contactTable} c
        LEFT JOIN ${context.schemaName}.users u ON c.user_id = u.id
        WHERE c.id = $1
      `,
      params: [contactId],
    })

    const contact = contactInfo?.[0]

    // 3. Count tickets for this contact
    const contactIdColumn = `${platform}_contact_id`
    const { data: ticketCount } = await supabase.rpc('execute_sql', {
      sql: `
        SELECT COUNT(*)::integer AS total_tickets
        FROM ${context.schemaName}.tickets
        WHERE ${contactIdColumn} = $1
      `,
      params: [contactId],
    })

    // 4. Determine tier
    let tier = 'anonymous'
    let recognizedInfo: Record<string, unknown> = {}

    if (contact?.user_id) {
      tier = 'authenticated'
    } else if (tierData?.[0]) {
      tier = 'recognized'
      recognizedInfo = {
        recognized_list_id: tierData[0].list_id,
        recognized_list_name: tierData[0].list_name,
        recognized_tags: tierData[0].member_tags,
      }
    }

    return NextResponse.json({
      tier,
      contact_id: contactId,
      platform,
      ...recognizedInfo,
      ...(contact?.user_id ? {
        user_id: contact.user_id,
        user_name: contact.user_name,
        user_email: contact.user_email,
      } : {}),
      total_messages: contact?.total_messages || 0,
      total_tickets: ticketCount?.[0]?.total_tickets || 0,
      last_message_at: contact?.last_message_at || null,
    })
  } catch (error) {
    console.error('Get contact tier API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
