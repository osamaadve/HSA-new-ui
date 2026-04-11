/**
 * SWR Configuration Tests
 * 
 * Tests for SWR configuration presets and utilities.
 */

import {
  swrPresets,
  globalSWRConfig,
  dashboardSWRConfig,
  createSWRKey,
  invalidateSWRPattern,
  getCachedKeys,
  clearSWRCache,
  getSWRCacheStats,
  cacheKeys,
} from '@/lib/swr-config'

describe('SWR Configuration', () => {
  describe('Configuration Presets', () => {
    it('should have dashboard preset with correct settings', () => {
      expect(swrPresets.dashboard).toBeDefined()
      expect(swrPresets.dashboard.dedupingInterval).toBe(30000) // 30 seconds
      expect(swrPresets.dashboard.revalidateOnFocus).toBe(true)
      expect(swrPresets.dashboard.keepPreviousData).toBe(true)
    })

    it('should have static preset with longer cache', () => {
      expect(swrPresets.static).toBeDefined()
      expect(swrPresets.static.dedupingInterval).toBe(300000) // 5 minutes
      expect(swrPresets.static.revalidateOnFocus).toBe(false)
    })

    it('should have realtime preset with short cache', () => {
      expect(swrPresets.realtime).toBeDefined()
      expect(swrPresets.realtime.dedupingInterval).toBe(10000) // 10 seconds
      expect(swrPresets.realtime.refreshInterval).toBe(30000) // 30 seconds polling
    })

    it('should have userSpecific preset', () => {
      expect(swrPresets.userSpecific).toBeDefined()
      expect(swrPresets.userSpecific.dedupingInterval).toBe(60000) // 1 minute
    })

    it('should have noCache preset', () => {
      expect(swrPresets.noCache).toBeDefined()
      expect(swrPresets.noCache.dedupingInterval).toBe(0)
      expect(swrPresets.noCache.keepPreviousData).toBe(false)
    })
  })

  describe('Global Configuration', () => {
    it('should have global SWR config with fetcher', () => {
      expect(globalSWRConfig).toBeDefined()
      expect(globalSWRConfig.fetcher).toBeDefined()
      expect(typeof globalSWRConfig.fetcher).toBe('function')
    })

    it('should have dashboard SWR config', () => {
      expect(dashboardSWRConfig).toBeDefined()
      expect(dashboardSWRConfig.fetcher).toBeDefined()
      expect(dashboardSWRConfig.dedupingInterval).toBe(30000)
    })
  })

  describe('SWR Key Generation', () => {
    it('should create key without parameters', () => {
      const key = createSWRKey('/api/dashboard')
      expect(key).toBe('/api/dashboard')
    })

    it('should create key with parameters', () => {
      const key = createSWRKey('/api/analytics', { range: '7d', team: 'sales' })
      expect(key).toContain('/api/analytics?')
      expect(key).toContain('range=7d')
      expect(key).toContain('team=sales')
    })

    it('should create consistent keys with same parameters', () => {
      const key1 = createSWRKey('/api/data', { b: '2', a: '1' })
      const key2 = createSWRKey('/api/data', { a: '1', b: '2' })
      expect(key1).toBe(key2) // Should be sorted
    })

    it('should handle empty parameters object', () => {
      const key = createSWRKey('/api/dashboard', {})
      expect(key).toBe('/api/dashboard')
    })
  })

  describe('Cache Invalidation', () => {
    let mockCache: Map<string, unknown>

    beforeEach(() => {
      mockCache = new Map()
      mockCache.set('/api/dashboard/agent', 'agent-data')
      mockCache.set('/api/dashboard/manager', 'manager-data')
      mockCache.set('/api/tickets/123', 'ticket-data')
      mockCache.set('/api/tickets/456', 'ticket-data-2')
    })

    it('should invalidate entries matching string pattern', () => {
      invalidateSWRPattern(mockCache, '/api/dashboard/')
      
      expect(mockCache.has('/api/dashboard/agent')).toBe(false)
      expect(mockCache.has('/api/dashboard/manager')).toBe(false)
      expect(mockCache.has('/api/tickets/123')).toBe(true)
      expect(mockCache.has('/api/tickets/456')).toBe(true)
    })

    it('should invalidate entries matching regex pattern', () => {
      invalidateSWRPattern(mockCache, /\/api\/tickets\//)
      
      expect(mockCache.has('/api/dashboard/agent')).toBe(true)
      expect(mockCache.has('/api/dashboard/manager')).toBe(true)
      expect(mockCache.has('/api/tickets/123')).toBe(false)
      expect(mockCache.has('/api/tickets/456')).toBe(false)
    })

    it('should handle complex regex patterns', () => {
      mockCache.set('/api/agent/dashboard', 'data1')
      mockCache.set('/api/manager/dashboard', 'data2')
      
      invalidateSWRPattern(mockCache, /\/api\/(agent|manager)\/dashboard/)
      
      expect(mockCache.has('/api/agent/dashboard')).toBe(false)
      expect(mockCache.has('/api/manager/dashboard')).toBe(false)
      expect(mockCache.has('/api/tickets/123')).toBe(true)
    })
  })

  describe('Cache Key Retrieval', () => {
    let mockCache: Map<string, unknown>

    beforeEach(() => {
      mockCache = new Map()
      mockCache.set('/api/dashboard/agent', 'agent-data')
      mockCache.set('/api/dashboard/manager', 'manager-data')
      mockCache.set('/api/tickets/123', 'ticket-data')
    })

    it('should get all cached keys without pattern', () => {
      const keys = getCachedKeys(mockCache)
      expect(keys).toHaveLength(3)
      expect(keys).toContain('/api/dashboard/agent')
      expect(keys).toContain('/api/dashboard/manager')
      expect(keys).toContain('/api/tickets/123')
    })

    it('should get cached keys matching pattern', () => {
      const keys = getCachedKeys(mockCache, /\/api\/dashboard\//)
      expect(keys).toHaveLength(2)
      expect(keys).toContain('/api/dashboard/agent')
      expect(keys).toContain('/api/dashboard/manager')
    })

    it('should return empty array for non-matching pattern', () => {
      const keys = getCachedKeys(mockCache, /\/api\/users\//)
      expect(keys).toHaveLength(0)
    })
  })

  describe('Cache Clearing', () => {
    it('should clear all cache entries', () => {
      const mockCache = new Map()
      mockCache.set('key1', 'data1')
      mockCache.set('key2', 'data2')
      mockCache.set('key3', 'data3')

      expect(mockCache.size).toBe(3)
      
      clearSWRCache(mockCache)
      
      expect(mockCache.size).toBe(0)
    })
  })

  describe('Cache Statistics', () => {
    it('should provide cache statistics', () => {
      const mockCache = new Map()
      mockCache.set('key1', { data: 'value1' })
      mockCache.set('key2', { data: 'value2' })
      mockCache.set('key3', { data: 'value3' })

      const stats = getSWRCacheStats(mockCache)

      expect(stats.size).toBe(3)
      expect(stats.keys).toHaveLength(3)
      expect(stats.memoryEstimate).toBeGreaterThan(0)
    })

    it('should handle empty cache', () => {
      const mockCache = new Map()
      const stats = getSWRCacheStats(mockCache)

      expect(stats.size).toBe(0)
      expect(stats.keys).toHaveLength(0)
      expect(stats.memoryEstimate).toBe(0)
    })
  })

  describe('Cache Keys Constants', () => {
    it('should have predefined cache keys', () => {
      expect(cacheKeys.agentDashboard).toBe('/api/agent/dashboard')
      expect(cacheKeys.managerDashboard).toBe('/api/manager/dashboard')
      expect(cacheKeys.agentQueue).toBe('/api/agent/queue')
      expect(cacheKeys.tickets).toBe('/api/tickets')
      expect(cacheKeys.notifications).toBe('/api/notifications')
    })

    it('should have cache key functions', () => {
      expect(typeof cacheKeys.managerAnalytics).toBe('function')
      expect(cacheKeys.managerAnalytics('7d')).toBe('/api/manager/analytics?range=7d')
      
      expect(typeof cacheKeys.teamPerformance).toBe('function')
      expect(cacheKeys.teamPerformance('team-123')).toBe('/api/manager/team/team-123/performance')
      expect(cacheKeys.teamPerformance()).toBe('/api/manager/metrics')
    })
  })
})
