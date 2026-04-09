'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { LogIn, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, PasswordInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { useAuth } from '@/app/providers'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useBranding } from '@/lib/branding/branding-context'
import { useToast } from '@/app/providers'
import { formatLockoutTime } from '@/lib/security/account-lockout'
import { getTenantAwareDefaultPath } from '@/lib/auth/route-config'
import { useTenantSlug } from '@/lib/hooks/use-tenant-slug'
import { cn } from '@/lib/utils'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [lockoutInfo, setLockoutInfo] = useState<{ locked: boolean; timeLeft?: number; message?: string } | null>(null)
  const [attemptsWarning, setAttemptsWarning] = useState<string | null>(null)
  const [emailNotVerified, setEmailNotVerified] = useState<{ show: boolean; email?: string } | null>(null)
  const [isRedirecting, setIsRedirecting] = useState(false)

  const router = useRouter()
  const searchParams = useSearchParams()
  const returnUrl = searchParams.get('returnUrl') || '/dashboard'
  const error = searchParams.get('error')
  const message = searchParams.get('message')

  const { signIn, user, loading: authLoading } = useAuth()
  const { tenant } = useTenant()
  const { companyName, primaryColor } = useTenantBranding()
  const { branding } = useBranding()
  const { showToast } = useToast()
  const { tenantSlug } = useTenantSlug()

  // ✅ AUTH GUARD: Redirect authenticated users away from login page
  useEffect(() => {
    if (!authLoading && user && !isRedirecting) {
      setIsRedirecting(true)
      const userRole = user.role
      const redirectTo = !searchParams.get('returnUrl') && userRole
        ? getTenantAwareDefaultPath(userRole, tenantSlug)
        : returnUrl
      router.replace(redirectTo)
    }
  }, [user, authLoading, isRedirecting, router, returnUrl, searchParams, tenantSlug])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!email || !password) {
      showToast('Please enter both email and password', 'error')
      return
    }

    setLoading(true)
    setLockoutInfo(null)
    setAttemptsWarning(null)
    setEmailNotVerified(null)

    try {
      const result = await signIn(email, password, rememberMe)

      // ✅ SECURITY: Handle account lockout
      if (result.locked) {
        setLockoutInfo({
          locked: true,
          timeLeft: result.timeLeft,
          message: result.error
        })
        showToast(result.error || 'Your account has been temporarily locked', 'error')
        return
      }

      // ✅ EDGE CASE: Handle email not verified
      if (result.requires_verification) {
        setEmailNotVerified({
          show: true,
          email: result.email || email
        })
        showToast(result.message || 'Please verify your email address', 'error')
        return
      }

      if (result.error) {
        showToast(result.error, 'error')

        // ✅ SECURITY: Show remaining attempts warning
        if (result.attemptsRemaining !== undefined && result.attemptsRemaining <= 2) {
          setAttemptsWarning(
            result.warning || `Warning: Only ${result.attemptsRemaining} attempt${result.attemptsRemaining !== 1 ? 's' : ''} remaining`
          )
        }
      } else {
        showToast('You have been logged in successfully', 'success')
        setIsRedirecting(true)

        // ✅ ROLE-BASED REDIRECT: Use role to determine default redirect
        const userRole = result.user?.role

        // Only use role-based redirect if no specific returnUrl was provided
        const redirectTo = !searchParams.get('returnUrl') && userRole
          ? getTenantAwareDefaultPath(userRole, tenantSlug)
          : returnUrl

        // ✅ FIX: Use router.refresh() to sync session cookies before navigation
        // This ensures the middleware sees the new session on the next request
        router.refresh()
        
        // ✅ FIX: Use window.location for reliable navigation after session set
        // This forces a full page load which ensures cookies are properly read
        window.location.href = redirectTo
      }
    } catch {
      showToast('An unexpected error occurred. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Resend verification email
  const resendVerification = async () => {
    if (!emailNotVerified?.email) return

    try {
      const response = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailNotVerified.email })
      })

      if (response.ok) {
        showToast('Verification email sent! Please check your inbox.', 'success')
      } else {
        const result = await response.json()
        showToast(result.error || 'Failed to resend verification email', 'error')
      }
    } catch {
      showToast('Failed to resend verification email', 'error')
    }
  }

  // Show success/error messages from URL params
  useEffect(() => {
    if (error) {
      const errorMessages = {
        access_denied: 'You do not have access to this tenant',
        session_expired: 'Your session has expired. Please log in again',
        session_idle: 'You were logged out due to inactivity',
        invalid_tenant: 'Invalid tenant or tenant not found'
      }

      const errorMessage = errorMessages[error as keyof typeof errorMessages] || 'An error occurred'
      showToast(errorMessage, 'error')
    }

    if (message === 'registration_success') {
      showToast('Your account has been created successfully! Please log in.', 'success')
    }

    if (message === 'email_verified') {
      showToast('Email verified successfully! You can now log in.', 'success')
    }
  }, [error, message, showToast])

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-b from-primary/5 via-background to-background px-4 py-16">
      {/* Background Pattern */}
      <div className="absolute inset-0 bg-grid-pattern opacity-5" aria-hidden="true" />

      <Card className="relative w-full max-w-md border-border/80 shadow-elevated shadow-primary/5">
        <CardHeader className="space-y-3 text-center">
          {/* Logo */}
          {/* Logo */}
          {/* Logo */}
          <div className="flex flex-row items-center justify-center gap-4 mb-6">
            <div className="relative shrink-0">
              <img src={branding.logo_light_url || '/branding/logo-gradient-d.svg'} className={cn("block dark:hidden h-12 w-auto")} alt={branding.platform_name} />
              <img src={branding.logo_dark_url || '/branding/logo-gradient-w.svg'} className={cn("hidden dark:block h-12 w-auto")} alt={branding.platform_name} />
            </div>
            <div className="flex flex-col items-start dark:items-start text-end">
              <h1 className="text-xl font-bold leading-none tracking-wide text-foreground font-sans">
                {branding.platform_name}
              </h1>
              <span className="text-sm font-medium text-muted-foreground/90 tracking-wider mt-1 block">
                {branding.tagline}
              </span>
            </div>
          </div>
          {/* 
          <CardTitle className="text-2xl font-bold tracking-tight">
            تسجيل الدخول إلى حسابك
          </CardTitle> */}

          {tenant && (
            <CardDescription className="text-base">
              مرحباً بك في <span className="font-semibold text-foreground">{companyName}</span>
            </CardDescription>
          )}
        </CardHeader>

        <CardContent className="space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="البريد الإلكتروني"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@company.com"
              required
              autoComplete="email"
              autoFocus
              leftIcon={
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
                </svg>
              }
            />

            <PasswordInput
              label="كلمة المرور"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />

            {/* Account lockout warning */}
            {lockoutInfo?.locked && (
              <div className="flex items-start gap-3 rounded-xl border border-destructive/50 bg-destructive/10 p-4">
                <AlertCircle className="h-5 w-5 text-destructive flex-shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1">
                  <h3 className="text-sm font-semibold text-destructive">
                    الحساب مقفل مؤقتاً
                  </h3>
                  <p className="text-sm text-destructive/90">{lockoutInfo.message}</p>
                  {lockoutInfo.timeLeft && (
                    <p className="text-sm font-medium text-destructive">
                      حاول مرة أخرى بعد: {formatLockoutTime(lockoutInfo.timeLeft)}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Email not verified warning */}
            {emailNotVerified?.show && (
              <div className="flex items-start gap-3 rounded-xl border border-primary/50 bg-primary/10 p-4">
                <AlertCircle className="h-5 w-5 text-primary dark:text-primary flex-shrink-0 mt-0.5" />
                <div className="flex-1 space-y-2">
                  <div>
                    <h3 className="text-sm font-semibold text-primary dark:text-primary">
                      البريد الإلكتروني غير مُتحقق منه
                    </h3>
                    <p className="text-sm text-primary dark:text-primary mt-1">
                      يرجى التحقق من بريدك الإلكتروني قبل تسجيل الدخول.
                    </p>
                  </div>
                  <Button
                    onClick={resendVerification}
                    variant="outline"
                    size="sm"
                    className="text-xs"
                  >
                    إعادة إرسال رابط التحقق
                  </Button>
                </div>
              </div>
            )}

            {/* Remaining attempts warning */}
            {attemptsWarning && !lockoutInfo?.locked && !emailNotVerified?.show && (
              <div className="flex items-start gap-3 rounded-xl border border-warning/50 bg-warning/10 p-3">
                <AlertCircle className="h-5 w-5 text-warning dark:text-warning flex-shrink-0 mt-0.5" />
                <p className="text-sm font-medium text-warning dark:text-warning">
                  {attemptsWarning}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  id="remember-me"
                  checked={rememberMe}
                  onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                />
                <span className="text-muted-foreground">تذكرني (7 أيام)</span>
              </label>

              <Link
                href="/forgot-password"
                className="font-medium text-primary hover:text-primary/80 transition"
              >
                نسيت كلمة المرور؟
              </Link>
            </div>

            <Button
              type="submit"
              className="w-full"
              loading={loading}
              style={{ backgroundColor: primaryColor }}
            >
              <LogIn className="h-4 w-4" />
              تسجيل الدخول
            </Button>
          </form>

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="bg-card px-2 text-muted-foreground">
                تحتاج مساعدة؟
              </span>
            </div>
          </div>

          {/* Additional Info */}
          <div className="text-center text-sm text-muted-foreground">
            ليس لديك حساب؟{' '}
            <Link
              href="/contact"
              className="font-medium text-primary hover:text-primary/80 transition"
            >
              تواصل مع المسؤول
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Footer */}
      <div className="absolute bottom-4 start-0 end-0 text-center">
        <p className="text-xs text-muted-foreground">
          {branding.powered_by_text}
        </p>
        {tenant && (
          <p className="text-xs text-muted-foreground/70 mt-1">
            Tenant: {tenant.name} ({tenant.mode === 'multi' ? 'Multi-location' : 'Single-location'})
          </p>
        )}
      </div>
    </div>
  )
}
