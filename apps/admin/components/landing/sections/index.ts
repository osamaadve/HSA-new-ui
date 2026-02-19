/**
 * Landing Page Sections - Barrel Export
 * 
 * This module exports all landing page section components, utilities, and types
 * for building tenant-specific landing pages.
 */

// Styles
export { 
    landingStyles, 
    generateCssVariables, 
    generateThemeStyles,
    getSectionStyles,
    getSectionContainerStyles,
    getSectionAnimationClass,
    getSectionAnimationDelay,
    getSectionVisibilityClass,
    getSectionOverlayStyles,
} from './styles'

// Utilities
export { hexToRgb, getAnimationDelay, isSystemFont, getGoogleFontUrl, SYSTEM_FONTS } from './utils'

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
} from './types'

// Context
export { LandingProvider, useLandingContext, extractTheme } from './context'

// Layout Components
export { LandingHeader } from './LandingHeader'
export { LandingFooter } from './LandingFooter'
export { LandingBanner } from './LandingBanner'

// Image Optimization
export { OptimizedImage, generateSrcSet, getOptimalImageSize } from './OptimizedImage'

// Focus Management
export { useFocusTrap, useSkipLink, useAnnounce } from './useFocusTrap'

// Drag and Drop
export {
    useDragDrop,
    dragDropStyles,
    getDragDropItemStyle,
    type DragDropItem,
    type UseDragDropOptions,
    type UseDragDropReturn,
} from './useDragDrop'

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

// Version History
export {
    useVersionHistory,
    formatVersionDate,
    getRelativeTime,
    type LandingPageVersion,
    type VersionHistoryState,
    type UseVersionHistoryOptions,
    type UseVersionHistoryReturn,
    type VersionDiff,
} from './useVersionHistory'

// A/B Testing
export {
    useABTesting,
    calculateSignificance,
    determineWinner,
    type ABTest,
    type ABTestVariant,
    type ABTestResult,
    type ABTestAnalytics,
    type UseABTestingOptions,
    type UseABTestingReturn,
} from './useABTesting'

// Security Utilities
export {
    isValidUrl,
    sanitizeUrl,
    sanitizeHtml,
    escapeHtml,
    sanitizeImageUrl,
    getSafeLinkProps,
} from './security'

// Zod Validation Schemas
export {
    heroContentSchema,
    featuresContentSchema,
    servicesContentSchema,
    testimonialsContentSchema,
    faqContentSchema,
    contactContentSchema,
    galleryContentSchema,
    pricingContentSchema,
    statisticsContentSchema,
    aboutContentSchema,
    customContentSchema,
    sectionContentSchemas,
    sectionTypeSchema,
    landingPageSectionSchema,
    styleOverridesSchema,
    validateSectionContent,
    type HeroContent,
    type FeaturesContent,
    type ServicesContent,
    type TestimonialsContent,
    type FaqContent,
    type ContactContent,
    type GalleryContent,
    type PricingContent,
    type StatisticsContent,
    type AboutContent,
    type CustomContent,
    type SectionType,
    type LandingPageSectionData,
} from './schemas'

// Skeleton Loaders
export {
    HeroSkeleton,
    FeaturesSkeleton,
    CardGridSkeleton,
    StatisticsSkeleton,
    TestimonialsSkeleton,
    GallerySkeleton,
    FaqSkeleton,
    ContactSkeleton,
    PricingSkeleton,
    LandingPageSkeleton,
} from './SkeletonLoaders'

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
