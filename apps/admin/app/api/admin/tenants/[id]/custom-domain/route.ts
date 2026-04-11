import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

const domainSchema = z.object({
    domain: z.string()
        .min(4, 'Domain too short')
        .max(255, 'Domain too long')
        .regex(
            /^(?!https?:\/\/)([a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/,
            'Invalid domain format. Example: www.example.com'
        )
        .transform(d => d.toLowerCase().replace(/\/$/, '')),
})

/**
 * POST /api/admin/tenants/[id]/custom-domain
 * Add or update custom domain for a tenant
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, _context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            const body = await request.json()
            const { domain } = domainSchema.parse(body)

            // Use RPC for validation + setting
            const { data, error } = await supabase.rpc('set_tenant_custom_domain', {
                p_tenant_id: tenantId,
                p_domain: domain,
            })

            if (error) {
                console.error('Error setting custom domain:', error)
                return NextResponse.json(
                    { error: 'Failed to set custom domain' },
                    { status: 500 }
                )
            }

            if (!data?.success) {
                return NextResponse.json(
                    { error: data?.error || 'Failed to set custom domain' },
                    { status: 400 }
                )
            }

            // Optionally call Vercel Domains API to register the domain
            const vercelResult = await addDomainToVercel(domain)

            return NextResponse.json({
                success: true,
                domain: data.domain,
                verification_token: data.verification_token,
                dns_instructions: data.dns_instructions,
                vercel: vercelResult,
            })
        } catch (error) {
            if (error instanceof z.ZodError) {
                return NextResponse.json(
                    { error: 'Invalid domain format', details: error.errors },
                    { status: 400 }
                )
            }
            console.error('Custom domain POST error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)

/**
 * GET /api/admin/tenants/[id]/custom-domain
 * Get custom domain status for a tenant
 */
export const GET = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (_request: NextRequest, _context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        const { data: tenant, error } = await supabase
            .from('tenants')
            .select('custom_domain, custom_domain_verified, custom_domain_verification_token, custom_domain_verified_at, custom_domain_ssl_status, custom_domain_dns_status')
            .eq('id', tenantId)
            .single()

        if (error || !tenant) {
            return NextResponse.json(
                { error: 'Tenant not found' },
                { status: 404 }
            )
        }

        return NextResponse.json({
            domain: tenant.custom_domain,
            verified: tenant.custom_domain_verified,
            verification_token: tenant.custom_domain_verification_token,
            verified_at: tenant.custom_domain_verified_at,
            ssl_status: tenant.custom_domain_ssl_status,
            dns_status: tenant.custom_domain_dns_status,
            dns_instructions: tenant.custom_domain ? {
                cname_record: {
                    type: 'CNAME',
                    name: tenant.custom_domain,
                    value: 'cname.vercel-dns.com',
                },
                txt_record: {
                    type: 'TXT',
                    name: `_vercel.${tenant.custom_domain}`,
                    value: tenant.custom_domain_verification_token,
                },
            } : null,
        })
    }
  ),
  { logAccess: true }
)

/**
 * DELETE /api/admin/tenants/[id]/custom-domain
 * Remove custom domain from a tenant
 */
export const DELETE = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (_request: NextRequest, _context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        // Get current domain before clearing
        const { data: tenant } = await supabase
            .from('tenants')
            .select('custom_domain')
            .eq('id', tenantId)
            .single()

        const domainToRemove = tenant?.custom_domain

        // Clear custom domain via RPC
        const { error } = await supabase.rpc('set_tenant_custom_domain', {
            p_tenant_id: tenantId,
            p_domain: '',
        })

        if (error) {
            console.error('Error removing custom domain:', error)
            return NextResponse.json(
                { error: 'Failed to remove custom domain' },
                { status: 500 }
            )
        }

        // Optionally remove from Vercel
        if (domainToRemove) {
            await removeDomainFromVercel(domainToRemove)
        }

        return NextResponse.json({ success: true })
    }
  ),
  { logAccess: true }
)


// ─────────────────────────────────────────────────────
// Vercel Domains API Integration
// ─────────────────────────────────────────────────────

async function addDomainToVercel(domain: string): Promise<{ success: boolean; error?: string }> {
    const token = process.env.VERCEL_API_TOKEN
    const projectId = process.env.VERCEL_PROJECT_ID
    const teamId = process.env.VERCEL_TEAM_ID

    if (!token || !projectId) {
        return { success: false, error: 'Vercel API not configured' }
    }

    try {
        const url = `https://api.vercel.com/v10/projects/${projectId}/domains${teamId ? `?teamId=${teamId}` : ''}`
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name: domain }),
        })

        if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            console.error('Vercel API error:', err)
            return { success: false, error: err?.error?.message || `Vercel API returned ${res.status}` }
        }

        return { success: true }
    } catch (err) {
        console.error('Vercel API request failed:', err)
        return { success: false, error: 'Failed to connect to Vercel API' }
    }
}

async function removeDomainFromVercel(domain: string): Promise<{ success: boolean; error?: string }> {
    const token = process.env.VERCEL_API_TOKEN
    const projectId = process.env.VERCEL_PROJECT_ID
    const teamId = process.env.VERCEL_TEAM_ID

    if (!token || !projectId) {
        return { success: false, error: 'Vercel API not configured' }
    }

    try {
        const url = `https://api.vercel.com/v9/projects/${projectId}/domains/${domain}${teamId ? `?teamId=${teamId}` : ''}`
        const res = await fetch(url, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        })

        if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            console.error('Vercel API delete error:', err)
            return { success: false, error: err?.error?.message || `Vercel API returned ${res.status}` }
        }

        return { success: true }
    } catch (err) {
        console.error('Vercel API delete request failed:', err)
        return { success: false, error: 'Failed to connect to Vercel API' }
    }
}
