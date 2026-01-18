/**
 * Performance Monitor Utility
 * 
 * Tracks and logs navigation performance metrics in development mode.
 * Provides breakdown by phase (middleware, providers, data fetch, render)
 * and tracks cache hits/misses.
 * 
 * Requirements: 8.1, 8.2, 8.3, 8.4, 8.5
 */

export interface NavigationPhase {
  start: number;
  end: number;
  duration: number;
}

export interface NavigationMetrics {
  traceId: string;
  from: string;
  to: string;
  startTime: number;
  endTime: number;
  duration: number;
  phases: {
    middleware: NavigationPhase | null;
    providerInit: NavigationPhase | null;
    dataFetch: NavigationPhase | null;
    render: NavigationPhase | null;
  };
  cacheHits: number;
  cacheMisses: number;
  errors: Array<{ phase: string; error: string }>;
}

interface ActiveTrace {
  traceId: string;
  from: string;
  to: string;
  startTime: number;
  phases: {
    middleware: { start: number; end?: number } | null;
    providerInit: { start: number; end?: number } | null;
    dataFetch: { start: number; end?: number } | null;
    render: { start: number; end?: number } | null;
  };
  cacheHits: number;
  cacheMisses: number;
  errors: Array<{ phase: string; error: string }>;
}

export class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private activeTraces: Map<string, ActiveTrace>;
  private completedMetrics: NavigationMetrics[];
  private enabled: boolean;
  private maxStoredMetrics: number = 100;

  private constructor() {
    this.activeTraces = new Map();
    this.completedMetrics = [];
    // Only enable in development mode
    this.enabled = process.env.NODE_ENV === 'development';
  }

  /**
   * Get singleton instance of PerformanceMonitor
   */
  static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  /**
   * Check if monitoring is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Enable or disable monitoring
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /**
   * Start tracking a navigation
   * Returns a unique trace ID for this navigation
   */
  startNavigation(from: string, to: string): string {
    if (!this.enabled) {
      return '';
    }

    const traceId = this.generateTraceId();
    const startTime = this.getTimestamp();

    this.activeTraces.set(traceId, {
      traceId,
      from,
      to,
      startTime,
      phases: {
        middleware: null,
        providerInit: null,
        dataFetch: null,
        render: null,
      },
      cacheHits: 0,
      cacheMisses: 0,
      errors: [],
    });

    if (this.enabled) {
      console.log(`[PerformanceMonitor] Navigation started: ${from} → ${to} (${traceId})`);
    }

    return traceId;
  }

  /**
   * End tracking a navigation
   */
  endNavigation(traceId: string): void {
    if (!this.enabled || !traceId) {
      return;
    }

    const trace = this.activeTraces.get(traceId);
    if (!trace) {
      console.warn(`[PerformanceMonitor] No active trace found for ID: ${traceId}`);
      return;
    }

    const endTime = this.getTimestamp();
    const duration = endTime - trace.startTime;

    // Build completed metrics
    const metrics: NavigationMetrics = {
      traceId: trace.traceId,
      from: trace.from,
      to: trace.to,
      startTime: trace.startTime,
      endTime,
      duration,
      phases: {
        middleware: this.finalizePhase(trace.phases.middleware),
        providerInit: this.finalizePhase(trace.phases.providerInit),
        dataFetch: this.finalizePhase(trace.phases.dataFetch),
        render: this.finalizePhase(trace.phases.render),
      },
      cacheHits: trace.cacheHits,
      cacheMisses: trace.cacheMisses,
      errors: trace.errors,
    };

    // Store completed metrics
    this.completedMetrics.push(metrics);
    
    // Limit stored metrics to prevent memory issues
    if (this.completedMetrics.length > this.maxStoredMetrics) {
      this.completedMetrics.shift();
    }

    // Remove from active traces
    this.activeTraces.delete(traceId);

    // Log metrics in development
    if (this.enabled) {
      this.logMetrics(metrics);
    }
  }

  /**
   * Start a specific phase of navigation
   */
  startPhase(traceId: string, phase: keyof NavigationMetrics['phases']): void {
    if (!this.enabled || !traceId) {
      return;
    }

    const trace = this.activeTraces.get(traceId);
    if (!trace) {
      return;
    }

    trace.phases[phase] = {
      start: this.getTimestamp(),
    };
  }

  /**
   * End a specific phase of navigation
   */
  endPhase(traceId: string, phase: keyof NavigationMetrics['phases']): void {
    if (!this.enabled || !traceId) {
      return;
    }

    const trace = this.activeTraces.get(traceId);
    if (!trace || !trace.phases[phase]) {
      return;
    }

    const phaseData = trace.phases[phase];
    if (phaseData) {
      phaseData.end = this.getTimestamp();
    }
  }

  /**
   * Record a metric value
   */
  recordMetric(name: string, value: number, traceId: string): void {
    if (!this.enabled || !traceId) {
      return;
    }

    if (this.enabled) {
      console.log(`[PerformanceMonitor] ${name}: ${value.toFixed(2)}ms (${traceId})`);
    }
  }

  /**
   * Record a cache hit
   */
  recordCacheHit(traceId: string, key?: string): void {
    if (!this.enabled || !traceId) {
      return;
    }

    const trace = this.activeTraces.get(traceId);
    if (trace) {
      trace.cacheHits++;
      if (this.enabled && key) {
        console.log(`[PerformanceMonitor] Cache hit: ${key} (${traceId})`);
      }
    }
  }

  /**
   * Record a cache miss
   */
  recordCacheMiss(traceId: string, key?: string): void {
    if (!this.enabled || !traceId) {
      return;
    }

    const trace = this.activeTraces.get(traceId);
    if (trace) {
      trace.cacheMisses++;
      if (this.enabled && key) {
        console.log(`[PerformanceMonitor] Cache miss: ${key} (${traceId})`);
      }
    }
  }

  /**
   * Record an error during navigation
   */
  recordError(traceId: string, phase: string, error: string): void {
    if (!this.enabled || !traceId) {
      return;
    }

    const trace = this.activeTraces.get(traceId);
    if (trace) {
      trace.errors.push({ phase, error });
      if (this.enabled) {
        console.error(`[PerformanceMonitor] Error in ${phase}: ${error} (${traceId})`);
      }
    }
  }

  /**
   * Get metrics for a specific trace
   */
  getMetrics(traceId: string): NavigationMetrics | null {
    return this.completedMetrics.find(m => m.traceId === traceId) || null;
  }

  /**
   * Get all completed metrics
   */
  getAllMetrics(): NavigationMetrics[] {
    return [...this.completedMetrics];
  }

  /**
   * Get average navigation time across all completed navigations
   */
  getAverageNavigationTime(): number {
    if (this.completedMetrics.length === 0) {
      return 0;
    }

    const total = this.completedMetrics.reduce((sum, m) => sum + m.duration, 0);
    return total / this.completedMetrics.length;
  }

  /**
   * Get navigations that exceeded a threshold
   */
  getSlowNavigations(threshold: number): NavigationMetrics[] {
    return this.completedMetrics.filter(m => m.duration > threshold);
  }

  /**
   * Get 95th percentile navigation time
   */
  get95thPercentile(): number {
    if (this.completedMetrics.length === 0) {
      return 0;
    }

    const sorted = [...this.completedMetrics]
      .map(m => m.duration)
      .sort((a, b) => a - b);

    const index = Math.ceil(sorted.length * 0.95) - 1;
    return sorted[index] || 0;
  }

  /**
   * Get cache hit rate
   */
  getCacheHitRate(): number {
    if (this.completedMetrics.length === 0) {
      return 0;
    }

    const totalHits = this.completedMetrics.reduce((sum, m) => sum + m.cacheHits, 0);
    const totalMisses = this.completedMetrics.reduce((sum, m) => sum + m.cacheMisses, 0);
    const total = totalHits + totalMisses;

    if (total === 0) {
      return 0;
    }

    return (totalHits / total) * 100;
  }

  /**
   * Clear all stored metrics
   */
  clearMetrics(): void {
    this.completedMetrics = [];
    this.activeTraces.clear();
  }

  /**
   * Get summary statistics
   */
  getSummary(): {
    totalNavigations: number;
    averageTime: number;
    p95Time: number;
    slowNavigations: number;
    cacheHitRate: number;
    totalErrors: number;
  } {
    return {
      totalNavigations: this.completedMetrics.length,
      averageTime: this.getAverageNavigationTime(),
      p95Time: this.get95thPercentile(),
      slowNavigations: this.getSlowNavigations(500).length,
      cacheHitRate: this.getCacheHitRate(),
      totalErrors: this.completedMetrics.reduce((sum, m) => sum + m.errors.length, 0),
    };
  }

  // =====================================================
  // PRIVATE HELPER METHODS
  // =====================================================

  private generateTraceId(): string {
    return `trace_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  private getTimestamp(): number {
    // Use performance.now() if available (browser), otherwise Date.now()
    if (typeof performance !== 'undefined' && performance.now) {
      return performance.now();
    }
    return Date.now();
  }

  private finalizePhase(phase: { start: number; end?: number } | null): NavigationPhase | null {
    if (!phase || phase.end === undefined) {
      return null;
    }

    return {
      start: phase.start,
      end: phase.end,
      duration: phase.end - phase.start,
    };
  }

  private logMetrics(metrics: NavigationMetrics): void {
    console.group(`[PerformanceMonitor] Navigation Complete: ${metrics.from} → ${metrics.to}`);
    console.log(`Total Duration: ${metrics.duration.toFixed(2)}ms`);
    
    console.group('Phase Breakdown:');
    if (metrics.phases.middleware) {
      console.log(`  Middleware: ${metrics.phases.middleware.duration.toFixed(2)}ms`);
    }
    if (metrics.phases.providerInit) {
      console.log(`  Provider Init: ${metrics.phases.providerInit.duration.toFixed(2)}ms`);
    }
    if (metrics.phases.dataFetch) {
      console.log(`  Data Fetch: ${metrics.phases.dataFetch.duration.toFixed(2)}ms`);
    }
    if (metrics.phases.render) {
      console.log(`  Render: ${metrics.phases.render.duration.toFixed(2)}ms`);
    }
    console.groupEnd();

    console.log(`Cache Hits: ${metrics.cacheHits}`);
    console.log(`Cache Misses: ${metrics.cacheMisses}`);
    
    if (metrics.errors.length > 0) {
      console.group('Errors:');
      metrics.errors.forEach(err => {
        console.error(`  ${err.phase}: ${err.error}`);
      });
      console.groupEnd();
    }

    console.groupEnd();
  }
}

// Export singleton instance
export const performanceMonitor = PerformanceMonitor.getInstance();
