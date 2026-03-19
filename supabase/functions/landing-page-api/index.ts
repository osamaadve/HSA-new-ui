/**
 * Landing Page API Edge Function
 * 
 * Handles landing page management operations:
 * - Contact form submission
 * - Version history management
 * - Landing page duplication
 * - Export/Import functionality
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// =====================================================
// CORS HEADERS
// =====================================================

// Restrict CORS to known domains (§3.3)
const ALLOWED_ORIGINS = [
    Deno.env.get('ALLOWED_ORIGIN') || 'https://admin-ammar-it7s-projects.vercel.app',
    'http://localhost:3000',
    'http://localhost:3001',
].filter(Boolean)

function getCorsOrigin(request: Request): string {
    const origin = request.headers.get('origin') || ''
    if (ALLOWED_ORIGINS.includes(origin)) return origin
    // Allow subdomain patterns for tenant landing pages
    const platformDomain = Deno.env.get('PLATFORM_DOMAIN') || 'vercel.app'
    if (origin.endsWith(`.${platformDomain}`)) return origin
    return ALLOWED_ORIGINS[0]
}

function corsHeaders(request?: Request): Record<string, string> {
    return {
        'Access-Control-Allow-Origin': request ? getCorsOrigin(request) : ALLOWED_ORIGINS[0],
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Vary': 'Origin',
    }
}

interface ContactFormData {
    name: string
    email: string
    phone?: string
    message: string
    subject?: string
}

interface VersionSnapshot {
    name: string
    description?: string
    config: Record<string, unknown>
    sections: Record<string, unknown>[]
}

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders(req) })
    }

    try {
        const url = new URL(req.url)
        const pathParts = url.pathname.split('/').filter(Boolean)
        
        // Expected paths:
        // /landing-page-api/contact/{tenantSlug}
        // /landing-page-api/versions/{configId}
        // /landing-page-api/duplicate/{configId}
        // /landing-page-api/export/{configId}
        // /landing-page-api/import/{tenantId}
        
        const action = pathParts[1] // contact, versions, duplicate, export, import
        const id = pathParts[2] // tenantSlug, configId, or tenantId
        
        if (!action || !id) {
            return new Response(
                JSON.stringify({ error: 'Invalid endpoint' }),
                { status: 400, headers: { ...corsHeaders(req), 'Content-Type': 'application/json' } }
            )
        }

        // Create Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        switch (action) {
            case 'contact':
                return await handleContactForm(req, supabase, id)
            case 'versions':
                return await handleVersions(req, supabase, id)
            case 'duplicate':
                return await handleDuplicate(req, supabase, id)
            case 'export':
                return await handleExport(req, supabase, id)
            case 'import':
                return await handleImport(req, supabase, id)
            default:
                return new Response(
                    JSON.stringify({ error: 'Unknown action' }),
                    { status: 404, headers: { ...corsHeaders(req), 'Content-Type': 'application/json' } }
                )
        }
    } catch (error) {
        console.error('Landing page API error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error', details: error.message }),
            { status: 500, headers: { ...corsHeaders(req), 'Content-Type': 'application/json' } }
        )
    }
})

/**
 * Handle contact form submission
 * POST /landing-page-api/contact/{tenantSlug}
 */
async function handleContactForm(
    req: Request,
    supabase: ReturnType<typeof createClient>,
    tenantSlug: string
): Promise<Response> {
    if (req.method !== 'POST') {
        return new Response(
            JSON.stringify({ error: 'Method not allowed' }),
            { status: 405, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Get tenant by subdomain (not slug - slug column doesn't exist)
    const { data: tenant, error: tenantError } = await supabase
        .from('tenants')
        .select('id, schema_name')
        .eq('subdomain', tenantSlug)
        .single()

    if (tenantError || !tenant) {
        return new Response(
            JSON.stringify({ error: 'Tenant not found' }),
            { status: 404, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Parse form data
    const formData: ContactFormData = await req.json()

    // Validate required fields
    if (!formData.name || !formData.email || !formData.message) {
        return new Response(
            JSON.stringify({ error: 'Name, email, and message are required' }),
            { status: 400, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(formData.email)) {
        return new Response(
            JSON.stringify({ error: 'Invalid email format' }),
            { status: 400, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Set tenant context and insert contact
    await supabase.rpc('set_tenant_context', { p_tenant_id: tenant.id })

    const { data: contact, error: insertError } = await supabase
        .from('contacts')
        .insert({
            tenant_id: tenant.id,
            name: formData.name,
            email: formData.email,
            phone: formData.phone || null,
            notes: formData.message,
            source: 'landing_page',
            metadata: {
                subject: formData.subject,
                submitted_at: new Date().toISOString(),
            },
        })
        .select()
        .single()

    if (insertError) {
        console.error('Contact insert error:', insertError)
        return new Response(
            JSON.stringify({ error: 'Failed to save contact', details: insertError.message }),
            { status: 500, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    return new Response(
        JSON.stringify({ success: true, message: 'Contact form submitted successfully', id: contact?.id }),
        { status: 200, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
    )
}

/**
 * Handle version history
 * GET /landing-page-api/versions/{configId} - List versions
 * POST /landing-page-api/versions/{configId} - Create version
 */
async function handleVersions(
    req: Request,
    supabase: ReturnType<typeof createClient>,
    configId: string
): Promise<Response> {
    if (req.method === 'GET') {
        // List versions
        const { data: versions, error } = await supabase
            .from('landing_page_versions')
            .select('id, version_number, name, description, created_at, created_by')
            .eq('config_id', configId)
            .order('version_number', { ascending: false })
            .limit(50)

        if (error) {
            return new Response(
                JSON.stringify({ error: 'Failed to fetch versions', details: error.message }),
                { status: 500, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
            )
        }

        return new Response(
            JSON.stringify({ versions: versions || [] }),
            { status: 200, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    if (req.method === 'POST') {
        // Create version snapshot
        const body: VersionSnapshot = await req.json()

        // Get current max version number
        const { data: maxVersion } = await supabase
            .from('landing_page_versions')
            .select('version_number')
            .eq('config_id', configId)
            .order('version_number', { ascending: false })
            .limit(1)
            .single()

        const newVersionNumber = (maxVersion?.version_number || 0) + 1

        const { data: version, error } = await supabase
            .from('landing_page_versions')
            .insert({
                config_id: configId,
                version_number: newVersionNumber,
                name: body.name || `Version ${newVersionNumber}`,
                description: body.description,
                config_snapshot: body.config,
                sections_snapshot: body.sections,
            })
            .select()
            .single()

        if (error) {
            return new Response(
                JSON.stringify({ error: 'Failed to create version', details: error.message }),
                { status: 500, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
            )
        }

        return new Response(
            JSON.stringify({ success: true, version }),
            { status: 201, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    return new Response(
        JSON.stringify({ error: 'Method not allowed' }),
        { status: 405, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
    )
}

/**
 * Handle duplicate landing page
 * POST /landing-page-api/duplicate/{configId}
 */
async function handleDuplicate(
    req: Request,
    supabase: ReturnType<typeof createClient>,
    configId: string
): Promise<Response> {
    if (req.method !== 'POST') {
        return new Response(
            JSON.stringify({ error: 'Method not allowed' }),
            { status: 405, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    const body = await req.json()
    const newName = body.name || 'Copy'

    // Get original config
    const { data: originalConfig, error: configError } = await supabase
        .from('landing_page_configs')
        .select('*')
        .eq('id', configId)
        .single()

    if (configError || !originalConfig) {
        return new Response(
            JSON.stringify({ error: 'Config not found' }),
            { status: 404, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Get original sections
    const { data: originalSections } = await supabase
        .from('landing_page_sections')
        .select('*')
        .eq('config_id', configId)
        .order('display_order')

    // Create new config (copy)
    const { id: _id, created_at: _ca, updated_at: _ua, ...configData } = originalConfig
    const { data: newConfig, error: createError } = await supabase
        .from('landing_page_configs')
        .insert({
            ...configData,
            page_title: `${originalConfig.page_title || 'Landing Page'} - ${newName}`,
            status: 'draft', // Always start as draft
        })
        .select()
        .single()

    if (createError || !newConfig) {
        return new Response(
            JSON.stringify({ error: 'Failed to duplicate config', details: createError?.message }),
            { status: 500, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Copy sections
    if (originalSections && originalSections.length > 0) {
        const newSections = originalSections.map(section => {
            const { id: _sid, config_id: _cid, created_at: _sca, updated_at: _sua, ...sectionData } = section
            return {
                ...sectionData,
                config_id: newConfig.id,
            }
        })

        await supabase.from('landing_page_sections').insert(newSections)
    }

    return new Response(
        JSON.stringify({ success: true, config: newConfig }),
        { status: 201, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
    )
}

/**
 * Handle export landing page as JSON
 * GET /landing-page-api/export/{configId}
 */
async function handleExport(
    req: Request,
    supabase: ReturnType<typeof createClient>,
    configId: string
): Promise<Response> {
    if (req.method !== 'GET') {
        return new Response(
            JSON.stringify({ error: 'Method not allowed' }),
            { status: 405, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Get config
    const { data: config, error: configError } = await supabase
        .from('landing_page_configs')
        .select('*')
        .eq('id', configId)
        .single()

    if (configError || !config) {
        return new Response(
            JSON.stringify({ error: 'Config not found' }),
            { status: 404, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Get sections
    const { data: sections } = await supabase
        .from('landing_page_sections')
        .select('*')
        .eq('config_id', configId)
        .order('display_order')

    // Build export object
    const exportData = {
        version: '1.0',
        exported_at: new Date().toISOString(),
        config: {
            ...config,
            id: undefined, // Remove IDs for import
            tenant_id: undefined,
            created_at: undefined,
            updated_at: undefined,
        },
        sections: (sections || []).map(section => ({
            ...section,
            id: undefined,
            config_id: undefined,
            created_at: undefined,
            updated_at: undefined,
        })),
    }

    return new Response(
        JSON.stringify(exportData, null, 2),
        { 
            status: 200, 
            headers: { 
                ...corsHeaders, 
                'Content-Type': 'application/json',
                'Content-Disposition': `attachment; filename="landing-page-${configId}.json"`,
            } 
        }
    )
}

/**
 * Handle import landing page from JSON
 * POST /landing-page-api/import/{tenantId}
 */
async function handleImport(
    req: Request,
    supabase: ReturnType<typeof createClient>,
    tenantId: string
): Promise<Response> {
    if (req.method !== 'POST') {
        return new Response(
            JSON.stringify({ error: 'Method not allowed' }),
            { status: 405, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    const importData = await req.json()

    if (!importData.config || !importData.sections) {
        return new Response(
            JSON.stringify({ error: 'Invalid import format. Expected config and sections.' }),
            { status: 400, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Create new config
    const { data: newConfig, error: configError } = await supabase
        .from('landing_page_configs')
        .insert({
            ...importData.config,
            tenant_id: tenantId,
            status: 'draft', // Always import as draft
            page_title: `${importData.config.page_title || 'Imported'} (Imported)`,
        })
        .select()
        .single()

    if (configError || !newConfig) {
        return new Response(
            JSON.stringify({ error: 'Failed to import config', details: configError?.message }),
            { status: 500, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
        )
    }

    // Create sections
    if (importData.sections && importData.sections.length > 0) {
        const newSections = importData.sections.map((section: Record<string, unknown>, index: number) => ({
            ...section,
            config_id: newConfig.id,
            display_order: index + 1, // 1-based, not 0-based (DB constraint requires > 0)
        }))

        const { error: sectionsError } = await supabase
            .from('landing_page_sections')
            .insert(newSections)

        if (sectionsError) {
            console.error('Sections import error:', sectionsError)
        }
    }

    return new Response(
        JSON.stringify({ success: true, config: newConfig }),
        { status: 201, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } }
    )
}
