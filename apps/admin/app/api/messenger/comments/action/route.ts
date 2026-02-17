import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { tenant_id, comment_id, action, message, agent_id, ticket_subject, ticket_priority } = body

    if (!tenant_id || !comment_id || !action) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    // Call the edge function to handle the action
    const { data, error } = await supabase.functions.invoke('facebook-comments-reply', {
      body: {
        tenant_id,
        comment_id,
        action,
        message,
        agent_id,
        ticket_subject,
        ticket_priority,
      },
    })

    if (error) {
      console.error('Facebook comments action error:', error)
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      )
    }

    return NextResponse.json(data)
  } catch (error) {
    console.error('Facebook comments action exception:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
