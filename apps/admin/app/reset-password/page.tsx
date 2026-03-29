'use client'

import { useState, useEffect } from 'react'
import {useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useToast } from '@/app/providers'
import { useSecureFetch } from '@/lib/security/csrf-provider'
import { cn } from '@/lib/utils'
import { useBranding } from '@/lib/branding/branding-context'

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [validatingToken, setValidatingToken] = useState(true)
  const [tokenValid, setTokenValid] = useState(false)
  const [resetComplete, setResetComplete] = useState(false)

  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const type = searchParams.get('type')

  const { tenant } = useTenant()
  const { branding } = useBranding()
  const { primaryColor } = useTenantBranding()
  const { showToast } = useToast()
  const secureFetch = useSecureFetch() // ✅ CSRF-protected fetch

  // Validate reset token on mount
  useEffect(() => {
    if (token && type === 'recovery') {
      validateResetToken()
    } else {
      setValidatingToken(false)
      setTokenValid(false)
    }
  }, [token, type])

  const validateResetToken = async () => {
    try {
      setValidatingToken(true)

      // For Supabase, we can validate by attempting to verify the session
      // The token validation is handled by Supabase's auth system
      const response = await fetch('/api/auth/validate-reset-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token, type }),
      })

      const data = await response.json()
      setTokenValid(response.ok && data.valid)

      if (!response.ok || !data.valid) {
        showToast(data.message || 'This reset link is invalid or has expired.', 'error')
      }
    } catch {
      setTokenValid(false)
      showToast('Failed to validate reset link. Please try again.', 'error')
    } finally {
      setValidatingToken(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validation
    if (!password || !confirmPassword) {
      showToast('Please fill in both password fields', 'error')
      return
    }

    if (password !== confirmPassword) {
      showToast('Passwords do not match', 'error')
      return
    }

    if (password.length < 8) {
      showToast('Password must be at least 8 characters long', 'error')
      return
    }

    // Check password complexity
    const hasUpperCase = /[A-Z]/.test(password)
    const hasLowerCase = /[a-z]/.test(password)
    const hasNumbers = /\d/.test(password)

    if (!hasUpperCase || !hasLowerCase || !hasNumbers) {
      showToast('Password must contain uppercase, lowercase, and numbers', 'error')
      return
    }

    setLoading(true)

    try {
      // ✅ CSRF-protected request
      const response = await secureFetch('/api/auth/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          password,
          confirmPassword,
          type
        }),
      })

      const result = await response.json()

      if (response.ok && result.success) {
        setResetComplete(true)
        showToast('Your password has been updated successfully.', 'success')
      } else {
        showToast(result.error || 'Failed to reset password. Please try again.', 'error')
      }
    } catch {
      showToast('An unexpected error occurred. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Show loading state while validating token
  if (validatingToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background ">
        <Card className="w-full max-w-md">
          <CardContent className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                جاري التحقق من رابط إعادة التعيين...
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Show success page after reset
  if (resetComplete) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background  py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-8">
          {/* Header */}
          <div className="text-center">
            <div className="flex flex-col items-center justify-center mb-2">
              <div className="relative mb-4">
                <img src={branding.logo_light_url || '/branding/logo-gradient-d.svg'} className={cn("block dark:hidden h-20 w-auto")} alt={branding.platform_name} />
                <img src={branding.logo_dark_url || '/branding/logo-gradient-w.svg'} className={cn("hidden dark:block h-20 w-auto")} alt={branding.platform_name} />
              </div>
              <div className="text-center">
                <h1 className="text-3xl font-heading font-bold leading-tight tracking-wide text-foreground font-sans">
                  {branding.platform_name}
                </h1>
                <span className="text-base font-medium text-muted-foreground/90 tracking-wider mt-2 block">
                  {branding.tagline}
                </span>
              </div>
            </div>

            <h2 className="mt-6 text-center text-3xl font-heading font-extrabold text-foreground dark:text-primary-foreground">
              تم إعادة تعيين كلمة المرور
            </h2>
          </div>

          {/* Success Message */}
          <Card>
            <CardContent className="text-center py-8">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-success/10 mb-4">
                <svg className="h-6 w-6 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>

              <h3 className="text-lg font-medium text-foreground dark:text-primary-foreground mb-2">
                تم تحديث كلمة المرور بنجاح
              </h3>

              <p className="text-sm text-muted-foreground dark:text-muted-foreground mb-6">
                تم تحديث كلمة المرور الخاصة بك. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.
              </p>

              <Link href="/login">
                <Button className="w-full" style={{ backgroundColor: primaryColor }}>
                  المتابعة لتسجيل الدخول
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Footer */}
          <div className="text-center">
            <p className="text-xs text-muted-foreground">
              {branding.powered_by_text}
            </p>
            {tenant && (
              <p className="text-xs text-muted-foreground mt-1">
                Tenant: {tenant.name}
              </p>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Show error if token is invalid
  if (!tokenValid) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background  py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-8">
          <div className="text-center">
            <div className="flex flex-col items-center justify-center mb-2">
              <div className="relative mb-4">
                <img src={branding.logo_light_url || '/branding/logo-gradient-d.svg'} className={cn("block dark:hidden h-20 w-auto")} alt={branding.platform_name} />
                <img src={branding.logo_dark_url || '/branding/logo-gradient-w.svg'} className={cn("hidden dark:block h-20 w-auto")} alt={branding.platform_name} />
              </div>
              <div className="text-center">
                <h1 className="text-3xl font-heading font-bold leading-tight tracking-wide text-foreground font-sans">
                  {branding.platform_name}
                </h1>
                <span className="text-base font-medium text-muted-foreground/90 tracking-wider mt-2 block">
                  {branding.tagline}
                </span>
              </div>
            </div>

            <h2 className="mt-6 text-center text-3xl font-heading font-extrabold text-foreground dark:text-primary-foreground">
              رابط إعادة التعيين غير صالح
            </h2>
          </div>

          <Card>
            <CardContent className="text-center py-8">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-destructive/10 mb-4">
                <svg className="h-6 w-6 text-destructive" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>

              <h3 className="text-lg font-medium text-foreground dark:text-primary-foreground mb-2">
                انتهت صلاحية الرابط
              </h3>

              <p className="text-sm text-muted-foreground dark:text-muted-foreground mb-6">
                رابط إعادة تعيين كلمة المرور غير صالح أو انتهت صلاحيته.
                يرجى طلب رابط إعادة تعيين جديد.
              </p>

              <div className="space-y-3">
                <Link href="/forgot-password">
                  <Button className="w-full" style={{ backgroundColor: primaryColor }}>
                    طلب رابط إعادة تعيين جديد
                  </Button>
                </Link>

                <Link href="/login">
                  <Button variant="outline" className="w-full">
                    العودة لتسجيل الدخول
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background  py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        {/* Header */}
        <div className="text-center">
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

          <h2 className="mt-6 text-center text-3xl font-heading font-extrabold text-foreground dark:text-primary-foreground">
            إعادة تعيين كلمة المرور
          </h2>

          <p className="mt-2 text-center text-sm text-muted-foreground dark:text-muted-foreground">
            أدخل كلمة المرور الجديدة أدناه
          </p>
        </div>

        {/* Reset Form */}
        <Card>
          <CardHeader>
            <CardTitle>إنشاء كلمة مرور جديدة</CardTitle>
            <CardDescription>
              اختر كلمة مرور قوية لحسابك
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <PasswordInput
                label="كلمة المرور الجديدة"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="أدخل كلمة المرور الجديدة"
                required
                autoComplete="new-password"
                minLength={8}
                helperText="يجب أن تكون 8 أحرف على الأقل مع أحرف كبيرة وصغيرة وأرقام"
              />

              <PasswordInput
                label="تأكيد كلمة المرور الجديدة"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="أكد كلمة المرور الجديدة"
                required
                autoComplete="new-password"
              />

              {/* Password Strength Indicator */}
              {password && (
                <div className="space-y-2">
                  <div className="text-sm text-muted-foreground dark:text-muted-foreground">
                    متطلبات كلمة المرور:
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className={`flex items-center space-x-2 ${password.length >= 8 ? 'text-success' : 'text-muted-foreground'}`}>
                      <div className={`w-2 h-2 rounded-full ${password.length >= 8 ? 'bg-success' : 'bg-muted'}`} />
                      <span>8 أحرف على الأقل</span>
                    </div>
                    <div className={`flex items-center space-x-2 ${/[A-Z]/.test(password) ? 'text-success' : 'text-muted-foreground'}`}>
                      <div className={`w-2 h-2 rounded-full ${/[A-Z]/.test(password) ? 'bg-success' : 'bg-muted'}`} />
                      <span>حرف كبير واحد</span>
                    </div>
                    <div className={`flex items-center space-x-2 ${/[a-z]/.test(password) ? 'text-success' : 'text-muted-foreground'}`}>
                      <div className={`w-2 h-2 rounded-full ${/[a-z]/.test(password) ? 'bg-success' : 'bg-muted'}`} />
                      <span>حرف صغير واحد</span>
                    </div>
                    <div className={`flex items-center space-x-2 ${/\d/.test(password) ? 'text-success' : 'text-muted-foreground'}`}>
                      <div className={`w-2 h-2 rounded-full ${/\d/.test(password) ? 'bg-success' : 'bg-muted'}`} />
                      <span>رقم واحد</span>
                    </div>
                  </div>
                </div>
              )}

              <Button
                type="submit"
                className="w-full"
                loading={loading}
                style={{ backgroundColor: primaryColor }}
                disabled={!password || !confirmPassword || password !== confirmPassword}
              >
                تحديث كلمة المرور
              </Button>
            </form>

            {/* Footer Links */}
            <div className="mt-6 text-center">
              <Link
                href="/login"
                className="text-sm font-medium text-primary hover:text-primary/80"
              >
                → العودة لتسجيل الدخول
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center">
          <p className="text-xs text-muted-foreground">
            {branding.powered_by_text}
          </p>
          {tenant && (
            <p className="text-xs text-muted-foreground mt-1">
              Tenant: {tenant.name}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
