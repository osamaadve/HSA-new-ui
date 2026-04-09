'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input, PasswordInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useTenantBranding } from '@/lib/tenant-context'
import { useToast } from '@/app/providers'
import { cn } from '@/lib/utils'
import { useBranding } from '@/lib/branding/branding-context'
import { useTenantSlug, tenantHref } from '@/lib/hooks/use-tenant-slug'

interface InvitationInfo {
  valid: boolean
  message?: string
  tenant?: {
    id: string
    name: string
    schema_name: string
  }
  role?: string
}

export default function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [validatingInvitation, setValidatingInvitation] = useState(true)
  const [invitationInfo, setInvitationInfo] = useState<InvitationInfo | null>(null)

  const router = useRouter()
  const searchParams = useSearchParams()
  const invitationCode = searchParams.get('code')
  const emailParam = searchParams.get('email')

  const { branding } = useBranding()
  const { companyName, primaryColor } = useTenantBranding()
  const { showToast } = useToast()
  const { tenantSlug } = useTenantSlug()

  // Validate invitation code on mount
  useEffect(() => {
    if (invitationCode && emailParam) {
      validateInvitation()
    } else {
      setValidatingInvitation(false)
      setInvitationInfo({ valid: false, message: 'Invalid invitation link' })
    }
  }, [invitationCode, emailParam])

  const validateInvitation = async () => {
    try {
      setValidatingInvitation(true)

      const response = await fetch(
        `/api/auth/register/validate-invitation?code=${invitationCode}&email=${emailParam}`
      )

      const data = await response.json()

      if (response.ok) {
        setInvitationInfo(data)
        if (data.valid && emailParam) {
          setEmail(emailParam)
        }
      } else {
        setInvitationInfo({
          valid: false,
          message: data.error || 'Failed to validate invitation'
        })
      }
    } catch {
      setInvitationInfo({
        valid: false,
        message: 'Failed to validate invitation. Please try again.'
      })
    } finally {
      setValidatingInvitation(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validation
    if (!name || !email || !password || !confirmPassword) {
      showToast('Please fill in all fields', 'error')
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
      showToast('Password must contain uppercase, lowercase, and numeric characters', 'error')
      return
    }

    if (!invitationCode) {
      showToast('No invitation code provided', 'error')
      return
    }

    setLoading(true)

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          invitationCode,
          email,
          name,
          password,
          confirmPassword
        }),
      })

      const result = await response.json()

      if (response.ok && result.success) {
        showToast('Your account has been created successfully!', 'success')

        // ✅ AUTO-LOGIN: If session returned, set it and redirect to dashboard
        if (result.autoLogin && result.session) {
          // Session will be set automatically by Supabase auth state change
          router.push(tenantHref('/dashboard?welcome=true', tenantSlug))
        } else {
          // Redirect to login if auto-login failed
          router.push(tenantHref(`/login?message=registration_success&email=${encodeURIComponent(email)}`, tenantSlug))
        }
      } else {
        showToast(result.error || 'An error occurred during registration', 'error')
      }
    } catch {
      showToast('An unexpected error occurred. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Show loading state while validating invitation
  if (validatingInvitation) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background ">
        <Card className="w-full max-w-md">
          <CardContent className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="spinner spinner-lg mx-auto mb-4"></div>
              <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                Validating invitation...
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Show error if invitation is invalid
  if (!invitationInfo?.valid) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background  py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-8">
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
              Invalid Invitation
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
                Registration Not Available
              </h3>

              <p className="text-sm text-muted-foreground dark:text-muted-foreground mb-6">
                {invitationInfo?.message || 'This invitation link is invalid or has expired.'}
              </p>

              <div className="space-y-3">
                <Link href="/login">
                  <Button className="w-full" style={{ backgroundColor: primaryColor }}>
                    Go to Login
                  </Button>
                </Link>

                <p className="text-xs text-muted-foreground">
                  Need help?{' '}
                  <Link href="/contact" className="font-medium text-primary hover:text-primary/80">
                    Contact support
                  </Link>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-b from-primary/5 via-background to-background px-4 py-16">
      {/* Background Pattern */}
      <div className="absolute inset-0 bg-grid-pattern opacity-5" aria-hidden="true" />

      <div className="relative max-w-md w-full space-y-6">
        {/* Header */}
        <div className="text-center space-y-3">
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

          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Create Your Account
          </h2>

          <p className="text-base text-muted-foreground">
            You&apos;ve been invited to join <span className="font-semibold text-foreground">{invitationInfo.tenant?.name || companyName}</span>
          </p>
        </div>

        {/* Invitation Info */}
        {invitationInfo.tenant && (
          <Card className="border-success/30 bg-success/10 shadow-card-soft shadow-green-500/10">
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/20">
                    <svg className="h-5 w-5 text-success dark:text-success" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                  </div>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-success dark:text-success">
                    Valid invitation for {invitationInfo.tenant.name}
                  </p>
                  {invitationInfo.role && (
                    <p className="text-xs text-success dark:text-success mt-1">
                      Role: <Badge variant="secondary" className="ms-1">{invitationInfo.role}</Badge>
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Registration Form */}
        <Card className="border-border/80 shadow-elevated shadow-primary/5">
          <CardHeader className="space-y-2">
            <CardTitle className="text-xl">Complete Registration</CardTitle>
            <CardDescription className="text-base">
              Fill in your details to create your account
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <Input
                label="Full Name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                required
                autoComplete="name"
                leftIcon={
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                }
              />

              <Input
                label="Email Address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                required
                autoComplete="email"
                disabled={!!emailParam} // Disable if email came from invitation
                leftIcon={
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
                  </svg>
                }
              />

              <PasswordInput
                label="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a password"
                required
                autoComplete="new-password"
                minLength={8}
              />

              {/* Password Strength Indicator */}
              {password && (
                <div className="space-y-2 -mt-2">
                  <div className="text-xs text-muted-foreground font-medium">
                    Password Requirements:
                  </div>
                  <div className="space-y-1">
                    <div className={`flex items-center gap-2 text-xs ${password.length >= 8 ? 'text-success dark:text-success' : 'text-muted-foreground'}`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${password.length >= 8 ? 'bg-success' : 'bg-muted'}`} />
                      <span>At least 8 characters</span>
                    </div>
                    <div className={`flex items-center gap-2 text-xs ${/[A-Z]/.test(password) ? 'text-success dark:text-success' : 'text-muted-foreground'}`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${/[A-Z]/.test(password) ? 'bg-success' : 'bg-muted'}`} />
                      <span>One uppercase letter</span>
                    </div>
                    <div className={`flex items-center gap-2 text-xs ${/[a-z]/.test(password) ? 'text-success dark:text-success' : 'text-muted-foreground'}`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${/[a-z]/.test(password) ? 'bg-success' : 'bg-muted'}`} />
                      <span>One lowercase letter</span>
                    </div>
                    <div className={`flex items-center gap-2 text-xs ${/\d/.test(password) ? 'text-success dark:text-success' : 'text-muted-foreground'}`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${/\d/.test(password) ? 'bg-success' : 'bg-muted'}`} />
                      <span>One number</span>
                    </div>
                  </div>
                </div>
              )}

              <PasswordInput
                label="Confirm Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your password"
                required
                autoComplete="new-password"
              />

              <Button
                type="submit"
                className="w-full"
                loading={loading}
                style={{ backgroundColor: primaryColor }}
              >
                Create Account
              </Button>
            </form>

            {/* Footer Links */}
            <div className="mt-6 text-center">
              <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                Already have an account?{' '}
                <Link
                  href="/login"
                  className="font-medium text-primary hover:text-primary/80"
                >
                  Sign in here
                </Link>
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center space-y-2">
          <p className="text-xs text-muted-foreground">
            {branding.powered_by_text_en}
          </p>
          {invitationInfo.tenant && (
            <p className="text-xs text-muted-foreground/70">
              Joining: {invitationInfo.tenant.name}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
