/**
 * Facebook Comments Reply Edge Function
 * 
 * Allows agents to reply to Facebook page comments via the admin panel.
 * Supports both direct comment replies and private message replies.
 * 
 * Features:
 * - Reply to comments publicly
 * - Send private replies via Messenger
 * - Hide/unhide comments
 * - Update comment status
 * - Process reply queue
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const GRAPH_API_VERSION = 'v18.0'
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`

// =====================================================
// CORS HEADERS
// =====================================================

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// =====================================================
// TYPES
// =====================================================

interface ReplyRequest {
    tenant_id: string
    comment_id: string
    action: 'reply' | 'private_reply' | 'hide' | 'unhide' | 'ignore' | 'create_ticket'
    message?: string
    agent_id?: string
    ticket_subject?: string
    ticket_priority?: string
}

interface CommentInfo {
    id: string
    comment_id: string
    post_id: string
    page_id: string
    from_user_id: string
    from_user_name: string
    message: string
    status: string
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    // Only accept POST requests
    if (req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders })
    }

    try {
        const body: ReplyRequest = await req.json()
        const { tenant_id, comment_id, action } = body

        if (!tenant_id || !comment_id || !action) {
            return new Response(
                JSON.stringify({ error: 'Missing required fields: tenant_id, comment_id, action' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get comment details
        const { data: comments, error: commentError } = await supabase.rpc('get_comment_by_id', {
            p_tenant_id: tenant_id,
            p_comment_id: comment_id,
        })

        if (commentError || !comments?.[0]) {
            return new Response(
                JSON.stringify({ error: 'Comment not found' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        const comment: CommentInfo = comments[0]

        // Get Messenger config (includes page access token)
        const { data: configs, error: configError } = await supabase.rpc('get_facebook_comments_config', {
            p_tenant_id: tenant_id,
        })

        if (configError || !configs?.[0]) {
            return new Response(
                JSON.stringify({ error: 'Facebook configuration not found' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        const config = configs[0]
        const pageAccessToken = config.config?.page_access_token

        if (!pageAccessToken) {
            return new Response(
                JSON.stringify({ error: 'Page access token not configured' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        let result: { success: boolean; data?: unknown; error?: string }

        // Handle different actions
        switch (action) {
            case 'reply':
                result = await replyToComment(comment_id, body.message!, pageAccessToken)
                if (result.success) {
                    await supabase.rpc('mark_comment_replied', {
                        p_tenant_id: tenant_id,
                        p_comment_id: comment_id,
                        p_reply_message: body.message,
                        p_reply_comment_id: (result.data as { id: string })?.id || '',
                        p_replied_by: body.agent_id || null,
                    })
                }
                break

            case 'private_reply':
                result = await sendPrivateReply(comment_id, body.message!, pageAccessToken, config.page_id)
                if (result.success) {
                    await supabase.rpc('mark_comment_replied', {
                        p_tenant_id: tenant_id,
                        p_comment_id: comment_id,
                        p_reply_message: `[Private] ${body.message}`,
                        p_reply_comment_id: (result.data as { message_id: string })?.message_id || '',
                        p_replied_by: body.agent_id || null,
                    })
                }
                break

            case 'hide':
                result = await hideComment(comment_id, true, pageAccessToken)
                if (result.success) {
                    await supabase.rpc('update_comment_status', {
                        p_tenant_id: tenant_id,
                        p_comment_id: comment_id,
                        p_status: 'hidden',
                        p_is_hidden: true,
                    })
                }
                break

            case 'unhide':
                result = await hideComment(comment_id, false, pageAccessToken)
                if (result.success) {
                    await supabase.rpc('update_comment_status', {
                        p_tenant_id: tenant_id,
                        p_comment_id: comment_id,
                        p_status: 'pending',
                        p_is_hidden: false,
                    })
                }
                break

            case 'ignore':
                await supabase.rpc('update_comment_status', {
                    p_tenant_id: tenant_id,
                    p_comment_id: comment_id,
                    p_status: 'ignored',
                })
                result = { success: true }
                break

            case 'create_ticket':
                const { data: ticketId, error: ticketError } = await supabase.rpc('create_ticket_from_comment', {
                    p_tenant_id: tenant_id,
                    p_comment_id: comment_id,
                    p_subject: body.ticket_subject || null,
                    p_priority: body.ticket_priority || 'medium',
                })
                if (ticketError) {
                    result = { success: false, error: ticketError.message }
                } else {
                    result = { success: true, data: { ticket_id: ticketId } }
                }
                break

            default:
                return new Response(
                    JSON.stringify({ error: `Unknown action: ${action}` }),
                    { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
        }

        return new Response(
            JSON.stringify(result),
            { 
                status: result.success ? 200 : 400, 
                headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
            }
        )

    } catch (error) {
        console.error('Facebook Comments Reply error:', error)
        return new Response(
            JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

// =====================================================
// GRAPH API FUNCTIONS
// =====================================================

/**
 * Reply to a comment publicly
 */
async function replyToComment(
    commentId: string,
    message: string,
    accessToken: string
): Promise<{ success: boolean; data?: unknown; error?: string }> {
    try {
        const response = await fetch(
            `${GRAPH_API_BASE}/${commentId}/comments?access_token=${accessToken}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message }),
            }
        )

        if (!response.ok) {
            const error = await response.json()
            console.error('Reply to comment failed:', error)
            return { success: false, error: error.error?.message || `HTTP ${response.status}` }
        }

        const data = await response.json()
        console.log('Comment reply sent:', commentId)
        return { success: true, data }
    } catch (error) {
        console.error('Reply to comment exception:', error)
        return { success: false, error: error instanceof Error ? error.message : 'Failed' }
    }
}

/**
 * Send a private reply via Messenger
 * Note: Can only send one private reply per comment
 */
async function sendPrivateReply(
    commentId: string,
    message: string,
    accessToken: string,
    pageId: string
): Promise<{ success: boolean; data?: unknown; error?: string }> {
    try {
        const response = await fetch(
            `${GRAPH_API_BASE}/${pageId}/messages?access_token=${accessToken}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    recipient: { comment_id: commentId },
                    message: { text: message },
                }),
            }
        )

        if (!response.ok) {
            const error = await response.json()
            console.error('Private reply failed:', error)
            
            // Handle specific error codes
            const errorCode = error.error?.code
            if (errorCode === 10) {
                return { success: false, error: 'Private reply already sent to this comment' }
            }
            if (errorCode === 200) {
                return { success: false, error: 'Comment is older than 7 days - cannot send private reply' }
            }
            
            return { success: false, error: error.error?.message || `HTTP ${response.status}` }
        }

        const data = await response.json()
        console.log('Private reply sent to comment:', commentId)
        return { success: true, data }
    } catch (error) {
        console.error('Private reply exception:', error)
        return { success: false, error: error instanceof Error ? error.message : 'Failed' }
    }
}

/**
 * Hide or unhide a comment
 */
async function hideComment(
    commentId: string,
    isHidden: boolean,
    accessToken: string
): Promise<{ success: boolean; data?: unknown; error?: string }> {
    try {
        const response = await fetch(
            `${GRAPH_API_BASE}/${commentId}?access_token=${accessToken}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_hidden: isHidden }),
            }
        )

        if (!response.ok) {
            const error = await response.json()
            console.error('Hide comment failed:', error)
            return { success: false, error: error.error?.message || `HTTP ${response.status}` }
        }

        const data = await response.json()
        console.log(`Comment ${isHidden ? 'hidden' : 'unhidden'}:`, commentId)
        return { success: true, data }
    } catch (error) {
        console.error('Hide comment exception:', error)
        return { success: false, error: error instanceof Error ? error.message : 'Failed' }
    }
}
