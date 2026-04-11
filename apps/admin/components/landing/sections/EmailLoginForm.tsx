'use client'

import { useState } from 'react'
import { LogIn, AlertCircle, Mail, Lock, Eye, EyeOff, Check } from 'lucide-react'
import type { AuthSettings, AuthStyleSettings, LandingPageConfig } from '@/lib/types/landing-page'
import { AUTH_STYLE_DEFAULTS } from '@/lib/types/landing-page'
import { useCSRF } from '@/lib/security/csrf-provider'
import { getTenantAwareDefaultPath } from '@/lib/auth/route-config'
import { createSupabaseClient } from '@/lib/supabase'

interface EmailLoginFormProps {
  tenantSlug: string
  config: LandingPageConfig
  authSettings: AuthSettings
  authStyle?: AuthStyleSettings
  onSuccess: () => void
  onSwitchToSignup?: () => void
}

/**
 * EmailLoginForm
 * 
 * Email + password login form for tenant landing page auth modal.
 * Calls /api/public/auth/tenant-login and redirects to tenant-scoped dashboard.
 */
export function EmailLoginForm({
  tenantSlug,
  config: _config,
  authSettings,
  authStyle,
  onSuccess,
  onSwitchToSignup
}: EmailLoginFormProps) {
  void _config
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attemptsWarning, setAttemptsWarning] = useState<string | null>(null)
  const [rememberMe, setRememberMe] = useState(false)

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
    setAttemptsWarning(null)

    if (!email || !password) {
      setError('يرجى إدخال البريد الإلكتروني وكلمة المرور')
      return
    }

    setLoading(true)

    try {
      const res = await fetch('/api/public/auth/tenant-login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken ? { 'x-csrf-token': csrfToken } : {})
        },
        body: JSON.stringify({
          email,
          password,
          tenantSlug,
          rememberMe,
          sessionHours: rememberMe
            ? (authSettings.remember_me_hours || 168)
            : (authSettings.default_session_hours || 24),
        })
      })

      const result = await res.json()

      if (!res.ok || !result.success) {
        setError(result.error || 'فشل تسجيل الدخول')

        if (result.attemptsRemaining !== undefined && result.attemptsRemaining <= 2) {
          setAttemptsWarning(
            result.warning || `تحذير: ${result.attemptsRemaining} محاولة متبقية`
          )
        }
        return
      }

      // Establish Supabase session cookies from returned tokens
      if (result.session) {
        const supabase = createSupabaseClient()
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: result.session.access_token,
          refresh_token: result.session.refresh_token,
        })
        if (sessionError) {
          console.error('Failed to set session:', sessionError)
        }
      }

      // Determine redirect path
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

      // Small delay to ensure cookies are synced before navigation
      await new Promise(resolve => setTimeout(resolve, 100))
      window.location.href = redirectTo

    } catch {
      setError('حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.')
    } finally {
      setLoading(false)
    }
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

      {/* Attempts warning */}
      {attemptsWarning && (
        <div className="lp-auth-error" style={{ background: 'rgba(245, 158, 11, 0.08)', borderColor: 'rgba(245, 158, 11, 0.15)', color: '#D97706' }}>
          <AlertCircle size={16} className="shrink-0" />
          <span>{attemptsWarning}</span>
        </div>
      )}

      {/* Email */}
      <div className={`lp-auth-input-group ${fieldAnim} lp-auth-field-delay-1`}>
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
      <div className={`lp-auth-input-group ${fieldAnim} lp-auth-field-delay-2`}>
        {s.show_input_icons && (
          <span className="lp-auth-input-icon"><Lock size={16} /></span>
        )}
        <input
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={s.floating_labels ? ' ' : '••••••••'}
          className={inputCls}
          dir="ltr"
          required
          disabled={loading}
        />
        {s.floating_labels && <span className={floatLabelCls}>كلمة المرور</span>}
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="lp-auth-pw-toggle"
          tabIndex={-1}
          aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        >
          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>

      {/* Remember Me */}
      {authSettings.remember_me_enabled && (
        <div
          className={`lp-auth-checkbox ${fieldAnim} lp-auth-field-delay-3`}
          onClick={() => !loading && setRememberMe(!rememberMe)}
        >
          <div className={`lp-auth-checkbox-box ${rememberMe ? 'checked' : ''}`}>
            {rememberMe && <Check size={12} color="#fff" />}
          </div>
          <span className="lp-auth-checkbox-label">تذكرني</span>
        </div>
      )}

      {/* Submit */}
      <div className={`${fieldAnim} lp-auth-field-delay-4`}>
        <button type="submit" disabled={loading} className={btnCls}>
          {loading ? (
            <span className="lp-auth-spinner" />
          ) : (
            <LogIn size={16} />
          )}
          {loading ? 'جاري تسجيل الدخول...' : (authSettings.login_button_text || 'تسجيل الدخول')}
        </button>
      </div>

      {/* Switch to signup */}
      {onSwitchToSignup && (
        <p className={`${fieldAnim} lp-auth-field-delay-5`} style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.8125rem', color: 'var(--lp-text-muted, #737373)' }}>
          ليس لديك حساب؟{' '}
          <button type="button" onClick={onSwitchToSignup} className="lp-auth-link">
            إنشاء حساب جديد
          </button>
        </p>
      )}
    </form>
  )
}
