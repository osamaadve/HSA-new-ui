import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Use Conversation Template API
// =====================================================
// POST /api/manager/conversation-templates/[id]/use
// Increments usage counter and returns rendered content
// =====================================================

export const POST = withManagerContext(async (_request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const resolvedParams = params?.params as { id?: string } | undefined
    const templateId = resolvedParams?.id
    if (!templateId) {
      return NextResponse.json({ error: 'Template ID required' }, { status: 400 })
    }

    const { data: content, error } = await supabase.rpc('use_conversation_template', {
      p_tenant_id: context.tenantId,
      p_template_id: templateId,
    })

    if (error) {
      console.error('Error using template:', error)
      return NextResponse.json({ error: 'Failed to use template' }, { status: 500 })
    }
    if (!content) {
      return NextResponse.json({ error: 'Template not found or inactive' }, { status: 404 })
    }

    return NextResponse.json({ success: true, content })
  } catch (error) {
    console.error('Use template API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
