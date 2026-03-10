'use client'

import { useEffect } from 'react'
import { useBranding } from './branding-context'

/**
 * BrandingCssInjector
 * 
 * Client component that injects CSS custom properties from the platform branding
 * configuration into the :root element. This allows all Tailwind/shadcn components
 * to pick up brand colors dynamically without changing globals.css.
 * 
 * Injected variables:
 *   --brand-primary, --brand-secondary, --brand-accent
 *   --brand-primary-foreground
 *   --brand-gradient-from, --brand-gradient-to
 *   --brand-font-heading, --brand-font-body
 */
export function BrandingCssInjector() {
  const { branding, isLoaded } = useBranding()

  useEffect(() => {
    if (!isLoaded) return

    const root = document.documentElement

    // Colors
    root.style.setProperty('--brand-primary', branding.color_primary)
    root.style.setProperty('--brand-primary-foreground', branding.color_primary_foreground)
    root.style.setProperty('--brand-secondary', branding.color_secondary)
    root.style.setProperty('--brand-accent', branding.color_accent)

    // Gradient
    if (branding.color_gradient_from) {
      root.style.setProperty('--brand-gradient-from', branding.color_gradient_from)
    }
    if (branding.color_gradient_to) {
      root.style.setProperty('--brand-gradient-to', branding.color_gradient_to)
    }

    // Typography
    root.style.setProperty('--brand-font-heading', branding.font_heading)
    root.style.setProperty('--brand-font-body', branding.font_body)

    // PWA theme color meta tag
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', branding.pwa_theme_color)
    }

    // Favicon
    if (branding.favicon_url) {
      let link = document.querySelector('link[rel="icon"][data-branding]') as HTMLLinkElement | null
      if (!link) {
        link = document.createElement('link')
        link.rel = 'icon'
        link.setAttribute('data-branding', 'true')
        document.head.appendChild(link)
      }
      link.href = branding.favicon_url
    }

    // Custom CSS (enterprise feature)
    if (branding.custom_css) {
      let style = document.getElementById('brand-custom-css') as HTMLStyleElement | null
      if (!style) {
        style = document.createElement('style')
        style.id = 'brand-custom-css'
        document.head.appendChild(style)
      }
      style.textContent = branding.custom_css
    }
  }, [branding, isLoaded])

  // Render nothing — this is a side-effect-only component
  return null
}
