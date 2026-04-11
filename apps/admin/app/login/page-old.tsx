'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input, PasswordInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/app/providers'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useToast } from '@/app/providers'
import { formatLockoutTime } from '@/lib/security/account-lockout'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [lockoutInfo, setLockoutInfo] = useState<{ locked: boolean; timeLeft?: number; message?: string } | null>(null)
  const [attemptsWarning, setAttemptsWarning] = useState<string | null>(null)
  
  const router = useRouter()
  const searchParams = useSearchParams()
  const returnUrl = searchParams.get('returnUrl') || '/dashboard'
  const error = searchParams.get('error')
  
  const { signIn } = useAuth()
  const { tenant } = useTenant()
  const { logo, companyName, primaryColor } = useTenantBranding()
  const { showToast } = useToast()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!email || !password) {
      showToast('Please enter both email and password', 'error')
      return
    }

    setLoading(true)
    setLockoutInfo(null)
    setAttemptsWarning(null)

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
        router.push(returnUrl)
      }
    } catch (error) {
      showToast('An unexpected error occurred. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Show error message from URL params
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
  }, [error, showToast])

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
            Sign in to your account
          </h2>
          
          {tenant && (
            <p className="mt-2 text-center text-sm text-muted-foreground dark:text-muted-foreground">
              Welcome to <span className="font-medium">{companyName}</span>
            </p>
          )}
        </div>

        {/* Login Form */}
        <Card>
          <CardHeader>
            <CardTitle>Login</CardTitle>
            <CardDescription>
              Enter your credentials to access the admin dashboard
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <Input
                label="Email address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                required
                autoComplete="email"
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
                placeholder="Enter your password"
                required
                autoComplete="current-password"
              />

              {/* ✅ SECURITY: Account lockout warning */}
              {lockoutInfo?.locked && (
                <div className="bg-destructive/10 dark:bg-destructive/30 border border-destructive/30 dark:border-destructive rounded-md p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <svg className="h-5 w-5 text-destructive" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="ms-3">
                      <h3 className="text-sm font-medium text-destructive dark:text-destructive">
                        Account Temporarily Locked
                      </h3>
                      <div className="mt-2 text-sm text-destructive dark:text-destructive">
                        <p>{lockoutInfo.message}</p>
                        {lockoutInfo.timeLeft && (
                          <p className="mt-1 font-semibold">
                            Try again in: {formatLockoutTime(lockoutInfo.timeLeft)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ✅ SECURITY: Remaining attempts warning */}
              {attemptsWarning && !lockoutInfo?.locked && (
                <div className="bg-warning/10 dark:bg-warning/30 border border-warning/30 dark:border-warning rounded-md p-3">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <svg className="h-5 w-5 text-warning" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="ms-3">
                      <p className="text-sm font-medium text-warning dark:text-warning">
                        {attemptsWarning}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <input
                    id="remember-me"
                    name="remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 text-primary focus:ring-primary border-border rounded"
                  />
                  <label htmlFor="remember-me" className="ms-2 block text-sm text-foreground dark:text-muted-foreground/50">
                    Remember me (7 days)
                  </label>
                </div>

                <div className="text-sm">
                  <Link 
                    href="/forgot-password" 
                    className="font-medium text-primary hover:text-primary/80"
                  >
                    Forgot your password?
                  </Link>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                loading={loading}
                style={{ backgroundColor: primaryColor }}
              >
                Sign in
              </Button>
            </form>

            {/* Additional Links */}
            <div className="mt-6">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-border dark:border-muted-foreground/60" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-card text-card-foreground  text-muted-foreground">
                    Need help?
                  </span>
                </div>
              </div>

              <div className="mt-6 text-center">
                <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                  Don't have an account?{' '}
                  <Link 
                    href="/contact" 
                    className="font-medium text-primary hover:text-primary/80"
                  >
                    Contact your administrator
                  </Link>
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center">
          <p className="text-xs text-muted-foreground">
            Powered by ES System - Multi-tenant Support Platform
          </p>
          {tenant && (
            <p className="text-xs text-muted-foreground mt-1">
              Tenant: {tenant.name} ({tenant.mode === 'multi' ? 'Multi-location' : 'Single-location'})
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
