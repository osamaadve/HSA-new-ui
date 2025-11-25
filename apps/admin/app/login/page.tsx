'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input, PasswordInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/app/providers'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useToast } from '@/app/providers'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  
  const router = useRouter()
  const searchParams = useSearchParams()
  const returnUrl = searchParams.get('returnUrl') || '/dashboard'
  const error = searchParams.get('error')
  
  const { signIn } = useAuth()
  const { tenant } = useTenant()
  const { logo, companyName, primaryColor } = useTenantBranding()
  const { addToast } = useToast()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!email || !password) {
      addToast({
        type: 'error',
        title: 'Validation Error',
        description: 'Please enter both email and password'
      })
      return
    }

    setLoading(true)

    try {
      const result = await signIn(email, password)
      
      if (result.error) {
        addToast({
          type: 'error',
          title: 'Login Failed',
          description: result.error
        })
      } else {
        addToast({
          type: 'success',
          title: 'Welcome back!',
          description: 'You have been logged in successfully'
        })
        router.push(returnUrl)
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Login Error',
        description: 'An unexpected error occurred. Please try again.'
      })
    } finally {
      setLoading(false)
    }
  }

  // Show error message from URL params
  if (error) {
    const errorMessages = {
      access_denied: 'You do not have access to this tenant',
      session_expired: 'Your session has expired. Please log in again',
      invalid_tenant: 'Invalid tenant or tenant not found'
    }
    
    const errorMessage = errorMessages[error as keyof typeof errorMessages] || 'An error occurred'
    
    // Show error toast on mount
    React.useEffect(() => {
      addToast({
        type: 'error',
        title: 'Access Error',
        description: errorMessage
      })
    }, [error, addToast, errorMessage])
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
            Sign in to your account
          </h2>
          
          {tenant && (
            <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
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

              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <input
                    id="remember-me"
                    name="remember-me"
                    type="checkbox"
                    className="h-4 w-4 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                  <label htmlFor="remember-me" className="ml-2 block text-sm text-gray-900 dark:text-gray-100">
                    Remember me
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
                  <div className="w-full border-t border-gray-300 dark:border-gray-600" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-white dark:bg-gray-800 text-gray-500">
                    Need help?
                  </span>
                </div>
              </div>

              <div className="mt-6 text-center">
                <p className="text-sm text-gray-600 dark:text-gray-400">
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
          <p className="text-xs text-gray-500">
            Powered by HSA System - Multi-tenant Support Platform
          </p>
          {tenant && (
            <p className="text-xs text-gray-400 mt-1">
              Tenant: {tenant.name} ({tenant.mode === 'multi' ? 'Multi-location' : 'Single-location'})
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
