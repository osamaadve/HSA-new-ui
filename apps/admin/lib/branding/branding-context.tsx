'use client'

import { createContext, useContext, useState, useEffect, useMemo, type ReactNode } from 'react'
import type { PlatformBranding } from './branding-types'
import { PLATFORM_BRANDING_DEFAULTS } from './branding-types'

// ═══════════════════════════════════════════════════════════════════════════
// Context Type
// ═══════════════════════════════════════════════════════════════════════════

interface BrandingContextType {
  branding: PlatformBranding
  isLoaded: boolean
  error: string | null
  refetch: () => Promise<void>
}

const BrandingContext = createContext<BrandingContextType | undefined>(undefined)

// ═══════════════════════════════════════════════════════════════════════════
// Provider
// ═══════════════════════════════════════════════════════════════════════════

interface BrandingProviderProps {
  children: ReactNode
  initialBranding?: PlatformBranding | null
}

/**
 * BrandingProvider
 * 
 * Provides platform branding configuration to all components.
 * Accepts optional server-fetched initial data to avoid client-side fetch.
 * Falls back to PLATFORM_BRANDING_DEFAULTS if DB is unreachable.
 */
export function BrandingProvider({ children, initialBranding }: BrandingProviderProps) {
  const [branding, setBranding] = useState<PlatformBranding>(
    initialBranding || buildDefaultBranding()
  )
  const [isLoaded, setIsLoaded] = useState(!!initialBranding)
  const [error, setError] = useState<string | null>(null)

  const fetchBranding = async () => {
    try {
      const res = await fetch('/api/admin/branding', {
        cache: 'no-store',
      })

      if (!res.ok) {
        throw new Error(`Failed to fetch branding: ${res.status}`)
      }

      const data = await res.json()
      if (data) {
        setBranding(normalizeBranding(data))
        setError(null)
      }
    } catch (err) {
      console.error('[BrandingProvider] Error fetching branding:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch branding')
      // Keep using defaults or initial data — don't break the app
    } finally {
      setIsLoaded(true)
    }
  }

  // Fetch on mount if no initial data was provided
  useEffect(() => {
    if (!initialBranding) {
      fetchBranding()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const contextValue = useMemo<BrandingContextType>(() => ({
    branding,
    isLoaded,
    error,
    refetch: fetchBranding,
  }), [branding, isLoaded, error]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <BrandingContext.Provider value={contextValue}>
      {children}
    </BrandingContext.Provider>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Hook
// ═══════════════════════════════════════════════════════════════════════════

/**
 * useBranding
 * 
 * Access the platform branding configuration from any client component.
 * Always returns a valid branding object (defaults if DB unavailable).
 */
export function useBranding(): BrandingContextType {
  const context = useContext(BrandingContext)
  if (context === undefined) {
    // Return defaults if used outside provider (e.g., during SSR or in isolated components)
    return {
      branding: buildDefaultBranding(),
      isLoaded: false,
      error: null,
      refetch: async () => {},
    }
  }
  return context
}

// ═══════════════════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════════════════

function buildDefaultBranding(): PlatformBranding {
  return {
    id: 'default',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    updated_by: null,
    ...PLATFORM_BRANDING_DEFAULTS,
  }
}

/**
 * Normalize DB response — ensure JSONB arrays are parsed and typed correctly
 */
function normalizeBranding(raw: Record<string, unknown>): PlatformBranding {
  const defaults = PLATFORM_BRANDING_DEFAULTS

  return {
    id: (raw.id as string) || 'default',
    created_at: (raw.created_at as string) || new Date().toISOString(),
    updated_at: (raw.updated_at as string) || new Date().toISOString(),
    updated_by: (raw.updated_by as string) || null,

    // Identity
    platform_name: (raw.platform_name as string) || defaults.platform_name,
    platform_name_en: (raw.platform_name_en as string) || defaults.platform_name_en,
    tagline: (raw.tagline as string) || defaults.tagline,
    tagline_en: (raw.tagline_en as string) || defaults.tagline_en,
    platform_description: (raw.platform_description as string) ?? defaults.platform_description,

    // Logo
    logo_light_url: (raw.logo_light_url as string) ?? defaults.logo_light_url,
    logo_dark_url: (raw.logo_dark_url as string) ?? defaults.logo_dark_url,
    logo_icon_url: (raw.logo_icon_url as string) ?? defaults.logo_icon_url,
    favicon_url: (raw.favicon_url as string) ?? defaults.favicon_url,

    // Colors (Light Mode)
    color_primary: (raw.color_primary as string) || defaults.color_primary,
    color_primary_foreground: (raw.color_primary_foreground as string) || defaults.color_primary_foreground,
    color_secondary: (raw.color_secondary as string) || defaults.color_secondary,
    color_accent: (raw.color_accent as string) || defaults.color_accent,
    color_gradient_from: (raw.color_gradient_from as string) ?? defaults.color_gradient_from,
    color_gradient_to: (raw.color_gradient_to as string) ?? defaults.color_gradient_to,

    // Colors (Dark Mode)
    color_primary_dark: (raw.color_primary_dark as string) ?? defaults.color_primary_dark,
    color_primary_dark_foreground: (raw.color_primary_dark_foreground as string) ?? defaults.color_primary_dark_foreground,
    color_secondary_dark: (raw.color_secondary_dark as string) ?? defaults.color_secondary_dark,
    color_accent_dark: (raw.color_accent_dark as string) ?? defaults.color_accent_dark,
    color_gradient_from_dark: (raw.color_gradient_from_dark as string) ?? defaults.color_gradient_from_dark,
    color_gradient_to_dark: (raw.color_gradient_to_dark as string) ?? defaults.color_gradient_to_dark,

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - BACKGROUND LAYER
    // ═══════════════════════════════════════════════════════════════════════════
    bg_light: (raw.bg_light as string) ?? defaults.bg_light,
    bg_light_subtle: (raw.bg_light_subtle as string) ?? defaults.bg_light_subtle,
    bg_light_muted: (raw.bg_light_muted as string) ?? defaults.bg_light_muted,
    bg_dark: (raw.bg_dark as string) ?? defaults.bg_dark,
    bg_dark_subtle: (raw.bg_dark_subtle as string) ?? defaults.bg_dark_subtle,
    bg_dark_muted: (raw.bg_dark_muted as string) ?? defaults.bg_dark_muted,

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - SURFACE LAYER
    // ═══════════════════════════════════════════════════════════════════════════
    surface_light: (raw.surface_light as string) ?? defaults.surface_light,
    surface_light_variant: (raw.surface_light_variant as string) ?? defaults.surface_light_variant,
    surface_light_elevated: (raw.surface_light_elevated as string) ?? defaults.surface_light_elevated,
    surface_dark: (raw.surface_dark as string) ?? defaults.surface_dark,
    surface_dark_variant: (raw.surface_dark_variant as string) ?? defaults.surface_dark_variant,
    surface_dark_elevated: (raw.surface_dark_elevated as string) ?? defaults.surface_dark_elevated,

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - COMPONENT LAYER
    // ═══════════════════════════════════════════════════════════════════════════
    component_bg_light: (raw.component_bg_light as string) ?? defaults.component_bg_light,
    component_bg_light_muted: (raw.component_bg_light_muted as string) ?? defaults.component_bg_light_muted,
    component_bg_light_subtle: (raw.component_bg_light_subtle as string) ?? defaults.component_bg_light_subtle,
    component_bg_dark: (raw.component_bg_dark as string) ?? defaults.component_bg_dark,
    component_bg_dark_muted: (raw.component_bg_dark_muted as string) ?? defaults.component_bg_dark_muted,
    component_bg_dark_subtle: (raw.component_bg_dark_subtle as string) ?? defaults.component_bg_dark_subtle,

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - BORDERS & DIVIDERS
    // ═══════════════════════════════════════════════════════════════════════════
    border_light: (raw.border_light as string) ?? defaults.border_light,
    border_light_subtle: (raw.border_light_subtle as string) ?? defaults.border_light_subtle,
    divider_light: (raw.divider_light as string) ?? defaults.divider_light,
    border_dark: (raw.border_dark as string) ?? defaults.border_dark,
    border_dark_subtle: (raw.border_dark_subtle as string) ?? defaults.border_dark_subtle,
    divider_dark: (raw.divider_dark as string) ?? defaults.divider_dark,

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - TEXT COLORS
    // ═══════════════════════════════════════════════════════════════════════════
    text_light: (raw.text_light as string) ?? defaults.text_light,
    text_light_muted: (raw.text_light_muted as string) ?? defaults.text_light_muted,
    text_light_subtle: (raw.text_light_subtle as string) ?? defaults.text_light_subtle,
    text_dark: (raw.text_dark as string) ?? defaults.text_dark,
    text_dark_muted: (raw.text_dark_muted as string) ?? defaults.text_dark_muted,
    text_dark_subtle: (raw.text_dark_subtle as string) ?? defaults.text_dark_subtle,

    // Typography
    font_heading: (raw.font_heading as string) || defaults.font_heading,
    font_body: (raw.font_body as string) || defaults.font_body,

    // Language & Direction
    default_language: ((raw.default_language as string) || defaults.default_language) as 'ar' | 'en',
    default_direction: ((raw.default_direction as string) || defaults.default_direction) as 'ltr' | 'rtl',
    auto_detect_direction: typeof raw.auto_detect_direction === 'boolean' ? raw.auto_detect_direction : defaults.auto_detect_direction,

    // Landing page content — parse JSONB if needed
    landing_hero_badge: (raw.landing_hero_badge as string) ?? defaults.landing_hero_badge,
    landing_hero_heading: (raw.landing_hero_heading as string) ?? defaults.landing_hero_heading,
    landing_hero_subheading: (raw.landing_hero_subheading as string) ?? defaults.landing_hero_subheading,
    landing_hero_cta_text: (raw.landing_hero_cta_text as string) ?? defaults.landing_hero_cta_text,
    landing_hero_cta_url: (raw.landing_hero_cta_url as string) ?? defaults.landing_hero_cta_url,
    landing_hero_secondary_cta_text: (raw.landing_hero_secondary_cta_text as string) ?? defaults.landing_hero_secondary_cta_text,
    landing_hero_secondary_cta_url: (raw.landing_hero_secondary_cta_url as string) ?? defaults.landing_hero_secondary_cta_url,
    landing_features: parseJsonArray(raw.landing_features, defaults.landing_features),
    landing_features_heading: (raw.landing_features_heading as string) ?? defaults.landing_features_heading,
    landing_features_description: (raw.landing_features_description as string) ?? defaults.landing_features_description,
    landing_about_heading: (raw.landing_about_heading as string) ?? defaults.landing_about_heading,
    landing_about_subheading: (raw.landing_about_subheading as string) ?? defaults.landing_about_subheading,
    landing_about_content: (raw.landing_about_content as string) ?? defaults.landing_about_content,
    landing_about_content_secondary: (raw.landing_about_content_secondary as string) ?? defaults.landing_about_content_secondary,
    landing_about_cards: parseJsonArray(raw.landing_about_cards, defaults.landing_about_cards),
    landing_nav_links: parseJsonArray(raw.landing_nav_links, defaults.landing_nav_links),
    landing_footer_columns: parseJsonArray(raw.landing_footer_columns, defaults.landing_footer_columns),
    landing_social_links: parseJsonArray(raw.landing_social_links, defaults.landing_social_links),
    landing_trust_badges: parseJsonArray(raw.landing_trust_badges, defaults.landing_trust_badges),

    // Footer / Legal
    copyright_text: (raw.copyright_text as string) ?? defaults.copyright_text,
    powered_by_text: (raw.powered_by_text as string) ?? defaults.powered_by_text,
    powered_by_text_en: (raw.powered_by_text_en as string) ?? defaults.powered_by_text_en,
    privacy_policy_url: (raw.privacy_policy_url as string) ?? defaults.privacy_policy_url,
    terms_of_service_url: (raw.terms_of_service_url as string) ?? defaults.terms_of_service_url,

    // Email
    email_logo_url: (raw.email_logo_url as string) ?? defaults.email_logo_url,
    email_footer_text: (raw.email_footer_text as string) ?? defaults.email_footer_text,

    // PWA / Meta
    pwa_theme_color: (raw.pwa_theme_color as string) || defaults.pwa_theme_color,
    meta_title_suffix: (raw.meta_title_suffix as string) || defaults.meta_title_suffix,

    // Flags
    show_powered_by: typeof raw.show_powered_by === 'boolean' ? raw.show_powered_by : defaults.show_powered_by,
    custom_css: (raw.custom_css as string) ?? defaults.custom_css,
  }
}

function parseJsonArray<T>(value: unknown, fallback: T[]): T[] {
  if (Array.isArray(value)) return value as T[]
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed : fallback
    } catch {
      return fallback
    }
  }
  return fallback
}
