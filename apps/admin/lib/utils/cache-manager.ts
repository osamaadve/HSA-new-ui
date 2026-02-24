/**
 * Cache Manager Utility
 * 
 * Provides a centralized caching layer with TTL support and cache invalidation.
 * Implements the foundation for the stale-while-revalidate pattern.
 * Integrates with performance monitoring to track cache hits and misses.
 */

export interface CacheEntry<T = unknown> {
  data: T;
  timestamp: number;
  ttl: number;
  revalidating: boolean;
}

export class CacheManager {
  private static instance: CacheManager;
  private cache: Map<string, CacheEntry>;
  private performanceTraceId: string | null = null;

  private constructor() {
    this.cache = new Map();
  }

  /**
   * Get singleton instance of CacheManager
   */
  static getInstance(): CacheManager {
    if (!CacheManager.instance) {
      CacheManager.instance = new CacheManager();
    }
    return CacheManager.instance;
  }

  /**
   * Set the current performance trace ID for tracking cache operations
   */
  setPerformanceTraceId(traceId: string | null): void {
    this.performanceTraceId = traceId;
  }

  /**
   * Record cache hit with performance monitor
   */
  private recordCacheHit(key: string): void {
    if (this.performanceTraceId && typeof window !== 'undefined') {
      // Dynamically import to avoid circular dependencies
      import('./performance-monitor').then(({ performanceMonitor }) => {
        performanceMonitor.recordCacheHit(this.performanceTraceId!, key);
      }).catch(() => {
        // Silently fail if performance monitor not available
      });
    }
  }

  /**
   * Record cache miss with performance monitor
   */
  private recordCacheMiss(key: string): void {
    if (this.performanceTraceId && typeof window !== 'undefined') {
      // Dynamically import to avoid circular dependencies
      import('./performance-monitor').then(({ performanceMonitor }) => {
        performanceMonitor.recordCacheMiss(this.performanceTraceId!, key);
      }).catch(() => {
        // Silently fail if performance monitor not available
      });
    }
  }

  /**
   * Get cached data if available and not expired
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      this.recordCacheMiss(key);
      return null;
    }

    const now = Date.now();
    const age = now - entry.timestamp;

    // Return data if within TTL
    if (age < entry.ttl) {
      this.recordCacheHit(key);
      return entry.data as T;
    }

    // Data is stale but can be returned for SWR pattern
    this.recordCacheHit(key);
    return entry.data as T;
  }

  /**
   * Check if cached data is stale (expired but still available)
   */
  isStale(key: string): boolean {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return false;
    }

    const now = Date.now();
    const age = now - entry.timestamp;

    return age >= entry.ttl;
  }

  /**
   * Check if cache entry exists
   */
  has(key: string): boolean {
    return this.cache.has(key);
  }

  /**
   * Set cached data with TTL
   */
  set<T>(key: string, data: T, ttl: number): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
      revalidating: false,
    });
  }

  /**
   * Mark cache entry as revalidating
   */
  setRevalidating(key: string, revalidating: boolean): void {
    const entry = this.cache.get(key);
    if (entry) {
      entry.revalidating = revalidating;
    }
  }

  /**
   * Check if cache entry is currently revalidating
   */
  isRevalidating(key: string): boolean {
    const entry = this.cache.get(key);
    return entry?.revalidating ?? false;
  }

  /**
   * Invalidate a specific cache entry
   */
  invalidate(key: string): void {
    this.cache.delete(key);
  }

  /**
   * Invalidate all cache entries matching a pattern
   */
  invalidatePattern(pattern: RegExp): void {
    const keysToDelete: string[] = [];
    
    // Convert iterator to array to avoid downlevelIteration requirement
    const keys = Array.from(this.cache.keys());
    for (const key of keys) {
      if (pattern.test(key)) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.cache.delete(key));
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    size: number;
    keys: string[];
    entries: Array<{ key: string; age: number; ttl: number; stale: boolean }>;
  } {
    const now = Date.now();
    const entries: Array<{ key: string; age: number; ttl: number; stale: boolean }> = [];

    // Convert iterator to array to avoid downlevelIteration requirement
    const cacheEntries = Array.from(this.cache.entries());
    for (const [key, entry] of cacheEntries) {
      const age = now - entry.timestamp;
      entries.push({
        key,
        age,
        ttl: entry.ttl,
        stale: age >= entry.ttl,
      });
    }

    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
      entries,
    };
  }

  /**
   * Get or fetch data with SWR pattern
   * Returns cached data immediately if available (even if stale),
   * and triggers revalidation in the background if needed
   */
  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttl: number
  ): Promise<T> {
    const cached = this.get<T>(key);
    const isStale = this.isStale(key);
    const isRevalidating = this.isRevalidating(key);

    // If we have cached data and it's not stale, return it
    if (cached !== null && !isStale) {
      // Cache hit already recorded in get()
      return cached;
    }

    // If we have stale data and not already revalidating, return stale data
    // and trigger background revalidation
    if (cached !== null && isStale && !isRevalidating) {
      this.setRevalidating(key, true);
      
      // Revalidate in background
      fetcher()
        .then(data => {
          this.set(key, data, ttl);
          this.setRevalidating(key, false);
        })
        .catch(error => {
          console.error(`Background revalidation failed for key: ${key}`, error);
          this.setRevalidating(key, false);
        });

      // Cache hit already recorded in get()
      return cached;
    }

    // If we have stale data and already revalidating, just return stale data
    if (cached !== null && isRevalidating) {
      // Cache hit already recorded in get()
      return cached;
    }

    // No cached data, fetch fresh
    this.recordCacheMiss(key);
    this.setRevalidating(key, true);
    try {
      const data = await fetcher();
      this.set(key, data, ttl);
      this.setRevalidating(key, false);
      return data;
    } catch (error) {
      this.setRevalidating(key, false);
      throw error;
    }
  }
}

// Export singleton instance
export const cacheManager = CacheManager.getInstance();
