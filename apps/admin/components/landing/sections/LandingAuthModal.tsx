'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { X, LogIn, UserPlus, Mail, Smartphone } from 'lucide-react'
import type { AuthSettings, AuthStyleSettings, LandingPageConfig } from '@/lib/types/landing-page'
import { AUTH_SETTINGS_DEFAULTS, AUTH_STYLE_DEFAULTS } from '@/lib/types/landing-page'
import { EmailLoginForm } from './EmailLoginForm'
import { EmailSignupForm } from './EmailSignupForm'
import { PhoneOtpForm } from './PhoneOtpForm'

type AuthTab = 'login' | 'signup'

interface LandingAuthModalProps {
  isOpen: boolean
  onClose: () => void
  tenantSlug: string
  config: LandingPageConfig
  initialTab?: AuthTab
}

/**
 * LandingAuthModal
 * 
 * Modal overlay for tenant landing page authentication.
 * Shows login/signup tabs based on auth_settings configuration.
 * Uses CSS class system for theming with AuthStyleSettings overrides.
 */
export function LandingAuthModal({
  isOpen,
  onClose,
  tenantSlug,
  config,
  initialTab = 'login'
}: LandingAuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab)
  const [loginMethod, setLoginMethod] = useState<'email' | 'phone'>('email')
  const [tabKey, setTabKey] = useState(0)
  const [animKey, setAnimKey] = useState(0)
  const prevStyleRef = useRef<string>('')

  const authSettings: AuthSettings = {
    ...AUTH_SETTINGS_DEFAULTS,
    ...(config.auth_settings || {})
  }

  const styles: AuthStyleSettings = {
    ...AUTH_STYLE_DEFAULTS,
    ...(authSettings.auth_style || {})
  }

  // Re-trigger animations when style settings change while modal is open
  const styleFingerprint = `${styles.modal_style}-${styles.modal_animation}-${styles.field_animation}-${styles.tab_animation}-${styles.modal_size}-${styles.modal_position}-${styles.header_style}`
  useEffect(() => {
    if (isOpen && prevStyleRef.current && prevStyleRef.current !== styleFingerprint) {
      setAnimKey(k => k + 1)
    }
    prevStyleRef.current = styleFingerprint
  }, [isOpen, styleFingerprint])

  const hasEmail = authSettings.login_methods?.includes('email')
  const hasPhone = authSettings.login_methods?.includes('phone')
  const hasBothMethods = hasEmail && hasPhone

  // Reset tab and method when modal opens
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab)
      if (hasEmail) setLoginMethod('email')
      else if (hasPhone) setLoginMethod('phone')
    }
  }, [isOpen, initialTab, hasEmail, hasPhone])

  // Close on escape
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
  }, [onClose])

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [isOpen, handleKeyDown])

  const handleTabChange = useCallback((tab: AuthTab) => {
    setActiveTab(tab)
    setTabKey(k => k + 1)
  }, [])

  if (!isOpen) return null

  const showSignupTab = authSettings.allow_signup && hasEmail
  const tenantName = config.page_title || tenantSlug

  // Build CSS class strings from style settings
  const backdropCls = [
    'lp-auth-backdrop',
    `lp-auth-pos-${styles.modal_position}`,
    styles.show_backdrop_pattern ? 'lp-auth-backdrop-pattern' : '',
  ].filter(Boolean).join(' ')

  const modalCls = [
    'lp-auth-modal',
    `lp-auth-modal-${styles.modal_style}`,
    `lp-auth-modal-${styles.modal_size}`,
    styles.modal_animation !== 'none' ? `lp-auth-anim-${styles.modal_animation}` : '',
  ].filter(Boolean).join(' ')

  const headerCls = [
    'lp-auth-header',
    styles.header_style !== 'none' ? `lp-auth-header-${styles.header_style}` : '',
  ].filter(Boolean).join(' ')

  const tabContentCls = styles.tab_animation === 'slide'
    ? 'lp-auth-tab-slide-content'
    : styles.tab_animation === 'fade'
      ? 'lp-auth-tab-fade-content'
      : ''

  const renderHeader = () => {
    if (styles.header_style === 'none') return null
    return (
      <>
        <div className={headerCls}>
          {styles.show_logo && config.logo_url && (
            <img
              src={config.logo_url}
              alt={tenantName}
              className="lp-auth-header-logo"
            />
          )}
          {styles.show_tenant_name && (
            <div className="lp-auth-header-title">{tenantName}</div>
          )}
          <div className="lp-auth-header-subtitle">
            {activeTab === 'login' ? 'تسجيل الدخول إلى حسابك' : 'إنشاء حساب جديد'}
          </div>
        </div>
        {styles.show_header_divider && <div className="lp-auth-header-divider" />}
      </>
    )
  }

  const renderTabs = () => {
    if (!showSignupTab) return null
    return (
      <div className="lp-auth-tabs" style={{ marginTop: '1rem' }}>
        <button
          onClick={() => handleTabChange('login')}
          className={`lp-auth-tab ${activeTab === 'login' ? 'lp-auth-tab-active' : ''}`}
        >
          <LogIn size={15} />
          {authSettings.login_button_text || 'تسجيل الدخول'}
        </button>
        <button
          onClick={() => handleTabChange('signup')}
          className={`lp-auth-tab ${activeTab === 'signup' ? 'lp-auth-tab-active' : ''}`}
        >
          <UserPlus size={15} />
          {authSettings.signup_button_text || 'إنشاء حساب'}
        </button>
      </div>
    )
  }

  const renderMethodToggle = () => {
    if (!hasBothMethods) return null
    return (
      <div className="lp-auth-method-toggle">
        <button
          type="button"
          onClick={() => setLoginMethod('email')}
          className={`lp-auth-method-btn ${loginMethod === 'email' ? 'lp-auth-method-active' : ''}`}
        >
          <Mail size={14} />
          البريد الإلكتروني
        </button>
        <button
          type="button"
          onClick={() => setLoginMethod('phone')}
          className={`lp-auth-method-btn ${loginMethod === 'phone' ? 'lp-auth-method-active' : ''}`}
        >
          <Smartphone size={14} />
          رقم الهاتف
        </button>
      </div>
    )
  }

  const renderForm = () => {
    const isEmailActive = (loginMethod === 'email' && hasEmail) || !hasPhone

    if (activeTab === 'login') {
      return isEmailActive ? (
        <EmailLoginForm
          tenantSlug={tenantSlug}
          config={config}
          authSettings={authSettings}
          authStyle={styles}
          onSuccess={onClose}
          onSwitchToSignup={showSignupTab ? () => handleTabChange('signup') : undefined}
        />
      ) : (
        <PhoneOtpForm
          tenantSlug={tenantSlug}
          config={config}
          authSettings={authSettings}
          authStyle={styles}
          onSuccess={onClose}
        />
      )
    }

    return loginMethod === 'email' ? (
      <EmailSignupForm
        tenantSlug={tenantSlug}
        config={config}
        authSettings={authSettings}
        authStyle={styles}
        onSuccess={onClose}
        onSwitchToLogin={() => handleTabChange('login')}
      />
    ) : (
      <PhoneOtpForm
        tenantSlug={tenantSlug}
        config={config}
        authSettings={authSettings}
        authStyle={styles}
        onSuccess={onClose}
      />
    )
  }

  return (
    <div
      className={backdropCls}
      role="dialog"
      aria-modal="true"
      aria-label="Authentication"
    >
      {/* Backdrop overlay */}
      <div className="lp-auth-backdrop-overlay" onClick={onClose} />

      {/* Modal — animKey forces re-mount to replay entrance animations on style change */}
      <div className={modalCls} key={animKey}>
        {/* Close button */}
        <button onClick={onClose} className="lp-auth-close" aria-label="Close">
          <X size={16} />
        </button>

        {/* Header */}
        {renderHeader()}

        {/* Tabs */}
        {renderTabs()}

        {/* Method toggle */}
        {renderMethodToggle()}

        {/* Form body */}
        <div className="lp-auth-body" key={tabKey}>
          <div className={tabContentCls}>
            {renderForm()}
          </div>
        </div>
      </div>
    </div>
  )
}
