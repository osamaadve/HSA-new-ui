'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useToast } from '@/app/providers'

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
  const { addToast } = useToast()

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
        
        addToast({
          type: 'success',
          title: 'Email Verified!',
          description: 'Your email address has been verified successfully.'
        })
        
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
    } catch (error) {
      setVerificationStatus('error')
      setErrorMessage('An unexpected error occurred during verification')
    }
  }

  const handleSupabaseConfirmation = async () => {
    try {
      setVerificationStatus('loading')
      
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
        
        addToast({
          type: 'success',
          title: 'Email Verified!',
          description: 'Your email address has been verified successfully.'
        })
        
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
    } catch (error) {
      setVerificationStatus('error')
      setErrorMessage('Invalid verification link')
    }
  }

  const resendVerificationEmail = async () => {
    if (!email) {
      addToast({
        type: 'error',
        title: 'Email Required',
        description: 'Please enter your email address to resend verification'
      })
      return
    }

    setResendLoading(true)
    
    try {
      const response = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      })

      const result = await response.json()
      
      if (response.ok) {
        addToast({
          type: 'success',
          title: 'Verification Email Sent',
          description: 'A new verification email has been sent to your address.'
        })
      } else {
        addToast({
          type: 'error',
          title: 'Resend Failed',
          description: result.error || 'Failed to resend verification email'
        })
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Resend Error',
        description: 'An unexpected error occurred. Please try again.'
      })
    } finally {
      setResendLoading(false)
    }
  }

  // Loading state
  if (verificationStatus === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <Card className="w-full max-w-md">
          <CardContent className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Verifying your email address...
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
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8">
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
                className="mx-auto h-12 w-12 rounded-lg flex items-center justify-center text-white font-bold text-xl"
                style={{ backgroundColor: primaryColor }}
              >
                {companyName.charAt(0).toUpperCase()}
              </div>
            )}
            
            <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900 dark:text-white">
              Email Verified!
            </h2>
          </div>

          {/* Success Message */}
          <Card>
            <CardContent className="text-center py-8">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100 mb-4">
                <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                Welcome to {companyName}!
              </h3>
              
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                Your email address <span className="font-medium">{email}</span> has been verified successfully. 
                You will be redirected to the login page shortly.
              </p>

              <Link href="/login">
                <Button className="w-full" style={{ backgroundColor: primaryColor }}>
                  Continue to Login
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Footer */}
          <div className="text-center">
            <p className="text-xs text-gray-500">
              Powered by HSA System - Multi-tenant Support Platform
            </p>
            {tenant && (
              <p className="text-xs text-gray-400 mt-1">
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
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8">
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
              className="mx-auto h-12 w-12 rounded-lg flex items-center justify-center text-white font-bold text-xl"
              style={{ backgroundColor: primaryColor }}
            >
              {companyName.charAt(0).toUpperCase()}
            </div>
          )}
          
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900 dark:text-white">
            {verificationStatus === 'expired' ? 'Verification Link Expired' : 'Verification Failed'}
          </h2>
        </div>

        {/* Error Message */}
        <Card>
          <CardContent className="text-center py-8">
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100 mb-4">
              <svg className="h-6 w-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
              {verificationStatus === 'expired' ? 'Link Expired' : 'Verification Failed'}
            </h3>
            
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
              {errorMessage || 'The verification link is invalid or has expired.'}
            </p>

            {verificationStatus === 'expired' && (
              <div className="space-y-4">
                <Input
                  label="Email Address"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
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
                  Resend Verification Email
                </Button>
              </div>
            )}
            
            <div className="mt-4 space-y-2">
              <Link href="/login">
                <Button variant="outline" className="w-full">
                  Back to Login
                </Button>
              </Link>
              
              <p className="text-xs text-gray-500">
                Need help?{' '}
                <Link href="/contact" className="font-medium text-primary hover:text-primary/80">
                  Contact support
                </Link>
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center">
          <p className="text-xs text-gray-500">
            Powered by HSA System - Multi-tenant Support Platform
          </p>
          {tenant && (
            <p className="text-xs text-gray-400 mt-1">
              Tenant: {tenant.name}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
