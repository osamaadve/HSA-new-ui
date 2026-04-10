/**
 * Zod validation schemas for Landing Page System
 * Generated: 2026-01-18
 * Updated: 2026-02-18 (wired up content-specific schemas)
 */

import { z } from 'zod'

// Hex color validation
export const hexColorSchema = z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color (e.g., #3B82F6)')

// Landing page config validation
export const landingPageConfigSchema = z.object({
    logo_url: z.string().url().nullable().optional(),
    logo_position: z.enum(['header', 'hero', 'footer', 'none']).optional(),
    color_primary: hexColorSchema.optional(),
    color_secondary: hexColorSchema.optional(),
    color_accent: hexColorSchema.optional(),
    color_background: hexColorSchema.optional(),
    font_family: z.string().max(100).optional(),
    page_title: z.string().max(200).nullable().optional(),
    meta_description: z.string().max(500).nullable().optional(),
    meta_keywords: z.array(z.string().max(50)).max(10).nullable().optional(),
    cta_enabled: z.boolean().optional(),
    cta_text: z.string().min(1).max(100).optional(),
    cta_url: z.string().url().nullable().optional(),
    cta_style: z.enum(['primary', 'secondary', 'outline', 'ghost']).optional(),
    cta_size: z.enum(['sm', 'default', 'lg']).optional(),
    theme_settings: z.lazy(() => themeSettingsSchema).optional(),
    header_settings: z.lazy(() => headerSettingsSchema).optional(),
    footer_settings: z.lazy(() => footerSettingsSchema).optional(),
    banner_settings: z.lazy(() => bannerSettingsSchema).optional(),
    auth_settings: z.lazy(() => authSettingsSchema).optional(),
    web_chat_settings: z.lazy(() => webChatSettingsSchema).optional(),
})

// ═══════════════════════════════════════════════════════════════════════
// Theme Settings Validation Schemas (Phase 1)
// ═══════════════════════════════════════════════════════════════════════

export const themeTypographySchema = z.object({
    headingFont: z.string().max(100).nullable().optional(),
    bodyFont: z.string().max(100).nullable().optional(),
    headingWeight: z.enum(['400', '500', '600', '700', '800']).or(z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800)])).optional(),
    baseFontSize: z.enum(['14', '16', '18']).or(z.union([z.literal(14), z.literal(16), z.literal(18)])).optional(),
    lineHeight: z.enum(['tight', 'normal', 'relaxed']).optional(),
})

export const themeColorsSchema = z.object({
    textPrimary: hexColorSchema.nullable().optional(),
    textSecondary: hexColorSchema.nullable().optional(),
    textMuted: hexColorSchema.optional(),
    border: hexColorSchema.optional(),
    cardBackground: hexColorSchema.optional(),
})

export const themeSpacingSchema = z.object({
    sectionPadding: z.enum(['compact', 'normal', 'spacious']).optional(),
    containerWidth: z.enum(['narrow', 'default', 'wide', 'full']).optional(),
})

export const themeStyleSchema = z.object({
    borderRadius: z.enum(['none', 'sm', 'md', 'lg', 'full']).optional(),
    buttonRadius: z.enum(['sharp', 'rounded', 'pill']).optional(),
    cardRadius: z.enum(['none', 'sm', 'md', 'lg', 'xl']).optional(),
    dividerShape: z.enum(['none', 'wave', 'curve', 'triangle', 'zigzag', 'arrow', 'tilt', 'waves-layered']).optional(),
    shadowIntensity: z.enum(['none', 'subtle', 'medium', 'strong']).optional(),
    cardStyle: z.enum(['flat', 'bordered', 'elevated']).optional(),
    headingGradient: z.boolean().optional(),
    glassEffect: z.boolean().optional(),
    showDividers: z.boolean().optional(),
    hoverLift: z.boolean().optional(),
    scrollAnimations: z.boolean().optional(),
    premiumEffects: z.boolean().optional(),
    meshBackground: z.boolean().optional(),
    grainTexture: z.boolean().optional(),
    spotlightCursor: z.boolean().optional(),
    floatingDecorations: z.boolean().optional(),
    glowDividers: z.boolean().optional(),
    stepNumbers: z.boolean().optional(),
    progressRings: z.boolean().optional(),
})

export const themeAnimationsSchema = z.object({
    enabled: z.boolean().optional(),
    speed: z.enum(['slow', 'normal', 'fast']).optional(),
    type: z.enum(['fade', 'slide', 'scale']).optional(),
})

export const themeSettingsSchema = z.object({
    typography: themeTypographySchema.optional(),
    colors: themeColorsSchema.optional(),
    spacing: themeSpacingSchema.optional(),
    style: themeStyleSchema.optional(),
    animations: themeAnimationsSchema.optional(),
    mode: z.enum(['light', 'dark', 'auto']).optional(),
})

// ═══════════════════════════════════════════════════════════════════════
// Header & Footer Settings Validation Schemas
// ═══════════════════════════════════════════════════════════════════════

export const navItemSchema = z.object({
    label: z.string().min(1).max(50),
    href: z.string().max(500),
    type: z.enum(['link', 'section', 'external']),
})

export const socialLinkSchema = z.object({
    platform: z.enum(['whatsapp', 'instagram', 'twitter', 'facebook', 'linkedin', 'tiktok', 'youtube', 'snapchat']),
    url: z.string().url().max(500),
})

export const headerSettingsSchema = z.object({
    style: z.enum(['transparent', 'solid', 'gradient']).optional(),
    sticky: z.boolean().optional(),
    showLogo: z.boolean().optional(),
    showTenantName: z.boolean().optional(),
    showCta: z.boolean().optional(),
    navItems: z.array(navItemSchema).max(10).optional(),
    autoGenerateSectionLinks: z.boolean().optional(),
    showPhone: z.boolean().optional(),
    showEmail: z.boolean().optional(),
    socialLinks: z.array(socialLinkSchema).max(10).optional(),
    layout: z.enum(['logo-left', 'logo-center', 'logo-right']).optional(),
    height: z.enum(['compact', 'normal', 'tall']).optional(),
    // Phase 5 additions
    showThemeToggle: z.boolean().optional(),
    showLanguageSelector: z.boolean().optional(),
    availableLanguages: z.array(z.enum(['ar', 'en'])).optional(),
})

// ═══════════════════════════════════════════════════════════════════════
// Banner Settings Validation Schema (Phase 5)
// ═══════════════════════════════════════════════════════════════════════

export const bannerSettingsSchema = z.object({
    enabled: z.boolean().optional(),
    text: z.string().max(200).optional(),
    linkText: z.string().max(50).nullable().optional(),
    linkUrl: z.string().max(500).nullable().optional(),
    backgroundColor: hexColorSchema.optional(),
    textColor: hexColorSchema.optional(),
    position: z.enum(['top', 'bottom']).optional(),
    dismissible: z.boolean().optional(),
    icon: z.string().max(10).nullable().optional(),
})

// ═══════════════════════════════════════════════════════════════════════
// Auth Settings Validation Schema (Tenant Landing Page Auth)
// ═══════════════════════════════════════════════════════════════════════

export const authSettingsSchema = z.object({
    allow_login: z.boolean().optional(),
    allow_signup: z.boolean().optional(),
    login_methods: z.array(z.enum(['email', 'phone'])).optional(),
    phone_country_codes: z.array(z.string().max(10)).optional(),
    signup_requires_approval: z.boolean().optional(),
    redirect_after_login: z.string().max(200).optional(),
    signup_default_role: z.enum(['customer', 'support_agent']).optional(),
    login_button_text: z.string().max(50).nullable().optional(),
    signup_button_text: z.string().max(50).nullable().optional(),
    // Phone OTP
    otp_method: z.enum(['whatsapp', 'sms', 'both']).optional(),
    otp_whatsapp_template_name: z.string().max(100).nullable().optional(),
    otp_whatsapp_template_language: z.string().max(10).nullable().optional(),
    otp_expiry_seconds: z.number().int().min(60).max(600).optional(),
    otp_max_attempts: z.number().int().min(1).max(10).optional(),
    otp_cooldown_seconds: z.number().int().min(30).max(300).optional(),
    sms_provider: z.enum(['supabase', 'twilio_direct']).optional(),
    // Session / Remember Me
    remember_me_enabled: z.boolean().optional(),
    remember_me_hours: z.number().int().min(1).max(720).optional(),
    default_session_hours: z.number().int().min(1).max(720).optional(),
    // Auth Style overrides
    auth_style: z.object({
        modal_style: z.enum(['glass', 'solid', 'gradient', 'minimal']).optional(),
        modal_position: z.enum(['center', 'right', 'left']).optional(),
        modal_size: z.enum(['sm', 'md', 'lg']).optional(),
        show_backdrop_pattern: z.boolean().optional(),
        input_style: z.enum(['default', 'filled', 'underline', 'pill']).optional(),
        input_radius: z.enum(['none', 'sm', 'md', 'lg', 'full']).optional(),
        floating_labels: z.boolean().optional(),
        show_input_icons: z.boolean().optional(),
        button_style: z.enum(['solid', 'gradient', 'outline', 'glass']).optional(),
        button_radius: z.enum(['none', 'sm', 'md', 'lg', 'full']).optional(),
        button_size: z.enum(['sm', 'md', 'lg']).optional(),
        button_shimmer: z.boolean().optional(),
        header_login_style: z.enum(['text', 'outline', 'ghost', 'pill']).optional(),
        header_signup_style: z.enum(['solid', 'gradient', 'pill', 'glow']).optional(),
        modal_animation: z.enum(['fade', 'slide-up', 'scale', 'none']).optional(),
        field_animation: z.enum(['fade', 'slide', 'none']).optional(),
        tab_animation: z.enum(['slide', 'fade', 'none']).optional(),
        show_logo: z.boolean().optional(),
        show_tenant_name: z.boolean().optional(),
        header_style: z.enum(['gradient', 'solid', 'minimal', 'none']).optional(),
        show_header_divider: z.boolean().optional(),
    }).optional(),
})

// ═══════════════════════════════════════════════════════════════════════
// Web Chat Settings Validation Schema
// ═══════════════════════════════════════════════════════════════════════

export const webChatSettingsSchema = z.object({
    enabled: z.boolean().optional(),
    position: z.enum(['bottom-right', 'bottom-left']).optional(),
    welcome_message: z.string().max(500).optional(),
    placeholder_text: z.string().max(200).optional(),
    offline_message: z.string().max(500).optional(),
    primary_color: hexColorSchema.nullable().optional(),
    icon_style: z.enum(['bot', 'chat', 'headset', 'custom']).optional(),
    icon_size: z.enum(['sm', 'md', 'lg']).optional(),
    window_height: z.enum(['compact', 'default', 'tall']).optional(),
    show_branding: z.boolean().optional(),
    show_suggestions: z.boolean().optional(),
    show_sound_toggle: z.boolean().optional(),
    show_handoff_button: z.boolean().optional(),
    show_ticket_button: z.boolean().optional(),
    show_new_conversation_button: z.boolean().optional(),
    auto_open_delay_seconds: z.number().int().min(0).max(120).nullable().optional(),
    require_name_for_visitor: z.boolean().optional(),
    header_title: z.string().max(100).optional(),
    header_subtitle: z.string().max(200).optional(),
    border_radius: z.enum(['none', 'sm', 'md', 'lg', 'full']).optional(),
    animation: z.enum(['slide-up', 'fade', 'scale', 'none']).optional(),
})

export const footerLinkSchema = z.object({
    label: z.string().min(1).max(50),
    href: z.string().max(500),
})

export const footerColumnSchema = z.object({
    title: z.string().min(1).max(100),
    links: z.array(footerLinkSchema).max(10),
})

export const footerSettingsSchema = z.object({
    style: z.enum(['simple', 'columns', 'centered']).optional(),
    showLogo: z.boolean().optional(),
    showCopyright: z.boolean().optional(),
    copyrightText: z.string().max(200).nullable().optional(),
    columns: z.array(footerColumnSchema).max(4).optional(),
    showSocialLinks: z.boolean().optional(),
    socialLinks: z.array(socialLinkSchema).max(10).optional(),
    showContactInfo: z.boolean().optional(),
    backgroundColor: hexColorSchema.nullable().optional(),
    textColor: hexColorSchema.nullable().optional(),
})

// ═══════════════════════════════════════════════════════════════════════
// Section Style Override Validation Schemas (Phase 3)
// ═══════════════════════════════════════════════════════════════════════

export const sectionBackgroundSchema = z.object({
    type: z.enum(['color', 'gradient', 'image']),
    color: hexColorSchema.optional(),
    gradient: z.object({
        from: hexColorSchema,
        to: hexColorSchema,
        direction: z.enum(['to-b', 'to-r', 'to-br', 'to-bl', 'to-t', 'to-l']),
    }).optional(),
    image: z.object({
        url: z.string().url(),
        overlay: hexColorSchema.optional(),
        overlayOpacity: z.number().min(0).max(100).optional(),
        position: z.enum(['cover', 'contain', 'fixed']),
    }).optional(),
})

export const sectionPaddingSchema = z.object({
    top: z.enum(['none', 'sm', 'md', 'lg', 'xl']),
    bottom: z.enum(['none', 'sm', 'md', 'lg', 'xl']),
})

export const sectionLayoutSchema = z.object({
    alignment: z.enum(['left', 'center', 'right']),
    columns: z.enum(['2', '3', '4']).or(z.number().int().min(2).max(4)).optional(),
    maxWidth: z.enum(['narrow', 'default', 'wide', 'full']).optional(),
})

export const sectionAnimationSchema = z.object({
    type: z.enum(['none', 'fade', 'slide-up', 'slide-right', 'scale']),
    delay: z.number().min(0).max(2000).optional(),
})

export const sectionVisibilitySchema = z.object({
    desktop: z.boolean(),
    tablet: z.boolean(),
    mobile: z.boolean(),
})

export const sectionStyleOverridesSchema = z.object({
    background: sectionBackgroundSchema.optional(),
    padding: sectionPaddingSchema.optional(),
    layout: sectionLayoutSchema.optional(),
    animation: sectionAnimationSchema.optional(),
    visibility: sectionVisibilitySchema.optional(),
    customClass: z.string().max(200).optional(),
    cardVariant: z.enum(['default', 'glass', 'flat', 'outlined']).optional(),
    headingStyle: z.enum(['gradient', 'solid', 'underline']).optional(),
})

// ═══════════════════════════════════════════════════════════════════════
// Hero Enhanced Content Validation Schemas (Phase 4)
// ═══════════════════════════════════════════════════════════════════════

export const heroSlideshowSchema = z.object({
    images: z.array(z.object({
        url: z.string().url(),
        alt: z.string().max(200).optional(),
    })).min(1).max(10),
    interval: z.number().min(3).max(15).optional(),
    transition: z.enum(['fade', 'slide', 'zoom', 'blur', 'flip', 'kenburns']).optional(),
    transitionDuration: z.number().min(300).max(2000).optional(),
    autoPlay: z.boolean().optional(),
    pauseOnHover: z.boolean().optional(),
    showIndicators: z.boolean().optional(),
    showArrows: z.boolean().optional(),
    overlay: hexColorSchema.optional(),
    overlayOpacity: z.number().min(0).max(100).optional(),
})

export const heroContentAnimationSchema = z.object({
    intro: z.enum(['none', 'fade-up', 'fade-down', 'slide-right', 'slide-left', 'zoom-in', 'blur-in', 'typewriter']).optional(),
    stagger: z.boolean().optional(),
    staggerDelay: z.number().min(50).max(300).optional(),
})

export const heroBackgroundSchema = z.object({
    type: z.enum(['color', 'gradient', 'image', 'video', 'slideshow']),
    color: hexColorSchema.optional(),
    gradient: z.object({
        from: hexColorSchema,
        to: hexColorSchema,
        direction: z.enum(['to-b', 'to-r', 'to-br', 'to-bl']),
    }).optional(),
    image: z.object({
        url: z.string().url(),
        overlay: hexColorSchema.optional(),
        overlayOpacity: z.number().min(0).max(100).optional(),
        position: z.enum(['cover', 'contain', 'fixed']),
        parallax: z.boolean().optional(),
    }).optional(),
    video: z.object({
        url: z.string().url(),
        poster: z.string().url().optional(),
        overlay: hexColorSchema.optional(),
        overlayOpacity: z.number().min(0).max(100).optional(),
    }).optional(),
    slideshow: heroSlideshowSchema.optional(),
})

export const heroCtaSchema = z.object({
    text: z.string().min(1).max(50),
    url: z.string().max(500),
    style: z.enum(['primary', 'secondary', 'outline', 'ghost']),
    size: z.enum(['sm', 'md', 'lg']),
    icon: z.string().max(10).optional(),
})

export const heroLayoutSchema = z.object({
    variant: z.enum(['centered', 'left-aligned', 'right-aligned', 'split-image-right', 'split-image-left']),
    height: z.enum(['auto', 'screen', 'large', 'medium']),
    contentWidth: z.enum(['narrow', 'default', 'wide']),
    verticalAlign: z.enum(['top', 'center', 'bottom']),
})

export const heroMediaSchema = z.object({
    type: z.enum(['none', 'image', 'video', 'lottie']),
    url: z.string().url().optional(),
    alt: z.string().max(200).optional(),
    position: z.enum(['background', 'side', 'floating']),
    size: z.enum(['small', 'medium', 'large', 'full']).optional(),
})

export const heroDecorationSchema = z.object({
    showPattern: z.boolean().optional(),
    showBlobs: z.boolean().optional(),
    showParticles: z.boolean().optional(),
    patternColor: hexColorSchema.optional(),
    blobColors: z.array(hexColorSchema).max(3).optional(),
    bgShape: z.enum(['none', 'shatter', 'paint-splash', 'geometric', 'liquid', 'waves-abstract', 'dots-grid', 'circles']).optional(),
    bgShapeColor: hexColorSchema.optional(),
    bgShapeOpacity: z.number().min(0).max(100).optional(),
    maskStyle: z.enum(['none', 'brush-stroke', 'torn-paper', 'distressed', 'deckle-edge', 'painted', 'diagonal-rough', 'wave-rough', 'custom']).optional(),
    maskWidth: z.number().min(80).max(120).optional(),
    maskHeight: z.number().min(80).max(120).optional(),
    customMask: z.object({
        noiseType: z.enum(['turbulence', 'fractalNoise']).optional(),
        frequencyX: z.number().min(0.005).max(0.1).optional(),
        frequencyY: z.number().min(0.005).max(0.1).optional(),
        octaves: z.number().int().min(1).max(6).optional(),
        scale: z.number().min(10).max(80).optional(),
        seed: z.number().int().min(1).max(100).optional(),
        blur: z.number().min(0).max(5).optional(),
        inset: z.number().min(0).max(80).optional(),
        borderRadius: z.number().min(0).max(40).optional(),
    }).optional(),
})

export const heroEnhancedContentSchema = z.object({
    heading: z.string().min(1).max(200),
    subheading: z.string().max(500).optional(),
    badge: z.string().max(50).optional(),
    badgeColor: hexColorSchema.optional(),
    ctas: z.array(heroCtaSchema).max(3).optional(),
    media: heroMediaSchema.optional(),
    layout: heroLayoutSchema.optional(),
    background: heroBackgroundSchema.optional(),
    decoration: heroDecorationSchema.optional(),
    contentAnimation: heroContentAnimationSchema.optional(),
    textColor: hexColorSchema.optional(),
    headingSize: z.enum(['default', 'large', 'xl']).optional(),
})

// Section content validation (base — accepts any JSON for backward compatibility)
export const sectionContentSchema = z.record(z.any())

// ═══════════════════════════════════════════════════════════════════════
// Type-specific section content schemas
// ═══════════════════════════════════════════════════════════════════════

export const heroSectionContentSchema = z.object({
    heading: z.string().min(1).max(200),
    subheading: z.string().max(300).optional(),
    background_image_url: z.string().url().optional(),
    cta_position: z.enum(['center', 'left', 'right']).optional(),
})

export const featureItemSchema = z.object({
    icon: z.string().optional(),
    title: z.string().min(1).max(100),
    description: z.string().max(500)
})

export const featuresSectionContentSchema = z.object({
    heading: z.string().min(1).max(200),
    description: z.string().max(500).optional(),
    items: z.array(featureItemSchema)
})

// Dynamic data binding fields — shared by services/products
const dynamicBindingFields = {
    data_source: z.enum(['static', 'catalog']).optional(),
    catalog_type: z.enum(['services', 'products']).optional(),
    section_code: z.string().max(100).optional(),
    category_id: z.string().uuid().optional(),
    featured_only: z.boolean().optional(),
    max_items: z.number().int().min(1).max(50).optional(),
    display_style: z.enum(['grid', 'list', 'carousel']).optional(),
}

export const servicesSectionContentSchema = z.object({
    heading: z.string().min(1).max(200),
    description: z.string().max(500).optional(),
    items: z.array(z.object({
        icon: z.string().optional(),
        title: z.string().min(1).max(100),
        description: z.string().max(500).optional(),
    })).optional(),
    ...dynamicBindingFields,
})

export const productsSectionContentSchema = z.object({
    heading: z.string().min(1).max(200),
    description: z.string().max(500).optional(),
    ...dynamicBindingFields,
})

export const aboutSectionContentSchema = z.object({
    heading: z.string().min(1).max(200),
    description: z.string().max(2000).optional(),
})

export const statisticItemSchema = z.object({
    value: z.string().min(1).max(50),
    label: z.string().min(1).max(100),
    icon: z.string().optional()
})

export const statisticsSectionContentSchema = z.object({
    heading: z.string().max(200).optional(),
    items: z.array(statisticItemSchema)
})

export const testimonialItemSchema = z.object({
    name: z.string().min(1).max(100),
    role: z.string().max(100).optional(),
    avatar_url: z.string().url().optional(),
    content: z.string().min(1).max(1000),
    rating: z.number().int().min(1).max(5).optional()
})

export const testimonialsSectionContentSchema = z.object({
    heading: z.string().min(1).max(200),
    items: z.array(testimonialItemSchema)
})

export const faqItemSchema = z.object({
    question: z.string().min(1).max(300),
    answer: z.string().min(1).max(2000)
})

export const faqSectionContentSchema = z.object({
    heading: z.string().min(1).max(200),
    items: z.array(faqItemSchema)
})

export const contactSectionContentSchema = z.object({
    heading: z.string().min(1).max(200),
    description: z.string().max(500).optional(),
    email: z.string().email().optional(),
    phone: z.string().max(50).optional(),
    address: z.string().max(300).optional(),
    show_form: z.boolean().optional(),
    auto_channels: z.boolean().optional(),
    channels: z.array(z.enum(['whatsapp', 'messenger', 'telegram', 'instagram'])).optional(),
})

export const galleryItemSchema = z.object({
    image_url: z.string().url().optional(),
    url: z.string().url().optional(),
    caption: z.string().max(200).optional(),
    title: z.string().max(200).optional(),
})

export const gallerySectionContentSchema = z.object({
    heading: z.string().max(200).optional(),
    description: z.string().max(500).optional(),
    items: z.array(galleryItemSchema).optional(),
})

export const pricingItemSchema = z.object({
    name: z.string().max(100).optional(),
    title: z.string().max(100).optional(),
    price: z.string().max(50),
    period: z.string().max(50).optional(),
    features: z.array(z.string().max(200)).optional(),
    recommended: z.boolean().optional(),
    cta_text: z.string().max(100).optional(),
    cta_url: z.string().max(500).optional(),
})

export const pricingSectionContentSchema = z.object({
    heading: z.string().max(200).optional(),
    description: z.string().max(500).optional(),
    items: z.array(pricingItemSchema).optional(),
})

export const customSectionContentSchema = z.object({
    heading: z.string().max(200).optional(),
    description: z.string().max(5000).optional(),
})

// ═══════════════════════════════════════════════════════════════════════
// Content schema resolver — maps section_type to its content schema
// ═══════════════════════════════════════════════════════════════════════

const contentSchemaMap: Record<string, z.ZodType> = {
    hero: heroSectionContentSchema,
    features: featuresSectionContentSchema,
    services: servicesSectionContentSchema,
    products: productsSectionContentSchema,
    about: aboutSectionContentSchema,
    statistics: statisticsSectionContentSchema,
    testimonials: testimonialsSectionContentSchema,
    faq: faqSectionContentSchema,
    contact: contactSectionContentSchema,
    gallery: gallerySectionContentSchema,
    pricing: pricingSectionContentSchema,
    custom: customSectionContentSchema,
}

/**
 * Get the content validation schema for a given section type.
 * Falls back to z.record(z.any()) for unknown types.
 */
export function getContentSchemaForType(sectionType: string): z.ZodType {
    return contentSchemaMap[sectionType] || sectionContentSchema
}

// ═══════════════════════════════════════════════════════════════════════
// Main section schema with content validation
// ═══════════════════════════════════════════════════════════════════════

// Base section schema (ZodObject — supports .partial() for PATCH endpoints)
export const landingPageSectionBaseSchema = z.object({
    section_type: z.enum([
        'hero',
        'features',
        'services',
        'products',
        'about',
        'statistics',
        'testimonials',
        'faq',
        'contact',
        'gallery',
        'pricing',
        'custom'
    ]),
    section_key: z.string().min(1).max(100),
    is_visible: z.boolean(),
    display_order: z.number().int().positive(),
    content: sectionContentSchema,
    style_overrides: z.record(z.any()).optional(),
})

// Full section schema with content validation (for POST/create)
export const landingPageSectionSchema = landingPageSectionBaseSchema.superRefine((data, ctx) => {
    // Validate content against the type-specific schema
    const schema = contentSchemaMap[data.section_type]
    if (schema && data.content) {
        const result = schema.safeParse(data.content)
        if (!result.success) {
            for (const issue of result.error.issues) {
                ctx.addIssue({
                    ...issue,
                    path: ['content', ...issue.path],
                })
            }
        }
    }
})

// Asset upload validation
export const assetUploadSchema = z.object({
    asset_type: z.enum(['logo', 'hero_image', 'section_image', 'icon', 'background']),
    usage_context: z.string().max(100).optional(),
})

// Section reorder validation
export const sectionReorderSchema = z.object({
    sections: z.array(z.object({
        id: z.string().uuid(),
        display_order: z.number().int().positive()
    }))
})

