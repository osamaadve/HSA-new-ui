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

    // Colors - Update both brand tokens and Tailwind CSS variables
    root.style.setProperty('--brand-primary', branding.color_primary)
    root.style.setProperty('--brand-primary-foreground', branding.color_primary_foreground)
    root.style.setProperty('--brand-secondary', branding.color_secondary)
    root.style.setProperty('--brand-accent', branding.color_accent)

    // Convert hex colors to HSL for Tailwind CSS variables
    const hexToHsl = (hex: string) => {
      if (!hex) return '0 0% 50%';
      
      // Remove # if present
      hex = hex.replace('#', '');
      
      // Parse hex values
      const r = parseInt(hex.substring(0, 2), 16) / 255;
      const g = parseInt(hex.substring(2, 4), 16) / 255;
      const b = parseInt(hex.substring(4, 6), 16) / 255;
      
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      let h = 0, s = 0;
      const l = (max + min) / 2;

      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        
        switch (max) {
          case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
          case g: h = ((b - r) / d + 2) / 6; break;
          case b: h = ((r - g) / d + 4) / 6; break;
        }
      }

      return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
    };

    // Update Tailwind CSS variables used by components
    root.style.setProperty('--primary', hexToHsl(branding.color_primary))
    root.style.setProperty('--primary-foreground', hexToHsl(branding.color_primary_foreground))
    root.style.setProperty('--secondary', hexToHsl(branding.color_secondary))
    root.style.setProperty('--accent', hexToHsl(branding.color_accent))
    root.style.setProperty('--ring', hexToHsl(branding.color_primary))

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

    // Load Google Fonts dynamically
    const loadGoogleFont = (fontFamily: string) => {
      if (!fontFamily) return
      
      // Convert font name to Google Fonts format (spaces to +, remove weights)
      const fontName = fontFamily.replace(/ /g, '+').split(':')[0]
      const fontUrl = `https://fonts.googleapis.com/css2?family=${fontName}:wght@200..700&display=swap`
      
      // Check if font is already loaded
      const existingLink = document.querySelector(`link[href*="family=${fontName}"]`) as HTMLLinkElement
      if (existingLink) return
      
      // Create and append font link
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = fontUrl
      link.setAttribute('data-branding-font', 'true')
      document.head.appendChild(link)
    }

    // Load both heading and body fonts
    loadGoogleFont(branding.font_heading)
    loadGoogleFont(branding.font_body)

    // Language & Direction
    const setDirection = () => {
      let direction = branding.default_direction
      
      // Auto-detect direction if enabled
      if (branding.auto_detect_direction) {
        const lang = branding.default_language
        const htmlLang = document.documentElement.lang
        
        // Use browser language if no explicit setting
        if (!htmlLang || htmlLang === 'en') {
          direction = (lang === 'ar' || navigator.language.startsWith('ar')) ? 'rtl' : 'ltr'
        }
      }
      
      // Set direction on HTML element
      document.documentElement.dir = direction
      document.documentElement.lang = branding.default_language
      
      // Set direction on body for extra safety
      document.body.dir = direction
    }

    setDirection()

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
