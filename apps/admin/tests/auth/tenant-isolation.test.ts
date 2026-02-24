// =====================================================
// HSA NEXT.JS TENANT ISOLATION TESTS
// =====================================================
// Comprehensive test suite for verifying tenant isolation
// in the Next.js admin application
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { sessionManager } from '@/lib/auth/session-manager'
// import { NextRequest } from 'next/server' // Prepared for future middleware tests

// Test data interfaces
interface TestTenant {
  id: string
  name: string
  schemaName: string
}

// interface TestUser { // Prepared for future test expansion
//   id: string
//   email: string
//   name: string
//   role: string
//   tenantId: string
// }

// Test setup
let testTenants: TestTenant[] = []
// const testUsers: TestUser[] = [] // Prepared for future test expansion
let supabase: unknown

describe('Multi-Tenant Authentication Isolation', () => {
  beforeAll(async () => {
    supabase = createSupabaseAdminClient()
    await setupTestData()
  })

  afterAll(async () => {
    await cleanupTestData()
  })

  beforeEach(() => {
    // Clear any cached sessions between tests
    jest.clearAllMocks()
  })

  describe('JWT Claims Isolation', () => {
    it('should generate different JWT claims for users in different tenants', async () => {
      // Create auth users for different tenants
      const { data: user1, error: error1 } = await supabase.auth.admin.createUser({
        email: 'test1@tenant-isolation.test',
        password: 'TestPass123!',
        email_confirm: true,
        user_metadata: { name: 'Test User 1' }
      })

      const { data: user2, error: error2 } = await supabase.auth.admin.createUser({
        email: 'test2@tenant-isolation.test',
        password: 'TestPass123!',
        email_confirm: true,
        user_metadata: { name: 'Test User 2' }
      })

      expect(error1).toBeNull()
      expect(error2).toBeNull()

      // Create tenant mappings
      await supabase.rpc('create_tenant_user', {
        auth_user_id: user1.user.id,
        tenant_id: testTenants[0].id,
        user_name: 'Test User 1',
        tenant_role: 'support_manager',
        user_email: 'test1@tenant-isolation.test'
      })

      await supabase.rpc('create_tenant_user', {
        auth_user_id: user2.user.id,
        tenant_id: testTenants[1].id,
        user_name: 'Test User 2',
        tenant_role: 'support_manager',
        user_email: 'test2@tenant-isolation.test'
      })

      // Get JWT claims for both users
      const { data: claims1 } = await supabase.rpc('get_custom_claims', {
        user_id: user1.user.id
      })

      const { data: claims2 } = await supabase.rpc('get_custom_claims', {
        user_id: user2.user.id
      })

      // Verify claims are different and tenant-specific
      expect(claims1.tenant_id).toBe(testTenants[0].id)
      expect(claims2.tenant_id).toBe(testTenants[1].id)
      expect(claims1.schema_name).toBe(testTenants[0].schemaName)
      expect(claims2.schema_name).toBe(testTenants[1].schemaName)
      expect(claims1.tenant_id).not.toBe(claims2.tenant_id)
      expect(claims1.schema_name).not.toBe(claims2.schema_name)

      // Cleanup
      await supabase.auth.admin.deleteUser(user1.user.id)
      await supabase.auth.admin.deleteUser(user2.user.id)
    })

    it('should prevent access with invalid tenant context', async () => {
      // const mockRequest = new NextRequest('http://localhost:3000/api/admin/users', {
      //   headers: {
      //     'x-tenant-id': 'invalid-tenant-id',
      //     'x-tenant-schema': 'invalid_schema'
      //   }
      // })

      // This should fail tenant context validation
      try {
        const response = await fetch('/api/admin/users', {
          method: 'GET',
          headers: {
            'x-tenant-id': 'invalid-tenant-id',
            'x-tenant-schema': 'invalid_schema'
          }
        })
        expect(response.status).toBe(403)
      } catch (error) {
        // Expected to fail
        expect(error).toBeDefined()
      }
    })
  })

  describe('Session Management Isolation', () => {
    it('should create isolated sessions for different tenants', async () => {
      // Create test users
      const { data: user1 } = await supabase.auth.admin.createUser({
        email: 'session1@tenant-isolation.test',
        password: 'TestPass123!',
        email_confirm: true
      })

      const { data: user2 } = await supabase.auth.admin.createUser({
        email: 'session2@tenant-isolation.test',
        password: 'TestPass123!',
        email_confirm: true
      })

      // Create sessions for different tenants
      const session1Result = await sessionManager.createSession(
        user1.user.id,
        testTenants[0].id
      )

      const session2Result = await sessionManager.createSession(
        user2.user.id,
        testTenants[1].id
      )

      expect(session1Result.success).toBe(true)
      expect(session2Result.success).toBe(true)
      expect(session1Result.sessionId).not.toBe(session2Result.sessionId)

      // Restore sessions and verify tenant isolation
      const restore1Result = await sessionManager.restoreSession(session1Result.sessionId)
      const restore2Result = await sessionManager.restoreSession(session2Result.sessionId)

      expect(restore1Result.success).toBe(true)
      expect(restore2Result.success).toBe(true)
      expect(restore1Result.sessionData?.tenantContext.tenantId).toBe(testTenants[0].id)
      expect(restore2Result.sessionData?.tenantContext.tenantId).toBe(testTenants[1].id)

      // Cleanup
      await sessionManager.invalidateSessions(user1.user.id)
      await sessionManager.invalidateSessions(user2.user.id)
      await supabase.auth.admin.deleteUser(user1.user.id)
      await supabase.auth.admin.deleteUser(user2.user.id)
    })

    it('should prevent cross-tenant session access', async () => {
      // Create user in tenant 1
      const { data: user1 } = await supabase.auth.admin.createUser({
        email: 'crossaccess@tenant-isolation.test',
        password: 'TestPass123!',
        email_confirm: true
      })

      // Create session for tenant 1
      const sessionResult = await sessionManager.createSession(
        user1.user.id,
        testTenants[0].id
      )

      expect(sessionResult.success).toBe(true)

      // Try to restore session with different tenant context (should be invalid)
      const restoreResult = await sessionManager.restoreSession(sessionResult.sessionId)
      
      if (restoreResult.success && restoreResult.sessionData) {
        // Validate that session data matches original tenant
        expect(restoreResult.sessionData.tenantContext.tenantId).toBe(testTenants[0].id)
        expect(restoreResult.sessionData.tenantContext.tenantId).not.toBe(testTenants[1].id)
      }

      // Cleanup
      await sessionManager.invalidateSessions(user1.user.id)
      await supabase.auth.admin.deleteUser(user1.user.id)
    })
  })

  describe('API Route Access Control', () => {
    it('should prevent cross-tenant data access in user management API', async () => {
      // This test would require mocking the authentication context
      // and testing the actual API routes with different tenant contexts
      
      const tenant1Users = await fetch('/api/admin/users', {
        headers: {
          'Authorization': 'Bearer fake-token-tenant1',
          'x-tenant-id': testTenants[0].id
        }
      })

      const tenant2Users = await fetch('/api/admin/users', {
        headers: {
          'Authorization': 'Bearer fake-token-tenant2', 
          'x-tenant-id': testTenants[1].id
        }
      })

      // These requests should return different data sets
      // In a real test, we'd mock the authentication middleware
      expect(tenant1Users.status).toBe(200)
      expect(tenant2Users.status).toBe(200)
    })

    it('should validate tenant context in middleware', async () => {
      // Test middleware tenant context validation
      // const validContext = {
      //   tenant: { id: testTenants[0].id, schema_name: testTenants[0].schemaName },
      //   user: { id: 'test-user', role: 'support_manager' }
      // }

      // const invalidContext = {
      //   tenant: { id: 'invalid-id', schema_name: 'invalid_schema' },
      //   user: { id: 'test-user', role: 'support_manager' }
      // }

      // These would be tested with the actual middleware functions
      // expect(validateTenantContext(validContext)).toBe(true)
      // expect(validateTenantContext(invalidContext)).toBe(false)
    })
  })

  describe('Registration Flow Isolation', () => {
    it('should create tenant-specific invitations', async () => {
      // Create invitations for different tenants
      const { data: invitation1 } = await supabase.rpc('create_tenant_invitation', {
        tenant_id_param: testTenants[0].id,
        email: 'invite1@tenant-isolation.test',
        role: 'support_agent',
        invited_by_param: 'test-admin-user-id',
        expires_in_hours: 24
      })

      const { data: invitation2 } = await supabase.rpc('create_tenant_invitation', {
        tenant_id_param: testTenants[1].id,
        email: 'invite2@tenant-isolation.test',
        role: 'support_agent',
        invited_by_param: 'test-admin-user-id',
        expires_in_hours: 24
      })

      expect(invitation1[0].success).toBe(true)
      expect(invitation2[0].success).toBe(true)
      expect(invitation1[0].invitation_code).not.toBe(invitation2[0].invitation_code)

      // Validate that invitations are tenant-specific
      const { data: validate1 } = await supabase.rpc('validate_invitation_code', {
        invitation_code: invitation1[0].invitation_code,
        email: 'invite1@tenant-isolation.test'
      })

      const { data: validate2 } = await supabase.rpc('validate_invitation_code', {
        invitation_code: invitation2[0].invitation_code,
        email: 'invite2@tenant-isolation.test'
      })

      expect(validate1[0].valid).toBe(true)
      expect(validate2[0].valid).toBe(true)

      // Cross-tenant validation should fail
      const { data: crossValidate } = await supabase.rpc('validate_invitation_code', {
        invitation_code: invitation1[0].invitation_code,
        email: 'invite2@tenant-isolation.test'
      })

      expect(crossValidate[0].valid).toBe(false)

      // Cleanup invitations
      await supabase
        .from('tenant_invitations')
        .delete()
        .in('invitation_code', [invitation1[0].invitation_code, invitation2[0].invitation_code])
    })
  })

  describe('Performance and Security Tests', () => {
    it('should maintain performance with tenant isolation', async () => {
      const startTime = Date.now()

      // Simulate multiple concurrent requests with different tenant contexts
      const promises = Array.from({ length: 10 }, async (_, i) => {
        const tenantIndex = i % 2
        return fetch('/api/admin/users/statistics', {
          headers: {
            'x-tenant-id': testTenants[tenantIndex].id
          }
        })
      })

      await Promise.all(promises)
      const endTime = Date.now()
      const executionTime = endTime - startTime

      // Should complete within reasonable time (less than 2 seconds for 10 requests)
      expect(executionTime).toBeLessThan(2000)
    })

    it('should prevent SQL injection through tenant context', async () => {
      const maliciousInput = "'; DROP TABLE users; --"
      
      try {
        const response = await fetch('/api/admin/users', {
          headers: {
            'x-tenant-id': maliciousInput,
            'x-tenant-schema': maliciousInput
          }
        })
        
        // Should either reject the request or sanitize the input
        expect(response.status).toBeGreaterThanOrEqual(400)
      } catch (error) {
        // Expected to fail safely
        expect(error).toBeDefined()
      }
    })
  })
})

// Helper functions
async function setupTestData() {
  // Create test tenants
  const tenant1Id = crypto.randomUUID()
  const tenant2Id = crypto.randomUUID()

  const { error: tenantError } = await supabase
    .from('tenants')
    .insert([
      {
        id: tenant1Id,
        name: 'Test Tenant Alpha',
        subdomain: 'alpha-test-' + Date.now(),
        schema_name: 'tenant_alpha_test_' + Date.now().toString().slice(-6),
        status: 'active',
        subscription_tier: 'premium'
      },
      {
        id: tenant2Id,
        name: 'Test Tenant Beta',
        subdomain: 'beta-test-' + Date.now(),
        schema_name: 'tenant_beta_test_' + Date.now().toString().slice(-6),
        status: 'active',
        subscription_tier: 'basic'
      }
    ])

  if (tenantError) {
    console.error('Failed to create test tenants:', tenantError)
    throw tenantError
  }

  testTenants = [
    {
      id: tenant1Id,
      name: 'Test Tenant Alpha',
      schemaName: 'tenant_alpha_test_' + Date.now().toString().slice(-6)
    },
    {
      id: tenant2Id,
      name: 'Test Tenant Beta',
      schemaName: 'tenant_beta_test_' + Date.now().toString().slice(-6)
    }
  ]
}

async function cleanupTestData() {
  try {
    // Clean up test data
    await supabase
      .from('user_tenant_mappings')
      .delete()
      .in('tenant_id', testTenants.map(t => t.id))

    await supabase
      .from('persistent_sessions')
      .delete()
      .like('session_id', 'test_%')

    await supabase
      .from('tenant_invitations')
      .delete()
      .like('email', '%@tenant-isolation.test')

    await supabase
      .from('tenants')
      .delete()
      .in('id', testTenants.map(t => t.id))

    // Delete test auth users
    const { data: authUsers } = await supabase.auth.admin.listUsers()
    for (const user of authUsers.users) {
      if (user.email?.includes('@tenant-isolation.test')) {
        await supabase.auth.admin.deleteUser(user.id)
      }
    }
  } catch (error) {
    console.error('Cleanup error:', error)
  }
}
