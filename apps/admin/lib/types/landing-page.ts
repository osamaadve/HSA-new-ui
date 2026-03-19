/**
 * TypeScript type definitions for Landing Page System
 * Generated: 2026-01-18
 */

// ═══════════════════════════════════════════════════════════════════════════
// Theme Settings Types (must be defined before LandingPageConfig)
// ═══════════════════════════════════════════════════════════════════════════

export interface ThemeTypography {
    headingFont?: string | null
    bodyFont?: string | null
    headingWeight?: 400 | 500 | 600 | 700 | 800 | '400' | '500' | '600' | '700' | '800'
    baseFontSize?: 14 | 16 | 18 | '14' | '16' | '18'
    lineHeight?: 'tight' | 'normal' | 'relaxed'
}

export interface ThemeColors {
    textPrimary?: string | null
    textSecondary?: string | null
    textMuted?: string
    border?: string
    cardBackground?: string
}

export interface ThemeSpacing {
    sectionPadding?: 'compact' | 'normal' | 'spacious'
    containerWidth?: 'narrow' | 'default' | 'wide' | 'full'
}

export interface ThemeStyle {
    borderRadius?: 'none' | 'sm' | 'md' | 'lg' | 'full'
    shadowIntensity?: 'none' | 'subtle' | 'medium' | 'strong'
    cardStyle?: 'flat' | 'bordered' | 'elevated'
}

export interface ThemeAnimations {
    enabled?: boolean
    speed?: 'slow' | 'normal' | 'fast'
    type?: 'fade' | 'slide' | 'scale'
}

export interface ThemeSettings {
    typography?: ThemeTypography
    colors?: ThemeColors
    spacing?: ThemeSpacing
    style?: ThemeStyle
    animations?: ThemeAnimations
    mode?: 'light' | 'dark' | 'auto'
}

export interface NavItem {
    label: string
    href: string
    type: 'link' | 'section' | 'external'
}

export interface SocialLink {
    platform: 'whatsapp' | 'instagram' | 'twitter' | 'facebook' | 'linkedin' | 'tiktok' | 'youtube' | 'snapchat'
    url: string
}

export interface HeaderSettings {
    style: 'transparent' | 'solid' | 'gradient'
    sticky: boolean
    showLogo: boolean
    showTenantName: boolean
    showCta: boolean
    navItems: NavItem[]
    autoGenerateSectionLinks: boolean // Auto-generate nav links from visible sections
    showPhone: boolean
    showEmail: boolean
    socialLinks: SocialLink[]
    layout: 'logo-left' | 'logo-center' | 'logo-right'
    height: 'compact' | 'normal' | 'tall'
    // Phase 5 additions
    showThemeToggle: boolean // Dark/Light mode toggle
    showLanguageSelector: boolean // Language selector dropdown
    availableLanguages: Array<'ar' | 'en'>
}

// ═══════════════════════════════════════════════════════════════════════════
// Banner Section (Phase 5)
// ═══════════════════════════════════════════════════════════════════════════

export interface BannerSettings {
    enabled: boolean
    text: string
    linkText?: string
    linkUrl?: string
    backgroundColor: string
    textColor: string
    position: 'top' | 'bottom'
    dismissible: boolean
    icon?: string
}

// ═══════════════════════════════════════════════════════════════════════════
// Color Template Presets (Phase 5)
// ═══════════════════════════════════════════════════════════════════════════

export interface ColorTemplate {
    id: string
    name: string
    primary: string
    secondary: string
    accent: string
    background: string
    textPrimary?: string
    textSecondary?: string
}

export const COLOR_TEMPLATE_PRESETS: ColorTemplate[] = [
    { id: 'ocean', name: 'أزرق محيطي', primary: '#0EA5E9', secondary: '#0284C7', accent: '#38BDF8', background: '#FFFFFF' },
    { id: 'forest', name: 'أخضر طبيعي', primary: '#22C55E', secondary: '#16A34A', accent: '#4ADE80', background: '#FFFFFF' },
    { id: 'sunset', name: 'غروب دافئ', primary: '#F97316', secondary: '#EA580C', accent: '#FB923C', background: '#FFFFFF' },
    { id: 'royal', name: 'بنفسجي ملكي', primary: '#8B5CF6', secondary: '#7C3AED', accent: '#A78BFA', background: '#FFFFFF' },
    { id: 'rose', name: 'وردي أنيق', primary: '#EC4899', secondary: '#DB2777', accent: '#F472B6', background: '#FFFFFF' },
    { id: 'slate', name: 'رمادي عصري', primary: '#64748B', secondary: '#475569', accent: '#94A3B8', background: '#FFFFFF' },
    { id: 'gold', name: 'ذهبي فاخر', primary: '#F59E0B', secondary: '#D97706', accent: '#FBBF24', background: '#FFFFFF' },
    { id: 'crimson', name: 'أحمر جريء', primary: '#DC2626', secondary: '#B91C1C', accent: '#EF4444', background: '#FFFFFF' },
]

export interface FooterLink {
    label: string
    href: string
}

export interface FooterColumn {
    title: string
    links: FooterLink[]
}

export interface FooterSettings {
    style: 'simple' | 'columns' | 'centered'
    showLogo: boolean
    showCopyright: boolean
    copyrightText: string | null
    columns: FooterColumn[]
    showSocialLinks: boolean
    socialLinks: SocialLink[]
    showContactInfo: boolean
    backgroundColor: string | null
    textColor: string | null
}

// ═══════════════════════════════════════════════════════════════════════════
// Section Style Overrides (Phase 3)
// ═══════════════════════════════════════════════════════════════════════════

export interface SectionBackground {
    type: 'color' | 'gradient' | 'image'
    color?: string
    gradient?: {
        from: string
        to: string
        direction: 'to-b' | 'to-r' | 'to-br' | 'to-bl' | 'to-t' | 'to-l'
    }
    image?: {
        url: string
        overlay?: string
        overlayOpacity?: number
        position: 'cover' | 'contain' | 'fixed'
    }
}

export interface SectionPadding {
    top: 'none' | 'sm' | 'md' | 'lg' | 'xl'
    bottom: 'none' | 'sm' | 'md' | 'lg' | 'xl'
}

export interface SectionLayout {
    alignment: 'left' | 'center' | 'right'
    columns?: 2 | 3 | 4
    maxWidth?: 'narrow' | 'default' | 'wide' | 'full'
}

export interface SectionAnimation {
    type: 'none' | 'fade' | 'slide-up' | 'slide-right' | 'scale'
    delay?: number
}

export interface SectionVisibility {
    desktop: boolean
    tablet: boolean
    mobile: boolean
}

export interface SectionStyleOverrides {
    background?: SectionBackground
    padding?: SectionPadding
    layout?: SectionLayout
    animation?: SectionAnimation
    visibility?: SectionVisibility
    customClass?: string
}

// ═══════════════════════════════════════════════════════════════════════════
// Hero Section Enhanced Settings (Phase 4)
// ═══════════════════════════════════════════════════════════════════════════

export interface HeroBackground {
    type: 'color' | 'gradient' | 'image' | 'video'
    color?: string
    gradient?: {
        from: string
        to: string
        direction: 'to-b' | 'to-r' | 'to-br' | 'to-bl'
    }
    image?: {
        url: string
        overlay?: string
        overlayOpacity?: number
        position: 'cover' | 'contain' | 'fixed'
        parallax?: boolean
    }
    video?: {
        url: string
        poster?: string
        overlay?: string
        overlayOpacity?: number
    }
}

export interface HeroCta {
    text: string
    url: string
    style: 'primary' | 'secondary' | 'outline' | 'ghost'
    size: 'sm' | 'md' | 'lg'
    icon?: string
}

export interface HeroLayout {
    variant: 'centered' | 'left-aligned' | 'right-aligned' | 'split-image-right' | 'split-image-left'
    height: 'auto' | 'screen' | 'large' | 'medium'
    contentWidth: 'narrow' | 'default' | 'wide'
    verticalAlign: 'top' | 'center' | 'bottom'
}

export interface HeroMedia {
    type: 'none' | 'image' | 'video' | 'lottie'
    url?: string
    alt?: string
    position: 'background' | 'side' | 'floating'
    size?: 'small' | 'medium' | 'large' | 'full'
}

export interface HeroDecoration {
    showPattern?: boolean
    showBlobs?: boolean
    showParticles?: boolean
    patternColor?: string
    blobColors?: string[]
}

export interface HeroEnhancedContent {
    heading: string
    subheading?: string
    badge?: string
    badgeColor?: string
    ctas?: HeroCta[]
    media?: HeroMedia
    layout?: HeroLayout
    background?: HeroBackground
    decoration?: HeroDecoration
    textColor?: string
    headingSize?: 'default' | 'large' | 'xl'
}

// ═══════════════════════════════════════════════════════════════════════════
// Landing Page Config
// ═══════════════════════════════════════════════════════════════════════════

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
    theme_settings?: ThemeSettings
    header_settings?: HeaderSettings
    footer_settings?: FooterSettings
    banner_settings?: BannerSettings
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    content: Record<string, any>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
    items?: unknown[]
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


