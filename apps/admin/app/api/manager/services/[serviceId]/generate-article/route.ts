/**
 * API Route: Generate Knowledge Base Article for Service
 * 
 * POST - Generate a knowledge base article from service catalog entry
 */

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

/**
 * POST /api/manager/services/[serviceId]/generate-article
 * Generate a knowledge base article from service catalog entry
 */
export const POST = withManagerContext(async (_request: NextRequest, context, params) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const resolvedParams = params?.params as { serviceId?: string } | undefined
        const serviceId = resolvedParams?.serviceId
        
        if (!serviceId) {
            return NextResponse.json(
                { error: 'Service ID required' },
                { status: 400 }
            )
        }

        console.log('📝 Manager: Generating article for service:', {
            tenantId: context.tenantId,
            serviceId,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        // First, get the service details
        const { data: serviceData, error: serviceError } = await supabase.rpc('admin_get_tenant_service_by_id', {
            p_tenant_id: context.tenantId,
            p_service_id: serviceId,
        })

        if (serviceError || !serviceData?.success) {
            console.error('❌ Error fetching service:', serviceError)
            return NextResponse.json(
                { error: 'Service not found' },
                { status: 404 }
            )
        }

        const service = serviceData.data

        // Generate article content from service data
        const articleContent = generateArticleContent(service)

        // Create knowledge base article
        const { data: articleData, error: articleError } = await supabase
            .from('knowledge_articles')
            .insert({
                tenant_id: context.tenantId,
                title: service.service_name_ar,
                content: articleContent,
                category: service.section_name_ar || 'خدمات',
                status: 'published',
                created_by: context.userId,
            })
            .select()
            .single()

        if (articleError) {
            console.error('❌ Error creating article:', articleError)
            return NextResponse.json(
                { error: 'Failed to create article', details: articleError.message },
                { status: 500 }
            )
        }

        console.log('✅ Generated article:', { articleId: articleData.id })

        return NextResponse.json({
            success: true,
            article_id: articleData.id,
        })

    } catch (error) {
        console.error('❌ Unexpected error in POST /api/manager/services/[serviceId]/generate-article:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

function generateArticleContent(service: {
    service_name_ar: string
    description_ar?: string | null
    agency_name_ar?: string | null
    conditions?: string[]
    required_documents?: string[]
    fees_text?: string | null
    duration_text?: string | null
    workflow?: { step: number; text: string }[]
    legal_reference?: string | null
}): string {
    let content = `# ${service.service_name_ar}\n\n`

    if (service.description_ar) {
        content += `## الوصف\n${service.description_ar}\n\n`
    }

    if (service.agency_name_ar) {
        content += `## الجهة المسؤولة\n${service.agency_name_ar}\n\n`
    }

    if (service.conditions && service.conditions.length > 0) {
        content += `## الشروط\n`
        service.conditions.forEach((condition) => {
            content += `- ${condition}\n`
        })
        content += '\n'
    }

    if (service.required_documents && service.required_documents.length > 0) {
        content += `## الوثائق المطلوبة\n`
        service.required_documents.forEach((doc) => {
            content += `- ${doc}\n`
        })
        content += '\n'
    }

    if (service.fees_text) {
        content += `## الرسوم\n${service.fees_text}\n\n`
    }

    if (service.duration_text) {
        content += `## المدة\n${service.duration_text}\n\n`
    }

    if (service.workflow && service.workflow.length > 0) {
        content += `## خطوات الإجراء\n`
        service.workflow
            .sort((a, b) => a.step - b.step)
            .forEach((step) => {
                content += `${step.step}. ${step.text}\n`
            })
        content += '\n'
    }

    if (service.legal_reference) {
        content += `## المرجع القانوني\n${service.legal_reference}\n\n`
    }

    return content
}
