/**
 * Landing Page Section Types and Interfaces
 */

import type { LandingPageConfig, LandingPageSection } from '@/lib/types/landing-page'

/**
 * Theme colors extracted from landing page config
 */
export interface LandingTheme {
    primary: string
    secondary: string
    accent: string
    background: string
    primaryRgb: string
    secondaryRgb: string
}

/**
 * Base props for all section components
 */
export interface BaseSectionProps {
    section: LandingPageSection
    theme: LandingTheme
}

/**
 * Props for sections that need tenant context
 */
export interface TenantSectionProps extends BaseSectionProps {
    tenantSlug: string
}

/**
 * Props for header component
 */
export interface LandingHeaderProps {
    config: LandingPageConfig
    theme: LandingTheme
    tenantSlug: string
}

/**
 * Props for footer component
 */
export interface LandingFooterProps {
    config: LandingPageConfig
    theme: LandingTheme
}

/**
 * Feature item in features section
 */
export interface FeatureItem {
    icon?: string
    title: string
    description?: string
}

/**
 * Statistic item in statistics section
 */
export interface StatisticItem {
    icon?: string
    value: string | number
    label: string
}

/**
 * Testimonial item in testimonials section
 */
export interface TestimonialItem {
    name: string
    role?: string
    avatar_url?: string
    content: string
    rating?: number
}

/**
 * FAQ item in FAQ section
 */
export interface FaqItem {
    question: string
    answer: string
}

/**
 * Gallery item in gallery section
 */
export interface GalleryItem {
    image_url?: string
    url?: string
    caption?: string
    title?: string
}

/**
 * Pricing item in pricing section
 */
export interface PricingItem {
    name?: string
    title?: string
    price: string
    period?: string
    features?: string[]
    cta_text?: string
    cta_url?: string
    recommended?: boolean
}

/**
 * Service item for static content
 */
export interface ServiceItem {
    icon?: string
    title: string
    description?: string
}

/**
 * Product item for static content
 */
export interface ProductItem {
    icon?: string
    title: string
    description?: string
    price?: string
    badge?: string
}
