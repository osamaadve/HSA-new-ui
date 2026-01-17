# Design Document: Navigation Performance Optimization

## Overview

This design document outlines the architecture and implementation strategy for optimizing navigation performance in the HSA Admin Dashboard. The current implementation suffers from multiple performance bottlenecks that cause 2-3 second navigation delays. This design addresses these issues through middleware optimization, session management improvements, provider restructuring, and intelligent caching strategies.

### Current Performance Issues

1. **Middleware Overhead**: Every request (including static assets) creates a Supabase client and performs authentication checks
2. **Excessive Token Refreshes**: Session manager checks every minute, multiple provider instances run simultaneously
3. **Redundant Database Queries**: Tenant lookups occur on every navigation without caching
4. **Provider Initialization Cascade**: Multiple useEffect hooks trigger simultaneous API calls
5. **No Caching Strategy**: Dashboard data refetches on every navigation
6. **Blocking Operations**: Synchronous operations block the main thread during navigation

### Performance Goals

- **Primary Goal**: Reduce navigation time from 2-3 seconds to under 500ms (95th percentile)
- **Secondary Goals**:
  - Reduce middleware execution time to under 50ms
  - Eliminate redundant API calls during navigation
  - Implement effective caching with 30-second TTL
  - Provide immediate visual feedback (under 100ms)

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Browser Request                          │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                  Middleware (Optimized)                      │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ 1. Early Return for Static Assets (no Supabase)     │  │
│  │ 2. Skip Auth on Public Pages without Cookies        │  │
│  │ 3. Cached Tenant Lookup (Request-Scoped)            │  │
│  │ 4. Fast Route Protection (In-Memory)                │  │
│  └──────────────────────────────────────────────────────┘  │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                   Provider Tree (Lazy)                       │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ Supabase (Singleton)                                 │  │
│  │   ↓                                                  │  │
│  │ CSRF (Eager)                                         │  │
│  │   ↓                                                  │  │
│  │ Theme (Inline Script)                                │  │
│  │   ↓                                                  │  │
│  │ Auth (Optimized - No Refresh on Mount)              │  │
│  │   ↓                                                  │  │
│  │ Tenant (Static from Headers)                        │  │
│  │   ↓                                                  │  │
│  │ Notifications (Lazy - After First Paint)            │  │
│  └──────────────────────────────────────────────────────┘  │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                  Page Component                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ - Uses Cached Data (SWR Pattern)                    │  │
│  │ - Shows Loading States Immediately                  │  │
│  │ - Defers Non-Critical Data Fetching                 │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Component Interaction Flow

```mermaid
sequenceDiagram
    participant User
    participant Browser
    participant Middleware
    participant Providers
    participant Page
    participant Cache
    participant API

    User->>Browser: Click Navigation Link
    Browser->>Browser: Show Loading (< 100ms)
    Browser->>Middleware: Request Page
    
    alt Static Asset
        Middleware-->>Browser: Return Immediately
    else Authenticated Route
        Middleware->>Cache: Check Tenant Cache
        alt Cache Hit
            Cache-->>Middleware: Return Cached Tenant
        else Cache Miss
            Middleware->>API: Fetch Tenant
            API-->>Middleware: Tenant Data
            Middleware->>Cache: Store in Cache
        end
        Middleware->>Middleware: Fast Route Check (In-Memory)
        Middleware-->>Browser: Response with Headers
    end
    
    Browser->>Providers: Initialize (if needed)
    Providers->>Cache: Check Session Cache
    alt Cache Valid
        Cache-->>Providers: Return Cached Session
    else Cache Expired
        Providers->>API: Refresh Session
        API-->>Providers: New Session
        Providers->>Cache: Update Cache
    end
    
    Providers->>Page: Render
    Page->>Cache: Check Data Cache
    alt Cache Hit
        Cache-->>Page: Return Cached Data
        Page->>User: Show Content (< 500ms)
        Page->>API: Revalidate in Background
    else Cache Miss
        Page->>API: Fetch Data
        API-->>Page: Data
        Page->>Cache: Store in Cache
        Page->>User: Show Content
    end
```

## Components and Interfaces

### 1. Optimized Middleware

**Purpose**: Minimize middleware execution time while maintaining security

**Key Optimizations**:
- Early return for static assets before creating Supabase client
- Skip token refresh on public pages without session cookies
- Request-scoped tenant caching
- In-memory route configuration lookups

**Interface**:
```typescript
// Middleware execution should complete in < 50ms for most requests
export async function middleware(req: NextRequest): Promise<NextResponse>

// Fast path detection
function isStaticAsset(pathname: string): boolean
function isPublicAuthPage(pathname: string): boolean
function hasSessionCookie(req: NextRequest): boolean

// Request-scoped caching
class RequestCache {
  private cache: Map<string, any>
  get<T>(key: string): T | undefined
  set<T>(key: string, value: T): void
  clear(): void
}
```

### 2. Session Manager (Optimized)

**Purpose**: Manage session lifecycle with minimal performance impact

**Key Changes**:
- Increase check interval from 1 minute to 5 minutes
- Implement 30-second session info cache
- Add 5-second debounce for refresh attempts
- Prevent multiple monitoring instances
- Skip monitoring on public pages

**Interface**:
```typescript
export class SessionManager {
  // Configuration
  private static readonly CHECK_INTERVAL = 5 * 60 * 1000 // 5 minutes
  private static readonly CACHE_DURATION = 30 * 1000 // 30 seconds
  private static readonly REFRESH_DEBOUNCE = 5000 // 5 seconds
  
  // State management
  private isMonitoring: boolean
  private lastRefreshAttempt: number
  private cachedSession: { data: any; timestamp: number } | null
  
  // Core methods
  startMonitoring(): void
  stopMonitoring(): void
  getSessionInfo(): Promise<SessionInfo | null> // Returns cached if < 30s old
  refreshSession(): Promise<boolean> // Debounced
  
  // Singleton pattern
  static getInstance(): SessionManager
}
```

### 3. Provider Optimization

**Purpose**: Reduce provider initialization overhead

**Key Changes**:
- Lazy load non-critical providers (Notifications, Toast)
- Prevent auth provider from triggering refresh on mount
- Coordinate useEffect hooks to prevent duplicate calls
- Use inline script for theme to prevent FOUC

**Interface**:
```typescript
// Lazy-loaded providers
const NotificationToastProvider = dynamic(
  () => import("@/components/realtime/notification-toast-provider"),
  { ssr: false, loading: () => null }
)

const Toaster = dynamic(
  () => import("@/components/ui/toaster"),
  { ssr: false, loading: () => null }
)

// Auth provider with optimized initialization
export function AuthProvider({ children }: { children: ReactNode }) {
  const [initialized, setInitialized] = useState(false)
  const initRef = useRef(false)
  
  useEffect(() => {
    // Prevent duplicate initialization
    if (initRef.current) return
    initRef.current = true
    
    // Get session without triggering refresh
    getInitialSession()
  }, [])
}
```

### 4. Cache Manager

**Purpose**: Implement intelligent caching for API responses

**Strategy**: Stale-While-Revalidate (SWR) pattern

**Interface**:
```typescript
export class CacheManager {
  private cache: Map<string, CacheEntry>
  
  // Cache entry structure
  interface CacheEntry {
    data: any
    timestamp: number
    ttl: number
    revalidating: boolean
  }
  
  // Core methods
  get<T>(key: string): T | null
  set<T>(key: string, data: T, ttl: number): void
  invalidate(key: string): void
  invalidatePattern(pattern: RegExp): void
  
  // SWR pattern
  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttl: number
  ): Promise<T>
}

// Usage in components
const { data, isLoading, revalidate } = useSWR(
  '/api/dashboard/stats',
  fetcher,
  { revalidateOnFocus: false, dedupingInterval: 30000 }
)
```

### 5. Performance Monitor

**Purpose**: Track and log navigation performance metrics

**Interface**:
```typescript
export class PerformanceMonitor {
  // Metric tracking
  startNavigation(from: string, to: string): string // Returns trace ID
  endNavigation(traceId: string): void
  recordMetric(name: string, value: number, traceId: string): void
  
  // Metric types
  interface NavigationMetrics {
    traceId: string
    from: string
    to: string
    startTime: number
    endTime: number
    duration: number
    phases: {
      middleware: number
      providerInit: number
      dataFetch: number
      render: number
    }
    cacheHits: number
    cacheMisses: number
  }
  
  // Reporting
  getMetrics(traceId: string): NavigationMetrics
  getAverageNavigationTime(): number
  getSlowNavigations(threshold: number): NavigationMetrics[]
}

// Usage
const monitor = PerformanceMonitor.getInstance()
const traceId = monitor.startNavigation('/dashboard', '/tickets')
// ... navigation happens
monitor.endNavigation(traceId)
```

## Data Models

### Session Cache Entry

```typescript
interface SessionCacheEntry {
  session: {
    user: User
    access_token: string
    refresh_token: string
    expires_at: number
  }
  timestamp: number
  ttl: number
}
```

### Tenant Cache Entry

```typescript
interface TenantCacheEntry {
  tenant: {
    id: string
    name: string
    schema_name: string
    mode: 'single' | 'multi'
    subscription_tier: string
    settings: Record<string, any>
    features: Record<string, any>
    limits: Record<string, any>
  }
  timestamp: number
  ttl: number
}
```

### Performance Trace

```typescript
interface PerformanceTrace {
  traceId: string
  route: {
    from: string
    to: string
  }
  timing: {
    start: number
    end: number
    duration: number
  }
  phases: {
    middleware: { start: number; end: number; duration: number }
    providerInit: { start: number; end: number; duration: number }
    dataFetch: { start: number; end: number; duration: number }
    render: { start: number; end: number; duration: number }
  }
  cache: {
    hits: string[]
    misses: string[]
  }
  errors: Array<{ phase: string; error: string }>
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Navigation Performance Threshold
*For any* navigation from one route to another, the total navigation time should be less than 500ms for 95% of requests
**Validates: Requirements 1.1**

### Property 2: Static Asset Fast Path
*For any* request to a static asset (images, CSS, JS, fonts), the middleware should return immediately without creating a Supabase client
**Validates: Requirements 2.1, 4.1**

### Property 3: Session Check Rate Limiting
*For any* time window of 5 minutes, the session monitoring system should perform at most one session validity check
**Validates: Requirements 3.1**

### Property 4: Session Cache Validity
*For any* session info request within 30 seconds of the previous request, the system should return cached data without making an API call
**Validates: Requirements 2.4, 3.3**

### Property 5: Token Refresh Debouncing
*For any* sequence of token refresh attempts within 5 seconds, only the first attempt should execute
**Validates: Requirements 2.5, 3.4**

### Property 6: Singleton Session Monitoring
*For any* number of component mounts, only one session monitoring instance should be active
**Validates: Requirements 3.2**

### Property 7: Public Page Optimization
*For any* public page request without session cookies, the system should skip token refresh attempts
**Validates: Requirements 2.2, 3.5**

### Property 8: Route Check Performance
*For any* route access check, the system should use in-memory lookups without database queries
**Validates: Requirements 4.2**

### Property 9: Tenant Cache Reuse
*For any* navigation within the same request context, tenant data should be fetched at most once
**Validates: Requirements 2.3, 6.2**

### Property 10: Provider Initialization Coordination
*For any* provider tree initialization, duplicate API calls should be prevented through coordination
**Validates: Requirements 5.3**

### Property 11: Cache TTL Enforcement
*For any* cached data with TTL of N seconds, requests within N seconds should return cached data
**Validates: Requirements 6.1**

### Property 12: Stale-While-Revalidate Pattern
*For any* cached data access after TTL expiration, stale data should be returned immediately while revalidation happens in the background
**Validates: Requirements 6.3**

### Property 13: Loading Indicator Responsiveness
*For any* navigation action, a loading indicator should appear within 100ms
**Validates: Requirements 1.3, 7.1**

### Property 14: Navigation Deduplication
*For any* sequence of navigation requests to the same route while navigation is in progress, only the first request should execute
**Validates: Requirements 7.3**

### Property 15: Performance Metric Logging
*For any* navigation in development mode, performance metrics should be logged to the console
**Validates: Requirements 8.1**

### Property 16: Monitoring Overhead Limit
*For any* navigation with performance monitoring enabled, the monitoring overhead should be less than 10ms
**Validates: Requirements 8.4**

## Error Handling

### Middleware Errors

**Strategy**: Fail fast and redirect appropriately

```typescript
try {
  // Middleware logic
} catch (error) {
  console.error('Middleware error:', error)
  
  // Don't retry - redirect to error page
  const url = req.nextUrl.clone()
  url.pathname = '/error'
  url.searchParams.set('code', 'middleware_error')
  return NextResponse.redirect(url)
}
```

### Session Refresh Errors

**Strategy**: Clear stale session and redirect to login

```typescript
try {
  const { data, error } = await supabase.auth.refreshSession()
  if (error) throw error
} catch (error) {
  console.error('Session refresh failed:', error)
  
  // Clear stale session
  await supabase.auth.signOut()
  
  // Redirect to login
  router.push('/login?error=session_expired')
}
```

### Cache Errors

**Strategy**: Fall back to direct fetch

```typescript
try {
  const cached = cache.get(key)
  if (cached) return cached
} catch (error) {
  console.warn('Cache error, falling back to fetch:', error)
}

// Always fall back to direct fetch
return await fetcher()
```

### Data Fetch Errors

**Strategy**: Show error state, allow retry

```typescript
try {
  const data = await fetchData()
  return { data, error: null }
} catch (error) {
  console.error('Data fetch error:', error)
  return {
    data: null,
    error: {
      message: 'Failed to load data',
      retry: () => fetchData()
    }
  }
}
```

## Testing Strategy

### Unit Testing

**Focus**: Individual optimization functions

**Test Cases**:
- Static asset detection logic
- Session cache TTL validation
- Debounce function behavior
- Route configuration lookups
- Cache key generation

**Tools**: Jest, React Testing Library

### Property-Based Testing

**Focus**: Universal properties across all inputs

**Library**: fast-check (JavaScript property-based testing)

**Configuration**: Minimum 100 iterations per property

**Test Structure**:
```typescript
import fc from 'fast-check'

describe('Navigation Performance Properties', () => {
  it('Property 1: Navigation completes within 500ms', () => {
    fc.assert(
      fc.asyncProperty(
        fc.record({
          from: fc.webUrl(),
          to: fc.webUrl()
        }),
        async ({ from, to }) => {
          const start = performance.now()
          await navigateTo(to)
          const duration = performance.now() - start
          
          return duration < 500
        }
      ),
      { numRuns: 100 }
    )
  })
})
```

### Integration Testing

**Focus**: End-to-end navigation flows

**Test Cases**:
- Complete navigation from dashboard to tickets
- Navigation with cache hits vs misses
- Navigation with and without authentication
- Navigation error scenarios

**Tools**: Playwright, Cypress

### Performance Testing

**Focus**: Measure actual performance improvements

**Metrics**:
- Time to Interactive (TTI)
- First Contentful Paint (FCP)
- Largest Contentful Paint (LCP)
- Total Blocking Time (TBT)

**Tools**: Lighthouse, WebPageTest, Chrome DevTools Performance

**Benchmarks**:
```typescript
describe('Performance Benchmarks', () => {
  it('should complete navigation in under 500ms', async () => {
    const metrics = await measureNavigation('/dashboard', '/tickets')
    expect(metrics.duration).toBeLessThan(500)
  })
  
  it('should show loading indicator within 100ms', async () => {
    const metrics = await measureLoadingIndicator()
    expect(metrics.timeToShow).toBeLessThan(100)
  })
})
```

### Load Testing

**Focus**: Performance under concurrent load

**Scenarios**:
- 10 concurrent users navigating
- 50 concurrent users navigating
- 100 concurrent users navigating

**Tools**: k6, Artillery

**Success Criteria**:
- 95th percentile < 500ms
- 99th percentile < 1000ms
- No memory leaks
- No rate limiting errors

## Implementation Notes

### Critical Path Optimizations

1. **Middleware**: Must be optimized first as it affects all requests
2. **Session Manager**: Second priority as it runs continuously
3. **Provider Tree**: Third priority as it affects initial load
4. **Caching**: Fourth priority as it affects subsequent navigations

### Backward Compatibility

All optimizations maintain backward compatibility:
- Existing API contracts unchanged
- Provider interfaces remain the same
- Component usage patterns unchanged
- Only internal implementation optimized

### Monitoring and Rollback

- Feature flags for each optimization
- Performance metrics tracked in production
- Rollback plan for each optimization
- A/B testing capability for validation

### Future Enhancements

- Service Worker for offline caching
- Prefetching for predicted navigation
- Route-based code splitting
- Progressive hydration
- Streaming SSR for faster TTFB
