// =====================================================
// TENANT OTP SEND API — Public endpoint for phone OTP auth
// =====================================================
// Generates a 6-digit OTP, stores hashed in otp_verifications,
// then delivers via WhatsApp template message or SMS based on
// the tenant's auth_settings.otp_method configuration.
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSecurity, errorResponse, getClientIP, sanitizeInput } from '@/lib/security/api-helpers'
import crypto from 'crypto'

interface OtpSendRequest {
    phone: string
    tenantSlug: string
    countryCode: string
}

/**
 * Generate a cryptographically secure 6-digit OTP
 */
function generateOTP(): string {
    const bytes = crypto.randomBytes(4)
    const num = bytes.readUInt32BE(0) % 1000000
    return num.toString().padStart(6, '0')
}

/**
 * Hash OTP code for storage (one-way)
 */
function hashOTP(code: string, salt: string): string {
    return crypto.createHash('sha256').update(`${code}:${salt}`).digest('hex')
}

/**
 * POST /api/public/auth/tenant-otp-send
 * Sends OTP to phone via WhatsApp or SMS
 */
async function handleOtpSend(request: NextRequest) {
    try {
        const body: OtpSendRequest = await request.json()
        const { phone, tenantSlug, countryCode } = body

        // Validate required fields
        if (!phone || !tenantSlug || !countryCode) {
            return NextResponse.json(
                { error: 'Phone number, country code, and tenant identifier are required' },
                { status: 400 }
            )
        }

        // Normalize phone number
        const cleanPhone = phone.replace(/[^\d]/g, '')
        const fullPhone = countryCode.startsWith('+')
            ? `${countryCode}${cleanPhone}`
            : `+${countryCode}${cleanPhone}`

        // Basic phone validation
        if (cleanPhone.length < 7 || cleanPhone.length > 15) {
            return NextResponse.json(
                { error: 'Invalid phone number format' },
                { status: 400 }
            )
        }

        const sanitizedSlug = sanitizeInput(tenantSlug.toLowerCase().trim())
        const ipAddress = getClientIP(request)

        const supabase = createSupabaseAdminClient()

        // ── Step 1: Resolve tenant ──
        const { data: tenantData, error: tenantError } = await supabase
            .from('tenants')
            .select('id, name, subdomain, schema_name, status')
            .eq('subdomain', sanitizedSlug)
            .single()

        if (tenantError || !tenantData) {
            return NextResponse.json(
                { error: 'Organization not found' },
                { status: 404 }
            )
        }

        if (tenantData.status !== 'active') {
            return NextResponse.json(
                { error: 'This organization is not active' },
                { status: 403 }
            )
        }

        // ── Step 2: Get auth_settings from landing page config ──
        const { data: configData } = await supabase
            .from('landing_page_configs')
            .select('auth_settings')
            .eq('tenant_id', tenantData.id)
            .single()

        const authSettings = configData?.auth_settings || {}
        const otpMethod = authSettings.otp_method || 'whatsapp'
        const otpExpiry = authSettings.otp_expiry_seconds || 300
        const otpMaxAttempts = authSettings.otp_max_attempts || 5
        const otpCooldown = authSettings.otp_cooldown_seconds || 60
        const allowedCodes: string[] = authSettings.phone_country_codes || ['+966', '+967', '+971']

        // Verify phone method is enabled
        const loginMethods: string[] = authSettings.login_methods || ['email']
        if (!loginMethods.includes('phone')) {
            return NextResponse.json(
                { error: 'Phone authentication is not enabled for this organization' },
                { status: 400 }
            )
        }

        // Verify country code is allowed
        if (!allowedCodes.includes(countryCode)) {
            return NextResponse.json(
                { error: 'This country code is not supported' },
                { status: 400 }
            )
        }

        // ── Step 3: Check cooldown (prevent spam) ──
        const { data: recentOtp } = await supabase
            .from('otp_verifications')
            .select('created_at')
            .eq('tenant_id', tenantData.id)
            .eq('phone', fullPhone)
            .is('verified_at', null)
            .order('created_at', { ascending: false })
            .limit(1)

        if (recentOtp && recentOtp.length > 0) {
            const lastSent = new Date(recentOtp[0].created_at)
            const secondsSince = (Date.now() - lastSent.getTime()) / 1000
            if (secondsSince < otpCooldown) {
                const waitSeconds = Math.ceil(otpCooldown - secondsSince)
                return NextResponse.json(
                    {
                        error: 'Please wait before requesting a new code',
                        cooldown: true,
                        waitSeconds
                    },
                    { status: 429 }
                )
            }
        }

        // ── Step 4: Generate and store OTP ──
        const otpCode = generateOTP()
        const salt = crypto.randomUUID()
        const codeHash = hashOTP(otpCode, salt)
        const expiresAt = new Date(Date.now() + otpExpiry * 1000).toISOString()

        // Invalidate any existing unused OTPs for this phone
        await supabase
            .from('otp_verifications')
            .update({ expires_at: new Date().toISOString() })
            .eq('tenant_id', tenantData.id)
            .eq('phone', fullPhone)
            .is('verified_at', null)

        // Insert new OTP record
        const { error: insertError } = await supabase
            .from('otp_verifications')
            .insert({
                tenant_id: tenantData.id,
                phone: fullPhone,
                code_hash: `${salt}:${codeHash}`,
                method: otpMethod === 'both' ? 'whatsapp' : otpMethod,
                expires_at: expiresAt,
                max_attempts: otpMaxAttempts,
                metadata: { ip: ipAddress }
            })

        if (insertError) {
            console.error('Failed to store OTP:', insertError)
            return NextResponse.json(
                { error: 'Failed to generate verification code' },
                { status: 500 }
            )
        }

        // ── Step 5: Send OTP via configured method ──
        let deliveryMethod = otpMethod === 'both' ? 'whatsapp' : otpMethod
        let sendSuccess = false
        let sendError: string | null = null

        if (deliveryMethod === 'whatsapp' || otpMethod === 'both') {
            // Try WhatsApp first
            const whatsappResult = await sendOtpViaWhatsApp(
                supabase,
                tenantData.id,
                fullPhone,
                otpCode,
                authSettings
            )
            sendSuccess = whatsappResult.success
            sendError = whatsappResult.error || null

            // Fall back to SMS if WhatsApp failed and method is 'both'
            if (!sendSuccess && otpMethod === 'both') {
                console.log('WhatsApp OTP failed, falling back to SMS:', sendError)
                deliveryMethod = 'sms'
                const smsResult = await sendOtpViaSms(
                    supabase,
                    fullPhone,
                    otpCode,
                    authSettings
                )
                sendSuccess = smsResult.success
                sendError = smsResult.error || null

                // Update the stored record with actual delivery method
                if (sendSuccess) {
                    await supabase
                        .from('otp_verifications')
                        .update({ method: 'sms' })
                        .eq('tenant_id', tenantData.id)
                        .eq('phone', fullPhone)
                        .eq('code_hash', `${salt}:${codeHash}`)
                }
            }
        } else if (deliveryMethod === 'sms') {
            const smsResult = await sendOtpViaSms(
                supabase,
                fullPhone,
                otpCode,
                authSettings
            )
            sendSuccess = smsResult.success
            sendError = smsResult.error || null
        }

        if (!sendSuccess) {
            console.error('OTP delivery failed:', {
                method: deliveryMethod,
                phone: fullPhone.substring(0, 7) + '***',
                tenant: sanitizedSlug,
                error: sendError
            })
            return NextResponse.json(
                { error: 'Failed to send verification code. Please try again.' },
                { status: 500 }
            )
        }

        console.log('✅ OTP sent:', {
            method: deliveryMethod,
            phone: fullPhone.substring(0, 7) + '***',
            tenant: sanitizedSlug,
            expiresIn: otpExpiry
        })

        return NextResponse.json({
            success: true,
            method: deliveryMethod,
            expiresIn: otpExpiry,
            cooldown: otpCooldown,
            message: deliveryMethod === 'whatsapp'
                ? 'تم إرسال رمز التحقق عبر واتساب'
                : 'تم إرسال رمز التحقق عبر SMS'
        })

    } catch (error) {
        console.error('OTP send error:', error)
        return errorResponse(error, 500)
    }
}

// =====================================================
// OTP DELIVERY METHODS
// =====================================================

interface DeliveryResult {
    success: boolean
    error?: string
}

/**
 * Send OTP via WhatsApp using the tenant's whatsapp-send edge function
 */
async function sendOtpViaWhatsApp(
    supabase: ReturnType<typeof createSupabaseAdminClient>,
    tenantId: string,
    phone: string,
    otpCode: string,
    authSettings: Record<string, unknown>
): Promise<DeliveryResult> {
    try {
        const templateName = (authSettings.otp_whatsapp_template_name as string) || 'otp_verification'
        const templateLanguage = (authSettings.otp_whatsapp_template_language as string) || 'ar'
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

        if (!supabaseUrl || !serviceRoleKey) {
            return { success: false, error: 'Missing Supabase configuration' }
        }

        // Call the whatsapp-send edge function
        const response = await fetch(`${supabaseUrl}/functions/v1/whatsapp-send`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${serviceRoleKey}`,
            },
            body: JSON.stringify({
                tenant_id: tenantId,
                phone_number: phone,
                message: `رمز التحقق الخاص بك هو: ${otpCode}`,
                message_type: 'template',
                template_name: templateName,
                template_params: { '1': otpCode },
                template_language: templateLanguage,
                store_message: false, // Don't store OTP in chat history
            }),
        })

        if (!response.ok) {
            const errorBody = await response.text()
            return { success: false, error: `WhatsApp send failed: ${response.status} ${errorBody}` }
        }

        const result = await response.json()
        if (!result.success) {
            return { success: false, error: result.error || 'WhatsApp send returned failure' }
        }

        return { success: true }
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'WhatsApp send exception'
        }
    }
}

/**
 * Send OTP via SMS using Supabase Auth or direct Twilio
 */
async function sendOtpViaSms(
    supabase: ReturnType<typeof createSupabaseAdminClient>,
    phone: string,
    otpCode: string,
    authSettings: Record<string, unknown>
): Promise<DeliveryResult> {
    const smsProvider = (authSettings.sms_provider as string) || 'supabase'

    try {
        if (smsProvider === 'supabase') {
            // Use Supabase's built-in phone OTP
            // Note: This sends Supabase's own OTP, not our custom code.
            // For custom codes, use twilio_direct instead.
            const { error } = await supabase.auth.signInWithOtp({
                phone,
                options: {
                    shouldCreateUser: true,
                }
            })

            if (error) {
                return { success: false, error: `Supabase SMS failed: ${error.message}` }
            }

            return { success: true }
        } else if (smsProvider === 'twilio_direct') {
            // Direct Twilio API call
            const twilioSid = process.env.TWILIO_ACCOUNT_SID
            const twilioToken = process.env.TWILIO_AUTH_TOKEN
            const twilioFrom = process.env.TWILIO_PHONE_NUMBER

            if (!twilioSid || !twilioToken || !twilioFrom) {
                return { success: false, error: 'Twilio configuration missing' }
            }

            const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`
            const response = await fetch(twilioUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Authorization': `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64')}`,
                },
                body: new URLSearchParams({
                    To: phone,
                    From: twilioFrom,
                    Body: `رمز التحقق الخاص بك هو: ${otpCode}. صالح لمدة 5 دقائق.`,
                }),
            })

            if (!response.ok) {
                const errorBody = await response.text()
                return { success: false, error: `Twilio SMS failed: ${response.status} ${errorBody}` }
            }

            return { success: true }
        }

        return { success: false, error: `Unknown SMS provider: ${smsProvider}` }
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'SMS send exception'
        }
    }
}

// ✅ SECURITY: Rate-limited + CSRF-protected
export const POST = withSecurity(handleOtpSend, {
    rateLimit: {
        limit: 5,
        windowMs: 5 * 60 * 1000 // 5 attempts per 5 minutes per IP
    },
    csrf: true
})
