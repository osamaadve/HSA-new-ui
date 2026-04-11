'use client'

/**
 * Lazy-loaded Recharts components
 * 
 * This wrapper reduces initial bundle size by ~45KB gzipped.
 * Charts are loaded on-demand when first rendered.
 */

import dynamic from 'next/dynamic'
import { Skeleton } from '@/components/ui/skeleton'

// Chart loading placeholder
const ChartSkeleton = () => (
  <div className="flex h-[300px] w-full items-center justify-center">
    <Skeleton className="h-full w-full rounded-lg" />
  </div>
)

// Lazy load chart components with loading skeletons
export const LazyAreaChart = dynamic(
  () => import('@/components/charts/area-chart').then((mod) => ({ default: mod.AreaChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)

export const LazyBarChart = dynamic(
  () => import('@/components/charts/bar-chart').then((mod) => ({ default: mod.BarChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)

export const LazyLineChart = dynamic(
  () => import('@/components/charts/line-chart').then((mod) => ({ default: mod.LineChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)

export const LazyPieChart = dynamic(
  () => import('@/components/charts/pie-chart').then((mod) => ({ default: mod.PieChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)

// Dashboard-specific chart components
export const LazyResponseTimeChart = dynamic(
  () => import('@/components/dashboard/response-time-chart').then((mod) => ({ default: mod.ResponseTimeChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)

export const LazyTenantDistributionChart = dynamic(
  () => import('@/components/dashboard/tenant-distribution-chart').then((mod) => ({ default: mod.TenantDistributionChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)

export const LazyTicketTrendsChart = dynamic(
  () => import('@/components/dashboard/ticket-trends-chart').then((mod) => ({ default: mod.TicketTrendsChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)

export const LazyUserGrowthChart = dynamic(
  () => import('@/components/dashboard/user-growth-chart').then((mod) => ({ default: mod.UserGrowthChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)

export const LazySLATrendsChart = dynamic(
  () => import('@/components/dashboard/sla-trends-chart').then((mod) => ({ default: mod.SLATrendsChart })),
  { 
    ssr: false,
    loading: ChartSkeleton
  }
)
