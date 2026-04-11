/**
 * Performance Monitor Tests
 * 
 * Tests the performance monitoring utility to ensure it correctly tracks
 * navigation metrics, phases, cache operations, and provides accurate statistics.
 */

import { PerformanceMonitor } from '@/lib/utils/performance-monitor';

describe('PerformanceMonitor', () => {
  let monitor: PerformanceMonitor;

  beforeEach(() => {
    // Get fresh instance and enable for testing
    monitor = PerformanceMonitor.getInstance();
    monitor.setEnabled(true);
    monitor.clearMetrics();
  });

  afterEach(() => {
    monitor.clearMetrics();
  });

  describe('Navigation Tracking', () => {
    it('should start and end navigation tracking', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      expect(traceId).toBeTruthy();
      expect(traceId).toMatch(/^trace_/);
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics).toBeTruthy();
      expect(metrics?.from).toBe('/dashboard');
      expect(metrics?.to).toBe('/tickets');
      expect(metrics?.duration).toBeGreaterThan(0);
    });

    it('should track multiple navigations', () => {
      const traceId1 = monitor.startNavigation('/dashboard', '/tickets');
      const traceId2 = monitor.startNavigation('/tickets', '/users');
      
      monitor.endNavigation(traceId1);
      monitor.endNavigation(traceId2);
      
      const allMetrics = monitor.getAllMetrics();
      expect(allMetrics).toHaveLength(2);
    });

    it('should calculate navigation duration', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      // Simulate some work
      const start = Date.now();
      while (Date.now() - start < 10) {
        // Wait at least 10ms
      }
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics?.duration).toBeGreaterThanOrEqual(10);
    });
  });

  describe('Phase Tracking', () => {
    it('should track middleware phase', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      monitor.startPhase(traceId, 'middleware');
      // Simulate middleware work
      const start = Date.now();
      while (Date.now() - start < 5) {}
      monitor.endPhase(traceId, 'middleware');
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics?.phases.middleware).toBeTruthy();
      // Be lenient with timing due to system variations
      expect(metrics?.phases.middleware?.duration).toBeGreaterThan(0);
    });

    it('should track all phases independently', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      // Track each phase
      monitor.startPhase(traceId, 'middleware');
      monitor.endPhase(traceId, 'middleware');
      
      monitor.startPhase(traceId, 'providerInit');
      monitor.endPhase(traceId, 'providerInit');
      
      monitor.startPhase(traceId, 'dataFetch');
      monitor.endPhase(traceId, 'dataFetch');
      
      monitor.startPhase(traceId, 'render');
      monitor.endPhase(traceId, 'render');
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics?.phases.middleware).toBeTruthy();
      expect(metrics?.phases.providerInit).toBeTruthy();
      expect(metrics?.phases.dataFetch).toBeTruthy();
      expect(metrics?.phases.render).toBeTruthy();
    });

    it('should handle incomplete phases gracefully', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      monitor.startPhase(traceId, 'middleware');
      // Don't end the phase
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics?.phases.middleware).toBeNull();
    });
  });

  describe('Cache Tracking', () => {
    it('should record cache hits', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      monitor.recordCacheHit(traceId, 'tenant-data');
      monitor.recordCacheHit(traceId, 'user-session');
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics?.cacheHits).toBe(2);
    });

    it('should record cache misses', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      monitor.recordCacheMiss(traceId, 'dashboard-stats');
      monitor.recordCacheMiss(traceId, 'ticket-list');
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics?.cacheMisses).toBe(2);
    });

    it('should track both hits and misses', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      monitor.recordCacheHit(traceId, 'tenant-data');
      monitor.recordCacheMiss(traceId, 'dashboard-stats');
      monitor.recordCacheHit(traceId, 'user-session');
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics?.cacheHits).toBe(2);
      expect(metrics?.cacheMisses).toBe(1);
    });
  });

  describe('Error Tracking', () => {
    it('should record errors during navigation', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      monitor.recordError(traceId, 'middleware', 'Authentication failed');
      monitor.recordError(traceId, 'dataFetch', 'Network timeout');
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics?.errors).toHaveLength(2);
      expect(metrics?.errors[0]).toEqual({
        phase: 'middleware',
        error: 'Authentication failed',
      });
      expect(metrics?.errors[1]).toEqual({
        phase: 'dataFetch',
        error: 'Network timeout',
      });
    });
  });

  describe('Statistics', () => {
    it('should calculate average navigation time', () => {
      // Create multiple navigations with known durations
      const traceId1 = monitor.startNavigation('/a', '/b');
      monitor.endNavigation(traceId1);
      
      const traceId2 = monitor.startNavigation('/b', '/c');
      monitor.endNavigation(traceId2);
      
      const average = monitor.getAverageNavigationTime();
      expect(average).toBeGreaterThan(0);
    });

    it('should identify slow navigations', () => {
      const traceId1 = monitor.startNavigation('/dashboard', '/tickets');
      monitor.endNavigation(traceId1);
      
      const traceId2 = monitor.startNavigation('/tickets', '/users');
      // Simulate slow navigation
      const start = Date.now();
      while (Date.now() - start < 100) {}
      monitor.endNavigation(traceId2);
      
      const slowNavs = monitor.getSlowNavigations(50);
      expect(slowNavs.length).toBeGreaterThan(0);
    });

    it('should calculate cache hit rate', () => {
      const traceId1 = monitor.startNavigation('/a', '/b');
      monitor.recordCacheHit(traceId1);
      monitor.recordCacheHit(traceId1);
      monitor.recordCacheMiss(traceId1);
      monitor.endNavigation(traceId1);
      
      const traceId2 = monitor.startNavigation('/b', '/c');
      monitor.recordCacheHit(traceId2);
      monitor.recordCacheMiss(traceId2);
      monitor.endNavigation(traceId2);
      
      const hitRate = monitor.getCacheHitRate();
      // 3 hits out of 5 total = 60%
      expect(hitRate).toBeCloseTo(60, 0);
    });

    it('should calculate 95th percentile', () => {
      // Create 20 navigations
      for (let i = 0; i < 20; i++) {
        const traceId = monitor.startNavigation(`/page${i}`, `/page${i + 1}`);
        monitor.endNavigation(traceId);
      }
      
      const p95 = monitor.get95thPercentile();
      expect(p95).toBeGreaterThan(0);
    });

    it('should provide comprehensive summary', () => {
      const traceId1 = monitor.startNavigation('/dashboard', '/tickets');
      monitor.recordCacheHit(traceId1);
      monitor.recordCacheMiss(traceId1);
      monitor.endNavigation(traceId1);
      
      const traceId2 = monitor.startNavigation('/tickets', '/users');
      monitor.recordError(traceId2, 'dataFetch', 'Network error');
      monitor.endNavigation(traceId2);
      
      const summary = monitor.getSummary();
      
      expect(summary.totalNavigations).toBe(2);
      expect(summary.averageTime).toBeGreaterThan(0);
      expect(summary.p95Time).toBeGreaterThan(0);
      expect(summary.cacheHitRate).toBeGreaterThanOrEqual(0);
      expect(summary.totalErrors).toBe(1);
    });
  });

  describe('Enable/Disable', () => {
    it('should respect enabled state', () => {
      monitor.setEnabled(false);
      
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      expect(traceId).toBe('');
      
      monitor.endNavigation(traceId);
      
      const metrics = monitor.getMetrics(traceId);
      expect(metrics).toBeNull();
    });

    it('should check enabled state', () => {
      monitor.setEnabled(true);
      expect(monitor.isEnabled()).toBe(true);
      
      monitor.setEnabled(false);
      expect(monitor.isEnabled()).toBe(false);
    });
  });

  describe('Memory Management', () => {
    it('should limit stored metrics to prevent memory issues', () => {
      // Create more than 100 navigations (the default limit)
      for (let i = 0; i < 150; i++) {
        const traceId = monitor.startNavigation(`/page${i}`, `/page${i + 1}`);
        monitor.endNavigation(traceId);
      }
      
      const allMetrics = monitor.getAllMetrics();
      expect(allMetrics.length).toBeLessThanOrEqual(100);
    });

    it('should clear all metrics', () => {
      const traceId1 = monitor.startNavigation('/a', '/b');
      monitor.endNavigation(traceId1);
      
      const traceId2 = monitor.startNavigation('/b', '/c');
      monitor.endNavigation(traceId2);
      
      expect(monitor.getAllMetrics()).toHaveLength(2);
      
      monitor.clearMetrics();
      
      expect(monitor.getAllMetrics()).toHaveLength(0);
    });
  });

  describe('Singleton Pattern', () => {
    it('should return the same instance', () => {
      const instance1 = PerformanceMonitor.getInstance();
      const instance2 = PerformanceMonitor.getInstance();
      
      expect(instance1).toBe(instance2);
    });
  });

  describe('Custom Metrics', () => {
    it('should record custom metrics', () => {
      const traceId = monitor.startNavigation('/dashboard', '/tickets');
      
      // Record custom metric (should not throw)
      expect(() => {
        monitor.recordMetric('Custom Operation', 123.45, traceId);
      }).not.toThrow();
      
      monitor.endNavigation(traceId);
    });
  });
});
