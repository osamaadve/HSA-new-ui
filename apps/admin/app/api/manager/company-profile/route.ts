import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const profileSchema = z.object({
  description: z.string().optional().nullable(),
  industry: z.string().max(100).optional().nullable(),
  website_url: z.string().optional().nullable().or(z.literal('')),
  locations: z.array(z.any()).optional().default([]),
  social_links: z.array(z.any()).optional().default([]),
  contact_numbers: z.array(z.any()).optional().default([]),
})

/**
 * GET /api/manager/company-profile
 * Fetch the company profile details for the current tenant
 */
export const GET = withManagerContext(async (request: NextRequest, context) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const supabase = await createSupabaseServerClient()

        // استدعاء دالة الـ RPC الموجودة في public والتي تجلب البيانات من schema الـ tenant المناسب
        const { data, error } = await supabase.rpc('get_company_profile', {
            p_tenant_id: context.tenantId
        })

        if (error) {
            console.error('❌ Error fetching company profile:', error)
            return NextResponse.json(
                { error: 'Failed to fetch company profile', details: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: data || null
        })

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/manager/company-profile:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PUT /api/manager/company-profile
 * Create or update the company profile
 */
export const PUT = withManagerContext(async (request: NextRequest, context) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const body = await request.json()
        const validated = profileSchema.parse(body)

        const supabase = await createSupabaseServerClient()

        // الاعتماد على دالة الـ RPC المتواجدة في جدول public 
        // لتحديث الجدول داخل الـ schema المعزولة (tenant_schema)
        const { data, error } = await supabase.rpc('upsert_company_profile', {
            p_tenant_id: context.tenantId,
            p_description: validated.description || null,
            p_industry: validated.industry || null,
            p_website_url: validated.website_url || null,
            p_locations: validated.locations || [],
            p_social_links: validated.social_links || [],
            p_contact_numbers: validated.contact_numbers || []
        })

        if (error) {
            console.error('❌ Error saving company profile:', error)
            return NextResponse.json(
                { error: 'Failed to save company profile', details: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({ success: true, data: data })

    } catch (error) {
        console.error('❌ Unexpected error in PUT /api/manager/company-profile:', error)

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Validation failed', details: error.errors },
                { status: 400 }
            )
        }

        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
