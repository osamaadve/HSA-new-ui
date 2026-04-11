'use client'

import { useEffect, useState, useRef } from 'react'
import { useTenant } from '@/lib/tenant-context'

/**
 * Tenant landing page palette shape returned by /api/tenant/branding-palette
 */
interface TenantPalette {
  primary: string | null
  secondary: string | null
  accent: string | null
  background: string | null
}

// In-memory cache to avoid refetching on every mount
const paletteCache = new Map<string, { palette: TenantPalette | null; timestamp: number }>()
const PALETTE_CACHE_TTL = 5 * 60 * 1000 // 5 minutes

/**
 * TenantBrandingOverride
 * 
 * Layer 3 branding: Overrides platform CSS variables with the tenant's
 * landing page color palette when a tenant user is logged in.
 * Only overrides brand identity (primary, secondary, accent) — NOT the
 * full design system layers (backgrounds, surfaces, borders, text),
 * which remain platform-controlled.
 * 
 * Must be rendered AFTER BrandingCssInjector so its variables take precedence.
 * 
 * Fetches from /api/tenant/branding-palette which reads landing_page_configs:
 *   - color_primary   → --brand-primary, --primary (HSL), --primary-50..900
 *   - color_secondary → --brand-secondary, --secondary (HSL), --secondary-50..900
 *   - color_accent    → --brand-accent, --accent (HSL), --accent-50..900
 */
export function TenantBrandingOverride() {
  const { tenant } = useTenant()
  const [palette, setPalette] = useState<TenantPalette | null>(null)
  const fetchedForTenantRef = useRef<string | null>(null)

  // Fetch landing page palette from API
  useEffect(() => {
    if (!tenant?.id) {
      setPalette(null)
      fetchedForTenantRef.current = null
      return
    }

    // Skip if already fetched for this tenant
    if (fetchedForTenantRef.current === tenant.id) return

    // Check cache first
    const cached = paletteCache.get(tenant.id)
    if (cached && Date.now() - cached.timestamp < PALETTE_CACHE_TTL) {
      setPalette(cached.palette)
      fetchedForTenantRef.current = tenant.id
      return
    }

    const controller = new AbortController()

    fetch('/api/tenant/branding-palette', { signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data) {
          const p = data.palette as TenantPalette | null
          paletteCache.set(tenant.id, { palette: p, timestamp: Date.now() })
          setPalette(p)
          fetchedForTenantRef.current = tenant.id
        }
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          console.error('Failed to fetch tenant branding palette:', err)
        }
      })

    return () => controller.abort()
  }, [tenant?.id])

  // Apply palette as CSS variable overrides
  useEffect(() => {
    if (!palette) return

    const root = document.documentElement

    // Platform default colors — only override if tenant has custom colors
    const PLATFORM_PRIMARY = '#7038BE'
    const PLATFORM_SECONDARY = '#42C4BE'
    const PLATFORM_ACCENT = '#4F5BD5'

    const hasPrimary = palette.primary && palette.primary !== PLATFORM_PRIMARY
    const hasSecondary = palette.secondary && palette.secondary !== PLATFORM_SECONDARY
    const hasAccent = palette.accent && palette.accent !== PLATFORM_ACCENT

    if (!hasPrimary && !hasSecondary && !hasAccent) return

    // Helper: Convert hex to HSL (same as BrandingCssInjector)
    const hexToHsl = (hex: string) => {
      if (!hex) return '0 0% 50%'
      hex = hex.replace('#', '')
      if (hex.length !== 6) return '0 0% 50%'
      const r = parseInt(hex.substring(0, 2), 16) / 255
      const g = parseInt(hex.substring(2, 4), 16) / 255
      const b = parseInt(hex.substring(4, 6), 16) / 255
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      let h = 0, s = 0
      const l = (max + min) / 2
      if (max !== min) {
        const d = max - min
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
        switch (max) {
          case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break
          case g: h = ((b - r) / d + 2) / 6; break
          case b: h = ((r - g) / d + 4) / 6; break
        }
      }
      return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`
    }

    // Helper: Generate 10-step color scale from HSL
    const generateColorScale = (primaryHsl: string) => {
      const [h, s, l] = primaryHsl.split(' ').map(v => parseFloat(v.replace('%', '')))
      return {
        50: `${h} ${s}% ${Math.min(95, l + 45)}%`,
        100: `${h} ${Math.max(5, s - 10)}% ${Math.min(90, l + 35)}%`,
        200: `${h} ${Math.max(10, s - 5)}% ${Math.min(85, l + 25)}%`,
        300: `${h} ${s}% ${Math.min(75, l + 15)}%`,
        400: `${h} ${s}% ${Math.min(65, l + 5)}%`,
        500: `${h} ${s}% ${l}%`,
        600: `${h} ${s}% ${Math.max(25, l - 10)}%`,
        700: `${h} ${s}% ${Math.max(20, l - 20)}%`,
        800: `${h} ${s}% ${Math.max(15, l - 30)}%`,
        900: `${h} ${Math.min(100, s + 10)}% ${Math.max(10, l - 40)}%`,
      }
    }

    // Apply color scale to CSS vars
    const applyColorScale = (prefix: string, hex: string) => {
      const hsl = hexToHsl(hex)
      const scale = generateColorScale(hsl)
      root.style.setProperty(`--${prefix}`, hsl)
      root.style.setProperty(`--${prefix}-50`, scale[50])
      root.style.setProperty(`--${prefix}-100`, scale[100])
      root.style.setProperty(`--${prefix}-200`, scale[200])
      root.style.setProperty(`--${prefix}-300`, scale[300])
      root.style.setProperty(`--${prefix}-400`, scale[400])
      root.style.setProperty(`--${prefix}-500`, hsl)
      root.style.setProperty(`--${prefix}-600`, scale[600])
      root.style.setProperty(`--${prefix}-700`, scale[700])
      root.style.setProperty(`--${prefix}-800`, scale[800])
      root.style.setProperty(`--${prefix}-900`, scale[900])
    }

    // Override primary color
    if (hasPrimary) {
      const color = palette.primary!
      root.style.setProperty('--brand-primary', color)
      applyColorScale('primary', color)
      root.style.setProperty('--ring', hexToHsl(color))
      root.style.setProperty('--chart-1', hexToHsl(color))
    }

    // Override secondary color
    if (hasSecondary) {
      const color = palette.secondary!
      root.style.setProperty('--brand-secondary', color)
      applyColorScale('secondary', color)
      root.style.setProperty('--chart-2', hexToHsl(color))
    }

    // Override accent color
    if (hasAccent) {
      const color = palette.accent!
      root.style.setProperty('--brand-accent', color)
      applyColorScale('accent', color)
      root.style.setProperty('--chart-3', hexToHsl(color))
    }

    // Override gradient using primary → secondary
    if (hasPrimary || hasSecondary) {
      if (hasPrimary) root.style.setProperty('--brand-gradient-from', palette.primary!)
      if (hasSecondary) root.style.setProperty('--brand-gradient-to', palette.secondary!)
    }
  }, [palette])

  // This component renders nothing — it only injects CSS variables
  return null
}
