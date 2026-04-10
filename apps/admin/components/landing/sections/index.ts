/**
 * Landing Page Sections - Barrel Export
 * 
 * This module exports all landing page section components, utilities, and types
 * for building tenant-specific landing pages.
 */

// Styles
export { 
    landingStyles, 
    authStyles,
    generateCssVariables, 
    generateThemeStyles,
    getSectionStyles,
    getSectionContainerStyles,
    getSectionAnimationClass,
    getSectionAnimationDelay,
    getSectionVisibilityClass,
    getSectionOverlayStyles,
    getSectionCardClass,
    getSectionHeadingClass,
} from './styles'

// CSS Variable Bridge (Design System Alignment)
export { generateLandingCssVariables, hexToHsl, generateColorScale, getForegroundForHex, getGradientForeground } from './landing-css-injector'
export type { LandingCssConfig } from './landing-css-injector'

// Icons — Theme-aware icon system
export { LandingIcon, SocialBrandIcon, ChannelBrandIcon, ICON_REGISTRY, ICON_GROUPS, EMOJI_FALLBACK } from './landing-icons'
export { WhatsAppIcon, InstagramIcon, TwitterIcon, FacebookIcon, LinkedInIcon, TikTokIcon, YouTubeIcon, SnapchatIcon, TelegramIcon, MessengerIcon } from './landing-icons'

// Utilities
export { hexToRgb, getAnimationDelay, isSystemFont, getGoogleFontUrl, SYSTEM_FONTS, useScrollReveal, useScrollPosition } from './utils'

// Types
export type {
    LandingTheme,
    BaseSectionProps,
    TenantSectionProps,
    LandingHeaderProps,
    LandingFooterProps,
    FeatureItem,
    StatisticItem,
    TestimonialItem,
    FaqItem,
    GalleryItem,
    PricingItem,
    ServiceItem,
    ProductItem,
} from './types'

// Context
export { LandingProvider, useLandingContext, extractTheme } from './context'

// Layout Components
export { LandingHeader } from './LandingHeader'
export { LandingFooter } from './LandingFooter'
export { LandingBanner } from './LandingBanner'

// Chat Widget (Web Channel for Visitors)
export { LandingChatWidget } from './LandingChatWidget'

// Auth Components (Tenant Landing Page Login/Signup)
export { LandingAuthModal } from './LandingAuthModal'
export { EmailLoginForm } from './EmailLoginForm'
export { EmailSignupForm } from './EmailSignupForm'
export { PhoneOtpForm } from './PhoneOtpForm'

// Image Optimization
export { OptimizedImage, generateSrcSet, getOptimalImageSize } from './OptimizedImage'

// Focus Management
export { useFocusTrap, useSkipLink, useAnnounce } from './useFocusTrap'

// Drag and Drop — REMOVED: Dead code, never imported by any consumer (§18.2)
// Source file retained but exports removed to reduce bundle size.

// Internationalization (i18n)
export {
    type Language,
    type LandingTranslations,
    translations,
    arTranslations,
    enTranslations,
    getDirection,
    getFontFamily,
    interpolate,
    LanguageContext,
    useLanguage,
    useLanguageState,
} from './i18n'
export { LanguageProvider } from './LanguageProvider'

// Section Templates
export {
    type SectionTemplate,
    heroTemplates,
    featuresTemplates,
    testimonialsTemplates,
    faqTemplates,
    contactTemplates,
    pricingTemplates,
    statisticsTemplates,
    galleryTemplates,
    allTemplates,
    getTemplatesByCategory,
    getTemplateById,
    applyTemplate,
} from './templates'

// Version History — REMOVED: Dead code, admin uses version-history.tsx component instead (§18.2)
// A/B Testing — REMOVED: Dead code, no backend or admin UI exists (§18.2)

// Security Utilities
export {
    isValidUrl,
    sanitizeUrl,
    sanitizeHtml,
    escapeHtml,
    sanitizeImageUrl,
    getSafeLinkProps,
} from './security'

// Zod Validation Schemas — DEPRECATED (§15.2, §6.9)
// Source of truth is lib/validations/landing-page.ts
// These schemas have divergent field definitions and should NOT be used.
// Kept for backward compatibility but re-exports removed.
// TODO: Delete sections/schemas.ts once confirmed no external consumers exist.

// Skeleton Loaders — REMOVED: Dead code, landing page uses inline LoadingState (§18.2)

// Section Dividers
export { SectionDivider, DIVIDER_SHAPES } from './section-dividers'
export type { DividerShape } from './section-dividers'

// Section Components
export { HeroSection } from './HeroSection'
export { FeaturesSection } from './FeaturesSection'
export { ServicesSection } from './ServicesSection'
export { ProductsSection } from './ProductsSection'
export { AboutSection } from './AboutSection'
export { StatisticsSection } from './StatisticsSection'
export { TestimonialsSection } from './TestimonialsSection'
export { FaqSection } from './FaqSection'
export { ContactSection } from './ContactSection'
export { GallerySection } from './GallerySection'
export { PricingSection } from './PricingSection'
export { CustomSection } from './CustomSection'
