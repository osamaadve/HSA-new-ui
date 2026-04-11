/**
 * WhatsApp Template Sync Edge Function
 * 
 * Fetches message templates from Meta Graph API and syncs them
 * to the tenant's whatsapp_templates table via the sync RPC.
 * 
 * Features:
 * - Provider detection (Meta Cloud only, WAHA not supported)
 * - Pagination handling for >100 templates
 * - Sync cooldown (5 min unless force_refresh)
 * - Detailed sync stats response
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    createProviderFromChannelConfig,
} from '../_shared/whatsapp-providers/mod.ts'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const SYNC_COOLDOWN_MINUTES = 5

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

interface SyncRequest {
    tenant_id: string
    force_refresh?: boolean
}

interface SyncResponse {
    success: boolean
    synced_count: number
    new_count: number
    updated_count: number
    removed_count: number
    provider_type?: string
    errors?: string[]
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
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

        const body: SyncRequest = await req.json()

        if (!body.tenant_id) {
            return jsonResponse({ success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0, errors: ['tenant_id is required'] }, 400)
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant info
        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('id, schema_name')
            .eq('id', body.tenant_id)
            .single()

        if (tenantError || !tenant) {
            return jsonResponse({ success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0, errors: ['Tenant not found'] }, 404)
        }

        // Get WhatsApp channel configuration
        const { data: channelData, error: channelError } = await supabase.rpc('get_whatsapp_config', {
            p_tenant_id: body.tenant_id
        })

        const channelConfig = channelData?.[0]
        if (channelError || !channelConfig) {
            return jsonResponse({
                success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0,
                errors: ['WhatsApp not configured for this tenant']
            }, 400)
        }

        // Check provider type — only Meta Cloud supports templates
        if (channelConfig.provider_type !== 'meta_cloud') {
            return jsonResponse({
                success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0,
                provider_type: channelConfig.provider_type,
                errors: ['قوالب الرسائل متاحة فقط مع Meta Cloud API. قم بالترقية لاستخدام القوالب.']
            }, 400)
        }

        // Check sync cooldown (unless force_refresh)
        if (!body.force_refresh) {
            const { data: lastSynced } = await supabase.rpc('get_whatsapp_templates', {
                p_tenant_id: body.tenant_id,
                p_status: null,
                p_category: null,
                p_search: null,
                p_active_only: false,
            })

            if (lastSynced && lastSynced.length > 0) {
                const mostRecentSync = lastSynced[0]?.last_synced_at
                if (mostRecentSync) {
                    const lastSyncTime = new Date(mostRecentSync)
                    const minutesSinceSync = (Date.now() - lastSyncTime.getTime()) / (1000 * 60)

                    if (minutesSinceSync < SYNC_COOLDOWN_MINUTES) {
                        return jsonResponse({
                            success: true,
                            synced_count: lastSynced.length,
                            new_count: 0,
                            updated_count: 0,
                            removed_count: 0,
                            errors: [`Sync cooldown: last synced ${Math.floor(minutesSinceSync)} minutes ago. Use force_refresh to override.`]
                        })
                    }
                }
            }
        }

        // Create provider and fetch templates
        const provider = createProviderFromChannelConfig(channelConfig)
        if (!provider) {
            return jsonResponse({
                success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0,
                errors: ['Failed to initialize WhatsApp provider']
            }, 500)
        }

        if (!provider.listMessageTemplates) {
            return jsonResponse({
                success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0,
                errors: ['Provider does not support template listing']
            }, 400)
        }

        console.log(`[TemplateSync] Fetching templates for tenant ${body.tenant_id}`)

        const listResult = await provider.listMessageTemplates()

        if (!listResult.success) {
            return jsonResponse({
                success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0,
                errors: [listResult.error || 'Failed to fetch templates from Meta']
            }, 500)
        }

        console.log(`[TemplateSync] Fetched ${listResult.templates.length} templates from Meta`)

        if (listResult.templates.length === 0) {
            return jsonResponse({
                success: true,
                synced_count: 0,
                new_count: 0,
                updated_count: 0,
                removed_count: 0,
                provider_type: 'meta_cloud',
            })
        }

        // Sync to database via RPC
        const templatesJson = JSON.stringify(listResult.templates)

        const { data: syncResult, error: syncError } = await supabase.rpc('sync_whatsapp_templates', {
            p_tenant_id: body.tenant_id,
            p_templates: JSON.parse(templatesJson),
        })

        if (syncError) {
            console.error('[TemplateSync] Sync RPC error:', syncError)
            return jsonResponse({
                success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0,
                errors: [syncError.message]
            }, 500)
        }

        const stats = Array.isArray(syncResult) ? syncResult[0] : syncResult

        console.log(`[TemplateSync] Sync complete:`, stats)

        const response: SyncResponse = {
            success: true,
            synced_count: stats?.synced_count || 0,
            new_count: stats?.new_count || 0,
            updated_count: stats?.updated_count || 0,
            removed_count: stats?.removed_count || 0,
            provider_type: 'meta_cloud',
        }

        return jsonResponse(response)

    } catch (error) {
        console.error('[TemplateSync] Error:', error)
        return jsonResponse({
            success: false, synced_count: 0, new_count: 0, updated_count: 0, removed_count: 0,
            errors: [error instanceof Error ? error.message : 'Internal server error']
        }, 500)
    }
})

// =====================================================
// HELPERS
// =====================================================

function jsonResponse(data: SyncResponse, status = 200): Response {
    return new Response(
        JSON.stringify(data),
        { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
}
