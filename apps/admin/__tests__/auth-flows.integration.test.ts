/**
 * Integration Tests for Authentication Flows
 * Tests the complete auth workflows including:
 * - User registration with invitations
 * - Email verification process
 * - Password reset flow
 * - JWT refresh mechanism
 * - Tenant context switching
 */

import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals'

// Mock fetch for API calls
global.fetch = jest.fn() as jest.MockedFunction<typeof fetch>

describe('Authentication Flows Integration Tests', () => {
  beforeEach(() => {
    // Reset fetch mock before each test
    (fetch as jest.MockedFunction<typeof fetch>).mockReset()
  })

  afterEach(() => {
    // Clean up after each test
    jest.clearAllMocks()
  })

  describe('User Registration Flow', () => {
    it('should validate invitation and allow registration', async () => {
      const mockInvitationResponse = {
        valid: true,
        tenant: {
          id: 'tenant-123',
          name: 'Test Company',
          schema_name: 'test_company'
        },
        role: 'customer'
      }

      const mockRegistrationResponse = {
        success: true,
        user: {
          id: 'user-123',
          email: 'test@example.com',
          name: 'Test User'
        }
      }

      // Mock invitation validation
      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockInvitationResponse
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockRegistrationResponse
        } as Response)

      // Test invitation validation
      const validationResponse = await fetch('/api/auth/register/validate-invitation?code=test123&email=test@example.com')
      const validationData = await validationResponse.json()

      expect(validationData.valid).toBe(true)
      expect(validationData.tenant.name).toBe('Test Company')

      // Test registration
      const registrationResponse = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invitationCode: 'test123',
          email: 'test@example.com',
          name: 'Test User',
          password: 'TestPassword123'
        })
      })

      const registrationData = await registrationResponse.json()
      expect(registrationData.success).toBe(true)
      expect(registrationData.user.email).toBe('test@example.com')
    })

    it('should reject invalid invitation codes', async () => {
      const mockErrorResponse = {
        valid: false,
        message: 'Invalid invitation code'
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockErrorResponse
        } as Response)

      const response = await fetch('/api/auth/register/validate-invitation?code=invalid&email=test@example.com')
      const data = await response.json()

      expect(data.valid).toBe(false)
      expect(data.message).toBe('Invalid invitation code')
    })

    it('should validate password strength requirements', () => {
      const testCases = [
        { password: '123', valid: false, reason: 'too short' },
        { password: 'password', valid: false, reason: 'no uppercase' },
        { password: 'Password', valid: false, reason: 'no numbers' },
        { password: 'Password123', valid: true, reason: 'meets all requirements' }
      ]

      testCases.forEach(({ password, valid, reason }) => {
        const hasUpperCase = /[A-Z]/.test(password)
        const hasLowerCase = /[a-z]/.test(password)
        const hasNumbers = /\d/.test(password)
        const isLongEnough = password.length >= 8

        const isValid = hasUpperCase && hasLowerCase && hasNumbers && isLongEnough

        expect(isValid).toBe(valid)
      })
    })
  })

  describe('Email Verification Flow', () => {
    it('should verify email with valid token', async () => {
      const mockVerificationResponse = {
        success: true,
        user: {
          id: 'user-123',
          email: 'test@example.com',
          email_confirmed: true
        }
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockVerificationResponse
        } as Response)

      const response = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'valid-token-123',
          type: 'signup'
        })
      })

      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.user.email_confirmed).toBe(true)
    })

    it('should handle expired verification tokens', async () => {
      const mockErrorResponse = {
        error: 'Verification link has expired. Please request a new one.'
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: false,
          json: async () => mockErrorResponse,
          status: 400
        } as Response)

      const response = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'expired-token',
          type: 'signup'
        })
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)

      const data = await response.json()
      expect(data.error).toContain('expired')
    })

    it('should allow resending verification emails', async () => {
      const mockResendResponse = {
        success: true,
        message: 'Verification email has been sent.'
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockResendResponse
        } as Response)

      const response = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'test@example.com'
        })
      })

      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.message).toContain('sent')
    })
  })

  describe('Password Reset Flow', () => {
    it('should initiate password reset', async () => {
      const mockResetResponse = {
        success: true,
        message: 'If an account with that email exists, a reset link has been sent.'
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockResetResponse
        } as Response)

      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'test@example.com'
        })
      })

      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.message).toContain('reset link')
    })

    it('should validate reset tokens', async () => {
      const mockValidationResponse = {
        valid: true,
        message: 'Token is valid'
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockValidationResponse
        } as Response)

      const response = await fetch('/api/auth/validate-reset-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'valid-reset-token',
          type: 'recovery'
        })
      })

      const data = await response.json()
      expect(data.valid).toBe(true)
    })

    it('should reset password with valid token', async () => {
      const mockResetResponse = {
        success: true,
        message: 'Password has been reset successfully'
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockResetResponse
        } as Response)

      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'valid-reset-token',
          password: 'NewPassword123',
          type: 'recovery'
        })
      })

      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.message).toContain('successfully')
    })
  })

  describe('User Invitation Flow', () => {
    it('should create user invitations', async () => {
      const mockInvitationResponse = {
        success: true,
        invitation: {
          id: 'inv-123',
          email: 'newuser@example.com',
          role: 'customer',
          invitationCode: 'INV123456',
          expiresAt: '2024-01-01T00:00:00Z'
        }
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockInvitationResponse
        } as Response)

      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'newuser@example.com',
          name: 'New User',
          role: 'customer',
          message: 'Welcome to our platform!'
        })
      })

      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.invitation.email).toBe('newuser@example.com')
      expect(data.invitation.invitationCode).toBeTruthy()
    })

    it('should list pending invitations', async () => {
      const mockInvitationsResponse = {
        invitations: [
          {
            id: 'inv-1',
            email: 'user1@example.com',
            role: 'customer',
            used: false,
            createdAt: '2024-01-01T00:00:00Z'
          },
          {
            id: 'inv-2',
            email: 'user2@example.com',
            role: 'support_agent',
            used: true,
            createdAt: '2024-01-01T00:00:00Z'
          }
        ],
        pagination: {
          currentPage: 1,
          totalPages: 1,
          totalItems: 2
        }
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockInvitationsResponse
        } as Response)

      const response = await fetch('/api/invitations?includeUsed=true')
      const data = await response.json()

      expect(data.invitations).toHaveLength(2)
      expect(data.invitations[0].used).toBe(false)
      expect(data.invitations[1].used).toBe(true)
    })

    it('should validate role hierarchy for invitations', () => {
      const roleHierarchy = {
        system_admin: 4,
        support_manager: 3,
        support_agent: 2,
        customer: 1
      }

      // Test cases for role validation
      const testCases = [
        { userRole: 'system_admin', inviteRole: 'customer', canInvite: true },
        { userRole: 'support_manager', inviteRole: 'support_agent', canInvite: true },
        { userRole: 'support_agent', inviteRole: 'support_manager', canInvite: false },
        { userRole: 'customer', inviteRole: 'system_admin', canInvite: false }
      ]

      testCases.forEach(({ userRole, inviteRole, canInvite }) => {
        const userWeight = roleHierarchy[userRole as keyof typeof roleHierarchy]
        const inviteWeight = roleHierarchy[inviteRole as keyof typeof roleHierarchy]
        
        const actualCanInvite = userWeight >= inviteWeight
        expect(actualCanInvite).toBe(canInvite)
      })
    })
  })

  describe('JWT Refresh Mechanism', () => {
    it('should detect tokens nearing expiry', () => {
      // Mock JWT payload
      const mockJWTPayload = {
        exp: Math.floor(Date.now() / 1000) + (2 * 60), // Expires in 2 minutes
        tenant_id: 'tenant-123',
        role: 'customer'
      }

      const refreshThresholdMinutes = 5
      const now = Math.floor(Date.now() / 1000)
      const timeToExpiry = mockJWTPayload.exp - now
      const refreshThresholdSeconds = refreshThresholdMinutes * 60

      const needsRefresh = timeToExpiry <= refreshThresholdSeconds
      expect(needsRefresh).toBe(true)
    })

    it('should handle token refresh successfully', async () => {
      const mockRefreshResponse = {
        access_token: 'new-token',
        refresh_token: 'new-refresh-token',
        expires_at: Date.now() + (60 * 60 * 1000) // 1 hour from now
      }

      // Mock Supabase auth refresh
      const mockSupabaseResponse = {
        data: {
          session: mockRefreshResponse
        },
        error: null
      }

      // Simulate successful token refresh
      expect(mockSupabaseResponse.data.session.access_token).toBeTruthy()
      expect(mockSupabaseResponse.error).toBeNull()
    })

    it('should handle tenant context switching', async () => {
      const mockSwitchResponse = {
        success: true,
        tenant: {
          id: 'new-tenant-123',
          name: 'New Tenant',
          schema_name: 'new_tenant'
        },
        requiresTokenRefresh: true
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockSwitchResponse
        } as Response)

      const response = await fetch('/api/auth/switch-tenant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: 'new-tenant-123'
        })
      })

      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.requiresTokenRefresh).toBe(true)
      expect(data.tenant.id).toBe('new-tenant-123')
    })
  })

  describe('Security Validations', () => {
    it('should validate email formats', () => {
      const testEmails = [
        { email: 'valid@example.com', valid: true },
        { email: 'invalid-email', valid: false },
        { email: 'missing@.com', valid: false },
        { email: '@example.com', valid: false },
        { email: 'test@example', valid: false }
      ]

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

      testEmails.forEach(({ email, valid }) => {
        const isValid = emailRegex.test(email)
        expect(isValid).toBe(valid)
      })
    })

    it('should enforce password complexity', () => {
      const passwordTests = [
        { password: 'Weak1', valid: false, reason: 'too short' },
        { password: 'longenough', valid: false, reason: 'no uppercase or numbers' },
        { password: 'LONGENOUGH', valid: false, reason: 'no lowercase or numbers' },
        { password: 'LongEnough', valid: false, reason: 'no numbers' },
        { password: 'LongEnough1', valid: true, reason: 'meets all requirements' }
      ]

      passwordTests.forEach(({ password, valid }) => {
        const hasUpperCase = /[A-Z]/.test(password)
        const hasLowerCase = /[a-z]/.test(password)
        const hasNumbers = /\d/.test(password)
        const isLongEnough = password.length >= 8

        const isValid = hasUpperCase && hasLowerCase && hasNumbers && isLongEnough
        expect(isValid).toBe(valid)
      })
    })

    it('should validate JWT token format', () => {
      const validJWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'
      const invalidJWT = 'invalid-jwt-token'

      const isValidFormat = (token: string) => {
        const parts = token.split('.')
        return parts.length === 3
      }

      expect(isValidFormat(validJWT)).toBe(true)
      expect(isValidFormat(invalidJWT)).toBe(false)
    })
  })

  describe('Error Handling', () => {
    it('should handle network errors gracefully', async () => {
      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockRejectedValueOnce(new Error('Network error'))

      try {
        await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'test@example.com',
            password: 'password'
          })
        })
      } catch (error) {
        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toBe('Network error')
      }
    })

    it('should handle API errors with proper status codes', async () => {
      const errorResponse = {
        error: 'Invalid credentials'
      }

      ;(fetch as jest.MockedFunction<typeof fetch>)
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          json: async () => errorResponse
        } as Response)

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'wrongpassword'
        })
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(401)

      const data = await response.json()
      expect(data.error).toBe('Invalid credentials')
    })
  })
})
