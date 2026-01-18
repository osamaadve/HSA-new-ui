# Performance Monitor

The Performance Monitor utility provides comprehensive tracking and logging of navigation performance metrics in development mode.

## Features

- **Navigation Timing**: Track complete navigation duration from start to finish
- **Phase Breakdown**: Measure time spent in middleware, provider initialization, data fetching, and rendering
- **Cache Tracking**: Monitor cache hits and misses to optimize caching strategies
- **Error Tracking**: Record errors that occur during navigation phases
- **Statistics**: Calculate average times, 95th percentile, and cache hit rates
- **Development Only**: Automatically disabled in production to avoid overhead

## Usage

### Basic Usage

```typescript
import { performanceMonitor } from '@/lib/utils/performance-monitor';

// Start tracking a navigation
const traceId = performanceMonitor.startNavigation('/dashboard', '/tickets');

// Track specific phases
performanceMonitor.startPhase(traceId, 'middleware');
// ... middleware logic
performanceMonitor.endPhase(traceId, 'middleware');

performanceMonitor.startPhase(traceId, 'dataFetch');
// ... data fetching
performanceMonitor.endPhase(traceId, 'dataFetch');

// End navigation tracking
performanceMonitor.endNavigation(traceId);
```

### Using React Hooks

```typescript
import { usePerformanceMonitor } from '@/lib/hooks/use-performance-monitor';

function MyComponent() {
  const { traceId, startPhase, endPhase, recordCacheHit } = usePerformanceMonitor({
    trackNavigation: true,
    trackComponent: true,
    componentName: 'MyComponent',
  });

  useEffect(() => {
    async function fetchData() {
      startPhase('dataFetch');
      try {
        const data = await fetch('/api/data');
        recordCacheHit('api-data');
      } finally {
        endPhase('dataFetch');
      }
    }
    fetchData();
  }, []);

  return <div>...</div>;
}
```

### Cache Integration

The cache manager automatically tracks cache hits and misses when a performance trace is active:

```typescript
import { cacheManager } from '@/lib/utils/cache-manager';
import { performanceMonitor } from '@/lib/utils/performance-monitor';

// Set the current trace ID
const traceId = performanceMonitor.startNavigation('/dashboard', '/tickets');
cacheManager.setPerformanceTraceId(traceId);

// Cache operations will now be tracked
const data = await cacheManager.getOrFetch('key', fetcher, 30000);
// Automatically records cache hit or miss

performanceMonitor.endNavigation(traceId);
```

### Getting Performance Metrics

```typescript
import { performanceMonitor } from '@/lib/utils/performance-monitor';

// Get metrics for a specific trace
const metrics = performanceMonitor.getMetrics(traceId);
console.log(metrics.duration); // Total navigation time
console.log(metrics.phases.middleware?.duration); // Middleware time
console.log(metrics.cacheHits); // Number of cache hits

// Get summary statistics
const summary = performanceMonitor.getSummary();
console.log(summary.averageTime); // Average navigation time
console.log(summary.p95Time); // 95th percentile
console.log(summary.cacheHitRate); // Cache hit rate percentage
console.log(summary.slowNavigations); // Count of navigations > 500ms

// Get slow navigations
const slowNavs = performanceMonitor.getSlowNavigations(500);
slowNavs.forEach(nav => {
  console.log(`Slow navigation: ${nav.from} → ${nav.to} (${nav.duration}ms)`);
});
```

### Visual Display Component

Add the performance monitor display to your app layout:

```typescript
import { PerformanceMonitorDisplay } from '@/components/shared/performance-monitor-display';

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        {children}
        <PerformanceMonitorDisplay />
      </body>
    </html>
  );
}
```

This will show a floating widget in development mode with real-time performance metrics.

## API Reference

### PerformanceMonitor Class

#### Methods

- `startNavigation(from: string, to: string): string` - Start tracking a navigation, returns trace ID
- `endNavigation(traceId: string): void` - End tracking and log metrics
- `startPhase(traceId: string, phase: string): void` - Start tracking a specific phase
- `endPhase(traceId: string, phase: string): void` - End tracking a specific phase
- `recordMetric(name: string, value: number, traceId: string): void` - Record a custom metric
- `recordCacheHit(traceId: string, key?: string): void` - Record a cache hit
- `recordCacheMiss(traceId: string, key?: string): void` - Record a cache miss
- `recordError(traceId: string, phase: string, error: string): void` - Record an error
- `getMetrics(traceId: string): NavigationMetrics | null` - Get metrics for a trace
- `getAllMetrics(): NavigationMetrics[]` - Get all completed metrics
- `getAverageNavigationTime(): number` - Get average navigation time
- `getSlowNavigations(threshold: number): NavigationMetrics[]` - Get navigations exceeding threshold
- `get95thPercentile(): number` - Get 95th percentile navigation time
- `getCacheHitRate(): number` - Get cache hit rate percentage
- `getSummary()` - Get summary statistics
- `clearMetrics(): void` - Clear all stored metrics
- `isEnabled(): boolean` - Check if monitoring is enabled
- `setEnabled(enabled: boolean): void` - Enable or disable monitoring

### NavigationMetrics Interface

```typescript
interface NavigationMetrics {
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
```

## Performance Targets

- **Total Navigation**: < 500ms (95th percentile)
- **Middleware**: < 50ms
- **Provider Init**: < 100ms
- **Data Fetch**: < 200ms
- **Render**: < 150ms
- **Cache Hit Rate**: > 50%

## Console Output

In development mode, the performance monitor logs detailed information:

```
[PerformanceMonitor] Navigation started: /dashboard → /tickets (trace_1234567890_abc123)
[PerformanceMonitor] Cache hit: tenant-data (trace_1234567890_abc123)
[PerformanceMonitor] Cache miss: dashboard-stats (trace_1234567890_abc123)
[PerformanceMonitor] Navigation Complete: /dashboard → /tickets
  Total Duration: 423.45ms
  Phase Breakdown:
    Middleware: 42.12ms
    Provider Init: 87.34ms
    Data Fetch: 156.78ms
    Render: 137.21ms
  Cache Hits: 3
  Cache Misses: 1
```

## Integration Points

The performance monitor integrates with:

1. **Middleware**: Track middleware execution time
2. **Providers**: Track provider initialization time
3. **Cache Manager**: Automatic cache hit/miss tracking
4. **Data Fetching**: Track API call durations
5. **Navigation**: Track route transitions

## Best Practices

1. **Always end navigations**: Make sure to call `endNavigation()` to complete tracking
2. **Use trace IDs**: Pass trace IDs through your call stack to maintain context
3. **Track phases**: Break down navigation into phases for detailed analysis
4. **Monitor in development**: Use the visual display component to spot issues early
5. **Set performance budgets**: Use the metrics to establish and enforce performance budgets
6. **Clear metrics periodically**: Call `clearMetrics()` to prevent memory buildup during long dev sessions

## Troubleshooting

### Metrics not appearing

- Check that `NODE_ENV` is set to `development`
- Verify that monitoring is enabled: `performanceMonitor.isEnabled()`
- Ensure you're calling `endNavigation()` to complete the trace

### High overhead

- The monitor is designed to have < 10ms overhead
- If you see higher overhead, check for excessive `recordMetric()` calls
- Consider reducing the number of tracked phases

### Missing phase data

- Ensure you're calling both `startPhase()` and `endPhase()`
- Verify the trace ID is being passed correctly
- Check that phases are ended before `endNavigation()` is called

## Requirements Validation

This implementation satisfies the following requirements:

- **8.1**: Logs performance metrics to console in development mode
- **8.2**: Tracks slow navigation events (> 500ms threshold)
- **8.3**: Provides breakdown of time spent in each phase
- **8.4**: Monitoring overhead is minimal (< 10ms)
- **8.5**: Aggregates metrics for analysis (averages, percentiles, cache rates)
