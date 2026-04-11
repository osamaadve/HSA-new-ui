'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { parseTenantScopedPath } from '@/lib/auth/route-config'

/**
 * Hook to get the current tenant slug from the URL.
 * 
 * Works in two modes:
 * 1. **Platform domain**: Extracts tenant slug from URL path prefix (e.g., /acmecorp/manager-dashboard → 'acmecorp')
 * 2. **Custom domain**: Returns null (no slug in URL — tenant is resolved by middleware from hostname)
 * 
 * Usage:
 *   const { tenantSlug, isCustomDomain } = useTenantSlug()
 *   // tenantSlug: 'acmecorp' | null
 *   // isCustomDomain: true if accessed via custom domain
 * 
 * For generating links:
 *   const href = tenantSlug ? `/${tenantSlug}/manager-dashboard` : '/manager-dashboard'
 */
export function useTenantSlug() {
  const pathname = usePathname()
  const [isCustomDomain, setIsCustomDomain] = useState(false)

  useEffect(() => {
    // Detect custom domain on client side
    if (typeof window !== 'undefined') {
      const hostname = window.location.hostname
      const platformDomain = process.env.NEXT_PUBLIC_DOMAIN || ''
      const isLocal = hostname === 'localhost' || hostname === '127.0.0.1'
      const isVercel = hostname.includes('.vercel.app')
      const isPlatform = hostname === platformDomain || hostname.startsWith('www.')
      
      setIsCustomDomain(!isLocal && !isVercel && !isPlatform && !!platformDomain)
    }
  }, [])

  // On custom domain, no slug in URL — middleware handles tenant resolution via headers
  if (isCustomDomain) {
    return { tenantSlug: null, isCustomDomain: true }
  }

  // On platform domain, extract slug from URL path
  const parsed = parseTenantScopedPath(pathname)
  
  // Also check if we're on a single-segment tenant landing page path
  // e.g., /acmecorp (no sub-path) — this is handled by isTenantLandingPath in middleware
  // For the hook, we only care about multi-segment paths since landing pages don't need this hook
  
  return {
    tenantSlug: parsed?.tenantSlug ?? null,
    isCustomDomain: false,
  }
}

/**
 * Utility to prefix a path with the tenant slug if applicable.
 * Use this in components to generate tenant-aware hrefs.
 * 
 * @param path - Base path like '/manager-dashboard'
 * @param tenantSlug - From useTenantSlug(), or null for custom domains
 * @returns Tenant-prefixed path or plain path
 */
export function tenantHref(path: string, tenantSlug: string | null): string {
  if (!tenantSlug) return path
  return `/${tenantSlug}${path}`
}
