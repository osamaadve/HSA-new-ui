import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const ticketSettingsSchema = z.object({
    priority_mode: z.enum(['auto', 'semi_auto', 'manual']).optional(),
    allow_priority_override_roles: z.array(z.string()).optional(),
    require_category_selection: z.boolean().optional(),
    show_sla_preview: z.boolean().optional(),
    show_priority_to_customer: z.boolean().optional(),
    default_source: z.string().optional(),
    auto_assign_on_create: z.boolean().optional(),
    require_description: z.boolean().optional(),
    min_description_length: z.number().optional(),
    allow_customer_priority_selection: z.boolean().optional(),
    allow_customer_team_selection: z.boolean().optional(),
})

export const GET = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const supabase = createSupabaseAdminClient()

        console.log('Fetching ticket settings for:', tenantId)

        const { data, error } = await supabase
            .from(`tenant_${tenantId}.ticket_settings`)
            .select('*')
            .single()

        if (error) {
            if (error.code === 'PGRST116') {
                // Return defaults if not found
                return NextResponse.json({
                    priority_mode: 'auto',
                    require_category_selection: true
                })
            }
            return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
        }

        return NextResponse.json(data)

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})

export const PUT = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const body = await request.json()
        const validated = ticketSettingsSchema.parse(body)

        const supabase = createSupabaseAdminClient()

        // Upsert logic using id lookup
        const { data: existing } = await supabase
            .from(`tenant_${tenantId}.ticket_settings`)
            .select('id')
            .single()

        let updateError;
        if (existing) {
            const { error: updErr } = await supabase
                .from(`tenant_${tenantId}.ticket_settings`)
                .update(validated)
                .eq('id', existing.id)
            updateError = updErr
        } else {
            const { error: insErr } = await supabase
                .from(`tenant_${tenantId}.ticket_settings`)
                .insert(validated)
            updateError = insErr
        }

        if (updateError) {
            console.error('Error updating ticket settings:', updateError)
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
