'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useToast } from '@/app/providers'
import { useSecureFetch } from '@/lib/security/csrf-provider'
import { useBranding } from '@/lib/branding/branding-context'

export default function VerifyEmailPage() {
  const [verificationStatus, setVerificationStatus] = useState<'loading' | 'success' | 'error' | 'expired'>('loading')
  const [email, setEmail] = useState('')
  const [resendLoading, setResendLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const type = searchParams.get('type')
  const confirmationUrl = searchParams.get('confirmation_url')

  const { tenant } = useTenant()
  const { logo, companyName, primaryColor } = useTenantBranding()
  const { branding } = useBranding()
  const { showToast } = useToast()
  const secureFetch = useSecureFetch() // ✅ CSRF-protected fetch

  // Auto-verify if token is present
  useEffect(() => {
    if (token && type === 'signup') {
      verifyEmailToken()
    } else if (confirmationUrl) {
      // Handle Supabase confirmation URL format
      handleSupabaseConfirmation()
    } else {
      setVerificationStatus('error')
      setErrorMessage('Invalid verification link')
    }
  }, [token, type, confirmationUrl])

  const verifyEmailToken = async () => {
    try {
      setVerificationStatus('loading')

      const response = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          type: type || 'signup'
        }),
      })

      const result = await response.json()

      if (response.ok && result.success) {
        setVerificationStatus('success')
        setEmail(result.user?.email || '')

        showToast('Your email address has been verified successfully.', 'success')

        // Redirect to login after a delay
        setTimeout(() => {
          router.push(`/login?message=email_verified&email=${encodeURIComponent(result.user?.email || '')}`)
        }, 3000)
      } else {
        if (result.error?.includes('expired') || result.error?.includes('invalid')) {
          setVerificationStatus('expired')
        } else {
          setVerificationStatus('error')
        }
        setErrorMessage(result.error || 'Email verification failed')
      }
    } catch {
      setVerificationStatus('error')
      setErrorMessage('An unexpected error occurred during verification')
    }
  }

  const handleSupabaseConfirmation = async () => {
    try {
      setVerificationStatus('loading')

      if (!confirmationUrl) {
        throw new Error('No confirmation URL provided')
      }

      // Extract token from Supabase confirmation URL
      const url = new URL(confirmationUrl)
      const accessToken = url.searchParams.get('access_token')
      const refreshToken = url.searchParams.get('refresh_token')

      if (!accessToken) {
        throw new Error('Invalid confirmation URL')
      }

      const response = await fetch('/api/auth/confirm-signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          access_token: accessToken,
          refresh_token: refreshToken
        }),
      })

      const result = await response.json()

      if (response.ok && result.success) {
        setVerificationStatus('success')
        setEmail(result.user?.email || '')

        showToast('Your email address has been verified successfully.', 'success')

        // Redirect to dashboard if already logged in, otherwise to login
        setTimeout(() => {
          if (result.user) {
            router.push('/dashboard')
          } else {
            router.push(`/login?message=email_verified&email=${encodeURIComponent(result.user?.email || '')}`)
          }
        }, 2000)
      } else {
        setVerificationStatus('error')
        setErrorMessage(result.error || 'Email verification failed')
      }
    } catch {
      setVerificationStatus('error')
      setErrorMessage('Invalid verification link')
    }
  }

  const resendVerificationEmail = async () => {
    if (!email) {
      showToast('Please enter your email address to resend verification', 'error')
      return
    }

    setResendLoading(true)

    try {
      // ✅ CSRF-protected request
      const response = await secureFetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      })

      const result = await response.json()

      if (response.ok) {
        showToast('A new verification email has been sent to your address.', 'success')
      } else {
        showToast(result.error || 'Failed to resend verification email', 'error')
      }
    } catch {
      showToast('An unexpected error occurred. Please try again.', 'error')
    } finally {
      setResendLoading(false)
    }
  }

  // Loading state
  if (verificationStatus === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background ">
        <Card className="w-full max-w-md">
          <CardContent className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                جاري التحقق من بريدك الإلكتروني...
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Success state
  if (verificationStatus === 'success') {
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
              تم التحقق من البريد!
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
                مرحباً بك في {companyName}!
              </h3>

              <p className="text-sm text-muted-foreground dark:text-muted-foreground mb-6">
                تم التحقق من بريدك الإلكتروني <span className="font-medium">{email}</span> بنجاح.
                سيتم تحويلك إلى صفحة تسجيل الدخول قريباً.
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

  // Error/Expired state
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
            {verificationStatus === 'expired' ? 'انتهت صلاحية رابط التحقق' : 'فشل التحقق'}
          </h2>
        </div>

        {/* Error Message */}
        <Card>
          <CardContent className="text-center py-8">
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-destructive/10 mb-4">
              <svg className="h-6 w-6 text-destructive" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>

            <h3 className="text-lg font-medium text-foreground dark:text-primary-foreground mb-2">
              {verificationStatus === 'expired' ? 'انتهت صلاحية الرابط' : 'فشل التحقق'}
            </h3>

            <p className="text-sm text-muted-foreground dark:text-muted-foreground mb-6">
              {errorMessage || 'رابط التحقق غير صالح أو انتهت صلاحيته.'}
            </p>

            {verificationStatus === 'expired' && (
              <div className="space-y-4">
                <Input
                  label="البريد الإلكتروني"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="أدخل بريدك الإلكتروني"
                  leftIcon={
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
                    </svg>
                  }
                />

                <Button
                  onClick={resendVerificationEmail}
                  loading={resendLoading}
                  className="w-full"
                  style={{ backgroundColor: primaryColor }}
                >
                  إعادة إرسال بريد التحقق
                </Button>
              </div>
            )}

            <div className="mt-4 space-y-2">
              <Link href="/login">
                <Button variant="outline" className="w-full">
                  العودة لتسجيل الدخول
                </Button>
              </Link>

              <p className="text-xs text-muted-foreground">
                تحتاج مساعدة؟{' '}
                <Link href="/contact" className="font-medium text-primary hover:text-primary/80">
                  تواصل مع الدعم
                </Link>
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center">
          <p className="text-xs text-muted-foreground">
            مُشغل بواسطة نظام ES - منصة دعم متعددة المستأجرين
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
