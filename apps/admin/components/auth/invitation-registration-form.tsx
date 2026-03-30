// =====================================================
// ES INVITATION REGISTRATION FORM
// =====================================================
// React component for invitation-based user registration
// =====================================================

'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, CheckCircle, XCircle, Loader2 } from 'lucide-react'

// Form validation schema
const registrationSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, 'Password must contain uppercase, lowercase, and number'),
  confirmPassword: z.string(),
  invitationCode: z.string().min(1, 'Invitation code is required'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
})

type RegistrationForm = z.infer<typeof registrationSchema>

interface InvitationDetails {
  valid: boolean
  message?: string
  tenant?: {
    id: string
    name: string
    schema_name: string
  }
  role?: string
}

export default function InvitationRegistrationForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isValidating, setIsValidating] = useState(false)
  const [isRegistering, setIsRegistering] = useState(false)
  const [invitationDetails, setInvitationDetails] = useState<InvitationDetails | null>(null)
  const [validationError, setValidationError] = useState<string>('')

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isValid }
  } = useForm<RegistrationForm>({
    resolver: zodResolver(registrationSchema),
    mode: 'onChange'
  })

  const invitationCode = watch('invitationCode')
  const email = watch('email')

  // Pre-fill invitation code from URL
  useEffect(() => {
    const codeFromUrl = searchParams.get('code')
    const emailFromUrl = searchParams.get('email')
    
    if (codeFromUrl) {
      setValue('invitationCode', codeFromUrl)
    }
    if (emailFromUrl) {
      setValue('email', emailFromUrl)
    }
  }, [searchParams, setValue])

  // Validate invitation when code and email are available
  useEffect(() => {
    if (invitationCode && email && invitationCode.length >= 10) {
      validateInvitation()
    }
  }, [invitationCode, email])

  const validateInvitation = async () => {
    if (!invitationCode || !email) return

    setIsValidating(true)
    setValidationError('')

    try {
      const response = await fetch(
        `/api/auth/register/validate-invitation?code=${encodeURIComponent(invitationCode)}&email=${encodeURIComponent(email)}`
      )
      
      const result = await response.json()
      
      if (response.ok) {
        setInvitationDetails(result)
        if (!result.valid) {
          setValidationError(result.message || 'Invalid invitation')
        }
      } else {
        setValidationError(result.error || 'Failed to validate invitation')
        setInvitationDetails(null)
      }
    } catch (error) {
      setValidationError('Failed to validate invitation')
      setInvitationDetails(null)
    } finally {
      setIsValidating(false)
    }
  }

  const onSubmit = async (data: RegistrationForm) => {
    if (!invitationDetails?.valid) {
      setValidationError('Please validate your invitation first')
      return
    }

    setIsRegistering(true)
    setValidationError('')

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          invitationCode: data.invitationCode,
          email: data.email,
          password: data.password,
          name: data.name,
        }),
      })

      const result = await response.json()

      if (response.ok) {
        // Registration successful
        router.push('/auth/registration-success?type=invitation')
      } else {
        setValidationError(result.error || 'Registration failed')
      }
    } catch (error) {
      setValidationError('Registration failed. Please try again.')
    } finally {
      setIsRegistering(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div>
          <div className="mx-auto h-12 w-12 flex items-center justify-center rounded-full bg-primary/10">
            <CheckCircle className="h-6 w-6 text-primary" />
          </div>
          <h2 className="mt-6 text-center text-3xl font-heading font-extrabold text-foreground">
            Complete Your Registration
          </h2>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            You've been invited to join a support team
          </p>
        </div>

        {/* Invitation Status */}
        {invitationCode && email && (
          <div className="rounded-md p-4 border">
            {isValidating ? (
              <div className="flex items-center space-x-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Validating invitation...</span>
              </div>
            ) : invitationDetails?.valid ? (
              <div className="flex items-center space-x-2 text-success">
                <CheckCircle className="h-4 w-4" />
                <div>
                  <span className="font-medium">Valid invitation</span>
                  <p className="text-sm text-muted-foreground">
                    Join <strong>{invitationDetails.tenant?.name}</strong> as {invitationDetails.role}
                  </p>
                </div>
              </div>
            ) : validationError ? (
              <div className="flex items-center space-x-2 text-destructive">
                <XCircle className="h-4 w-4" />
                <span>{validationError}</span>
              </div>
            ) : null}
          </div>
        )}

        <form className="mt-8 space-y-6" onSubmit={handleSubmit(onSubmit)}>
          <div className="space-y-4">
            {/* Invitation Code */}
            <div>
              <label htmlFor="invitationCode" className="sr-only">
                Invitation Code
              </label>
              <input
                {...register('invitationCode')}
                type="text"
                placeholder="Invitation Code"
                className="relative block w-full px-3 py-2 border border-border placeholder-gray-500 text-foreground rounded-md focus:outline-none focus:ring-primary focus:border-primary focus:z-10 sm:text-sm"
              />
              {errors.invitationCode && (
                <p className="mt-1 text-sm text-destructive">{errors.invitationCode.message}</p>
              )}
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="sr-only">
                Email address
              </label>
              <input
                {...register('email')}
                type="email"
                autoComplete="email"
                placeholder="Email address"
                className="relative block w-full px-3 py-2 border border-border placeholder-gray-500 text-foreground rounded-md focus:outline-none focus:ring-primary focus:border-primary focus:z-10 sm:text-sm"
              />
              {errors.email && (
                <p className="mt-1 text-sm text-destructive">{errors.email.message}</p>
              )}
            </div>

            {/* Full Name */}
            <div>
              <label htmlFor="name" className="sr-only">
                Full Name
              </label>
              <input
                {...register('name')}
                type="text"
                autoComplete="name"
                placeholder="Full Name"
                className="relative block w-full px-3 py-2 border border-border placeholder-gray-500 text-foreground rounded-md focus:outline-none focus:ring-primary focus:border-primary focus:z-10 sm:text-sm"
              />
              {errors.name && (
                <p className="mt-1 text-sm text-destructive">{errors.name.message}</p>
              )}
            </div>

            {/* Password */}
            <div className="relative">
              <label htmlFor="password" className="sr-only">
                Password
              </label>
              <input
                {...register('password')}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Password"
                className="relative block w-full px-3 py-2 pe-10 border border-border placeholder-gray-500 text-foreground rounded-md focus:outline-none focus:ring-primary focus:border-primary focus:z-10 sm:text-sm"
              />
              <button
                type="button"
                className="absolute inset-y-0 end-0 pe-3 flex items-center"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
              {errors.password && (
                <p className="mt-1 text-sm text-destructive">{errors.password.message}</p>
              )}
            </div>

            {/* Confirm Password */}
            <div className="relative">
              <label htmlFor="confirmPassword" className="sr-only">
                Confirm Password
              </label>
              <input
                {...register('confirmPassword')}
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Confirm Password"
                className="relative block w-full px-3 py-2 pe-10 border border-border placeholder-gray-500 text-foreground rounded-md focus:outline-none focus:ring-primary focus:border-primary focus:z-10 sm:text-sm"
              />
              <button
                type="button"
                className="absolute inset-y-0 end-0 pe-3 flex items-center"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
              {errors.confirmPassword && (
                <p className="mt-1 text-sm text-destructive">{errors.confirmPassword.message}</p>
              )}
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={!isValid || !invitationDetails?.valid || isRegistering}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-primary-foreground bg-primary hover:bg-primary focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isRegistering ? (
                <Loader2 className="h-4 w-4 animate-spin me-2" />
              ) : null}
              {isRegistering ? 'Creating Account...' : 'Complete Registration'}
            </button>
          </div>

          {/* Password Requirements */}
          <div className="text-xs text-muted-foreground">
            <p className="font-medium mb-1">Password requirements:</p>
            <ul className="space-y-1">
              <li>• At least 8 characters long</li>
              <li>• Contains uppercase and lowercase letters</li>
              <li>• Contains at least one number</li>
            </ul>
          </div>
        </form>
      </div>
    </div>
  )
}
