import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Email Transcript API
// POST /api/chat/email-transcript - Send chat transcript via email
// =====================================================

export const POST = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { session_id, email, subject } = await request.json()

    if (!session_id || !email) {
      return NextResponse.json(
        { error: 'session_id and email are required' },
        { status: 400 }
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      )
    }

    // Get chat history
    const { data: messages } = await supabase.rpc('get_chat_history', {
      p_tenant_id: context.tenantId,
      p_session_id: session_id,
      p_limit: 100,
    })

    if (!messages || messages.length === 0) {
      return NextResponse.json(
        { error: 'No messages found for this session' },
        { status: 404 }
      )
    }

    // Build transcript HTML
    const transcriptHtml = buildTranscriptHtml(messages, subject)

    // Send email using Supabase edge function or external service
    // For now, we'll use a placeholder that logs the email
    // In production, integrate with Resend, SendGrid, or Supabase email
    
    console.log('📧 Email Transcript Request:', {
      to: email,
      subject: subject || 'نسخة من محادثتك',
      messageCount: messages.length,
    })

    // TODO: Integrate with email service
    // Example with Resend:
    // await resend.emails.send({
    //   from: 'noreply@yourdomain.com',
    //   to: email,
    //   subject: subject || 'نسخة من محادثتك',
    //   html: transcriptHtml,
    // })

    return NextResponse.json({
      success: true,
      message: 'Transcript email queued',
      preview: transcriptHtml.slice(0, 500) + '...',
    })

  } catch (error: unknown) {
    console.error('Email transcript error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
})

function buildTranscriptHtml(messages: { role: string; content: string; created_at: string }[], subject?: string, brandColor?: string): string {
  const messageRows = messages.map(msg => {
    const role = msg.role === 'user' ? '👤 أنت' : '🤖 المساعد الذكي'
    const time = new Date(msg.created_at).toLocaleTimeString('ar-SA')
    const bgColor = msg.role === 'user' ? (brandColor || '#3B82F6') : '#f3f4f6'
    const textColor = msg.role === 'user' ? 'white' : '#1f2937'

    return `
      <tr>
        <td style="padding: 12px 0;">
          <div style="font-size: 12px; color: #6b7280; margin-bottom: 4px;">
            ${role} - ${time}
          </div>
          <div style="
            background: ${bgColor}; 
            color: ${textColor}; 
            padding: 12px 16px; 
            border-radius: 12px;
            max-width: 80%;
            ${msg.role === 'user' ? '' : 'margin-right: auto;'}
          ">
            ${msg.content.replace(/\n/g, '<br>')}
          </div>
        </td>
      </tr>
    `
  }).join('')

  return `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>${subject || 'نسخة المحادثة'}</title>
    </head>
    <body style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h1 style="font-size: 24px; color: #1f2937; margin: 0;">
          ${subject || 'نسخة من محادثتك'}
        </h1>
        <p style="color: #6b7280; margin-top: 8px;">
          ${new Date().toLocaleDateString('ar-SA', { dateStyle: 'full' })}
        </p>
      </div>
      
      <table width="100%" cellpadding="0" cellspacing="0">
        ${messageRows}
      </table>
      
      <div style="margin-top: 32px; padding-top: 16px; border-top: 1px solid #e5e7eb; text-align: center;">
        <p style="color: #9ca3af; font-size: 12px;">
          تم إرسال هذه الرسالة تلقائياً. لا ترد على هذا البريد.
        </p>
      </div>
    </body>
    </html>
  `
}
