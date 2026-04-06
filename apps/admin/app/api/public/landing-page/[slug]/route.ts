import { NextRequest, NextResponse } from 'next/server'
import { SupabaseClient, createClient } from '@supabase/supabase-js'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'

/**
 * GET /api/public/landing-page/[slug]
 * Fetch landing page for display by tenant subdomain/slug
 * 
 * Default: Uses RPC `get_published_landing_page` (published pages only, no auth required)
 * Preview mode (?preview=true): Direct DB query that returns data regardless of status
 */
export async function GET(
    request: NextRequest,
    { params }: { params: { slug: string } }
) {
    const slug = params.slug
    const isPreview = request.nextUrl.searchParams.get('preview') === 'true'

    if (!slug) {
        return NextResponse.json(
            { error: 'Tenant slug is required' },
            { status: 400 }
        )
    }

    // Create Supabase client with service role
    const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    try {
        // Preview mode: bypass published-only restriction (admin iframe)
        // Requires authenticated admin session (§2.5)
        if (isPreview) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const authSupabase = createRouteHandlerClient({ cookies } as any)
            const { data: { user }, error: authError } = await authSupabase.auth.getUser()

            if (authError || !user) {
                return NextResponse.json(
                    { error: 'Authentication required for preview mode' },
                    { status: 401 }
                )
            }

            return await handlePreviewMode(supabase, slug)
        }

        // Public mode: use RPC for published pages only
        return await handlePublicMode(supabase, slug)
    } catch (error) {
        console.error('Public landing page error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

/**
 * Public mode: Use RPC `get_published_landing_page` to fetch published-only data.
 */
async function handlePublicMode(supabase: SupabaseClient, slug: string) {
    const { data, error } = await supabase.rpc('get_published_landing_page', {
        p_tenant_subdomain: slug
    })

    if (error) {
        console.error('RPC get_published_landing_page error:', error)

        if (error.message?.includes('not found') || error.message?.includes('inactive')) {
            return NextResponse.json(
                { error: 'Landing page not found' },
                { status: 404 }
            )
        }

        return NextResponse.json(
            { error: 'Failed to fetch landing page' },
            { status: 500 }
        )
    }

    // RPC returns null if no published config exists
    if (!data) {
        return NextResponse.json(
            { error: 'Landing page not published' },
            { status: 404 }
        )
    }

    return NextResponse.json(data, {
        headers: {
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
    })
}

/**
 * Preview mode: Direct DB query that returns landing page regardless of status.
 * Used by the admin preview panel iframe (same-origin, shares auth cookies).
 */
async function handlePreviewMode(supabase: SupabaseClient, slug: string) {
    // Step 1: Look up tenant by subdomain
    const { data: tenant, error: tenantError } = await supabase
        .from('tenants')
        .select('id, name, subdomain, custom_domain')
        .eq('subdomain', slug)
        .eq('status', 'active')
        .single()

    if (tenantError || !tenant) {
        return NextResponse.json(
            { error: 'Tenant not found' },
            { status: 404 }
        )
    }

    // Step 2: Get landing page config (any status)
    const { data: config, error: configError } = await supabase
        .from('landing_page_configs')
        .select('*')
        .eq('tenant_id', tenant.id)
        .single()

    if (configError || !config) {
        return NextResponse.json(
            { error: 'Landing page not found' },
            { status: 404 }
        )
    }

    // Step 3: Get visible sections
    const { data: sections, error: sectionsError } = await supabase
        .from('landing_page_sections')
        .select('*')
        .eq('config_id', config.id)
        .eq('is_visible', true)
        .order('display_order', { ascending: true })

    if (sectionsError) {
        console.error('Error fetching sections:', sectionsError)
    }

    // Return combined data (same shape as RPC response)
    return NextResponse.json({
        config: {
            ...config,
            tenant_name: tenant.name,
            tenant_subdomain: tenant.subdomain,
            tenant_custom_domain: tenant.custom_domain,
        },
        sections: sections || [],
    }, {
        headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
    })
}
