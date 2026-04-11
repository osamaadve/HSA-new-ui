import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Social Contacts Export API
// =====================================================
// GET /api/manager/social-contacts/export - Export contacts as CSV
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
    const authStatus = searchParams.get('auth_status') || undefined
    const hasUser = searchParams.get('has_user') !== null
      ? searchParams.get('has_user') === 'true'
      : undefined
    const minMessages = searchParams.get('min_messages')
      ? parseInt(searchParams.get('min_messages')!)
      : undefined

    const { data, error } = await supabase.rpc('export_social_contacts', {
      p_tenant_id: context.tenantId,
      p_platform: platform || null,
      p_auth_status: authStatus || null,
      p_has_user: hasUser ?? null,
      p_min_messages: minMessages ?? null,
      p_active_since: null,
      p_limit: 10000,
    })

    if (error) {
      console.error('Error exporting contacts:', error)
      return NextResponse.json(
        { error: 'Failed to export contacts', details: error.message },
        { status: 500 }
      )
    }

    const rows = data || []

    // Build CSV
    const headers = [
      'المنصة', 'الاسم', 'المعرّف', 'الهاتف', 'البريد', 'اسم المستخدم',
      'حالة التوثيق', 'الرسائل', 'الجلسات', 'آخر رسالة', 'تاريخ الانضمام',
      'اسم المستخدم المرتبط', 'بريد المستخدم المرتبط', 'حساب مستخدم'
    ]

    const csvRows = [headers.join(',')]

    for (const row of rows) {
      csvRows.push([
        row.platform,
        `"${(row.display_name || '').replace(/"/g, '""')}"`,
        `"${(row.platform_identifier || '').replace(/"/g, '""')}"`,
        row.phone || '',
        row.email || '',
        row.username || '',
        row.auth_status || '',
        row.total_messages || 0,
        row.total_sessions || 0,
        row.last_message_at || '',
        row.created_at || '',
        `"${(row.linked_user_name || '').replace(/"/g, '""')}"`,
        row.linked_user_email || '',
        row.has_user_account ? 'نعم' : 'لا',
      ].join(','))
    }

    const csv = '\uFEFF' + csvRows.join('\n') // BOM for Arabic Excel compatibility

    const now = new Date().toISOString().split('T')[0]
    const filename = `social-contacts-${now}.csv`

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error('Social contacts export error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
