import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Recognize / Unrecognize Social Contact API
// =====================================================
// POST   /api/manager/social-contacts/recognize - Add to ai_recognized list (Layer 1 -> 2)
// DELETE /api/manager/social-contacts/recognize - Remove from ai_recognized list (Layer 2 -> 1)
// =====================================================

export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.schemaName) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { contact_id, platform, tags, custom_fields } = await request.json()

    if (!contact_id || !platform) {
      return NextResponse.json(
        { error: 'contact_id and platform are required' },
        { status: 400 }
      )
    }

    // 1. Find the ai_recognized contact list for this tenant
    const { data: lists, error: listError } = await supabase.rpc('execute_sql', {
      sql: `
        SELECT id, name FROM ${context.schemaName}.contact_lists
        WHERE purpose = 'ai_recognized' AND is_active = true
        LIMIT 1
      `,
      params: [],
    })

    console.log('[Recognize API] Schema:', context.schemaName, 'Lists result:', JSON.stringify(lists), 'Error:', listError)

    if (listError) {
      console.error('[Recognize API] Query error:', listError)
      return NextResponse.json(
        { error: 'Failed to query contact lists', details: listError.message },
        { status: 500 }
      )
    }

    // Handle different response formats from execute_sql RPC
    const listArray = Array.isArray(lists) ? lists : (lists ? [lists] : [])
    
    if (!listArray[0]) {
      return NextResponse.json(
        { error: 'No ai_recognized list found for this tenant', schema: context.schemaName },
        { status: 404 }
      )
    }

    const listId = listArray[0].id
    const listName = listArray[0].name

    // 2. Build the platform contact_id column name
    const contactIdColumn = `${platform}_contact_id`
    const validColumns = [
      'whatsapp_contact_id', 'messenger_contact_id',
      'instagram_contact_id', 'telegram_contact_id', 'tiktok_contact_id',
    ]
    if (!validColumns.includes(contactIdColumn)) {
      return NextResponse.json(
        { error: `Invalid platform: ${platform}` },
        { status: 400 }
      )
    }

    // 3. Upsert the contact as a member of the ai_recognized list
    const { error: memberError } = await supabase.rpc('execute_sql', {
      sql: `
        INSERT INTO ${context.schemaName}.contact_list_members (
          list_id, ${contactIdColumn}, source_platform, is_subscribed, tags, custom_fields
        )
        VALUES ($1, $2, $3, true, $4, $5)
        ON CONFLICT (list_id, ${contactIdColumn})
          DO UPDATE SET is_subscribed = true, tags = COALESCE($4, contact_list_members.tags),
                        custom_fields = COALESCE($5, contact_list_members.custom_fields)
      `,
      params: [
        listId,
        contact_id,
        platform,
        tags ? JSON.stringify(tags) : null,
        custom_fields ? JSON.stringify(custom_fields) : null,
      ],
    })

    if (memberError) {
      console.error('Error adding contact to ai_recognized list:', memberError)
      return NextResponse.json(
        { error: 'Failed to add contact to recognized list', details: memberError.message },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      tier: 'recognized',
      list_id: listId,
      list_name: listName,
    })
  } catch (error) {
    console.error('Recognize contact API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

export const DELETE = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { contact_id, platform } = await request.json()

    if (!contact_id || !platform) {
      return NextResponse.json(
        { error: 'contact_id and platform are required' },
        { status: 400 }
      )
    }

    const contactIdColumn = `${platform}_contact_id`
    const validColumns = [
      'whatsapp_contact_id', 'messenger_contact_id',
      'instagram_contact_id', 'telegram_contact_id', 'tiktok_contact_id',
    ]
    if (!validColumns.includes(contactIdColumn)) {
      return NextResponse.json(
        { error: `Invalid platform: ${platform}` },
        { status: 400 }
      )
    }

    // Set is_subscribed = false on all ai_recognized list memberships for this contact
    const { error: updateError } = await supabase.rpc('execute_sql', {
      sql: `
        UPDATE ${context.schemaName}.contact_list_members clm
        SET is_subscribed = false, unsubscribed_at = NOW()
        FROM ${context.schemaName}.contact_lists cl
        WHERE clm.list_id = cl.id
          AND cl.purpose = 'ai_recognized'
          AND clm.${contactIdColumn} = $1
      `,
      params: [contact_id],
    })

    if (updateError) {
      console.error('Error removing contact from ai_recognized list:', updateError)
      return NextResponse.json(
        { error: 'Failed to remove contact from recognized list', details: updateError.message },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, tier: 'anonymous' })
  } catch (error) {
    console.error('Unrecognize contact API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
