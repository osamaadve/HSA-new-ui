/**
 * Cache Manager Tests
 * 
 * Tests for the cache manager utility with TTL support and SWR pattern.
 */

import { CacheManager } from '@/lib/utils/cache-manager'

describe('CacheManager', () => {
  let cacheManager: CacheManager

  beforeEach(() => {
    cacheManager = CacheManager.getInstance()
    cacheManager.clear()
  })

  afterEach(() => {
    cacheManager.clear()
  })

  describe('Basic Cache Operations', () => {
    it('should store and retrieve data', () => {
      const key = 'test-key'
      const data = { value: 'test-data' }
      const ttl = 1000

      cacheManager.set(key, data, ttl)
      const retrieved = cacheManager.get(key)

      expect(retrieved).toEqual(data)
    })

    it('should return null for non-existent keys', () => {
      const retrieved = cacheManager.get('non-existent')
      expect(retrieved).toBeNull()
    })

    it('should check if key exists', () => {
      const key = 'test-key'
      const data = { value: 'test-data' }
      const ttl = 1000

      expect(cacheManager.has(key)).toBe(false)
      cacheManager.set(key, data, ttl)
      expect(cacheManager.has(key)).toBe(true)
    })

    it('should invalidate specific cache entry', () => {
      const key = 'test-key'
      const data = { value: 'test-data' }
      const ttl = 1000

      cacheManager.set(key, data, ttl)
      expect(cacheManager.has(key)).toBe(true)

      cacheManager.invalidate(key)
      expect(cacheManager.has(key)).toBe(false)
    })

    it('should clear all cache entries', () => {
      cacheManager.set('key1', 'data1', 1000)
      cacheManager.set('key2', 'data2', 1000)
      cacheManager.set('key3', 'data3', 1000)

      expect(cacheManager.getStats().size).toBe(3)

      cacheManager.clear()
      expect(cacheManager.getStats().size).toBe(0)
    })
  })

  describe('TTL and Staleness', () => {
    it('should return data within TTL', () => {
      const key = 'test-key'
      const data = { value: 'test-data' }
      const ttl = 1000 // 1 second

      cacheManager.set(key, data, ttl)
      
      // Should not be stale immediately
      expect(cacheManager.isStale(key)).toBe(false)
      
      // Should still return data
      expect(cacheManager.get(key)).toEqual(data)
    })

    it('should mark data as stale after TTL', async () => {
      const key = 'test-key'
      const data = { value: 'test-data' }
      const ttl = 50 // 50ms

      cacheManager.set(key, data, ttl)
      
      // Wait for TTL to expire
      await new Promise(resolve => setTimeout(resolve, 100))
      
      // Should be stale
      expect(cacheManager.isStale(key)).toBe(true)
      
      // Should still return stale data (for SWR pattern)
      expect(cacheManager.get(key)).toEqual(data)
    })
  })

  describe('Pattern-based Invalidation', () => {
    it('should invalidate entries matching pattern', () => {
      cacheManager.set('/api/dashboard/agent', 'agent-data', 1000)
      cacheManager.set('/api/dashboard/manager', 'manager-data', 1000)
      cacheManager.set('/api/tickets/123', 'ticket-data', 1000)

      // Invalidate all dashboard entries
      cacheManager.invalidatePattern(/\/api\/dashboard\//)

      expect(cacheManager.has('/api/dashboard/agent')).toBe(false)
      expect(cacheManager.has('/api/dashboard/manager')).toBe(false)
      expect(cacheManager.has('/api/tickets/123')).toBe(true)
    })

    it('should handle complex regex patterns', () => {
      cacheManager.set('/api/agent/dashboard', 'data1', 1000)
      cacheManager.set('/api/manager/dashboard', 'data2', 1000)
      cacheManager.set('/api/agent/queue', 'data3', 1000)
      cacheManager.set('/api/manager/analytics', 'data4', 1000)

      // Invalidate all agent endpoints
      cacheManager.invalidatePattern(/\/api\/agent\//)

      expect(cacheManager.has('/api/agent/dashboard')).toBe(false)
      expect(cacheManager.has('/api/agent/queue')).toBe(false)
      expect(cacheManager.has('/api/manager/dashboard')).toBe(true)
      expect(cacheManager.has('/api/manager/analytics')).toBe(true)
    })
  })

  describe('Cache Statistics', () => {
    it('should provide accurate cache statistics', () => {
      cacheManager.set('key1', 'data1', 1000)
      cacheManager.set('key2', 'data2', 2000)
      cacheManager.set('key3', 'data3', 3000)

      const stats = cacheManager.getStats()

      expect(stats.size).toBe(3)
      expect(stats.keys).toEqual(['key1', 'key2', 'key3'])
      expect(stats.entries).toHaveLength(3)
      expect(stats.entries[0]).toHaveProperty('key')
      expect(stats.entries[0]).toHaveProperty('age')
      expect(stats.entries[0]).toHaveProperty('ttl')
      expect(stats.entries[0]).toHaveProperty('stale')
    })

    it('should correctly identify stale entries in stats', async () => {
      cacheManager.set('fresh-key', 'fresh-data', 10000) // 10 seconds
      cacheManager.set('stale-key', 'stale-data', 50) // 50ms

      // Wait for stale-key to expire
      await new Promise(resolve => setTimeout(resolve, 100))

      const stats = cacheManager.getStats()
      const freshEntry = stats.entries.find(e => e.key === 'fresh-key')
      const staleEntry = stats.entries.find(e => e.key === 'stale-key')

      expect(freshEntry?.stale).toBe(false)
      expect(staleEntry?.stale).toBe(true)
    })
  })

  describe('Stale-While-Revalidate Pattern', () => {
    it('should return cached data immediately if not stale', async () => {
      const key = 'test-key'
      const cachedData = { value: 'cached' }
      const ttl = 1000

      cacheManager.set(key, cachedData, ttl)

      const fetcher = jest.fn().mockResolvedValue({ value: 'fresh' })
      const result = await cacheManager.getOrFetch(key, fetcher, ttl)

      // Should return cached data without calling fetcher
      expect(result).toEqual(cachedData)
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('should return stale data and revalidate in background', async () => {
      const key = 'test-key'
      const staleData = { value: 'stale' }
      const freshData = { value: 'fresh' }
      const ttl = 50 // 50ms

      cacheManager.set(key, staleData, ttl)

      // Wait for data to become stale
      await new Promise(resolve => setTimeout(resolve, 100))

      const fetcher = jest.fn().mockResolvedValue(freshData)
      const result = await cacheManager.getOrFetch(key, fetcher, ttl)

      // Should return stale data immediately
      expect(result).toEqual(staleData)

      // Wait for background revalidation
      await new Promise(resolve => setTimeout(resolve, 100))

      // Fetcher should have been called for revalidation
      expect(fetcher).toHaveBeenCalled()

      // Cache should now have fresh data
      expect(cacheManager.get(key)).toEqual(freshData)
    })

    it('should fetch fresh data if no cache exists', async () => {
      const key = 'test-key'
      const freshData = { value: 'fresh' }
      const ttl = 1000

      const fetcher = jest.fn().mockResolvedValue(freshData)
      const result = await cacheManager.getOrFetch(key, fetcher, ttl)

      // Should fetch and return fresh data
      expect(result).toEqual(freshData)
      expect(fetcher).toHaveBeenCalled()

      // Should cache the result
      expect(cacheManager.get(key)).toEqual(freshData)
    })

    it('should handle fetcher errors gracefully', async () => {
      const key = 'test-key'
      const ttl = 1000

      const fetcher = jest.fn().mockRejectedValue(new Error('Fetch failed'))

      await expect(cacheManager.getOrFetch(key, fetcher, ttl)).rejects.toThrow('Fetch failed')
      expect(fetcher).toHaveBeenCalled()
    })

    it('should not trigger duplicate revalidations', async () => {
      const key = 'test-key'
      const staleData = { value: 'stale' }
      const freshData = { value: 'fresh' }
      const ttl = 50

      cacheManager.set(key, staleData, ttl)

      // Wait for data to become stale
      await new Promise(resolve => setTimeout(resolve, 100))

      const fetcher = jest.fn().mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve(freshData), 200))
      )

      // Make multiple concurrent requests
      const promise1 = cacheManager.getOrFetch(key, fetcher, ttl)
      const promise2 = cacheManager.getOrFetch(key, fetcher, ttl)
      const promise3 = cacheManager.getOrFetch(key, fetcher, ttl)

      const [result1, result2, result3] = await Promise.all([promise1, promise2, promise3])

      // All should return stale data
      expect(result1).toEqual(staleData)
      expect(result2).toEqual(staleData)
      expect(result3).toEqual(staleData)

      // Wait for revalidation to complete
      await new Promise(resolve => setTimeout(resolve, 300))

      // Fetcher should only be called once (no duplicate revalidations)
      expect(fetcher).toHaveBeenCalledTimes(1)
    })
  })

  describe('Singleton Pattern', () => {
    it('should return the same instance', () => {
      const instance1 = CacheManager.getInstance()
      const instance2 = CacheManager.getInstance()

      expect(instance1).toBe(instance2)
    })

    it('should share cache across instances', () => {
      const instance1 = CacheManager.getInstance()
      const instance2 = CacheManager.getInstance()

      instance1.set('shared-key', 'shared-data', 1000)

      expect(instance2.get('shared-key')).toBe('shared-data')
    })
  })
})
