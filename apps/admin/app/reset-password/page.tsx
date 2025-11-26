'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useToast } from '@/app/providers'

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [validatingToken, setValidatingToken] = useState(true)
  const [tokenValid, setTokenValid] = useState(false)
  const [resetComplete, setResetComplete] = useState(false)
  
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const type = searchParams.get('type')
  
  const { tenant } = useTenant()
  const { logo, companyName, primaryColor } = useTenantBranding()
  const { addToast } = useToast()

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
        addToast({
          type: 'error',
          title: 'Invalid Reset Link',
          description: data.message || 'This reset link is invalid or has expired.'
        })
      }
    } catch (error) {
      setTokenValid(false)
      addToast({
        type: 'error',
        title: 'Validation Failed',
        description: 'Failed to validate reset link. Please try again.'
      })
    } finally {
      setValidatingToken(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Validation
    if (!password || !confirmPassword) {
      addToast({
        type: 'error',
        title: 'Validation Error',
        description: 'Please fill in both password fields'
      })
      return
    }

    if (password !== confirmPassword) {
      addToast({
        type: 'error',
        title: 'Password Mismatch',
        description: 'Passwords do not match'
      })
      return
    }

    if (password.length < 8) {
      addToast({
        type: 'error',
        title: 'Password Too Short',
        description: 'Password must be at least 8 characters long'
      })
      return
    }

    // Check password complexity
    const hasUpperCase = /[A-Z]/.test(password)
    const hasLowerCase = /[a-z]/.test(password)
    const hasNumbers = /\d/.test(password)
    
    if (!hasUpperCase || !hasLowerCase || !hasNumbers) {
      addToast({
        type: 'error',
        title: 'Password Too Weak',
        description: 'Password must contain uppercase, lowercase, and numbers'
      })
      return
    }

    setLoading(true)

    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          token, 
          password,
          type 
        }),
      })

      const result = await response.json()
      
      if (response.ok && result.success) {
        setResetComplete(true)
        addToast({
          type: 'success',
          title: 'Password Reset Successful',
          description: 'Your password has been updated successfully.'
        })
      } else {
        addToast({
          type: 'error',
          title: 'Reset Failed',
          description: result.error || 'Failed to reset password. Please try again.'
        })
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Reset Error',
        description: 'An unexpected error occurred. Please try again.'
      })
    } finally {
      setLoading(false)
    }
  }

  // Show loading state while validating token
  if (validatingToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <Card className="w-full max-w-md">
          <CardContent className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Validating reset link...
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
              Password Reset Complete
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
                Password Updated Successfully
              </h3>
              
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                Your password has been updated. You can now sign in with your new password.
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

  // Show error if token is invalid
  if (!tokenValid) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-8">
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
              Invalid Reset Link
            </h2>
          </div>

          <Card>
            <CardContent className="text-center py-8">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100 mb-4">
                <svg className="h-6 w-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                Reset Link Expired
              </h3>
              
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                This password reset link is invalid or has expired. 
                Please request a new reset link.
              </p>

              <div className="space-y-3">
                <Link href="/forgot-password">
                  <Button className="w-full" style={{ backgroundColor: primaryColor }}>
                    Request New Reset Link
                  </Button>
                </Link>
                
                <Link href="/login">
                  <Button variant="outline" className="w-full">
                    Back to Login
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
            Reset Your Password
          </h2>
          
          <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
            Enter your new password below
          </p>
        </div>

        {/* Reset Form */}
        <Card>
          <CardHeader>
            <CardTitle>Create New Password</CardTitle>
            <CardDescription>
              Choose a strong password for your account
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <PasswordInput
                label="New Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter new password"
                required
                autoComplete="new-password"
                minLength={8}
                helpText="Password must be at least 8 characters with uppercase, lowercase, and numbers"
              />

              <PasswordInput
                label="Confirm New Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your new password"
                required
                autoComplete="new-password"
              />

              {/* Password Strength Indicator */}
              {password && (
                <div className="space-y-2">
                  <div className="text-sm text-gray-600 dark:text-gray-400">
                    Password Requirements:
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className={`flex items-center space-x-2 ${password.length >= 8 ? 'text-green-600' : 'text-gray-400'}`}>
                      <div className={`w-2 h-2 rounded-full ${password.length >= 8 ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span>At least 8 characters</span>
                    </div>
                    <div className={`flex items-center space-x-2 ${/[A-Z]/.test(password) ? 'text-green-600' : 'text-gray-400'}`}>
                      <div className={`w-2 h-2 rounded-full ${/[A-Z]/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span>One uppercase letter</span>
                    </div>
                    <div className={`flex items-center space-x-2 ${/[a-z]/.test(password) ? 'text-green-600' : 'text-gray-400'}`}>
                      <div className={`w-2 h-2 rounded-full ${/[a-z]/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span>One lowercase letter</span>
                    </div>
                    <div className={`flex items-center space-x-2 ${/\d/.test(password) ? 'text-green-600' : 'text-gray-400'}`}>
                      <div className={`w-2 h-2 rounded-full ${/\d/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span>One number</span>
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
                Update Password
              </Button>
            </form>

            {/* Footer Links */}
            <div className="mt-6 text-center">
              <Link 
                href="/login" 
                className="text-sm font-medium text-primary hover:text-primary/80"
              >
                ← Back to Login
              </Link>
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
