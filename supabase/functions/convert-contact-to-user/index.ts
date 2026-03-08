/**
 * Convert Contact to User Edge Function
 * 
 * Promotes a social media contact to a full authenticated system user.
 * Orchestrates the 3-table creation flow:
 *   1. auth.users (Supabase Auth identity)
 *   2. public.user_tenant_mapping (links auth user to tenant)
 *   3. tenant.users + *_contacts linking (via create_user_from_contact RPC)
 * 
 * Optionally sends a welcome message to the contact via their social channel.
 * 
 * Used by:
 *   - Manager UI: one-click "Convert to User" action
 *   - Bulk conversion from social contacts CRM
 *   - API route: /api/manager/social-contacts/convert
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const EDGE_FUNCTION_BASE = `${SUPABASE_URL}/functions/v1`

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

interface ConvertRequest {
    tenant_id: string
    platform: 'whatsapp' | 'messenger' | 'instagram' | 'telegram' | 'tiktok'
    contact_id: string
    email: string
    full_name?: string
    district_id?: string
    send_welcome?: boolean
    send_portal_link?: boolean
    created_by?: string
}

interface BulkConvertRequest {
    tenant_id: string
    contacts: Array<{
        platform: string
        contact_id: string
        email: string
        full_name?: string
    }>
    send_welcome?: boolean
    created_by?: string
}

interface ConvertResult {
    success: boolean
    user_id?: string
    auth_user_id?: string
    error?: string
    platform?: string
    contact_id?: string
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    if (req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders })
    }

    try {
        // Verify authorization
        const authHeader = req.headers.get('Authorization')
        if (!authHeader?.startsWith('Bearer ')) {
            return new Response('Unauthorized', { status: 401, headers: corsHeaders })
        }

        const body = await req.json()

        // Determine if this is a single or bulk request
        if (body.contacts && Array.isArray(body.contacts)) {
            return await handleBulkConvert(body as BulkConvertRequest)
        } else {
            return await handleSingleConvert(body as ConvertRequest)
        }

    } catch (error) {
        console.error('[ConvertContact] Error:', error)
        return new Response(
            JSON.stringify({
                success: false,
                error: error instanceof Error ? error.message : 'Internal server error',
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

// =====================================================
// SINGLE CONVERSION
// =====================================================

async function handleSingleConvert(body: ConvertRequest): Promise<Response> {
    // Validate required fields
    if (!body.tenant_id || !body.platform || !body.contact_id || !body.email) {
        return new Response(
            JSON.stringify({
                success: false,
                error: 'Missing required fields: tenant_id, platform, contact_id, email',
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }

    // Validate email format
    if (!body.email.includes('@') || body.email.length < 5) {
        return new Response(
            JSON.stringify({ success: false, error: 'Invalid email format' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }

    const result = await convertContact(body)

    const status = result.success ? 200 : (result.error?.includes('not found') ? 404 : 400)

    return new Response(
        JSON.stringify(result),
        { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
}

// =====================================================
// BULK CONVERSION
// =====================================================

async function handleBulkConvert(body: BulkConvertRequest): Promise<Response> {
    if (!body.tenant_id || !body.contacts?.length) {
        return new Response(
            JSON.stringify({ success: false, error: 'Missing tenant_id or contacts array' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }

    const results: ConvertResult[] = []
    let converted = 0
    let skipped = 0
    let errors = 0

    for (const contact of body.contacts) {
        const result = await convertContact({
            tenant_id: body.tenant_id,
            platform: contact.platform as ConvertRequest['platform'],
            contact_id: contact.contact_id,
            email: contact.email,
            full_name: contact.full_name,
            send_welcome: body.send_welcome,
            created_by: body.created_by,
        })

        results.push({
            ...result,
            platform: contact.platform,
            contact_id: contact.contact_id,
        })

        if (result.success) {
            if (result.error?.includes('existing')) {
                skipped++
            } else {
                converted++
            }
        } else {
            errors++
        }
    }

    return new Response(
        JSON.stringify({
            success: true,
            total: body.contacts.length,
            converted,
            skipped,
            errors,
            results,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
}

// =====================================================
// CORE CONVERSION LOGIC
// =====================================================

async function convertContact(params: ConvertRequest): Promise<ConvertResult> {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    let authUserId: string | null = null

    try {
        // Step 1: Check if auth user with this email already exists
        const { data: existingUsers } = await supabase.auth.admin.listUsers()
        const existingAuth = existingUsers?.users?.find(
            (u) => u.email?.toLowerCase() === params.email.toLowerCase()
        )

        if (existingAuth) {
            authUserId = existingAuth.id

            // Check if already mapped to this tenant
            const { data: existingMapping } = await supabase
                .from('user_tenant_mapping')
                .select('id')
                .eq('user_id', authUserId)
                .eq('tenant_id', params.tenant_id)
                .single()

            if (!existingMapping) {
                // Step 2: Create user_tenant_mapping for existing auth user
                const { error: mappingError } = await supabase
                    .from('user_tenant_mapping')
                    .insert({
                        user_id: authUserId,
                        tenant_id: params.tenant_id,
                        role: 'customer',
                        is_active: true,
                    })

                if (mappingError) {
                    console.error('[ConvertContact] Mapping insert error:', mappingError)
                    return { success: false, error: `Failed to create tenant mapping: ${mappingError.message}` }
                }
            }
        } else {
            // Step 1: Create auth.users record
            const { data: authData, error: authError } = await supabase.auth.admin.createUser({
                email: params.email,
                email_confirm: true,
                user_metadata: {
                    full_name: params.full_name || params.email,
                    source: 'social_contact_conversion',
                    platform: params.platform,
                    contact_id: params.contact_id,
                },
            })

            if (authError) {
                console.error('[ConvertContact] Auth create error:', authError)
                return { success: false, error: `Failed to create auth account: ${authError.message}` }
            }

            authUserId = authData.user.id

            // Step 2: Create user_tenant_mapping
            const { error: mappingError } = await supabase
                .from('user_tenant_mapping')
                .insert({
                    user_id: authUserId,
                    tenant_id: params.tenant_id,
                    role: 'customer',
                    is_active: true,
                })

            if (mappingError) {
                console.error('[ConvertContact] Mapping error:', mappingError)
                // Cleanup: delete the auth user we just created
                await supabase.auth.admin.deleteUser(authUserId)
                return { success: false, error: `Failed to create tenant mapping: ${mappingError.message}` }
            }
        }

        // Step 3: Create tenant.users record + link contact (via RPC)
        const { data: rpcResult, error: rpcError } = await supabase.rpc('create_user_from_contact', {
            p_tenant_id: params.tenant_id,
            p_auth_user_id: authUserId,
            p_platform: params.platform,
            p_contact_id: params.contact_id,
            p_email: params.email,
            p_full_name: params.full_name || null,
            p_district_id: params.district_id || null,
            p_created_by: params.created_by || null,
        })

        if (rpcError) {
            console.error('[ConvertContact] RPC error:', rpcError)
            // Cleanup: remove mapping and auth user if we created them
            if (!existingAuth) {
                await supabase.from('user_tenant_mapping').delete()
                    .eq('user_id', authUserId).eq('tenant_id', params.tenant_id)
                await supabase.auth.admin.deleteUser(authUserId)
            }
            return { success: false, error: `Failed to create tenant user: ${rpcError.message}` }
        }

        const result = rpcResult?.[0]
        if (!result?.success) {
            // RPC returned false — contact may already be linked
            // Don't cleanup auth/mapping since the RPC may have linked to an existing user
            return {
                success: result?.success ?? false,
                user_id: result?.user_id,
                auth_user_id: authUserId,
                error: result?.error_message || 'Unknown error from RPC',
            }
        }

        console.log('[ConvertContact] Successfully converted:', {
            platform: params.platform,
            contactId: params.contact_id,
            userId: result.user_id,
            authUserId,
        })

        // Step 4: Optionally send welcome message
        if (params.send_welcome !== false) {
            try {
                await sendWelcomeMessage(supabase, params, result.user_id)
            } catch (err) {
                console.warn('[ConvertContact] Welcome message failed (non-critical):', err)
            }
        }

        return {
            success: true,
            user_id: result.user_id,
            auth_user_id: authUserId,
        }

    } catch (error) {
        console.error('[ConvertContact] Unexpected error:', error)

        // Cleanup on unexpected error
        if (authUserId) {
            try {
                await supabase.from('user_tenant_mapping').delete()
                    .eq('user_id', authUserId).eq('tenant_id', params.tenant_id)
                await supabase.auth.admin.deleteUser(authUserId)
            } catch { /* cleanup best-effort */ }
        }

        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unexpected error',
        }
    }
}

// =====================================================
// WELCOME MESSAGE
// =====================================================

async function sendWelcomeMessage(
    supabase: ReturnType<typeof createClient>,
    params: ConvertRequest,
    userId: string
): Promise<void> {
    // Determine which send function to call
    const sendFunctionMap: Record<string, string> = {
        whatsapp: 'whatsapp-send',
        messenger: 'messenger-send',
        instagram: 'instagram-send',
        telegram: 'telegram-send',
        tiktok: 'tiktok-send',
    }

    const sendFunction = sendFunctionMap[params.platform]
    if (!sendFunction) return

    // Get the contact's platform identifier for sending
    const { data: contactDetail } = await supabase.rpc('get_social_contact_detail', {
        p_tenant_id: params.tenant_id,
        p_platform: params.platform,
        p_contact_id: params.contact_id,
    })

    const contact = contactDetail?.[0]
    if (!contact?.platform_identifier) return

    const welcomeMessage = `✅ مرحباً ${params.full_name || ''}!\n\nتم إنشاء حسابك بنجاح. يمكنك الآن تسجيل الدخول عبر بريدك الإلكتروني:\n📧 ${params.email}\n\nستتمكن من:\n• متابعة طلباتك وتذاكر الدعم\n• عرض المنتجات والخدمات\n• إدارة حسابك\n\nشكراً لك! 🎉`

    // Build request body based on platform
    let sendBody: Record<string, unknown>

    switch (params.platform) {
        case 'whatsapp':
            sendBody = {
                tenant_id: params.tenant_id,
                phone_number: contact.platform_identifier,
                message: welcomeMessage,
                message_type: 'text',
                store_message: false,
            }
            break
        case 'messenger':
        case 'instagram':
            sendBody = {
                tenant_id: params.tenant_id,
                recipient_id: contact.platform_identifier,
                message: welcomeMessage,
                message_type: 'text',
            }
            break
        case 'telegram':
            sendBody = {
                tenant_id: params.tenant_id,
                chat_id: contact.platform_identifier,
                message: welcomeMessage,
                message_type: 'text',
            }
            break
        default:
            return
    }

    await fetch(`${EDGE_FUNCTION_BASE}/${sendFunction}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify(sendBody),
    })

    console.log('[ConvertContact] Welcome message sent via', params.platform)
}
