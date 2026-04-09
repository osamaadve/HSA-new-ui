'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Smartphone, AlertCircle, ArrowRight, RefreshCw, CheckCircle2, User, Phone, Check } from 'lucide-react'
import type { AuthSettings, AuthStyleSettings, LandingPageConfig } from '@/lib/types/landing-page'
import { AUTH_STYLE_DEFAULTS } from '@/lib/types/landing-page'
import { useCSRF } from '@/lib/security/csrf-provider'
import { getTenantAwareDefaultPath } from '@/lib/auth/route-config'
import { createSupabaseClient } from '@/lib/supabase'

interface PhoneOtpFormProps {
    tenantSlug: string
    config: LandingPageConfig
    authSettings: AuthSettings
    authStyle?: AuthStyleSettings
    onSuccess: () => void
}

type Step = 'phone' | 'otp' | 'name'

/**
 * PhoneOtpForm
 *
 * Multi-step phone OTP form for tenant landing page auth modal.
 * Uses CSS class system for theming with AuthStyleSettings overrides.
 * Step 1: Enter phone number with country code selector
 * Step 2: Enter 6-digit OTP code with individual digit boxes
 * Step 3: Enter name (only for new users, after OTP verify)
 */
export function PhoneOtpForm({
    tenantSlug,
    config: _config,
    authSettings,
    authStyle,
    onSuccess,
}: PhoneOtpFormProps) {
    void _config
    const [step, setStep] = useState<Step>('phone')
    const [phone, setPhone] = useState('')
    const [countryCode, setCountryCode] = useState(
        authSettings.phone_country_codes?.[0] || '+966'
    )
    const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', ''])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [info, setInfo] = useState<string | null>(null)
    const [cooldown, setCooldown] = useState(0)
    const [deliveryMethod, setDeliveryMethod] = useState<string | null>(null)
    const [rememberMe, setRememberMe] = useState(false)
    const [userName, setUserName] = useState('')
    const [verifyResult, setVerifyResult] = useState<Record<string, unknown> | null>(null)

    const s = authStyle || AUTH_STYLE_DEFAULTS
    const otpRefs = useRef<(HTMLInputElement | null)[]>([])
    const { token: csrfToken } = useCSRF()
    const countryCodes = authSettings.phone_country_codes || ['+966', '+967', '+971']

    // CSS class helpers
    const inputCls = [
        'lp-auth-input',
        `lp-auth-input-r-${s.input_radius}`,
        s.input_style === 'filled' ? 'lp-auth-input-filled' : '',
        s.input_style === 'underline' ? 'lp-auth-input-underline' : '',
        s.input_style === 'pill' ? 'lp-auth-input-pill' : '',
        s.show_input_icons ? 'has-icon' : '',
    ].filter(Boolean).join(' ')

    const btnCls = [
        'lp-auth-btn',
        `lp-auth-btn-${s.button_style}`,
        `lp-auth-btn-${s.button_size}`,
        `lp-auth-btn-r-${s.button_radius}`,
        s.button_shimmer ? 'lp-auth-btn-shimmer' : '',
    ].filter(Boolean).join(' ')

    const fieldAnim = s.field_animation === 'fade'
        ? 'lp-auth-field-fade-anim'
        : s.field_animation === 'slide'
            ? 'lp-auth-field-slide-anim'
            : ''

    const selectRadiusCls = `lp-auth-input-r-${s.input_radius}`
    const floatLabelCls = `lp-auth-float-label${s.show_input_icons ? ' has-icon' : ''}`

    // Countdown timer
    useEffect(() => {
        if (cooldown <= 0) return
        const timer = setInterval(() => {
            setCooldown((prev) => {
                if (prev <= 1) {
                    clearInterval(timer)
                    return 0
                }
                return prev - 1
            })
        }, 1000)
        return () => clearInterval(timer)
    }, [cooldown])

    // ─── Step 1: Send OTP ───
    const handleSendOtp = useCallback(async (e?: React.FormEvent) => {
        e?.preventDefault()
        setError(null)
        setInfo(null)

        if (!phone || phone.length < 7) {
            setError('يرجى إدخال رقم هاتف صحيح')
            return
        }

        setLoading(true)

        try {
            const res = await fetch('/api/public/auth/tenant-otp-send', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
                },
                body: JSON.stringify({
                    phone,
                    countryCode,
                    tenantSlug,
                }),
            })

            const result = await res.json()

            if (!res.ok || !result.success) {
                if (result.cooldown && result.waitSeconds) {
                    setCooldown(result.waitSeconds)
                    setError(`يرجى الانتظار ${result.waitSeconds} ثانية قبل إعادة الإرسال`)
                } else {
                    setError(result.error || 'فشل إرسال رمز التحقق')
                }
                return
            }

            // Move to OTP step
            setStep('otp')
            setDeliveryMethod(result.method)
            setCooldown(result.cooldown || authSettings.otp_cooldown_seconds || 60)
            setInfo(result.message || 'تم إرسال رمز التحقق')
        } catch {
            setError('حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.')
        } finally {
            setLoading(false)
        }
    }, [phone, countryCode, tenantSlug, csrfToken, authSettings.otp_cooldown_seconds])

    // ─── OTP digit box handlers ───
    const handleOtpDigitChange = (index: number, value: string) => {
        if (!/^\d?$/.test(value)) return
        const newDigits = [...otpDigits]
        newDigits[index] = value
        setOtpDigits(newDigits)
        // Auto-advance to next
        if (value && index < 5) {
            otpRefs.current[index + 1]?.focus()
        }
    }

    const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
            otpRefs.current[index - 1]?.focus()
        }
    }

    const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault()
        const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
        if (!pasted) return
        const newDigits = [...otpDigits]
        for (let i = 0; i < 6; i++) {
            newDigits[i] = pasted[i] || ''
        }
        setOtpDigits(newDigits)
        // Focus last filled or first empty
        const focusIdx = Math.min(pasted.length, 5)
        otpRefs.current[focusIdx]?.focus()
    }

    // ─── Step 2: Verify OTP ───
    const handleVerifyOtp = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)
        setInfo(null)

        const cleanCode = otpDigits.join('')
        if (!/^\d{6}$/.test(cleanCode)) {
            setError('يرجى إدخال رمز التحقق المكون من 6 أرقام')
            return
        }

        setLoading(true)

        try {
            const res = await fetch('/api/public/auth/tenant-otp-verify', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
                },
                body: JSON.stringify({
                    phone,
                    code: cleanCode,
                    countryCode,
                    tenantSlug,
                }),
            })

            const result = await res.json()

            if (!res.ok || !result.success) {
                setError(result.error || 'رمز التحقق غير صحيح')
                if (result.expired) {
                    // OTP expired/exhausted — go back to phone step
                    setStep('phone')
                    setOtpDigits(['', '', '', '', '', ''])
                }
                return
            }

            // Requires approval
            if (result.requiresApproval) {
                setInfo(result.message || 'حسابك بانتظار موافقة المدير')
                return
            }

            // Establish Supabase session using the magic link token
            if (result.tokenHash) {
                const supabase = createSupabaseClient()
                const { data: otpSession, error: sessionError } = await supabase.auth.verifyOtp({
                    token_hash: result.tokenHash,
                    type: 'magiclink',
                })

                if (sessionError || !otpSession?.session) {
                    console.error('Failed to establish session from OTP:', sessionError)
                    setError('فشل إنشاء الجلسة. يرجى المحاولة مرة أخرى.')
                    return
                }
            }

            // New users → show name step before completing login
            if (result.isNewUser) {
                setVerifyResult(result)
                setStep('name')
                setError(null)
                setInfo(null)
                return
            }

            // Existing users → complete login immediately
            await completeLogin(result)
        } catch {
            setError('حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.')
        } finally {
            setLoading(false)
        }
    }

    // ─── Complete login: persistent session + redirect ───
    const completeLogin = async (result: Record<string, unknown>) => {
        try {
            // Create persistent session server-side (has real IP, full device info)
            try {
                await fetch('/api/public/auth/create-tenant-session', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
                    },
                    body: JSON.stringify({
                        rememberMe,
                        sessionHours: rememberMe
                            ? (authSettings.remember_me_hours || 168)
                            : (authSettings.default_session_hours || 24),
                    }),
                })
            } catch (psErr) {
                console.error('Failed to create persistent session:', psErr)
            }

            // Determine redirect path
            const user = result.user as Record<string, unknown> | undefined
            const userRole = user?.role as string | undefined
            let redirectTo: string

            if (authSettings.redirect_after_login === 'auto' && userRole) {
                redirectTo = getTenantAwareDefaultPath(userRole, tenantSlug)
            } else if (authSettings.redirect_after_login !== 'auto') {
                redirectTo = `/${tenantSlug}${authSettings.redirect_after_login}`
            } else {
                redirectTo = `/${tenantSlug}/dashboard`
            }

            onSuccess()

            // Small delay to ensure cookies are synced before navigation
            await new Promise(resolve => setTimeout(resolve, 100))
            window.location.href = redirectTo
        } catch {
            setError('حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.')
        }
    }

    // ─── Step 3: Submit name (new users) ───
    const handleNameSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)

        const trimmed = userName.trim()
        if (!trimmed || trimmed.length < 2) {
            setError('يرجى إدخال اسمك (حرفين على الأقل)')
            return
        }

        setLoading(true)

        try {
            const res = await fetch('/api/public/auth/update-tenant-user-name', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
                },
                body: JSON.stringify({ name: trimmed }),
            })

            if (!res.ok) {
                const result = await res.json().catch(() => ({}))
                setError(result.error || 'فشل حفظ الاسم')
                return
            }

            // Name saved — complete login
            await completeLogin(verifyResult || {})
        } catch {
            setError('حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.')
        } finally {
            setLoading(false)
        }
    }

    // ─── Resend OTP ───
    const handleResend = () => {
        if (cooldown > 0) return
        setOtpDigits(['', '', '', '', '', ''])
        handleSendOtp()
    }

    // ─── Phone Step UI ───
    if (step === 'phone') {
        return (
            <form onSubmit={handleSendOtp}>
                {error && (
                    <div className="lp-auth-error">
                        <AlertCircle size={16} className="shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {/* Country code + Phone */}
                <div className={`lp-auth-input-group ${fieldAnim} lp-auth-field-delay-1`}>
                    {s.show_input_icons && (
                        <span className="lp-auth-input-icon"><Phone size={16} /></span>
                    )}
                    <div className="lp-auth-phone-group">
                        <select
                            value={countryCode}
                            onChange={(e) => setCountryCode(e.target.value)}
                            className={`lp-auth-country-select ${selectRadiusCls}`}
                            disabled={loading}
                        >
                            {countryCodes.map((code) => (
                                <option key={code} value={code}>{code}</option>
                            ))}
                        </select>
                        <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ''))}
                            placeholder={s.floating_labels ? ' ' : '5XXXXXXXX'}
                            className={inputCls}
                            required
                            disabled={loading}
                            inputMode="numeric"
                            autoComplete="tel"
                        />
                        {s.floating_labels && <span className={floatLabelCls}>رقم الهاتف</span>}
                    </div>
                </div>

                {/* Submit */}
                <div className={`${fieldAnim} lp-auth-field-delay-2`}>
                    <button type="submit" disabled={loading || cooldown > 0} className={btnCls}>
                        {loading ? (
                            <span className="lp-auth-spinner" />
                        ) : (
                            <Smartphone size={16} />
                        )}
                        {loading
                            ? 'جاري الإرسال...'
                            : cooldown > 0
                                ? `الانتظار ${cooldown} ثانية`
                                : 'إرسال رمز التحقق'
                        }
                    </button>
                </div>
            </form>
        )
    }

    // ─── Name Step UI (new users only) ───
    if (step === 'name') {
        return (
            <form onSubmit={handleNameSubmit}>
                {/* Welcome message */}
                <div className="lp-auth-error" style={{ background: 'rgba(34, 197, 94, 0.08)', borderColor: 'rgba(34, 197, 94, 0.15)', color: '#16A34A' }}>
                    <CheckCircle2 size={16} className="shrink-0" />
                    <span>تم إنشاء حسابك بنجاح! أدخل اسمك لإكمال التسجيل.</span>
                </div>

                {error && (
                    <div className="lp-auth-error">
                        <AlertCircle size={16} className="shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {/* Name input */}
                <div className={`lp-auth-input-group ${fieldAnim} lp-auth-field-delay-1`}>
                    {s.show_input_icons && (
                        <span className="lp-auth-input-icon"><User size={16} /></span>
                    )}
                    <input
                        type="text"
                        value={userName}
                        onChange={(e) => setUserName(e.target.value)}
                        placeholder={s.floating_labels ? ' ' : 'أدخل اسمك'}
                        className={inputCls}
                        required
                        disabled={loading}
                        autoFocus
                        minLength={2}
                        maxLength={100}
                    />
                    {s.floating_labels && <span className={floatLabelCls}>الاسم</span>}
                </div>

                {/* Submit */}
                <div className={`${fieldAnim} lp-auth-field-delay-2`}>
                    <button type="submit" disabled={loading || userName.trim().length < 2} className={btnCls}>
                        {loading ? (
                            <span className="lp-auth-spinner" />
                        ) : (
                            <User size={16} />
                        )}
                        {loading ? 'جاري الحفظ...' : 'إكمال التسجيل'}
                    </button>
                </div>

                {/* Skip option */}
                <div style={{ textAlign: 'center', marginTop: '0.75rem' }}>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={() => completeLogin(verifyResult || {})}
                        className="lp-auth-link"
                        style={{ fontSize: '0.75rem' }}
                    >
                        تخطي وإكمال لاحقاً
                    </button>
                </div>
            </form>
        )
    }

    // ─── OTP Step UI ───
    const otpFull = otpDigits.every(d => d !== '')

    return (
        <form onSubmit={handleVerifyOtp}>
            {/* Info banner */}
            {info && (
                <div className="lp-auth-error" style={{ background: 'rgba(34, 197, 94, 0.08)', borderColor: 'rgba(34, 197, 94, 0.15)', color: '#16A34A' }}>
                    <CheckCircle2 size={16} className="shrink-0" />
                    <span>{info}</span>
                </div>
            )}

            {error && (
                <div className="lp-auth-error">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {/* Phone display + back button */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', fontSize: '0.8125rem', color: 'var(--lp-text-muted, #737373)' }}>
                <span dir="ltr">{countryCode} {phone}</span>
                <button
                    type="button"
                    onClick={() => { setStep('phone'); setOtpDigits(['', '', '', '', '', '']); setError(null); setInfo(null) }}
                    className="lp-auth-link"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                >
                    <ArrowRight size={12} />
                    تغيير الرقم
                </button>
            </div>

            {/* Delivery method indicator */}
            {deliveryMethod && (
                <p style={{ fontSize: '0.75rem', textAlign: 'center', color: 'var(--lp-text-muted, #737373)', marginBottom: '1rem' }}>
                    {deliveryMethod === 'whatsapp'
                        ? 'تم إرسال الرمز عبر واتساب'
                        : 'تم إرسال الرمز عبر SMS'
                    }
                </p>
            )}

            {/* OTP Digit Boxes */}
            <div className={`${fieldAnim} lp-auth-field-delay-1`} style={{ marginBottom: '1.25rem' }}>
                <div className="lp-auth-otp-container">
                    {otpDigits.map((digit, i) => (
                        <input
                            key={i}
                            ref={(el) => { otpRefs.current[i] = el }}
                            type="text"
                            inputMode="numeric"
                            autoComplete={i === 0 ? 'one-time-code' : 'off'}
                            maxLength={1}
                            value={digit}
                            onChange={(e) => handleOtpDigitChange(i, e.target.value)}
                            onKeyDown={(e) => handleOtpKeyDown(i, e)}
                            onPaste={i === 0 ? handleOtpPaste : undefined}
                            className={`lp-auth-otp-digit ${digit ? 'filled' : ''}`}
                            disabled={loading}
                            autoFocus={i === 0}
                        />
                    ))}
                </div>
            </div>

            {/* Remember Me */}
            {authSettings.remember_me_enabled && (
                <div
                    className={`lp-auth-checkbox ${fieldAnim} lp-auth-field-delay-2`}
                    onClick={() => !loading && setRememberMe(!rememberMe)}
                >
                    <div className={`lp-auth-checkbox-box ${rememberMe ? 'checked' : ''}`}>
                        {rememberMe && <Check size={12} color="#fff" />}
                    </div>
                    <span className="lp-auth-checkbox-label">تذكرني</span>
                </div>
            )}

            {/* Verify button */}
            <div className={`${fieldAnim} lp-auth-field-delay-3`}>
                <button type="submit" disabled={loading || !otpFull} className={btnCls}>
                    {loading ? (
                        <span className="lp-auth-spinner" />
                    ) : (
                        <CheckCircle2 size={16} />
                    )}
                    {loading ? 'جاري التحقق...' : 'تأكيد'}
                </button>
            </div>

            {/* Resend */}
            <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                {cooldown > 0 ? (
                    <p style={{ fontSize: '0.75rem', color: 'var(--lp-text-muted, #737373)' }}>
                        إعادة الإرسال بعد {cooldown} ثانية
                    </p>
                ) : (
                    <button
                        type="button"
                        onClick={handleResend}
                        disabled={loading}
                        className="lp-auth-link"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', margin: '0 auto', fontSize: '0.75rem' }}
                    >
                        <RefreshCw size={12} />
                        إعادة إرسال الرمز
                    </button>
                )}
            </div>
        </form>
    )
}
