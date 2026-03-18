import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * POST /api/admin/tenants/[id]/custom-domain/verify
 * Verify DNS configuration for a tenant's custom domain
 * Checks CNAME and optionally TXT records
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (_request: NextRequest, _context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            // Get tenant's custom domain info
            const { data: tenant, error: tenantError } = await supabase
                .from('tenants')
                .select('custom_domain, custom_domain_verification_token, custom_domain_verified')
                .eq('id', tenantId)
                .single()

            if (tenantError || !tenant) {
                return NextResponse.json(
                    { error: 'Tenant not found' },
                    { status: 404 }
                )
            }

            if (!tenant.custom_domain) {
                return NextResponse.json(
                    { error: 'No custom domain configured' },
                    { status: 400 }
                )
            }

            const domain = tenant.custom_domain
            const checks: { cname: boolean; txt: boolean; errors: string[] } = {
                cname: false,
                txt: false,
                errors: [],
            }

            // Check DNS via DNS-over-HTTPS (Cloudflare)
            // 1. CNAME check
            try {
                const cnameRes = await fetch(
                    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=CNAME`,
                    { headers: { Accept: 'application/dns-json' } }
                )
                if (cnameRes.ok) {
                    const cnameData = await cnameRes.json()
                    const cnameAnswers = cnameData.Answer || []
                    checks.cname = cnameAnswers.some(
                        (a: { type: number; data: string }) =>
                            a.type === 5 && a.data?.includes('vercel')
                    )
                    if (!checks.cname) {
                        // Also check A record (for apex domains via Vercel)
                        const aRes = await fetch(
                            `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`,
                            { headers: { Accept: 'application/dns-json' } }
                        )
                        if (aRes.ok) {
                            const aData = await aRes.json()
                            const aAnswers = aData.Answer || []
                            // Vercel's A record IP: 76.76.21.21
                            checks.cname = aAnswers.some(
                                (a: { type: number; data: string }) =>
                                    a.type === 1 && a.data === '76.76.21.21'
                            )
                        }
                    }
                }
            } catch (dnsErr) {
                console.warn('CNAME check failed:', dnsErr)
                checks.errors.push('Failed to check CNAME record')
            }

            // 2. TXT verification check (optional but recommended)
            if (tenant.custom_domain_verification_token) {
                try {
                    const txtRes = await fetch(
                        `https://cloudflare-dns.com/dns-query?name=_vercel.${encodeURIComponent(domain)}&type=TXT`,
                        { headers: { Accept: 'application/dns-json' } }
                    )
                    if (txtRes.ok) {
                        const txtData = await txtRes.json()
                        const txtAnswers = txtData.Answer || []
                        checks.txt = txtAnswers.some(
                            (a: { type: number; data: string }) =>
                                a.type === 16 && a.data?.includes(tenant.custom_domain_verification_token)
                        )
                    }
                } catch (dnsErr) {
                    console.warn('TXT check failed:', dnsErr)
                    checks.errors.push('Failed to check TXT record')
                }
            }

            // Domain is verified if CNAME (or A record) is correct
            const isVerified = checks.cname

            if (isVerified) {
                // Mark domain as verified in DB
                await supabase
                    .from('tenants')
                    .update({
                        custom_domain_verified: true,
                        custom_domain_verified_at: new Date().toISOString(),
                        custom_domain_dns_status: 'verified',
                        custom_domain_ssl_status: 'active', // Vercel auto-provisions SSL
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', tenantId)
            } else {
                // Update status to failed
                await supabase
                    .from('tenants')
                    .update({
                        custom_domain_dns_status: 'failed',
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', tenantId)

                if (!checks.cname) {
                    checks.errors.push(
                        `CNAME record not found. Add a CNAME record for "${domain}" pointing to "cname.vercel-dns.com", or an A record pointing to "76.76.21.21".`
                    )
                }
            }

            return NextResponse.json({
                verified: isVerified,
                checks,
                domain,
            })
        } catch (error) {
            console.error('Domain verification error:', error)
            return NextResponse.json(
                { error: 'Verification failed' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)
