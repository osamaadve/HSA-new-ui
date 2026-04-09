'use client'

import { useState } from 'react'
import { UserPlus, AlertCircle, User, Mail, Lock, Eye, EyeOff, CheckCircle } from 'lucide-react'
import type { AuthSettings, AuthStyleSettings, LandingPageConfig } from '@/lib/types/landing-page'
import { AUTH_STYLE_DEFAULTS } from '@/lib/types/landing-page'
import { useCSRF } from '@/lib/security/csrf-provider'
import { getTenantAwareDefaultPath } from '@/lib/auth/route-config'
import { createSupabaseClient } from '@/lib/supabase'

interface EmailSignupFormProps {
  tenantSlug: string
  config: LandingPageConfig
  authSettings: AuthSettings
  authStyle?: AuthStyleSettings
  onSuccess: () => void
  onSwitchToLogin: () => void
}

/**
 * EmailSignupForm
 * 
 * Customer self-registration form for tenant landing page auth modal.
 * Uses CSS class system for theming with AuthStyleSettings overrides.
 */
export function EmailSignupForm({
  tenantSlug,
  config: _config,
  authSettings,
  authStyle,
  onSuccess,
  onSwitchToLogin
}: EmailSignupFormProps) {
  void _config
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const s = authStyle || AUTH_STYLE_DEFAULTS
  const { token: csrfToken } = useCSRF()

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

  const floatLabelCls = `lp-auth-float-label${s.show_input_icons ? ' has-icon' : ''}`

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMessage(null)

    if (!name || !email || !password) {
      setError('يرجى ملء جميع الحقول المطلوبة')
      return
    }

    if (password !== confirmPassword) {
      setError('كلمات المرور غير متطابقة')
      return
    }

    if (password.length < 6) {
      setError('يجب أن تكون كلمة المرور 6 أحرف على الأقل')
      return
    }

    setLoading(true)

    try {
      const res = await fetch('/api/public/auth/tenant-signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken ? { 'x-csrf-token': csrfToken } : {})
        },
        body: JSON.stringify({
          name,
          email,
          password,
          tenantSlug
        })
      })

      const result = await res.json()

      if (!res.ok || !result.success) {
        setError(result.error || 'فشل إنشاء الحساب')
        return
      }

      // If requires approval, show message and don't redirect
      if (result.requiresApproval) {
        setSuccessMessage(result.message || 'تم إنشاء حسابك! سيتم مراجعته وتفعيله من قبل المسؤول.')
        return
      }

      // Auto-login succeeded — establish session and redirect
      if (result.autoLogin && result.session) {
        const supabase = createSupabaseClient()
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: result.session.access_token,
          refresh_token: result.session.refresh_token,
        })
        if (sessionError) {
          console.error('Failed to set session:', sessionError)
        }

        const userRole = result.user?.role
        let redirectTo: string

        if (authSettings.redirect_after_login === 'auto' && userRole) {
          redirectTo = getTenantAwareDefaultPath(userRole, tenantSlug)
        } else if (authSettings.redirect_after_login !== 'auto') {
          redirectTo = `/${tenantSlug}${authSettings.redirect_after_login}`
        } else {
          redirectTo = `/${tenantSlug}/dashboard`
        }

        onSuccess()

        await new Promise(resolve => setTimeout(resolve, 100))
        window.location.href = redirectTo
      } else {
        setSuccessMessage('تم إنشاء حسابك بنجاح! يرجى تسجيل الدخول.')
      }

    } catch {
      setError('حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }

  // Show success state
  if (successMessage) {
    return (
      <div className="lp-auth-success">
        <div className="lp-auth-success-icon">
          <CheckCircle size={28} />
        </div>
        <p style={{ fontSize: '0.9375rem', color: 'var(--lp-text, #0A0A0A)' }}>
          {successMessage}
        </p>
        <button onClick={onSwitchToLogin} className="lp-auth-link" style={{ fontSize: '0.875rem' }}>
          الانتقال لتسجيل الدخول
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* Error display */}
      {error && (
        <div className="lp-auth-error">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Name */}
      <div className={`lp-auth-input-group ${fieldAnim} lp-auth-field-delay-1`}>
        {s.show_input_icons && (
          <span className="lp-auth-input-icon"><User size={16} /></span>
        )}
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={s.floating_labels ? ' ' : 'الاسم الكامل'}
          className={inputCls}
          required
          disabled={loading}
        />
        {s.floating_labels && <span className={floatLabelCls}>الاسم الكامل</span>}
      </div>

      {/* Email */}
      <div className={`lp-auth-input-group ${fieldAnim} lp-auth-field-delay-2`}>
        {s.show_input_icons && (
          <span className="lp-auth-input-icon"><Mail size={16} /></span>
        )}
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={s.floating_labels ? ' ' : 'name@example.com'}
          className={inputCls}
          dir="ltr"
          required
          disabled={loading}
        />
        {s.floating_labels && <span className={floatLabelCls}>البريد الإلكتروني</span>}
      </div>

      {/* Password */}
      <div className={`lp-auth-input-group ${fieldAnim} lp-auth-field-delay-3`}>
        {s.show_input_icons && (
          <span className="lp-auth-input-icon"><Lock size={16} /></span>
        )}
        <input
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={s.floating_labels ? ' ' : 'كلمة المرور (6 أحرف على الأقل)'}
          className={inputCls}
          dir="ltr"
          required
          disabled={loading}
          minLength={6}
        />
        {s.floating_labels && <span className={floatLabelCls}>كلمة المرور</span>}
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="lp-auth-pw-toggle"
          tabIndex={-1}
        >
          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>

      {/* Confirm Password */}
      <div className={`lp-auth-input-group ${fieldAnim} lp-auth-field-delay-4`}>
        {s.show_input_icons && (
          <span className="lp-auth-input-icon"><Lock size={16} /></span>
        )}
        <input
          type={showPassword ? 'text' : 'password'}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder={s.floating_labels ? ' ' : 'تأكيد كلمة المرور'}
          className={inputCls}
          dir="ltr"
          required
          disabled={loading}
          minLength={6}
        />
        {s.floating_labels && <span className={floatLabelCls}>تأكيد كلمة المرور</span>}
      </div>

      {/* Approval notice */}
      {authSettings.signup_requires_approval && (
        <p className={`${fieldAnim} lp-auth-field-delay-5`} style={{ fontSize: '0.75rem', color: 'var(--lp-text-muted, #737373)', marginBottom: '0.75rem' }}>
          ملاحظة: سيتم مراجعة حسابك وتفعيله من قبل إدارة المنظمة بعد التسجيل.
        </p>
      )}

      {/* Submit */}
      <div className={`${fieldAnim} lp-auth-field-delay-5`}>
        <button type="submit" disabled={loading} className={btnCls}>
          {loading ? (
            <span className="lp-auth-spinner" />
          ) : (
            <UserPlus size={16} />
          )}
          {loading ? 'جاري إنشاء الحساب...' : (authSettings.signup_button_text || 'إنشاء حساب')}
        </button>
      </div>

      {/* Switch to login */}
      <p style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.8125rem', color: 'var(--lp-text-muted, #737373)' }}>
        لديك حساب بالفعل؟{' '}
        <button type="button" onClick={onSwitchToLogin} className="lp-auth-link">
          تسجيل الدخول
        </button>
      </p>
    </form>
  )
}
