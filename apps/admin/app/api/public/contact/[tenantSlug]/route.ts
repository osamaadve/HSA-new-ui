import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

/**
 * Contact Form Submission API
 * POST /api/public/contact/{tenantSlug}
 * 
 * Receives contact form submissions from landing pages and saves to tenant contacts
 */

// ── Rate Limiting (§3.1) ──────────────────────────────────────────────
const RATE_LIMIT = { max: 5, windowMs: 15 * 60 * 1000 } // 5 per 15 min
const ipCounts = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(ip: string): boolean {
    const now = Date.now()
    const entry = ipCounts.get(ip)
    if (!entry || now > entry.resetAt) {
        ipCounts.set(ip, { count: 1, resetAt: now + RATE_LIMIT.windowMs })
        return true
    }
    if (entry.count >= RATE_LIMIT.max) return false
    entry.count++
    return true
}
// Periodic cleanup to prevent memory leak (every 30 min)
if (typeof globalThis !== 'undefined') {
    const CLEANUP_INTERVAL = 30 * 60 * 1000
    const cleanupKey = '__contact_rate_limit_cleanup'
    if (!(globalThis as Record<string, unknown>)[cleanupKey]) {
        ;(globalThis as Record<string, unknown>)[cleanupKey] = setInterval(() => {
            const now = Date.now()
            for (const [ip, entry] of ipCounts) {
                if (now > entry.resetAt) ipCounts.delete(ip)
            }
        }, CLEANUP_INTERVAL)
    }
}

interface ContactFormData {
    name: string
    email: string
    phone?: string
    message: string
    subject?: string
}

export async function POST(
    request: NextRequest,
    { params }: { params: { tenantSlug: string } }
) {
    try {
        const { tenantSlug } = params

        // Rate limiting by IP (§3.1)
        const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
            || request.headers.get('x-real-ip')
            || 'unknown'
        if (!checkRateLimit(clientIp)) {
            return NextResponse.json(
                { success: false, error: 'تم تجاوز الحد المسموح. حاول مرة أخرى لاحقاً.' },
                { status: 429, headers: { 'Retry-After': '900' } }
            )
        }
        
        // Parse and validate request body
        const body: ContactFormData = await request.json()
        
        // Validate required fields
        if (!body.name?.trim()) {
            return NextResponse.json(
                { success: false, error: 'الاسم مطلوب' },
                { status: 400 }
            )
        }
        
        if (!body.email?.trim()) {
            return NextResponse.json(
                { success: false, error: 'البريد الإلكتروني مطلوب' },
                { status: 400 }
            )
        }
        
        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!emailRegex.test(body.email)) {
            return NextResponse.json(
                { success: false, error: 'البريد الإلكتروني غير صالح' },
                { status: 400 }
            )
        }
        
        if (!body.message?.trim()) {
            return NextResponse.json(
                { success: false, error: 'الرسالة مطلوبة' },
                { status: 400 }
            )
        }
        
        // Create Supabase client with service role (inside handler, not module-level §12.20)
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        )
        
        // Get tenant by subdomain (not slug - slug column doesn't exist)
        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('id, schema_name')
            .eq('subdomain', tenantSlug)
            .single()
        
        if (tenantError || !tenant) {
            return NextResponse.json(
                { success: false, error: 'الموقع غير موجود' },
                { status: 404 }
            )
        }
        
        // Set tenant context for RLS
        await supabase.rpc('set_tenant_context', { p_tenant_id: tenant.id })
        
        // Insert contact record
        const { data: contact, error: insertError } = await supabase
            .from('contacts')
            .insert({
                tenant_id: tenant.id,
                name: body.name.trim(),
                email: body.email.trim().toLowerCase(),
                phone: body.phone?.trim() || null,
                notes: body.message.trim(),
                source: 'landing_page',
                status: 'new',
                metadata: {
                    subject: body.subject?.trim(),
                    submitted_at: new Date().toISOString(),
                    user_agent: request.headers.get('user-agent'),
                    ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip'),
                },
            })
            .select('id')
            .single()
        
        if (insertError) {
            console.error('Contact insert error:', insertError)
            return NextResponse.json(
                { success: false, error: 'حدث خطأ أثناء حفظ الرسالة' },
                { status: 500 }
            )
        }
        
        return NextResponse.json({
            success: true,
            message: 'تم إرسال رسالتك بنجاح',
            id: contact?.id,
        })
        
    } catch (error) {
        console.error('Contact API error:', error)
        return NextResponse.json(
            { success: false, error: 'حدث خطأ في الخادم' },
            { status: 500 }
        )
    }
}

/**
 * Handle OPTIONS for CORS preflight
 */
export async function OPTIONS() {
    return new NextResponse(null, {
        status: 200,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
        },
    })
}
