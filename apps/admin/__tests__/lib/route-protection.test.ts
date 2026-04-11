/**
 * Route Protection Optimization Tests
 * 
 * Tests for the optimized route protection logic in middleware
 * Feature: navigation-performance-optimization
 */

import { 
  canAccessRoute, 
  isPublicRoute, 
  findRouteConfig,
  getDefaultPathForRole,
  getUnauthorizedRedirect,
  type UserRole 
} from '@/lib/auth/route-config'

describe('Route Protection Optimizations', () => {
  describe('In-Memory Route Lookups', () => {
    it('should perform exact route lookups in O(1) time', () => {
      // Test exact match performance
      const start = performance.now()
      const config = findRouteConfig('/dashboard')
      const duration = performance.now() - start
      
      expect(config).toBeDefined()
      expect(config?.path).toBe('/dashboard')
      // Should be very fast (< 1ms for in-memory lookup)
      expect(duration).toBeLessThan(1)
    })

    it('should handle prefix matching for nested routes', () => {
      const config = findRouteConfig('/manager-dashboard/settings')
      expect(config).toBeDefined()
      expect(config?.path).toBe('/manager-dashboard')
    })

    it('should return null for unknown routes', () => {
      const config = findRouteConfig('/unknown-route')
      expect(config).toBeNull()
    })
  })

  describe('Public Route Checks', () => {
    it('should quickly identify public routes', () => {
      expect(isPublicRoute('/login')).toBe(true)
      expect(isPublicRoute('/signup')).toBe(true)
      expect(isPublicRoute('/forgot-password')).toBe(true)
      expect(isPublicRoute('/dashboard')).toBe(false)
    })

    it('should use O(1) Set lookup for public routes', () => {
      const start = performance.now()
      isPublicRoute('/login')
      const duration = performance.now() - start
      
      // Should be very fast (< 1ms for Set lookup)
      expect(duration).toBeLessThan(1)
    })
  })

  describe('Role-Based Access Control', () => {
    it('should allow system_admin to access all routes', () => {
      expect(canAccessRoute('system_admin', '/dashboard')).toBe(true)
      expect(canAccessRoute('system_admin', '/tenants')).toBe(true)
      expect(canAccessRoute('system_admin', '/manager-dashboard')).toBe(true)
      expect(canAccessRoute('system_admin', '/agent-dashboard')).toBe(true)
    })

    it('should restrict support_manager access correctly', () => {
      expect(canAccessRoute('support_manager', '/manager-dashboard')).toBe(true)
      expect(canAccessRoute('support_manager', '/tenants')).toBe(false)
      expect(canAccessRoute('support_manager', '/agent-dashboard')).toBe(true)
    })

    it('should restrict support_agent access correctly', () => {
      expect(canAccessRoute('support_agent', '/agent-dashboard')).toBe(true)
      expect(canAccessRoute('support_agent', '/manager-dashboard')).toBe(false)
      expect(canAccessRoute('support_agent', '/tenants')).toBe(false)
    })

    it('should restrict customer access correctly', () => {
      expect(canAccessRoute('customer', '/my-tickets')).toBe(true)
      expect(canAccessRoute('customer', '/dashboard')).toBe(false)
      expect(canAccessRoute('customer', '/agent-dashboard')).toBe(false)
    })

    it('should perform access checks quickly', () => {
      const start = performance.now()
      canAccessRoute('support_manager', '/manager-dashboard')
      const duration = performance.now() - start
      
      // Should be very fast (< 1ms for in-memory lookup)
      expect(duration).toBeLessThan(1)
    })
  })

  describe('Default Path Routing', () => {
    it('should return correct default paths for each role', () => {
      expect(getDefaultPathForRole('system_admin')).toBe('/dashboard')
      expect(getDefaultPathForRole('support_manager')).toBe('/manager-dashboard')
      expect(getDefaultPathForRole('support_agent')).toBe('/agent-dashboard')
      expect(getDefaultPathForRole('customer')).toBe('/my-tickets')
    })

    it('should return login for unknown roles', () => {
      expect(getDefaultPathForRole('unknown' as UserRole)).toBe('/login')
    })
  })

  describe('Unauthorized Redirects', () => {
    it('should redirect to role-appropriate default page', () => {
      expect(getUnauthorizedRedirect('support_manager', '/tenants')).toBe('/manager-dashboard')
      expect(getUnauthorizedRedirect('support_agent', '/manager-dashboard')).toBe('/agent-dashboard')
      expect(getUnauthorizedRedirect('customer', '/dashboard')).toBe('/my-tickets')
    })
  })

  describe('Performance Benchmarks', () => {
    it('should handle 1000 route lookups in under 10ms', () => {
      const start = performance.now()
      
      for (let i = 0; i < 1000; i++) {
        findRouteConfig('/dashboard')
        isPublicRoute('/login')
        canAccessRoute('support_manager', '/manager-dashboard')
      }
      
      const duration = performance.now() - start
      expect(duration).toBeLessThan(10)
    })

    it('should handle concurrent route checks efficiently', () => {
      const routes = [
        '/dashboard',
        '/manager-dashboard',
        '/agent-dashboard',
        '/my-tickets',
        '/tenants',
        '/login',
        '/signup'
      ]
      
      const start = performance.now()
      
      routes.forEach(route => {
        findRouteConfig(route)
        isPublicRoute(route)
      })
      
      const duration = performance.now() - start
      expect(duration).toBeLessThan(5)
    })
  })
})
