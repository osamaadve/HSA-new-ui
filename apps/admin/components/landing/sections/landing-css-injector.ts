/**
 * Landing Page CSS Injector
 * 
 * Mirrors the BrandingCssInjector pattern for tenant landing pages.
 * Converts tenant hex colors → HSL, generates 10-step color scales,
 * and produces 3-layer depth variables (canvas/surface/component).
 * 
 * This bridges the gap between landing page tenant colors and the
 * platform's design system variable naming conventions.
 * 
 * Reference: LANDING_PAGE_REVIEW_REPORT.md §P0
 */

// ═══════════════════════════════════════════════════════════════════════════
// Color Conversion Utilities
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Convert hex color to HSL string (space-separated, no commas).
 * Output format: "267 55% 48%" — matches platform's BrandingCssInjector.
 */
export function hexToHsl(hex: string): string {
    if (!hex) return '0 0% 50%'
    hex = hex.replace('#', '')
    if (hex.length === 3) {
        hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2]
    }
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

/**
 * Parse an HSL string "H S% L%" into numeric components.
 */
function parseHsl(hsl: string): { h: number; s: number; l: number } {
    const parts = hsl.split(' ').map(v => parseFloat(v.replace('%', '')))
    return { h: parts[0], s: parts[1], l: parts[2] }
}

/**
 * Generate a 10-step color scale (50–900) from an HSL string.
 * Algorithm matches BrandingCssInjector.generateColorScale exactly.
 */
export function generateColorScale(primaryHsl: string): Record<number, string> {
    const { h, s, l } = parseHsl(primaryHsl)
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

/**
 * Compute WCAG relative luminance from a hex color.
 * Uses sRGB linearization for accurate contrast computation.
 */
function getWcagLuminance(hex: string): number {
    const clean = hex.replace('#', '')
    const srgb = [
        parseInt(clean.substring(0, 2), 16) / 255,
        parseInt(clean.substring(2, 4), 16) / 255,
        parseInt(clean.substring(4, 6), 16) / 255,
    ].map(c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
    return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2]
}

/**
 * Determine a readable foreground color (white or dark) for a given hex bg.
 * Uses WCAG contrast ratio: picks whichever (white or dark) gives higher contrast.
 */
export function getForegroundForHex(hex: string): string {
    if (!hex) return '#FFFFFF'
    const L = getWcagLuminance(hex)
    // Contrast ratio with white (#FFF, L=1) vs dark (#0A0A0A, L≈0.003)
    const crWhite = (1.05) / (L + 0.05)
    const crDark = (L + 0.05) / 0.053
    return crWhite >= crDark ? '#FFFFFF' : '#0A0A0A'
}

/**
 * Determine foreground for a gradient button spanning two colors.
 * Uses the darker endpoint (lower luminance) to ensure text is readable
 * across the entire gradient.
 */
export function getGradientForeground(hex1: string, hex2: string): string {
    if (!hex1) return getForegroundForHex(hex2)
    if (!hex2) return getForegroundForHex(hex1)
    const L1 = getWcagLuminance(hex1)
    const L2 = getWcagLuminance(hex2)
    // Use the darker color — if white works on the darkest part, it works everywhere
    return L1 < L2 ? getForegroundForHex(hex1) : getForegroundForHex(hex2)
}

// ═══════════════════════════════════════════════════════════════════════════
// 3-Layer Depth System Generation
// ═══════════════════════════════════════════════════════════════════════════

interface DepthColors {
    // Canvas layer (page root)
    background: string
    backgroundSubtle: string
    backgroundMuted: string
    // Surface layer (cards, panels)
    surface: string
    surfaceVariant: string
    surfaceElevated: string
    // Component layer (interactive elements)
    componentBg: string
    componentBgMuted: string
    // Borders & dividers
    border: string
    borderSubtle: string
    divider: string
    // Text / foreground
    foreground: string
    foregroundMuted: string
    foregroundSubtle: string
}

/**
 * Generate light-mode 3-layer depth colors from a background hex.
 * Mirrors PLATFORM_BRANDING_DEFAULTS light values.
 */
function generateLightDepth(bgHex: string, cardBgHex: string, borderHex: string, textMutedHex: string): DepthColors {
    return {
        background: bgHex || '#FAFAFA',
        backgroundSubtle: '#F5F5F5',
        backgroundMuted: '#E5E5E5',
        surface: cardBgHex || '#FFFFFF',
        surfaceVariant: '#FAFAFA',
        surfaceElevated: '#FFFFFF',
        componentBg: '#FFFFFF',
        componentBgMuted: '#F5F5F5',
        border: borderHex || '#E5E5E5',
        borderSubtle: '#F0F0F0',
        divider: borderHex || '#E5E5E5',
        foreground: '#0A0A0A',
        foregroundMuted: textMutedHex || '#737373',
        foregroundSubtle: 'rgba(10, 10, 10, 0.5)',
    }
}

/**
 * Generate dark-mode 3-layer depth colors.
 * Mirrors PLATFORM_BRANDING_DEFAULTS dark values.
 */
function generateDarkDepth(): DepthColors {
    return {
        background: '#0A0A0A',
        backgroundSubtle: '#141414',
        backgroundMuted: '#1F1F1F',
        surface: '#1A1A1A',
        surfaceVariant: '#262626',
        surfaceElevated: '#2E2E2E',
        componentBg: '#1C1C1C',
        componentBgMuted: '#2A2A2A',
        border: '#2E2E2E',
        borderSubtle: '#1F1F1F',
        divider: '#2E2E2E',
        foreground: '#FFFFFF',
        foregroundMuted: 'rgba(255, 255, 255, 0.7)',
        foregroundSubtle: 'rgba(255, 255, 255, 0.5)',
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// Main CSS Generation
// ═══════════════════════════════════════════════════════════════════════════

export interface LandingCssConfig {
    colors: {
        primary: string
        secondary: string
        accent: string
        background: string
    }
    themeSettings?: {
        colors?: {
            textMuted?: string
            border?: string
            cardBackground?: string
        }
    } | null
}

/**
 * Generate all CSS custom properties for a landing page.
 * This replaces the old `generateCssVariables()` with a full design-system-aligned output.
 * 
 * Produces:
 * - `--lp-primary` (HSL) + `--lp-primary-50` through `--lp-primary-900`
 * - Same for secondary and accent
 * - `--lp-primary-hex` (original hex, for edge cases)
 * - 3-layer depth variables (background, surface, component, border, foreground)
 * - RGB values for rgba() usage
 * - Brand-tinted shadow variables
 */
export function generateLandingCssVariables(config: LandingCssConfig): string {
    const { primary, secondary, accent, background } = config.colors
    const ts = config.themeSettings
    const cardBg = ts?.colors?.cardBackground || '#FFFFFF'
    const borderColor = ts?.colors?.border || '#E5E5E5'
    const textMuted = ts?.colors?.textMuted || '#737373'

    // Convert to HSL
    const primaryHsl = hexToHsl(primary)
    const secondaryHsl = hexToHsl(secondary)
    const accentHsl = hexToHsl(accent)

    // Generate 10-step scales
    const primaryScale = generateColorScale(primaryHsl)
    const secondaryScale = generateColorScale(secondaryHsl)
    const accentScale = generateColorScale(accentHsl)

    // RGB for rgba() usage (backwards compat with existing lp-primary-rgb refs)
    const hexToRgbStr = (hex: string): string => {
        const clean = hex.replace('#', '')
        return `${parseInt(clean.substring(0, 2), 16)}, ${parseInt(clean.substring(2, 4), 16)}, ${parseInt(clean.substring(4, 6), 16)}`
    }

    // 3-layer depth
    const light = generateLightDepth(background, cardBg, borderColor, textMuted)
    const dark = generateDarkDepth()

    // Foreground colors (auto-computed for contrast)
    const primaryFg = getGradientForeground(primary, secondary)
    const secondaryFg = getForegroundForHex(secondary)
    const accentFg = getForegroundForHex(accent)

    // Brand-tinted shadows using HSL primary
    const brandShadowSubtle = `0 1px 3px hsl(${primaryHsl} / 0.04), 0 4px 12px hsl(${primaryHsl} / 0.06)`
    const brandShadowMedium = `0 4px 6px -2px hsl(${primaryHsl} / 0.04), 0 12px 40px -8px hsl(${primaryHsl} / 0.08), 0 24px 64px -16px hsl(${primaryHsl} / 0.06)`
    const brandShadowStrong = `0 4px 6px -2px hsl(${primaryHsl} / 0.06), 0 20px 60px -8px hsl(${primaryHsl} / 0.12), 0 8px 20px -4px hsl(${primaryHsl} / 0.08)`

    const scaleVars = (prefix: string, scale: Record<number, string>, baseHsl: string) =>
        Object.entries(scale).map(([step, val]) => `--${prefix}-${step}: ${val};`).join('\n            ') +
        `\n            --${prefix}: ${baseHsl};`

    return `
        .lp-root {
            /* ── Primary color (HSL + scale) ── */
            ${scaleVars('lp-primary', primaryScale, primaryHsl)}
            --lp-primary-hex: ${primary};
            --lp-primary-rgb: ${hexToRgbStr(primary)};
            --lp-primary-foreground: ${primaryFg};

            /* ── Secondary color (HSL + scale) ── */
            ${scaleVars('lp-secondary', secondaryScale, secondaryHsl)}
            --lp-secondary-hex: ${secondary};
            --lp-secondary-rgb: ${hexToRgbStr(secondary)};
            --lp-secondary-foreground: ${secondaryFg};

            /* ── Accent color (HSL + scale) ── */
            ${scaleVars('lp-accent', accentScale, accentHsl)}
            --lp-accent-hex: ${accent};
            --lp-accent-foreground: ${accentFg};

            /* ── 3-Layer Depth: Canvas ── */
            --lp-background: ${hexToHsl(light.background)};
            --lp-background-hex: ${light.background};
            --lp-bg: ${light.background};

            /* ── 3-Layer Depth: Surface ── */
            --lp-surface: ${hexToHsl(light.surface)};
            --lp-surface-hex: ${light.surface};
            --lp-card-bg: ${light.surface};

            /* ── 3-Layer Depth: Borders ── */
            --lp-border: ${hexToHsl(light.border)};
            --lp-border-hex: ${light.border};
            --lp-border-color: ${light.border};
            --lp-border-subtle: ${light.borderSubtle};
            --lp-divider: ${light.divider};

            /* ── Text / Foreground ── */
            --lp-foreground: ${hexToHsl(light.foreground)};
            --lp-text: ${light.foreground};
            --lp-foreground-muted: ${light.foregroundMuted};
            --lp-text-muted: ${light.foregroundMuted};
            --lp-foreground-subtle: ${light.foregroundSubtle};

            /* ── Brand-tinted shadows ── */
            --lp-shadow-subtle: ${brandShadowSubtle};
            --lp-shadow-medium: ${brandShadowMedium};
            --lp-shadow-strong: ${brandShadowStrong};

            /* ── Gradient ── */
            --lp-gradient-from: ${primary};
            --lp-gradient-to: ${secondary};
        }

        /* ── Dark mode overrides ── */
        .lp-dark {
            --lp-background: ${hexToHsl(dark.background)};
            --lp-background-hex: ${dark.background};
            --lp-bg: ${dark.background};

            --lp-surface: ${hexToHsl(dark.surface)};
            --lp-surface-hex: ${dark.surface};
            --lp-card-bg: ${dark.surface};

            --lp-border: ${hexToHsl(dark.border)};
            --lp-border-hex: ${dark.border};
            --lp-border-color: ${dark.border};
            --lp-border-subtle: ${dark.borderSubtle};
            --lp-divider: ${dark.divider};

            --lp-foreground: ${hexToHsl(dark.foreground)};
            --lp-text: ${dark.foreground};
            --lp-foreground-muted: ${dark.foregroundMuted};
            --lp-text-muted: ${dark.foregroundMuted};
            --lp-foreground-subtle: ${dark.foregroundSubtle};

            --lp-shadow-subtle: 0 1px 3px hsl(${primaryHsl} / 0.08), 0 4px 12px hsl(${primaryHsl} / 0.12);
            --lp-shadow-medium: 0 4px 6px -2px hsl(${primaryHsl} / 0.08), 0 12px 40px -8px hsl(${primaryHsl} / 0.16), 0 24px 64px -16px hsl(${primaryHsl} / 0.12);
            --lp-shadow-strong: 0 4px 6px -2px hsl(${primaryHsl} / 0.12), 0 20px 60px -8px hsl(${primaryHsl} / 0.2), 0 8px 20px -4px hsl(${primaryHsl} / 0.16);
        }
    `
}
