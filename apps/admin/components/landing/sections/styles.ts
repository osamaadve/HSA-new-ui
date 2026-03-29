/**
 * Landing Page Global Styles
 * CSS animations, utilities, and keyframes for tenant landing pages
 */

export const landingStyles = `
  .lp-root {
    --lp-primary: #3B82F6;
    --lp-secondary: #1E40AF;
    --lp-accent: #F59E0B;
    --lp-bg: #FFFFFF;
    --lp-text: #1F2937;
    --lp-text-muted: #6B7280;
    --lp-card-bg: #FFFFFF;
    --lp-border: rgba(0, 0, 0, 0.06);
  }

  /* Dark mode variables */
  .lp-dark {
    --lp-bg: #111827;
    --lp-text: #F9FAFB;
    --lp-text-muted: #9CA3AF;
    --lp-card-bg: #1F2937;
    --lp-border: rgba(255, 255, 255, 0.1);
  }

  /* Dark mode base styles */
  .lp-dark {
    background-color: var(--lp-bg);
    color: var(--lp-text);
  }
  .lp-dark .lp-card {
    background: var(--lp-card-bg);
    border-color: var(--lp-border);
  }
  .lp-dark .lp-glass {
    background: rgba(17, 24, 39, 0.85);
    border-color: rgba(255, 255, 255, 0.1);
  }
  .lp-dark .text-muted-foreground,
  .lp-dark .text-muted-foreground {
    color: var(--lp-text-muted) !important;
  }
  .lp-dark .text-foreground,
  .lp-dark .text-foreground,
  .lp-dark .text-foreground {
    color: var(--lp-text) !important;
  }
  .lp-dark .bg-card text-card-foreground {
    background-color: var(--lp-card-bg) !important;
  }
  .lp-dark .bg-background,
  .lp-dark .bg-muted {
    background-color: rgba(31, 41, 55, 0.5) !important;
  }
  .lp-dark .border-border-subtle,
  .lp-dark .border-border {
    border-color: var(--lp-border) !important;
  }
  .lp-dark .lp-section-divider {
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent);
  }
  .lp-dark .hover\\:bg-muted:hover {
    background-color: rgba(55, 65, 81, 0.5) !important;
  }
  .lp-dark .hover\\:bg-background:hover {
    background-color: rgba(55, 65, 81, 0.3) !important;
  }

  @keyframes fadeInUp {
    from { opacity: 0; transform: translateY(30px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes slideInRight {
    from { opacity: 0; transform: translateX(-30px); }
    to { opacity: 1; transform: translateX(0); }
  }
  @keyframes float {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-10px); }
  }
  @keyframes pulse-glow {
    0%, 100% { box-shadow: 0 0 20px rgba(var(--lp-primary-rgb, 59, 130, 246), 0.3); }
    50% { box-shadow: 0 0 40px rgba(var(--lp-primary-rgb, 59, 130, 246), 0.6); }
  }
  @keyframes gradient-shift {
    0% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  @keyframes blob {
    0%, 100% { border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%; }
    50% { border-radius: 30% 60% 70% 40% / 50% 60% 30% 60%; }
  }

  .lp-animate { animation: fadeInUp 0.6s ease-out forwards; opacity: 0; }
  .lp-animate-delay-1 { animation-delay: 0.1s; }
  .lp-animate-delay-2 { animation-delay: 0.2s; }
  .lp-animate-delay-3 { animation-delay: 0.3s; }
  .lp-animate-delay-4 { animation-delay: 0.4s; }
  .lp-animate-delay-5 { animation-delay: 0.5s; }

  .lp-glass {
    background: rgba(255, 255, 255, 0.85);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.3);
  }
  .lp-glass-dark {
    background: rgba(0, 0, 0, 0.15);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .lp-card {
    background: #ffffff;
    border: 1px solid rgba(0, 0, 0, 0.06);
    border-radius: 16px;
    transition: all 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  }
  .lp-card:hover {
    transform: translateY(-6px);
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.08), 0 8px 20px rgba(0, 0, 0, 0.04);
  }

  .lp-section {
    position: relative;
    overflow: hidden;
  }

  .lp-hero-bg-pattern {
    position: absolute;
    inset: 0;
    opacity: 0.06;
    background-image: radial-gradient(circle at 25px 25px, currentColor 2px, transparent 0);
    background-size: 50px 50px;
  }

  .lp-blob {
    position: absolute;
    filter: blur(80px);
    opacity: 0.15;
    animation: blob 8s ease-in-out infinite;
    border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
  }

  .lp-cta-btn {
    position: relative;
    overflow: hidden;
    transition: all 0.3s ease;
  }
  .lp-cta-btn::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, rgba(255,255,255,0.2) 0%, transparent 50%, rgba(255,255,255,0.1) 100%);
    opacity: 0;
    transition: opacity 0.3s;
  }
  .lp-cta-btn:hover::before { opacity: 1; }
  .lp-cta-btn:hover { transform: translateY(-2px) scale(1.02); }

  .lp-gradient-text {
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .lp-section-divider {
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(0,0,0,0.08), transparent);
    margin: 0 auto;
    max-width: 80%;
  }

  .lp-accordion-content {
    display: grid;
    grid-template-rows: 0fr;
    transition: grid-template-rows 0.35s ease, padding 0.35s ease;
  }
  .lp-accordion-content.open {
    grid-template-rows: 1fr;
  }
  .lp-accordion-inner {
    overflow: hidden;
  }

  /* ═══ Dark-mode-aware utility classes (§7.5) ═══ */

  /* Gradient heading text — uses theme colors, stays visible in dark mode */
  .lp-heading-gradient {
    background: linear-gradient(135deg, var(--lp-primary), var(--lp-secondary));
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  /* Text colored with theme secondary — auto-adjusts in dark mode */
  .lp-text-primary { color: var(--lp-primary); }
  .lp-text-secondary { color: var(--lp-secondary); }
  .lp-text-accent { color: var(--lp-accent); }
  .lp-text-body { color: var(--lp-text); }
  .lp-text-body-muted { color: var(--lp-text-muted); }

  /* Icon container with subtle theme background */
  .lp-icon-bg {
    background: linear-gradient(135deg, rgba(var(--lp-primary-rgb, 59, 130, 246), 0.08), rgba(var(--lp-secondary-rgb, 30, 64, 175), 0.08));
    color: var(--lp-primary);
  }
  .lp-dark .lp-icon-bg {
    background: linear-gradient(135deg, rgba(var(--lp-primary-rgb, 59, 130, 246), 0.2), rgba(var(--lp-secondary-rgb, 30, 64, 175), 0.2));
  }

  /* Section with light gradient background */
  .lp-section-bg-light {
    background: linear-gradient(180deg, var(--lp-bg) 0%, rgba(var(--lp-primary-rgb, 59, 130, 246), 0.03) 100%);
  }
  .lp-dark .lp-section-bg-light {
    background: linear-gradient(180deg, var(--lp-bg) 0%, rgba(var(--lp-primary-rgb, 59, 130, 246), 0.08) 100%);
  }

  /* Card subtext — muted in light, slightly brighter in dark */
  .lp-dark .text-gray-400 { color: #9CA3AF !important; }
  .lp-dark .text-gray-300 { color: #D1D5DB !important; }

  /* FAQ accordion in dark mode */
  .lp-dark .lp-accordion-content p { color: var(--lp-text-muted); }

  /* Contact form inputs in dark mode */
  .lp-dark input, .lp-dark textarea {
    background-color: var(--lp-card-bg) !important;
    color: var(--lp-text) !important;
    border-color: var(--lp-border) !important;
  }
  .lp-dark label { color: var(--lp-text) !important; }

  /* Gradient CTA button — uses theme vars */
  .lp-btn-gradient {
    background: linear-gradient(135deg, var(--lp-primary), var(--lp-secondary));
    color: #ffffff;
  }

  @media (max-width: 768px) {
    .lp-hero-title { font-size: 2.25rem !important; }
    .lp-section-title { font-size: 1.75rem !important; }
  }
`

/**
 * Generate dynamic CSS variables from landing page config colors
 */
export function generateCssVariables(colors: {
    primary: string
    secondary: string
    accent: string
    background: string
    primaryRgb: string
    secondaryRgb: string
}): string {
    return `
        .lp-root {
            --lp-primary: ${colors.primary};
            --lp-secondary: ${colors.secondary};
            --lp-accent: ${colors.accent};
            --lp-bg: ${colors.background};
            --lp-primary-rgb: ${colors.primaryRgb};
            --lp-secondary-rgb: ${colors.secondaryRgb};
        }
    `
}

/**
 * Theme settings type for CSS generation
 */
interface ThemeSettingsForCss {
    typography?: {
        headingFont?: string | null
        bodyFont?: string | null
        headingWeight?: number | string
        baseFontSize?: number | string
        lineHeight?: 'tight' | 'normal' | 'relaxed'
    }
    colors?: {
        textPrimary?: string | null
        textSecondary?: string | null
        textMuted?: string
        border?: string
        cardBackground?: string
    }
    spacing?: {
        sectionPadding?: 'compact' | 'normal' | 'spacious'
        containerWidth?: 'narrow' | 'default' | 'wide' | 'full'
    }
    style?: {
        borderRadius?: 'none' | 'sm' | 'md' | 'lg' | 'full'
        shadowIntensity?: 'none' | 'subtle' | 'medium' | 'strong'
        cardStyle?: 'flat' | 'bordered' | 'elevated'
    }
    animations?: {
        enabled?: boolean
        speed?: 'slow' | 'normal' | 'fast'
        type?: 'fade' | 'slide' | 'scale'
    }
    mode?: 'light' | 'dark' | 'auto'
}

/**
 * Generate CSS variables and styles from theme settings
 */
export function generateThemeStyles(theme: ThemeSettingsForCss | undefined | null, fontFamily: string): string {
    // Always generate styles, use defaults when theme is undefined
    const safeTheme = theme || {}

    const lineHeightMap = { tight: '1.25', normal: '1.5', relaxed: '1.75' }
    const sectionPaddingMap = { compact: '3rem', normal: '6rem', spacious: '8rem' }
    const containerWidthMap = { narrow: '56rem', default: '72rem', wide: '80rem', full: '100%' }
    const borderRadiusMap = { none: '0', sm: '0.25rem', md: '0.75rem', lg: '1rem', full: '1.5rem' }
    const shadowMap = {
        none: 'none',
        subtle: '0 1px 3px rgba(0,0,0,0.08)',
        medium: '0 4px 20px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04)',
        strong: '0 20px 60px rgba(0,0,0,0.12), 0 8px 20px rgba(0,0,0,0.08)'
    }
    const animationSpeedMap = { slow: '0.8s', normal: '0.5s', fast: '0.3s' }

    const headingFont = safeTheme.typography?.headingFont || fontFamily || 'Cairo'
    const bodyFont = safeTheme.typography?.bodyFont || fontFamily || 'Cairo'
    const headingWeight = safeTheme.typography?.headingWeight || 700
    const baseFontSize = safeTheme.typography?.baseFontSize || 16
    const lineHeight = lineHeightMap[safeTheme.typography?.lineHeight || 'normal']
    
    const textMuted = safeTheme.colors?.textMuted || '#6B7280'
    const borderColor = safeTheme.colors?.border || '#E5E7EB'
    const cardBg = safeTheme.colors?.cardBackground || '#FFFFFF'
    
    const sectionPadding = sectionPaddingMap[safeTheme.spacing?.sectionPadding || 'normal']
    const containerWidth = containerWidthMap[safeTheme.spacing?.containerWidth || 'default']
    
    const borderRadius = borderRadiusMap[safeTheme.style?.borderRadius || 'md']
    const shadow = shadowMap[safeTheme.style?.shadowIntensity || 'medium']
    const cardStyle = safeTheme.style?.cardStyle || 'elevated'
    
    const animationsEnabled = safeTheme.animations?.enabled !== false
    const animationSpeed = animationSpeedMap[safeTheme.animations?.speed || 'normal']

    let cardBorder = 'none'
    let cardShadow = shadow
    if (cardStyle === 'flat') {
        cardShadow = 'none'
        cardBorder = 'none'
    } else if (cardStyle === 'bordered') {
        cardShadow = 'none'
        cardBorder = `1px solid ${borderColor}`
    }

    return `
        .lp-root {
            --lp-heading-font: ${headingFont}, sans-serif;
            --lp-body-font: ${bodyFont}, sans-serif;
            --lp-heading-weight: ${headingWeight};
            --lp-base-font-size: ${baseFontSize}px;
            --lp-line-height: ${lineHeight};
            --lp-text-muted: ${textMuted};
            --lp-border-color: ${borderColor};
            --lp-card-bg: ${cardBg};
            --lp-section-padding: ${sectionPadding};
            --lp-container-width: ${containerWidth};
            --lp-border-radius: ${borderRadius};
            --lp-shadow: ${shadow};
            --lp-card-border: ${cardBorder};
            --lp-card-shadow: ${cardShadow};
            --lp-animation-speed: ${animationSpeed};
        }

        body.lp-body, .lp-root {
            font-family: var(--lp-body-font) !important;
            font-size: var(--lp-base-font-size) !important;
            line-height: var(--lp-line-height) !important;
        }

        .lp-root, .lp-root * {
            font-family: var(--lp-body-font) !important;
        }

        .lp-root h1, .lp-root h2, .lp-root h3, .lp-root h4, .lp-root h5, .lp-root h6, .lp-heading {
            font-family: var(--lp-heading-font) !important;
            font-weight: var(--lp-heading-weight) !important;
        }

        .lp-section {
            padding-top: var(--lp-section-padding);
            padding-bottom: var(--lp-section-padding);
        }

        .lp-container {
            max-width: var(--lp-container-width);
            margin: 0 auto;
        }

        .lp-card {
            background: var(--lp-card-bg);
            border: var(--lp-card-border);
            border-radius: var(--lp-border-radius);
            box-shadow: var(--lp-card-shadow);
        }

        .lp-text-muted {
            color: var(--lp-text-muted);
        }

        ${!animationsEnabled ? `
            .lp-animate {
                animation: none !important;
                opacity: 1 !important;
            }
        ` : `
            .lp-animate {
                animation-duration: var(--lp-animation-speed);
            }
        `}
    `
}

/**
 * Section style overrides type for CSS generation
 */
interface SectionStyleOverridesForCss {
    background?: {
        type: 'color' | 'gradient' | 'image'
        color?: string
        gradient?: {
            from: string
            to: string
            direction: string
        }
        image?: {
            url: string
            overlay?: string
            overlayOpacity?: number
            position: 'cover' | 'contain' | 'fixed'
        }
    }
    padding?: {
        top: 'none' | 'sm' | 'md' | 'lg' | 'xl'
        bottom: 'none' | 'sm' | 'md' | 'lg' | 'xl'
    }
    layout?: {
        alignment: 'left' | 'center' | 'right'
        columns?: number
        maxWidth?: 'narrow' | 'default' | 'wide' | 'full'
    }
    animation?: {
        type: 'none' | 'fade' | 'slide-up' | 'slide-right' | 'scale'
        delay?: number
    }
    visibility?: {
        desktop: boolean
        tablet: boolean
        mobile: boolean
    }
    customClass?: string
}

const PADDING_MAP = {
    none: '0',
    sm: '2rem',
    md: '4rem',
    lg: '6rem',
    xl: '8rem',
}

const MAX_WIDTH_MAP = {
    narrow: '56rem',
    default: '72rem',
    wide: '80rem',
    full: '100%',
}

const GRADIENT_DIRECTION_MAP: Record<string, string> = {
    'to-b': 'to bottom',
    'to-t': 'to top',
    'to-r': 'to right',
    'to-l': 'to left',
    'to-br': 'to bottom right',
    'to-bl': 'to bottom left',
}

/**
 * Generate inline styles for a section based on style overrides
 */
export function getSectionStyles(overrides: SectionStyleOverridesForCss | undefined): React.CSSProperties {
    if (!overrides) return {}

    const styles: React.CSSProperties = {}

    // Background
    if (overrides.background) {
        const bg = overrides.background
        if (bg.type === 'color' && bg.color) {
            styles.backgroundColor = bg.color
        } else if (bg.type === 'gradient' && bg.gradient) {
            const dir = GRADIENT_DIRECTION_MAP[bg.gradient.direction] || 'to bottom'
            styles.background = `linear-gradient(${dir}, ${bg.gradient.from}, ${bg.gradient.to})`
        } else if (bg.type === 'image' && bg.image?.url) {
            styles.backgroundImage = `url(${bg.image.url})`
            styles.backgroundSize = bg.image.position === 'contain' ? 'contain' : 'cover'
            styles.backgroundPosition = 'center'
            styles.backgroundAttachment = bg.image.position === 'fixed' ? 'fixed' : 'scroll'
        }
    }

    // Padding
    if (overrides.padding) {
        styles.paddingTop = PADDING_MAP[overrides.padding.top] || PADDING_MAP.lg
        styles.paddingBottom = PADDING_MAP[overrides.padding.bottom] || PADDING_MAP.lg
    }

    return styles
}

/**
 * Generate container styles for a section based on style overrides
 */
export function getSectionContainerStyles(overrides: SectionStyleOverridesForCss | undefined): React.CSSProperties {
    if (!overrides?.layout) return {}

    const styles: React.CSSProperties = {}

    if (overrides.layout.maxWidth) {
        styles.maxWidth = MAX_WIDTH_MAP[overrides.layout.maxWidth]
    }

    if (overrides.layout.alignment) {
        styles.textAlign = overrides.layout.alignment
    }

    return styles
}

/**
 * Get animation class for a section
 */
export function getSectionAnimationClass(overrides: SectionStyleOverridesForCss | undefined): string {
    if (!overrides?.animation || overrides.animation.type === 'none') {
        return ''
    }

    const animMap: Record<string, string> = {
        'fade': 'lp-animate',
        'slide-up': 'lp-animate',
        'slide-right': 'lp-animate lp-slide-right',
        'scale': 'lp-animate lp-scale',
    }

    return animMap[overrides.animation.type] || 'lp-animate'
}

/**
 * Get animation delay style
 */
export function getSectionAnimationDelay(overrides: SectionStyleOverridesForCss | undefined): React.CSSProperties {
    if (!overrides?.animation?.delay) return {}
    return { animationDelay: `${overrides.animation.delay}ms` }
}

/**
 * Get visibility classes for responsive hiding
 */
export function getSectionVisibilityClass(overrides: SectionStyleOverridesForCss | undefined): string {
    if (!overrides?.visibility) return ''

    const classes: string[] = []

    if (!overrides.visibility.mobile) {
        classes.push('hidden sm:block')
    }
    if (!overrides.visibility.tablet) {
        classes.push('sm:hidden md:hidden lg:block')
    }
    if (!overrides.visibility.desktop) {
        classes.push('lg:hidden')
    }

    return classes.join(' ')
}

/**
 * Get background overlay element for image backgrounds
 */
export function getSectionOverlayStyles(overrides: SectionStyleOverridesForCss | undefined): React.CSSProperties | null {
    if (!overrides?.background?.image?.overlay) return null

    const opacity = (overrides.background.image.overlayOpacity ?? 50) / 100
    return {
        position: 'absolute',
        inset: 0,
        backgroundColor: overrides.background.image.overlay,
        opacity,
        pointerEvents: 'none',
    }
}
