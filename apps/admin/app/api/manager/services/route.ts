/**
 * API Route: Manager Services
 * 
 * GET - List all services in tenant's service catalog
 * POST - Create a new service in tenant's service catalog
 */

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const createServiceSchema = z.object({
    section_code: z.string().min(2, 'Section code must be at least 2 characters').max(20),
    section_name_ar: z.string().min(2, 'Section name must be at least 2 characters').max(100),
    service_name_ar: z.string().min(2, 'Service name must be at least 2 characters').max(200),
    description_ar: z.string().optional().nullable(),
    agency_name_ar: z.string().max(200).optional().nullable(),
    conditions: z.array(z.string()).optional().default([]),
    required_documents: z.array(z.string()).optional().default([]),
    fees_text: z.string().max(100).optional().nullable(),
    fees_amount: z.number().int().optional().nullable(),
    duration_text: z.string().max(100).optional().nullable(),
    duration_hours: z.number().int().optional().nullable(),
    workflow: z.array(z.object({
        step: z.number(),
        text: z.string()
    })).optional().default([]),
    legal_reference: z.string().optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    display_order: z.number().int().nonnegative().optional().nullable(),
    is_active: z.boolean().optional().default(true),
    thumbnail_url: z.string().url().optional().nullable(),
    images: z.array(z.object({
        url: z.string().url(),
        alt_ar: z.string().optional(),
        alt_en: z.string().optional(),
        order: z.number().optional()
    })).optional().default([]),
    video_url: z.string().url().optional().nullable(),
    gallery_enabled: z.boolean().optional().default(true),
    is_featured: z.boolean().optional().default(false),
})

/**
 * GET /api/manager/services
 * List all services in tenant's service catalog
 */
export const GET = withManagerContext(async (request: NextRequest, context) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const searchParams = request.nextUrl.searchParams

        console.log('📋 Manager: Fetching services:', {
            tenantId: context.tenantId,
            sectionCode: searchParams.get('section_code'),
            search: searchParams.get('search'),
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_services', {
            p_tenant_id: context.tenantId,
            p_section_code: searchParams.get('section_code'),
            p_search_term: searchParams.get('search'),
            p_active_only: searchParams.get('active_only') === 'true',
        })

        if (error) {
            console.error('❌ Error fetching services:', error)
            return NextResponse.json(
                { error: 'Failed to fetch services', details: error.message },
                { status: 500 }
            )
        }

        console.log('✅ Fetched services:', { count: data?.data?.length || 0 })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/manager/services:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * POST /api/manager/services
 * Create a new service in tenant's service catalog
 */
export const POST = withManagerContext(async (request: NextRequest, context) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const body = await request.json()
        const validated = createServiceSchema.parse(body)

        console.log('➕ Manager: Creating service:', {
            tenantId: context.tenantId,
            sectionCode: validated.section_code,
            serviceName: validated.service_name_ar,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('create_service_catalog_entry', {
            p_tenant_id: context.tenantId,
            p_section_code: validated.section_code,
            p_section_name_ar: validated.section_name_ar,
            p_service_name_ar: validated.service_name_ar,
            p_description_ar: validated.description_ar,
            p_agency_name_ar: validated.agency_name_ar,
            p_conditions: validated.conditions,
            p_required_documents: validated.required_documents,
            p_fees_text: validated.fees_text,
            p_fees_amount: validated.fees_amount,
            p_duration_text: validated.duration_text,
            p_duration_hours: validated.duration_hours,
            p_workflow: validated.workflow,
            p_legal_reference: validated.legal_reference,
            p_category_id: validated.category_id,
            p_thumbnail_url: validated.thumbnail_url,
            p_images: validated.images,
            p_video_url: validated.video_url,
            p_gallery_enabled: validated.gallery_enabled,
            p_is_featured: validated.is_featured,
        })

        if (error) {
            console.error('❌ Error creating service:', error)
            return NextResponse.json(
                { error: 'Failed to create service', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to create service' },
                { status: 400 }
            )
        }

        console.log('✅ Created service:', { id: data.id })

        return NextResponse.json(data, { status: 201 })

    } catch (error) {
        console.error('❌ Unexpected error in POST /api/manager/services:', error)

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Validation failed', details: error.errors },
                { status: 400 }
            )
        }

        if (error instanceof SyntaxError) {
            return NextResponse.json(
                { error: 'Invalid JSON in request body' },
                { status: 400 }
            )
        }

        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
