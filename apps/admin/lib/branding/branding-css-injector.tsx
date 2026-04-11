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
 * Supports both light and dark themes with separate color configurations.
 * 
 * Injected variables:
 *   --brand-primary, --brand-secondary, --brand-accent
 *   --brand-primary-foreground
 *   --brand-gradient-from, --brand-gradient-to
 *   --brand-font-heading, --brand-font-body
 *   
 *   Shadcn HSL (auto-converted): --primary, --secondary, --accent, --ring
 */
export function BrandingCssInjector() {
  const { branding, isLoaded } = useBranding()

  useEffect(() => {
    if (!isLoaded) return

    const root = document.documentElement

    // Detect current theme (dark/light)
    const getCurrentTheme = () => {
      const hasDarkClass = root.classList.contains('dark')
      const dataTheme = root.getAttribute('data-theme')
      
      // Only check explicit indicators, not media query (respects user toggle)
      if (hasDarkClass) return 'dark'
      if (dataTheme === 'dark') return 'dark'
      return 'light'
    }

    const isDarkMode = getCurrentTheme() === 'dark'

    // Helper: Convert hex to HSL
    const hexToHsl = (hex: string) => {
      if (!hex) return '0 0% 50%';
      hex = hex.replace('#', '');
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

    // Helper: Generate color scale from primary HSL
    const generateColorScale = (primaryHsl: string) => {
      const [h, s, l] = primaryHsl.split(' ').map(v => parseFloat(v.replace('%', '')));
      return {
        50: `${h} ${s}% ${Math.min(95, l + 45)}%`,   // Very light
        100: `${h} ${Math.max(5, s - 10)}% ${Math.min(90, l + 35)}%`,
        200: `${h} ${Math.max(10, s - 5)}% ${Math.min(85, l + 25)}%`,
        300: `${h} ${s}% ${Math.min(75, l + 15)}%`,
        400: `${h} ${s}% ${Math.min(65, l + 5)}%`,
        500: `${h} ${s}% ${l}%`,                      // Base color
        600: `${h} ${s}% ${Math.max(25, l - 10)}%`,
        700: `${h} ${s}% ${Math.max(20, l - 20)}%`,
        800: `${h} ${s}% ${Math.max(15, l - 30)}%`,
        900: `${h} ${Math.min(100, s + 10)}% ${Math.max(10, l - 40)}%`, // Darker & more saturated
      };
    };

    // Determine which colors to use based on theme
    // Falls back to light mode colors if dark mode colors are not set
    const primaryColor = isDarkMode && branding.color_primary_dark 
      ? branding.color_primary_dark 
      : branding.color_primary
    const primaryForeground = isDarkMode && branding.color_primary_dark_foreground
      ? branding.color_primary_dark_foreground
      : branding.color_primary_foreground
    const secondaryColor = isDarkMode && branding.color_secondary_dark
      ? branding.color_secondary_dark
      : branding.color_secondary
    const accentColor = isDarkMode && branding.color_accent_dark
      ? branding.color_accent_dark
      : branding.color_accent

    // Brand hex colors (for direct use with var(--brand-primary))
    root.style.setProperty('--brand-primary', primaryColor)
    root.style.setProperty('--brand-primary-foreground', primaryForeground)
    root.style.setProperty('--brand-secondary', secondaryColor)
    root.style.setProperty('--brand-accent', accentColor)

    // Shadcn HSL variables (for bg-primary, text-primary, etc.)
    const primaryHsl = hexToHsl(primaryColor);
    const primaryScale = generateColorScale(primaryHsl);
    
    root.style.setProperty('--primary', primaryHsl);
    root.style.setProperty('--primary-foreground', hexToHsl(primaryForeground));
    root.style.setProperty('--primary-50', primaryScale[50]);
    root.style.setProperty('--primary-100', primaryScale[100]);
    root.style.setProperty('--primary-200', primaryScale[200]);
    root.style.setProperty('--primary-300', primaryScale[300]);
    root.style.setProperty('--primary-400', primaryScale[400]);
    root.style.setProperty('--primary-500', primaryHsl);
    root.style.setProperty('--primary-600', primaryScale[600]);
    root.style.setProperty('--primary-700', primaryScale[700]);
    root.style.setProperty('--primary-800', primaryScale[800]);
    root.style.setProperty('--primary-900', primaryScale[900]);
    root.style.setProperty('--secondary', hexToHsl(secondaryColor));
    
    // Secondary color scale
    const secondaryHsl = hexToHsl(secondaryColor);
    const secondaryScale = generateColorScale(secondaryHsl);
    root.style.setProperty('--secondary-50', secondaryScale[50]);
    root.style.setProperty('--secondary-100', secondaryScale[100]);
    root.style.setProperty('--secondary-200', secondaryScale[200]);
    root.style.setProperty('--secondary-300', secondaryScale[300]);
    root.style.setProperty('--secondary-400', secondaryScale[400]);
    root.style.setProperty('--secondary-500', secondaryHsl);
    root.style.setProperty('--secondary-600', secondaryScale[600]);
    root.style.setProperty('--secondary-700', secondaryScale[700]);
    root.style.setProperty('--secondary-800', secondaryScale[800]);
    root.style.setProperty('--secondary-900', secondaryScale[900]);
    
    root.style.setProperty('--accent', hexToHsl(accentColor));
    
    // Accent color scale
    const accentHsl = hexToHsl(accentColor);
    const accentScale = generateColorScale(accentHsl);
    root.style.setProperty('--accent-50', accentScale[50]);
    root.style.setProperty('--accent-100', accentScale[100]);
    root.style.setProperty('--accent-200', accentScale[200]);
    root.style.setProperty('--accent-300', accentScale[300]);
    root.style.setProperty('--accent-400', accentScale[400]);
    root.style.setProperty('--accent-500', accentHsl);
    root.style.setProperty('--accent-600', accentScale[600]);
    root.style.setProperty('--accent-700', accentScale[700]);
    root.style.setProperty('--accent-800', accentScale[800]);
    root.style.setProperty('--accent-900', accentScale[900]);
    
    // Chart colors (for data visualization)
    // Use existing HSL variables already declared above
    root.style.setProperty('--chart-1', primaryHsl);
    root.style.setProperty('--chart-2', secondaryHsl);
    root.style.setProperty('--chart-3', accentHsl);
    root.style.setProperty('--chart-4', '36 100% 50%'); // Orange for variety
    root.style.setProperty('--chart-5', '0 72% 51%'); // Red for contrast
    
    root.style.setProperty('--ring', hexToHsl(primaryColor))

    // Gradients (with dark mode support)
    const gradientFrom = isDarkMode && branding.color_gradient_from_dark
      ? branding.color_gradient_from_dark
      : branding.color_gradient_from
    const gradientTo = isDarkMode && branding.color_gradient_to_dark
      ? branding.color_gradient_to_dark
      : branding.color_gradient_to

    if (gradientFrom) {
      root.style.setProperty('--brand-gradient-from', gradientFrom)
    }
    if (gradientTo) {
      root.style.setProperty('--brand-gradient-to', gradientTo)
    }

    // Typography
    root.style.setProperty('--brand-font-heading', branding.font_heading)
    root.style.setProperty('--brand-font-body', branding.font_body)

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - BACKGROUND LAYER (App Canvas)
    // ═══════════════════════════════════════════════════════════════════════════
    const bgMain = isDarkMode ? branding.bg_dark : branding.bg_light
    const bgSubtle = isDarkMode ? branding.bg_dark_subtle : branding.bg_light_subtle
    const bgMuted = isDarkMode ? branding.bg_dark_muted : branding.bg_light_muted

    // Hex format
    root.style.setProperty('--background-hex', bgMain)
    root.style.setProperty('--background-subtle', bgSubtle)
    root.style.setProperty('--background-muted', bgMuted)
    
    // HSL format for shadcn
    root.style.setProperty('--background', hexToHsl(bgMain))

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - SURFACE LAYER (Cards, Panels, Tables)
    // ═══════════════════════════════════════════════════════════════════════════
    const surfaceMain = isDarkMode ? branding.surface_dark : branding.surface_light
    const surfaceVariant = isDarkMode ? branding.surface_dark_variant : branding.surface_light_variant
    const surfaceElevated = isDarkMode ? branding.surface_dark_elevated : branding.surface_light_elevated

    // Hex format (for direct use)
    root.style.setProperty('--surface', surfaceMain)
    root.style.setProperty('--surface-variant', surfaceVariant)
    root.style.setProperty('--surface-elevated', surfaceElevated)
    
    // HSL format (for shadcn compatibility)
    root.style.setProperty('--card', hexToHsl(surfaceMain))
    root.style.setProperty('--popover', hexToHsl(surfaceElevated))
    root.style.setProperty('--card-foreground', hexToHsl(isDarkMode ? branding.text_light : branding.text_dark))
    root.style.setProperty('--popover-foreground', hexToHsl(isDarkMode ? branding.text_light : branding.text_dark))

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - COMPONENT LAYER (Interactive Elements)
    // ═══════════════════════════════════════════════════════════════════════════
    const componentMain = isDarkMode ? branding.component_bg_dark : branding.component_bg_light
    const componentMuted = isDarkMode ? branding.component_bg_dark_muted : branding.component_bg_light_muted
    const componentSubtle = isDarkMode ? branding.component_bg_dark_subtle : branding.component_bg_light_subtle

    // Hex format
    root.style.setProperty('--component-bg', componentMain)
    root.style.setProperty('--component-bg-muted', componentMuted)
    root.style.setProperty('--component-bg-subtle', componentSubtle)
    
    // HSL format for shadcn
    root.style.setProperty('--input', hexToHsl(componentMain))
    root.style.setProperty('--muted', hexToHsl(componentMuted))

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - BORDERS & DIVIDERS
    // ═══════════════════════════════════════════════════════════════════════════
    const borderMain = isDarkMode ? branding.border_dark : branding.border_light
    const borderSubtle = isDarkMode ? branding.border_dark_subtle : branding.border_light_subtle
    const divider = isDarkMode ? branding.divider_dark : branding.divider_light

    // Hex format
    root.style.setProperty('--border-hex', borderMain)
    root.style.setProperty('--border-subtle', borderSubtle)
    root.style.setProperty('--divider', divider)
    
    // HSL format for shadcn
    root.style.setProperty('--border', hexToHsl(borderMain))

    // ═══════════════════════════════════════════════════════════════════════════
    // DESIGN SYSTEM - TEXT COLORS (Foreground)
    // ═══════════════════════════════════════════════════════════════════════════
    const textMain = isDarkMode ? branding.text_light : branding.text_dark
    const textMuted = isDarkMode ? branding.text_light_muted : branding.text_dark_muted
    const textSubtle = isDarkMode ? branding.text_light_subtle : branding.text_dark_subtle

    // Hex format
    root.style.setProperty('--foreground-hex', textMain)
    root.style.setProperty('--foreground-muted', textMuted)
    root.style.setProperty('--foreground-subtle', textSubtle)
    
    // HSL format for shadcn
    root.style.setProperty('--foreground', hexToHsl(textMain))
    root.style.setProperty('--muted-foreground', hexToHsl(textMuted))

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

    // Listen for theme changes to update colors
    const handleThemeChange = () => {
      const currentIsDark = getCurrentTheme() === 'dark'
      
      // Update brand colors
      const newPrimary = currentIsDark && branding.color_primary_dark 
        ? branding.color_primary_dark 
        : branding.color_primary
      const newPrimaryForeground = currentIsDark && branding.color_primary_dark_foreground
        ? branding.color_primary_dark_foreground
        : branding.color_primary_foreground
      const newSecondary = currentIsDark && branding.color_secondary_dark
        ? branding.color_secondary_dark
        : branding.color_secondary
      const newAccent = currentIsDark && branding.color_accent_dark
        ? branding.color_accent_dark
        : branding.color_accent
      const newGradientFrom = currentIsDark && branding.color_gradient_from_dark
        ? branding.color_gradient_from_dark
        : branding.color_gradient_from
      const newGradientTo = currentIsDark && branding.color_gradient_to_dark
        ? branding.color_gradient_to_dark
        : branding.color_gradient_to

      // Re-apply brand colors with scale
      const newPrimaryHsl = hexToHsl(newPrimary);
      const newPrimaryScale = generateColorScale(newPrimaryHsl);
      
      const newSecondaryHsl = hexToHsl(newSecondary);
      const newSecondaryScale = generateColorScale(newSecondaryHsl);
      
      const newAccentHsl = hexToHsl(newAccent);
      const newAccentScale = generateColorScale(newAccentHsl);
      
      root.style.setProperty('--brand-primary', newPrimary)
      root.style.setProperty('--brand-primary-foreground', newPrimaryForeground)
      root.style.setProperty('--brand-secondary', newSecondary)
      root.style.setProperty('--brand-accent', newAccent)
      
      if (newGradientFrom) {
        root.style.setProperty('--brand-gradient-from', newGradientFrom)
      }
      if (newGradientTo) {
        root.style.setProperty('--brand-gradient-to', newGradientTo)
      }
      
      // Primary scale
      root.style.setProperty('--primary', newPrimaryHsl)
      root.style.setProperty('--primary-foreground', hexToHsl(newPrimaryForeground))
      root.style.setProperty('--primary-50', newPrimaryScale[50]);
      root.style.setProperty('--primary-100', newPrimaryScale[100]);
      root.style.setProperty('--primary-200', newPrimaryScale[200]);
      root.style.setProperty('--primary-300', newPrimaryScale[300]);
      root.style.setProperty('--primary-400', newPrimaryScale[400]);
      root.style.setProperty('--primary-500', newPrimaryHsl);
      root.style.setProperty('--primary-600', newPrimaryScale[600]);
      root.style.setProperty('--primary-700', newPrimaryScale[700]);
      root.style.setProperty('--primary-800', newPrimaryScale[800]);
      root.style.setProperty('--primary-900', newPrimaryScale[900]);
      
      // Secondary scale
      root.style.setProperty('--secondary', newSecondaryHsl)
      root.style.setProperty('--secondary-50', newSecondaryScale[50]);
      root.style.setProperty('--secondary-100', newSecondaryScale[100]);
      root.style.setProperty('--secondary-200', newSecondaryScale[200]);
      root.style.setProperty('--secondary-300', newSecondaryScale[300]);
      root.style.setProperty('--secondary-400', newSecondaryScale[400]);
      root.style.setProperty('--secondary-500', newSecondaryHsl);
      root.style.setProperty('--secondary-600', newSecondaryScale[600]);
      root.style.setProperty('--secondary-700', newSecondaryScale[700]);
      root.style.setProperty('--secondary-800', newSecondaryScale[800]);
      root.style.setProperty('--secondary-900', newSecondaryScale[900]);
      
      // Accent scale
      root.style.setProperty('--accent', newAccentHsl)
      root.style.setProperty('--accent-50', newAccentScale[50]);
      root.style.setProperty('--accent-100', newAccentScale[100]);
      root.style.setProperty('--accent-200', newAccentScale[200]);
      root.style.setProperty('--accent-300', newAccentScale[300]);
      root.style.setProperty('--accent-400', newAccentScale[400]);
      root.style.setProperty('--accent-500', newAccentHsl);
      root.style.setProperty('--accent-600', newAccentScale[600]);
      root.style.setProperty('--accent-700', newAccentScale[700]);
      root.style.setProperty('--accent-800', newAccentScale[800]);
      root.style.setProperty('--accent-900', newAccentScale[900]);
      
      // Re-apply chart colors
      root.style.setProperty('--chart-1', newPrimaryHsl);
      root.style.setProperty('--chart-2', newSecondaryHsl);
      root.style.setProperty('--chart-3', newAccentHsl);
      
      root.style.setProperty('--ring', hexToHsl(newPrimary))

      // Update design system colors
      const newBg = currentIsDark ? branding.bg_dark : branding.bg_light
      const newBgSubtle = currentIsDark ? branding.bg_dark_subtle : branding.bg_light_subtle
      const newBgMuted = currentIsDark ? branding.bg_dark_muted : branding.bg_light_muted
      const newSurface = currentIsDark ? branding.surface_dark : branding.surface_light
      const newSurfaceVariant = currentIsDark ? branding.surface_dark_variant : branding.surface_light_variant
      const newSurfaceElevated = currentIsDark ? branding.surface_dark_elevated : branding.surface_light_elevated
      const newComponent = currentIsDark ? branding.component_bg_dark : branding.component_bg_light
      const newComponentMuted = currentIsDark ? branding.component_bg_dark_muted : branding.component_bg_light_muted
      const newComponentSubtle = currentIsDark ? branding.component_bg_dark_subtle : branding.component_bg_light_subtle
      const newBorder = currentIsDark ? branding.border_dark : branding.border_light
      const newBorderSubtle = currentIsDark ? branding.border_dark_subtle : branding.border_light_subtle
      const newDivider = currentIsDark ? branding.divider_dark : branding.divider_light
      const newText = currentIsDark ? branding.text_light : branding.text_dark

      // Re-apply design system variables (both hex and HSL)
      root.style.setProperty('--background-hex', newBg)
      root.style.setProperty('--background-subtle', newBgSubtle)
      root.style.setProperty('--background-muted', newBgMuted)
      root.style.setProperty('--surface', newSurface)
      root.style.setProperty('--surface-variant', newSurfaceVariant)
      root.style.setProperty('--surface-elevated', newSurfaceElevated)
      
      root.style.setProperty('--background', hexToHsl(newBg))
      
      // HSL format for shadcn
      root.style.setProperty('--card', hexToHsl(newSurface))
      root.style.setProperty('--popover', hexToHsl(newSurfaceElevated))
      root.style.setProperty('--card-foreground', hexToHsl(currentIsDark ? branding.text_light : branding.text_dark))
      root.style.setProperty('--popover-foreground', hexToHsl(currentIsDark ? branding.text_light : branding.text_dark))
      
      // Component and input colors
      root.style.setProperty('--component-bg', newComponent)
      root.style.setProperty('--component-bg-muted', newComponentMuted)
      root.style.setProperty('--component-bg-subtle', newComponentSubtle)
      root.style.setProperty('--input', hexToHsl(newComponent))
      root.style.setProperty('--muted', hexToHsl(newComponentMuted))
      
      // Border colors
      root.style.setProperty('--border-hex', newBorder)
      root.style.setProperty('--border-subtle', newBorderSubtle)
      root.style.setProperty('--divider', newDivider)
      root.style.setProperty('--border', hexToHsl(newBorder))
      
      // Foreground colors
      const newTextMuted = currentIsDark ? branding.text_light_muted : branding.text_dark_muted
      const newTextSubtle = currentIsDark ? branding.text_light_subtle : branding.text_dark_subtle
      
      root.style.setProperty('--foreground-hex', newText)
      root.style.setProperty('--foreground', hexToHsl(newText))
      root.style.setProperty('--foreground-muted', newTextMuted)
      root.style.setProperty('--foreground-subtle', newTextSubtle)
      root.style.setProperty('--muted-foreground', hexToHsl(newTextMuted))
    }

    // Watch for theme changes via mutation observer
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.attributeName === 'class' || mutation.attributeName === 'data-theme') {
          handleThemeChange()
        }
      })
    })

    observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] })

    // Listen for system theme changes
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    mediaQuery.addEventListener('change', handleThemeChange)

    return () => {
      observer.disconnect()
      mediaQuery.removeEventListener('change', handleThemeChange)
    }
  }, [branding, isLoaded])

  // Render nothing — this is a side-effect-only component
  return null
}
