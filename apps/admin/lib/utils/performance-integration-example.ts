/**
 * Performance Monitor Integration Example
 * 
 * This file demonstrates how to integrate the performance monitor
 * with various parts of the application.
 * 
 * DO NOT IMPORT THIS FILE - IT'S FOR REFERENCE ONLY
 */

// ============================================
// Example 1: Middleware Integration
// ============================================

/*
import { NextRequest, NextResponse } from 'next/server';
import { performanceMonitor } from '@/lib/utils/performance-monitor';

export async function middleware(req: NextRequest) {
  const traceId = performanceMonitor.startNavigation(
    req.headers.get('referer') || 'unknown',
    req.nextUrl.pathname
  );

  performanceMonitor.startPhase(traceId, 'middleware');

  try {
    // Your middleware logic here
    const response = NextResponse.next();
    
    performanceMonitor.endPhase(traceId, 'middleware');
    
    // Pass trace ID to client via header
    response.headers.set('X-Trace-Id', traceId);
    
    return response;
  } catch (error) {
    performanceMonitor.recordError(traceId, 'middleware', String(error));
    performanceMonitor.endPhase(traceId, 'middleware');
    throw error;
  }
}
*/

// ============================================
// Example 2: Provider Integration
// ============================================

/*
'use client';

import { useEffect, useRef } from 'react';
import { performanceMonitor } from '@/lib/utils/performance-monitor';

export function OptimizedProvider({ children }) {
  const traceIdRef = useRef<string | null>(null);
  const initRef = useRef(false);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    // Get trace ID from header or create new one
    const traceId = document.querySelector('meta[name="trace-id"]')?.getAttribute('content') || 
                    performanceMonitor.startNavigation('unknown', window.location.pathname);
    
    traceIdRef.current = traceId;
    performanceMonitor.startPhase(traceId, 'providerInit');

    // Your initialization logic
    initializeProvider().then(() => {
      performanceMonitor.endPhase(traceId, 'providerInit');
    });
  }, []);

  return <>{children}</>;
}
*/

// ============================================
// Example 3: Data Fetching Integration
// ============================================

/*
'use client';

import { useEffect, useState } from 'react';
import { usePerformanceMonitor } from '@/lib/hooks/use-performance-monitor';

export function DashboardComponent() {
  const [data, setData] = useState(null);
  const { traceId, startPhase, endPhase, recordCacheHit, recordCacheMiss } = 
    usePerformanceMonitor({ trackNavigation: true });

  useEffect(() => {
    async function fetchData() {
      if (!traceId) return;

      startPhase('dataFetch');

      try {
        // Check cache first
        const cached = localStorage.getItem('dashboard-data');
        if (cached) {
          recordCacheHit('dashboard-data');
          setData(JSON.parse(cached));
          endPhase('dataFetch');
          return;
        }

        // Fetch from API
        recordCacheMiss('dashboard-data');
        const response = await fetch('/api/dashboard');
        const result = await response.json();
        
        setData(result);
        localStorage.setItem('dashboard-data', JSON.stringify(result));
        
        endPhase('dataFetch');
      } catch (error) {
        endPhase('dataFetch');
        throw error;
      }
    }

    fetchData();
  }, [traceId]);

  return <div>{data ? 'Loaded' : 'Loading...'}</div>;
}
*/

// ============================================
// Example 4: Cache Manager Integration
// ============================================

/*
import { cacheManager } from '@/lib/utils/cache-manager';
import { performanceMonitor } from '@/lib/utils/performance-monitor';

export async function fetchWithCache(key: string, fetcher: () => Promise<any>) {
  // Get current trace ID from context or create new one
  const traceId = getCurrentTraceId();
  
  // Set trace ID for cache tracking
  cacheManager.setPerformanceTraceId(traceId);
  
  // Use cache manager - hits/misses will be automatically tracked
  const data = await cacheManager.getOrFetch(key, fetcher, 30000);
  
  return data;
}
*/

// ============================================
// Example 5: Navigation Link Integration
// ============================================

/*
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { performanceMonitor } from '@/lib/utils/performance-monitor';

export function PerformanceTrackedLink({ href, children }) {
  const pathname = usePathname();

  const handleClick = () => {
    const traceId = performanceMonitor.startNavigation(pathname, href);
    
    // Store trace ID for the next page to use
    sessionStorage.setItem('current-trace-id', traceId);
  };

  return (
    <Link href={href} onClick={handleClick}>
      {children}
    </Link>
  );
}
*/

// ============================================
// Example 6: Page Component Integration
// ============================================

/*
'use client';

import { useEffect } from 'react';
import { performanceMonitor } from '@/lib/utils/performance-monitor';

export default function TicketsPage() {
  useEffect(() => {
    // Get trace ID from previous navigation
    const traceId = sessionStorage.getItem('current-trace-id');
    
    if (traceId) {
      performanceMonitor.startPhase(traceId, 'render');
      
      // Component is now rendered
      requestAnimationFrame(() => {
        performanceMonitor.endPhase(traceId, 'render');
        performanceMonitor.endNavigation(traceId);
        
        // Clean up
        sessionStorage.removeItem('current-trace-id');
      });
    }
  }, []);

  return <div>Tickets Page</div>;
}
*/

// ============================================
// Example 7: Getting Performance Reports
// ============================================

/*
import { performanceMonitor } from '@/lib/utils/performance-monitor';

// Get summary statistics
const summary = performanceMonitor.getSummary();
console.log('Performance Summary:', {
  totalNavigations: summary.totalNavigations,
  averageTime: `${summary.averageTime.toFixed(2)}ms`,
  p95Time: `${summary.p95Time.toFixed(2)}ms`,
  slowNavigations: summary.slowNavigations,
  cacheHitRate: `${summary.cacheHitRate.toFixed(1)}%`,
  totalErrors: summary.totalErrors,
});

// Get slow navigations
const slowNavs = performanceMonitor.getSlowNavigations(500);
slowNavs.forEach(nav => {
  console.log(`Slow: ${nav.from} → ${nav.to} (${nav.duration.toFixed(2)}ms)`);
  console.log('  Phases:', {
    middleware: nav.phases.middleware?.duration.toFixed(2),
    providerInit: nav.phases.providerInit?.duration.toFixed(2),
    dataFetch: nav.phases.dataFetch?.duration.toFixed(2),
    render: nav.phases.render?.duration.toFixed(2),
  });
});

// Get all metrics for analysis
const allMetrics = performanceMonitor.getAllMetrics();
const csvData = allMetrics.map(m => ({
  from: m.from,
  to: m.to,
  duration: m.duration,
  middleware: m.phases.middleware?.duration || 0,
  providerInit: m.phases.providerInit?.duration || 0,
  dataFetch: m.phases.dataFetch?.duration || 0,
  render: m.phases.render?.duration || 0,
  cacheHits: m.cacheHits,
  cacheMisses: m.cacheMisses,
}));
console.table(csvData);
*/

export {};
