/**
 * React Hook for Performance Monitoring
 * 
 * Provides easy integration with the performance monitor for React components.
 * Automatically tracks component lifecycle and navigation events.
 */

import { useEffect, useRef, useCallback } from 'react';
import { performanceMonitor } from '@/lib/utils/performance-monitor';
import { usePathname } from 'next/navigation';

export interface UsePerformanceMonitorOptions {
  /**
   * Enable automatic navigation tracking
   */
  trackNavigation?: boolean;
  
  /**
   * Track component mount/unmount
   */
  trackComponent?: boolean;
  
  /**
   * Component name for tracking
   */
  componentName?: string;
}

export function usePerformanceMonitor(options: UsePerformanceMonitorOptions = {}) {
  const {
    trackNavigation = false,
    trackComponent = false,
    componentName = 'Unknown',
  } = options;

  const pathname = usePathname();
  const previousPathname = useRef<string | null>(null);
  const currentTraceId = useRef<string | null>(null);
  const componentMountTime = useRef<number>(0);

  // Track navigation changes
  useEffect(() => {
    if (!trackNavigation || !performanceMonitor.isEnabled()) {
      return;
    }

    // If pathname changed, end previous navigation and start new one
    if (previousPathname.current && previousPathname.current !== pathname) {
      if (currentTraceId.current) {
        performanceMonitor.endNavigation(currentTraceId.current);
      }

      const traceId = performanceMonitor.startNavigation(previousPathname.current, pathname);
      currentTraceId.current = traceId;
    }

    previousPathname.current = pathname;
  }, [pathname, trackNavigation]);

  // Track component lifecycle
  useEffect(() => {
    if (!trackComponent || !performanceMonitor.isEnabled()) {
      return;
    }

    componentMountTime.current = performance.now();

    return () => {
      const duration = performance.now() - componentMountTime.current;
      console.log(`[PerformanceMonitor] Component ${componentName} lifetime: ${duration.toFixed(2)}ms`);
    };
  }, [trackComponent, componentName]);

  // Provide methods to manually track phases
  const startPhase = useCallback((phase: 'middleware' | 'providerInit' | 'dataFetch' | 'render') => {
    if (currentTraceId.current) {
      performanceMonitor.startPhase(currentTraceId.current, phase);
    }
  }, []);

  const endPhase = useCallback((phase: 'middleware' | 'providerInit' | 'dataFetch' | 'render') => {
    if (currentTraceId.current) {
      performanceMonitor.endPhase(currentTraceId.current, phase);
    }
  }, []);

  const recordCacheHit = useCallback((key?: string) => {
    if (currentTraceId.current) {
      performanceMonitor.recordCacheHit(currentTraceId.current, key);
    }
  }, []);

  const recordCacheMiss = useCallback((key?: string) => {
    if (currentTraceId.current) {
      performanceMonitor.recordCacheMiss(currentTraceId.current, key);
    }
  }, []);

  const recordError = useCallback((phase: string, error: string) => {
    if (currentTraceId.current) {
      performanceMonitor.recordError(currentTraceId.current, phase, error);
    }
  }, []);

  return {
    traceId: currentTraceId.current,
    startPhase,
    endPhase,
    recordCacheHit,
    recordCacheMiss,
    recordError,
    isEnabled: performanceMonitor.isEnabled(),
  };
}

/**
 * Hook to track data fetching performance
 */
export function useDataFetchTracking(traceId: string | null) {
  const startTime = useRef<number>(0);

  const startFetch = useCallback(() => {
    if (traceId && performanceMonitor.isEnabled()) {
      startTime.current = performance.now();
      performanceMonitor.startPhase(traceId, 'dataFetch');
    }
  }, [traceId]);

  const endFetch = useCallback(() => {
    if (traceId && performanceMonitor.isEnabled()) {
      performanceMonitor.endPhase(traceId, 'dataFetch');
      const duration = performance.now() - startTime.current;
      performanceMonitor.recordMetric('Data Fetch', duration, traceId);
    }
  }, [traceId]);

  return { startFetch, endFetch };
}

/**
 * Hook to get performance summary
 */
export function usePerformanceSummary() {
  const getSummary = useCallback(() => {
    return performanceMonitor.getSummary();
  }, []);

  const getMetrics = useCallback(() => {
    return performanceMonitor.getAllMetrics();
  }, []);

  const clearMetrics = useCallback(() => {
    performanceMonitor.clearMetrics();
  }, []);

  return {
    getSummary,
    getMetrics,
    clearMetrics,
  };
}
