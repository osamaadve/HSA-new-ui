// =====================================================
// TENANT OTP VERIFY API — Public endpoint for phone OTP verification
// =====================================================
// Verifies the OTP code, creates/links Supabase user if needed,
// maps user to tenant, sets JWT metadata, creates session.
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSecurity, errorResponse, getClientIP } from '@/lib/security/api-helpers'
import crypto from 'crypto'

interface OtpVerifyRequest {
    phone: string
    code: string
    tenantSlug: string
    countryCode: string
}

/**
 * Hash OTP code for comparison
 */
function hashOTP(code: string, salt: string): string {
    return crypto.createHash('sha256').update(`${code}:${salt}`).digest('hex')
}

/**
 * POST /api/public/auth/tenant-otp-verify
 * Verifies OTP and authenticates user
 */
async function handleOtpVerify(request: NextRequest) {
    try {
        const body: OtpVerifyRequest = await request.json()
        const { phone, code, tenantSlug, countryCode } = body

        // Validate required fields
        if (!phone || !code || !tenantSlug || !countryCode) {
            return NextResponse.json(
                { error: 'Phone, code, country code, and tenant are required' },
                { status: 400 }
            )
        }

        // Validate code format (6 digits)
        const cleanCode = code.replace(/\s/g, '')
        if (!/^\d{6}$/.test(cleanCode)) {
            return NextResponse.json(
                { error: 'Invalid verification code format' },
                { status: 400 }
            )
        }

        // Normalize phone
        const cleanPhone = phone.replace(/[^\d]/g, '')
        const fullPhone = countryCode.startsWith('+')
            ? `${countryCode}${cleanPhone}`
            : `+${countryCode}${cleanPhone}`

        const ipAddress = getClientIP(request)
        const userAgent = request.headers.get('user-agent') || 'Unknown'

        const supabase = createSupabaseAdminClient()

        // ── Step 1: Resolve tenant ──
        const { data: tenantData, error: tenantError } = await supabase
            .from('tenants')
            .select('id, name, subdomain, schema_name, status')
            .eq('subdomain', tenantSlug.toLowerCase().trim())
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

        // ── Step 2: Find the OTP record ──
        const { data: otpRecords, error: otpError } = await supabase
            .from('otp_verifications')
            .select('*')
            .eq('tenant_id', tenantData.id)
            .eq('phone', fullPhone)
            .is('verified_at', null)
            .gt('expires_at', new Date().toISOString())
            .order('created_at', { ascending: false })
            .limit(1)

        if (otpError || !otpRecords || otpRecords.length === 0) {
            return NextResponse.json(
                { error: 'No valid verification code found. Please request a new one.' },
                { status: 400 }
            )
        }

        const otpRecord = otpRecords[0]

        // Check max attempts
        if (otpRecord.attempts >= otpRecord.max_attempts) {
            // Invalidate this OTP
            await supabase
                .from('otp_verifications')
                .update({ expires_at: new Date().toISOString() })
                .eq('id', otpRecord.id)

            return NextResponse.json(
                { error: 'Too many attempts. Please request a new code.', expired: true },
                { status: 400 }
            )
        }

        // Increment attempts
        await supabase
            .from('otp_verifications')
            .update({ attempts: otpRecord.attempts + 1 })
            .eq('id', otpRecord.id)

        // ── Step 3: Verify the OTP code ──
        const [salt, storedHash] = otpRecord.code_hash.split(':')
        const inputHash = hashOTP(cleanCode, salt)

        if (inputHash !== storedHash) {
            const remaining = otpRecord.max_attempts - (otpRecord.attempts + 1)
            return NextResponse.json(
                {
                    error: 'Invalid verification code',
                    attemptsRemaining: remaining,
                    warning: remaining <= 2
                        ? `${remaining} attempt${remaining !== 1 ? 's' : ''} remaining`
                        : undefined
                },
                { status: 401 }
            )
        }

        // Mark OTP as verified
        await supabase
            .from('otp_verifications')
            .update({ verified_at: new Date().toISOString() })
            .eq('id', otpRecord.id)

        // ── Step 4: Find or create Supabase user by phone ──
        let userId: string | null = null
        let userRole: string | null = null
        let isNewUser = false

        // Search tenant schema users table for matching phone number
        const { data: phoneUser } = await supabase.rpc('find_tenant_user_by_phone', {
            p_tenant_id: tenantData.id,
            p_phone: fullPhone
        })

        if (phoneUser && phoneUser.length > 0) {
            const found = phoneUser[0]
            if (!found.is_active) {
                return NextResponse.json(
                    { error: 'Your account in this organization has been deactivated' },
                    { status: 403 }
                )
            }
            userId = found.auth_user_id
            userRole = found.user_role
        }

        // Get auth_settings for signup behavior
        const { data: configData } = await supabase
            .from('landing_page_configs')
            .select('auth_settings')
            .eq('tenant_id', tenantData.id)
            .single()

        const authSettings = configData?.auth_settings || {}
        const signupDefaultRole = (authSettings.signup_default_role as string) || 'customer'
        const signupRequiresApproval = (authSettings.signup_requires_approval as boolean) || false
        const allowSignup = authSettings.allow_signup !== false

        // For new users, role defaults to signup_default_role
        if (!userRole) userRole = signupDefaultRole

        if (!userId) {
            // User doesn't exist — create if signup is allowed
            if (!allowSignup) {
                return NextResponse.json(
                    { error: 'No account found with this phone number. Self-registration is not enabled.' },
                    { status: 403 }
                )
            }

            // ── Step 4a: Create Supabase auth user with phone ──
            const tempPassword = crypto.randomBytes(32).toString('hex')
            const phoneEmail = `phone_${fullPhone.replace('+', '')}@${tenantData.subdomain}.tenant`
            const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
                email: phoneEmail,
                phone: fullPhone,
                phone_confirm: true,
                email_confirm: true,
                password: tempPassword,
                user_metadata: {
                    name: null,
                    full_name: '',
                    phone: fullPhone,
                    signup_method: 'phone_otp',
                    tenant_slug: tenantData.subdomain,
                },
                app_metadata: {
                    tenant_id: tenantData.id,
                    schema_name: tenantData.schema_name,
                    tenant_role: signupDefaultRole,
                    tenant_verified: !signupRequiresApproval,
                    role_weight: signupDefaultRole === 'support_agent' ? 2 : 1,
                }
            })

            if (createError || !newUser.user) {
                console.error('Failed to create auth user:', createError)
                return NextResponse.json(
                    { error: 'Failed to create account' },
                    { status: 500 }
                )
            }

            userId = newUser.user.id
            isNewUser = true

            // ── Step 4b: Create tenant user via RPC (3-layer: schema.users + user_tenant_mapping + audit) ──
            const { data: rpcResult, error: rpcError } = await supabase.rpc('admin_create_tenant_user', {
                tenant_id_param: tenantData.id,
                user_data: {
                    auth_user_id: userId,
                    email: phoneEmail,
                    full_name: '',
                    phone: fullPhone,
                    role: signupDefaultRole,
                    team_id: null,
                    district_id: null,
                    avatar_url: null,
                    is_active: !signupRequiresApproval,
                }
            })

            if (rpcError || !rpcResult?.success) {
                console.error('Failed to create tenant user (3-layer):', rpcError || rpcResult?.error)
                // Cleanup: delete auth user since tenant record failed
                try {
                    await supabase.auth.admin.deleteUser(userId)
                } catch (cleanupErr) {
                    console.error('Failed to cleanup auth user:', cleanupErr)
                }
                return NextResponse.json(
                    { error: 'Failed to create account' },
                    { status: 500 }
                )
            }

            // If requires approval, return pending status
            if (signupRequiresApproval) {
                console.log('✅ OTP verified, new user pending approval:', {
                    userId,
                    phone: fullPhone.substring(0, 7) + '***',
                    tenant: tenantData.subdomain
                })

                return NextResponse.json({
                    success: true,
                    requiresApproval: true,
                    message: 'تم التحقق بنجاح. حسابك بانتظار موافقة المدير.'
                })
            }
        }

        // ── Step 5: Update JWT metadata with correct role ──
        const roleWeight = getRoleWeight(userRole)
        try {
            await supabase.auth.admin.updateUserById(userId!, {
                app_metadata: {
                    tenant_id: tenantData.id,
                    schema_name: tenantData.schema_name,
                    tenant_role: userRole,
                    tenant_verified: true,
                    role_weight: roleWeight,
                    last_login: new Date().toISOString(),
                    login_method: 'phone_otp',
                }
            })
        } catch (metadataError) {
            console.error('Failed to update user metadata:', metadataError)
        }

        // ── Step 6: Generate magic link token for client-side session establishment ──
        // We use admin.generateLink to create a one-time token that the client
        // exchanges via supabase.auth.verifyOtp() to get a real Supabase session.
        const { data: userData } = await supabase.auth.admin.getUserById(userId!)
        const userEmail = userData?.user?.email

        if (!userEmail) {
            console.error('Cannot generate session: user has no email', { userId })
            return NextResponse.json(
                { error: 'Failed to establish session' },
                { status: 500 }
            )
        }

        const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
            type: 'magiclink',
            email: userEmail,
        })

        if (linkError || !linkData?.properties?.hashed_token) {
            console.error('Failed to generate magic link:', linkError)
            return NextResponse.json(
                { error: 'Failed to establish session' },
                { status: 500 }
            )
        }

        const tokenHash = linkData.properties.hashed_token

        // ── Step 7: Audit log ──
        try {
            await supabase.from('audit_logs').insert({
                user_id: userId,
                action: isNewUser ? 'TENANT_USER_PHONE_SIGNUP' : 'TENANT_USER_PHONE_LOGIN',
                table_name: 'auth.users',
                record_id: userId,
                changes: {
                    ip_address: ipAddress,
                    user_agent: userAgent,
                    tenant_id: tenantData.id,
                    tenant_slug: tenantData.subdomain,
                    role: userRole,
                    method: 'phone_otp',
                    delivery: otpRecord.method,
                }
            })
        } catch (auditError) {
            console.error('Failed to log audit event:', auditError)
        }

        console.log('✅ OTP verified:', {
            userId,
            phone: fullPhone.substring(0, 7) + '***',
            tenant: tenantData.subdomain,
            role: userRole,
            isNew: isNewUser
        })

        return NextResponse.json({
            success: true,
            tokenHash,
            userEmail,
            isNewUser,
            user: {
                id: userId,
                phone: fullPhone,
                role: userRole,
                tenant_id: tenantData.id,
                tenant_slug: tenantData.subdomain,
            },
            message: isNewUser ? 'تم إنشاء حسابك وتسجيل الدخول بنجاح' : 'تم تسجيل الدخول بنجاح'
        })

    } catch (error) {
        console.error('OTP verify error:', error)
        return errorResponse(error, 500)
    }
}

/**
 * Helper function to get role weight for JWT claims
 */
function getRoleWeight(role: string): number {
    const roleHierarchy: Record<string, number> = {
        system_admin: 4,
        support_manager: 3,
        support_agent: 2,
        customer: 1
    }
    return roleHierarchy[role] || 1
}

// ✅ SECURITY: Rate-limited + CSRF-protected
export const POST = withSecurity(handleOtpVerify, {
    rateLimit: {
        limit: 10,
        windowMs: 5 * 60 * 1000 // 10 attempts per 5 minutes per IP
    },
    csrf: true
})
