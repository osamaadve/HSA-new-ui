'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useToast } from '@/app/providers'
import { useSecureFetch } from '@/lib/security/csrf-provider'
import { cn } from '@/lib/utils'
import { useBranding } from '@/lib/branding/branding-context'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [emailSent, setEmailSent] = useState(false)

  const { tenant } = useTenant()
  const { branding } = useBranding()
  const { logo, companyName, primaryColor } = useTenantBranding()
  const { showToast } = useToast()
  const secureFetch = useSecureFetch() // ✅ CSRF-protected fetch

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!email) {
      showToast('Please enter your email address', 'error')
      return
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      showToast('Please enter a valid email address', 'error')
      return
    }

    setLoading(true)

    try {
      // ✅ CSRF-protected request
      const response = await secureFetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      })


      if (response.ok) {
        setEmailSent(true)
        showToast('If an account with that email exists, you will receive a password reset link.', 'success')
      } else {
        // For security, we don't reveal if the email exists or not
        // Just show success message anyway
        setEmailSent(true)
        showToast('If an account with that email exists, you will receive a password reset link.', 'success')
      }
    } catch {
      showToast('An unexpected error occurred. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  if (emailSent) {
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
              تحقق من بريدك الإلكتروني
            </h2>
          </div>

          {/* Success Message */}
          <Card>
            <CardContent className="text-center py-8">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-success/10 mb-4">
                <svg className="h-6 w-6 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 19v-8.93a2 2 0 01.89-1.664l7-4.666a2 2 0 012.22 0l7 4.666A2 2 0 0121 10.07V19M3 19a2 2 0 002 2h14a2 2 0 002-2M3 19l6.75-4.5M21 19l-6.75-4.5M12 12v7" />
                </svg>
              </div>

              <h3 className="text-lg font-medium text-foreground dark:text-primary-foreground mb-2">
                تم إرسال رابط إعادة التعيين
              </h3>

              <p className="text-sm text-muted-foreground dark:text-muted-foreground mb-6">
                إذا كان هناك حساب باستخدام <span className="font-medium">{email}</span>،
                ستتلقى رابط إعادة تعيين كلمة المرور قريباً.
              </p>

              <div className="space-y-3">
                <Button
                  onClick={() => {
                    setEmailSent(false)
                    setEmail('')
                  }}
                  variant="outline"
                  className="w-full"
                >
                  إرسال بريد آخر
                </Button>

                <Link href="/login">
                  <Button className="w-full" style={{ backgroundColor: primaryColor }}>
                    العودة لتسجيل الدخول
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Additional Help */}
          <Card className="border-primary/30 bg-primary/10 dark:bg-primary/30">
            <CardContent className="pt-4">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-primary" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ms-3">
                  <h3 className="text-sm font-medium text-primary dark:text-primary">
                    لم تستلم البريد؟
                  </h3>
                  <div className="mt-2 text-sm text-primary dark:text-primary">
                    <ul className="list-disc list-inside space-y-1">
                      <li>تحقق من مجلد البريد العشوائي/غير المرغوب</li>
                      <li>تأكد من إدخال البريد الصحيح</li>
                      <li>انتظر بضع دقائق للتسليم</li>
                      <li>تواصل مع الدعم إذا كنت لا تزال بحاجة للمساعدة</li>
                    </ul>
                  </div>
                </div>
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

  return (
    <div className="min-h-screen flex items-center justify-center bg-background  py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        {/* Header */}
        <div className="text-center">
          {logo ? (
            <img
              className="mx-auto h-12 w-auto"
              src={logo}
              alt={companyName}
            />
          ) : (
            <div
              className="mx-auto h-12 w-12 rounded-lg flex items-center justify-center text-primary-foreground font-bold text-xl"
              style={{ backgroundColor: primaryColor }}
            >
              {companyName.charAt(0).toUpperCase()}
            </div>
          )}

          <h2 className="mt-6 text-center text-3xl font-heading font-extrabold text-foreground dark:text-primary-foreground">
            نسيت كلمة المرور؟
          </h2>

          <p className="mt-2 text-center text-sm text-muted-foreground dark:text-muted-foreground">
            أدخل بريدك الإلكتروني وسنرسل لك رابطاً لإعادة تعيين كلمة المرور.
          </p>
        </div>

        {/* Reset Form */}
        <Card>
          <CardHeader>
            <CardTitle>إعادة تعيين كلمة المرور</CardTitle>
            <CardDescription>
              سنرسل رابطاً آمناً إلى بريدك الإلكتروني
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <Input
                label="البريد الإلكتروني"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="أدخل بريدك الإلكتروني"
                required
                autoComplete="email"
                autoFocus
                leftIcon={
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
                  </svg>
                }
              />

              <Button
                type="submit"
                className="w-full"
                loading={loading}
                style={{ backgroundColor: primaryColor }}
              >
                إرسال رابط إعادة التعيين
              </Button>
            </form>

            {/* Footer Links */}
            <div className="mt-6 text-center space-y-2">
              <Link
                href="/login"
                className="text-sm font-medium text-primary hover:text-primary/80"
              >
                → العودة لتسجيل الدخول
              </Link>

              <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                تتذكر كلمة المرور؟{' '}
                <Link
                  href="/login"
                  className="font-medium text-primary hover:text-primary/80"
                >
                  سجل دخولك هنا
                </Link>
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Security Notice */}
        <Card className="border-warning/30 bg-warning/10 dark:bg-warning/30">
          <CardContent className="pt-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-warning" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ms-3">
                <h3 className="text-sm font-medium text-warning dark:text-warning">
                  ملاحظة أمنية
                </h3>
                <div className="mt-1 text-sm text-warning dark:text-warning">
                  لأسباب أمنية، لا نؤكد ما إذا كان البريد الإلكتروني
                  موجوداً في نظامنا. ستتلقى بريداً إلكترونياً فقط إذا كان حسابك موجوداً.
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center">
          <p className="text-xs text-muted-foreground">
            {branding.powered_by_text_en}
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
