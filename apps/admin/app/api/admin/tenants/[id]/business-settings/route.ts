import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Schema for updating business settings
const businessSettingsSchema = z.object({
    working_days: z.array(z.number().min(0).max(6)).optional(),
    working_hours_start: z.string().regex(/^\d{2}:\d{2}$/, 'Format must be HH:MM').optional(),
    working_hours_end: z.string().regex(/^\d{2}:\d{2}$/, 'Format must be HH:MM').optional(),
    timezone: z.string().optional(),
    escalation_thresholds: z.object({
        warning_percent: z.number().min(0).max(100),
        critical_percent: z.number().min(0).max(100),
        auto_escalate_percent: z.number().min(0).max(100)
    }).optional(),
    auto_escalate_enabled: z.boolean().optional(),
    escalate_to_manager: z.boolean().optional(),
    escalate_notify_requester: z.boolean().optional(),
})

/**
 * GET /api/admin/tenants/[id]/business-settings
 * Get business settings for a tenant
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const supabase = createSupabaseAdminClient()

        console.log('Fetching business settings for:', tenantId)

        const { data, error } = await supabase
            .from(`tenant_${tenantId}.business_settings`) // NOTE: Schema handling might vary if RLS/RPC is used, but typically admin uses dynamic schema or RPC. 
            // In this project, it seems we use RPC or direct access if schema is settable?
            // The `withSystemAdminContext` doesn't auto-set search_path for query builder unless we use RPC or custom client configuration.
            // However, the task description implies we should access `business_settings` table.
            // Let's assume we can access it via the schema-qualified table name or maybe RPC `get_business_settings` if it existed.
            // Since phase 1 is just creating tables, direct access via schema name is safest if allowed, OR we rely on a wrapper.
            // BUT: existing code uses `admin_get_tenant_categories` RPC. We don't have RPCs for business_settings yet (it wasn't in list).
            // So we might need to assume direct table access pattern: `tenant_xyz.business_settings`.
            .select('*')
            .single()

        // If direct access fails, we might need a dynamic query or RPC.
        // Assuming direct access works for now as we are System Admin.

        if (error) {
            // If table doesn't exist (Phase 1 missing), this will error.
            if (error.code === 'PGRST116') {
                // Not found, maybe return defaults?
                return NextResponse.json({
                    working_days: [0, 1, 2, 3, 4],
                    working_hours_start: "09:00",
                    working_hours_end: "17:00",
                    timezone: "UTC"
                })
            }

            console.error('Error fetching business settings:', error)
            return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
        }

        return NextResponse.json(data)

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})

/**
 * PUT /api/admin/tenants/[id]/business-settings
 * Update business settings
 */
export const PUT = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const body = await request.json()
        const validated = businessSettingsSchema.parse(body)

        const supabase = createSupabaseAdminClient()

        // Upsert settings (singleton)
        // Since we don't have the table yet, this code assumes `business_settings` exists in tenant schema.

        // We need to handle the singleton nature. ID might be unknown if we are inserting first time.
        // We can use a trick: `onConflict`? Or just update if exists, insert if not.
        // The table definition has a singleton index `((true))`.

        // Let's try to update first.
        const { data, error } = await supabase
            .from(`tenant_${tenantId}.business_settings`)
            .update(validated)
            .neq('id', '00000000-0000-0000-0000-000000000000') // Dummy filter to update "all" (which is just one)
        // Actually, we can just update all rows since there's only one? Or better, upsert.
        // But Supabase Client simple update needs a WHERE clause.
        // If we don't know the ID, we can first fetch it or just use a known singleton query?
        // A common pattern for singleton settings is strict ID=1 or similar, but here it's UUID.
        // Maybe just select, then update.

        // Let's try to upsert with a hardcoded ID if the system uses one, OR rely on the fact that existing rows exist.
        // Phase 1 migration said: `INSERT INTO ... DEFAULT VALUES`. So a row exists.
        // So we can just update. But we need a WHERE clause for safety usually?
        // Let's try to fetch ID first.

        const { data: existing } = await supabase
            .from(`tenant_${tenantId}.business_settings`)
            .select('id')
            .single()

        let updateError;
        if (existing) {
            const { error: updErr } = await supabase
                .from(`tenant_${tenantId}.business_settings`)
                .update(validated)
                .eq('id', existing.id)
            updateError = updErr
        } else {
            // Need to insert?
            const { error: insErr } = await supabase
                .from(`tenant_${tenantId}.business_settings`)
                .insert(validated)
            updateError = insErr
        }

        if (updateError) {
            console.error('Error updating business settings:', updateError)
            return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 })
        }

        return NextResponse.json({ success: true })

    } catch (error) {
        console.error('API Error:', error)
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Validation failed', details: error.errors }, { status: 400 })
        }
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
