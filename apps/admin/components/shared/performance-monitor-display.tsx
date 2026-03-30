'use client';

/**
 * Performance Monitor Display Component
 * 
 * Displays performance metrics in development mode.
 * Shows navigation times, cache hit rates, and phase breakdowns.
 */

import { useEffect, useState } from 'react';
import { performanceMonitor } from '@/lib/utils/performance-monitor';
import { usePerformanceSummary } from '@/lib/hooks/use-performance-monitor';

export function PerformanceMonitorDisplay() {
  const { getSummary } = usePerformanceSummary();
  const [summary, setSummary] = useState<ReturnType<typeof getSummary> | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Only show in development
    if (process.env.NODE_ENV !== 'development' || !performanceMonitor.isEnabled()) {
      return;
    }

    // Update summary every 2 seconds
    const interval = setInterval(() => {
      setSummary(getSummary());
    }, 2000);

    return () => clearInterval(interval);
  }, [getSummary]);

  // Don't render in production
  if (process.env.NODE_ENV !== 'development' || !performanceMonitor.isEnabled()) {
    return null;
  }

  if (!isVisible) {
    return (
      <button
        onClick={() => setIsVisible(true)}
        className="fixed bottom-4 end-4 bg-blue-600 text-primary-foreground px-3 py-2 rounded-lg shadow-card-soft text-xs font-mono hover:bg-blue-700 z-50"
        title="Show Performance Metrics"
      >
        📊 Perf
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 end-4 bg-foreground text-primary-foreground p-4 rounded-lg shadow-elevated max-w-md z-50 font-mono text-xs">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-bold text-sm">Performance Monitor</h3>
        <button
          onClick={() => setIsVisible(false)}
          className="text-muted-foreground hover:text-primary-foreground"
        >
          ✕
        </button>
      </div>

      {summary && summary.totalNavigations > 0 ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-muted-foreground">Total Navigations</div>
              <div className="text-lg font-bold">{summary.totalNavigations}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Avg Time</div>
              <div className={`text-lg font-bold ${summary.averageTime < 500 ? 'text-green-400' : 'text-yellow-400'}`}>
                {summary.averageTime.toFixed(0)}ms
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-muted-foreground">P95 Time</div>
              <div className={`text-lg font-bold ${summary.p95Time < 500 ? 'text-green-400' : 'text-red-400'}`}>
                {summary.p95Time.toFixed(0)}ms
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Slow (&gt;500ms)</div>
              <div className="text-lg font-bold text-red-400">{summary.slowNavigations}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-muted-foreground">Cache Hit Rate</div>
              <div className={`text-lg font-bold ${summary.cacheHitRate > 50 ? 'text-green-400' : 'text-yellow-400'}`}>
                {summary.cacheHitRate.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Errors</div>
              <div className={`text-lg font-bold ${summary.totalErrors === 0 ? 'text-green-400' : 'text-red-400'}`}>
                {summary.totalErrors}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-foreground/70">
            <div className="text-muted-foreground mb-1">Performance Target</div>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-foreground/70 rounded-full h-2">
                <div
                  className={`h-2 rounded-full ${summary.p95Time < 500 ? 'bg-green-400' : 'bg-red-400'}`}
                  style={{ width: `${Math.min((summary.p95Time / 500) * 100, 100)}%` }}
                />
              </div>
              <span className="text-muted-foreground">500ms</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-muted-foreground text-center py-4">
          No navigation data yet
        </div>
      )}
    </div>
  );
}
