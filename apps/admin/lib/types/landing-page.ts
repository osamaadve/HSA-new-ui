/**
 * TypeScript type definitions for Landing Page System
 * Generated: 2026-01-18
 */

export interface LandingPageConfig {
    id: string
    tenant_id: string
    logo_url: string | null
    logo_position: 'header' | 'hero' | 'footer' | 'none'
    color_primary: string
    color_secondary: string
    color_accent: string
    color_background: string
    font_family: string
    page_title: string | null
    meta_description: string | null
    meta_keywords: string[] | null
    cta_enabled: boolean
    cta_text: string
    cta_url: string | null
    cta_style: 'primary' | 'secondary' | 'outline' | 'ghost'
    cta_size: 'sm' | 'default' | 'lg'
    status: 'draft' | 'published'
    published_at: string | null
    created_at: string
    updated_at: string
}

export type SectionType =
    | 'hero'
    | 'features'
    | 'services'
    | 'products'
    | 'about'
    | 'statistics'
    | 'testimonials'
    | 'faq'
    | 'contact'
    | 'gallery'
    | 'pricing'
    | 'custom'

export interface LandingPageSection {
    id: string
    config_id: string
    section_type: SectionType
    section_key: string
    is_visible: boolean
    display_order: number
    content: Record<string, any>
    style_overrides: Record<string, any>
    created_at: string
    updated_at: string
}

export interface LandingPageAsset {
    id: string
    tenant_id: string
    config_id: string | null
    asset_type: 'logo' | 'hero_image' | 'section_image' | 'icon' | 'background'
    file_name: string
    file_path: string
    file_size: number
    mime_type: string
    usage_context: string | null
    uploaded_at: string
    uploaded_by: string | null
}

export interface LandingPageData {
    config: LandingPageConfig | null
    sections: LandingPageSection[]
}

// Section content type definitions for better type safety
export interface HeroSectionContent {
    heading: string
    subheading?: string
    background_image_url?: string
    cta_position?: 'center' | 'left' | 'right'
}

export interface FeatureItem {
    icon?: string
    title: string
    description: string
}

export interface FeaturesSectionContent {
    heading: string
    description?: string
    items: FeatureItem[]
}

export interface StatisticItem {
    value: string
    label: string
    icon?: string
}

export interface StatisticsSectionContent {
    heading?: string
    items: StatisticItem[]
}

export interface TestimonialItem {
    name: string
    role?: string
    avatar_url?: string
    content: string
    rating?: number
}

export interface TestimonialsSectionContent {
    heading: string
    items: TestimonialItem[]
}

export interface FaqItem {
    question: string
    answer: string
}

export interface FaqSectionContent {
    heading: string
    items: FaqItem[]
}

export interface ContactSectionContent {
    heading: string
    description?: string
    email?: string
    phone?: string
    address?: string
    show_form?: boolean
    auto_channels?: boolean
    channels?: ('whatsapp' | 'messenger' | 'telegram' | 'instagram')[]
}

// Dynamic section content for data-bound sections
export interface DynamicSectionContent {
    heading?: string
    description?: string
    items?: any[]
    data_source?: 'static' | 'catalog'
    catalog_type?: 'services' | 'products'
    section_code?: string
    category_id?: string
    featured_only?: boolean
    max_items?: number
    display_style?: 'grid' | 'list' | 'carousel'
}

export interface ServicesSectionContent extends DynamicSectionContent {
    heading: string
}

export interface ProductsSectionContent extends DynamicSectionContent {
    heading: string
}
