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
    buttonRadius?: 'sharp' | 'rounded' | 'pill'
    cardRadius?: 'none' | 'sm' | 'md' | 'lg' | 'xl'
    dividerShape?: 'none' | 'wave' | 'curve' | 'triangle' | 'zigzag' | 'arrow' | 'tilt' | 'waves-layered'
    shadowIntensity?: 'none' | 'subtle' | 'medium' | 'strong'
    cardStyle?: 'flat' | 'bordered' | 'elevated'
    headingGradient?: boolean
    glassEffect?: boolean
    showDividers?: boolean
    hoverLift?: boolean
    scrollAnimations?: boolean
    // Phase 3: Premium effect toggles
    premiumEffects?: boolean
    meshBackground?: boolean
    grainTexture?: boolean
    spotlightCursor?: boolean
    floatingDecorations?: boolean
    glowDividers?: boolean
    stepNumbers?: boolean
    progressRings?: boolean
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
    style?: 'transparent' | 'solid' | 'gradient'
    sticky?: boolean
    showLogo?: boolean
    showTenantName?: boolean
    showCta?: boolean
    navItems?: NavItem[]
    autoGenerateSectionLinks?: boolean // Auto-generate nav links from visible sections
    showPhone?: boolean
    showEmail?: boolean
    socialLinks?: SocialLink[]
    layout?: 'logo-left' | 'logo-center' | 'logo-right'
    height?: 'compact' | 'normal' | 'tall'
    // Phase 5 additions
    showThemeToggle?: boolean // Dark/Light mode toggle
    showLanguageSelector?: boolean // Language selector dropdown
    availableLanguages?: Array<'ar' | 'en'>
}

// ═══════════════════════════════════════════════════════════════════════════
// Banner Section (Phase 5)
// ═══════════════════════════════════════════════════════════════════════════

export interface BannerSettings {
    enabled?: boolean
    text?: string
    linkText?: string
    linkUrl?: string
    backgroundColor?: string
    textColor?: string
    position?: 'top' | 'bottom'
    dismissible?: boolean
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
    // ── Platform Default ──
    { id: 'platform', name: 'ألوان المنصة', primary: '#7038BE', secondary: '#42C4BE', accent: '#4F5BD5', background: '#FAFAFA' },

    // ── Corporate & Business ──
    { id: 'corporate-blue', name: 'أزرق مؤسسي', primary: '#1E40AF', secondary: '#3B82F6', accent: '#60A5FA', background: '#F8FAFC' },
    { id: 'executive', name: 'تنفيذي أنيق', primary: '#1E293B', secondary: '#6366F1', accent: '#818CF8', background: '#F8FAFC' },
    { id: 'trust', name: 'ثقة واحتراف', primary: '#0F4C81', secondary: '#2D8CFF', accent: '#7CB9FF', background: '#F0F4F8' },

    // ── Technology & SaaS ──
    { id: 'neon-tech', name: 'تقني حديث', primary: '#6D28D9', secondary: '#06B6D4', accent: '#A78BFA', background: '#FAFAFA' },
    { id: 'cyber', name: 'سايبر', primary: '#0EA5E9', secondary: '#8B5CF6', accent: '#22D3EE', background: '#020617' },
    { id: 'startup', name: 'شركات ناشئة', primary: '#4F46E5', secondary: '#EC4899', accent: '#F472B6', background: '#FAFAFA' },

    // ── Healthcare & Wellness ──
    { id: 'medical', name: 'طبي', primary: '#0891B2', secondary: '#14B8A6', accent: '#67E8F9', background: '#F0FDFA' },
    { id: 'wellness', name: 'صحة وعافية', primary: '#059669', secondary: '#10B981', accent: '#6EE7B7', background: '#F0FDF4' },
    { id: 'pharma', name: 'صيدلاني', primary: '#2563EB', secondary: '#38BDF8', accent: '#93C5FD', background: '#EFF6FF' },

    // ── Food & Restaurant ──
    { id: 'restaurant', name: 'مطعم كلاسيكي', primary: '#B91C1C', secondary: '#F59E0B', accent: '#FCD34D', background: '#FFFBEB' },
    { id: 'cafe', name: 'مقهى عصري', primary: '#78350F', secondary: '#D97706', accent: '#FDE68A', background: '#FEF3C7' },
    { id: 'fresh', name: 'طعام صحي', primary: '#15803D', secondary: '#84CC16', accent: '#A3E635', background: '#F7FEE7' },

    // ── Real Estate & Property ──
    { id: 'realestate', name: 'عقارات فاخرة', primary: '#1C1917', secondary: '#B45309', accent: '#F59E0B', background: '#FAF9F6' },
    { id: 'modern-home', name: 'منازل عصرية', primary: '#334155', secondary: '#0EA5E9', accent: '#38BDF8', background: '#F8FAFC' },

    // ── Education ──
    { id: 'education', name: 'تعليمي', primary: '#1D4ED8', secondary: '#F59E0B', accent: '#FBBF24', background: '#FEFCE8' },
    { id: 'academy', name: 'أكاديمي', primary: '#4338CA', secondary: '#7C3AED', accent: '#C084FC', background: '#FAF5FF' },

    // ── E-Commerce & Retail ──
    { id: 'shop', name: 'متجر إلكتروني', primary: '#7C3AED', secondary: '#EC4899', accent: '#FB7185', background: '#FDF2F8' },
    { id: 'luxury', name: 'فاخر', primary: '#1C1917', secondary: '#A16207', accent: '#CA8A04', background: '#FEFDF5' },
    { id: 'minimal-store', name: 'متجر بسيط', primary: '#18181B', secondary: '#3F3F46', accent: '#71717A', background: '#FFFFFF' },

    // ── Creative & Portfolio ──
    { id: 'creative', name: 'إبداعي', primary: '#DB2777', secondary: '#9333EA', accent: '#C084FC', background: '#FAFAFA' },
    { id: 'bold-art', name: 'فني جريء', primary: '#E11D48', secondary: '#F97316', accent: '#FBBF24', background: '#FFF7ED' },
    { id: 'minimal', name: 'مينمال', primary: '#0A0A0A', secondary: '#525252', accent: '#A3A3A3', background: '#FFFFFF' },

    // ── Nature & Environment ──
    { id: 'forest', name: 'أخضر طبيعي', primary: '#166534', secondary: '#22C55E', accent: '#4ADE80', background: '#F0FDF4' },
    { id: 'ocean', name: 'أزرق محيطي', primary: '#0C4A6E', secondary: '#0EA5E9', accent: '#38BDF8', background: '#F0F9FF' },
    { id: 'earth', name: 'ألوان الأرض', primary: '#78350F', secondary: '#92400E', accent: '#B45309', background: '#FEF3C7' },

    // ── Elegant & Premium ──
    { id: 'royal', name: 'بنفسجي ملكي', primary: '#5B21B6', secondary: '#7C3AED', accent: '#A78BFA', background: '#FAF5FF' },
    { id: 'rose', name: 'وردي أنيق', primary: '#BE185D', secondary: '#EC4899', accent: '#F472B6', background: '#FDF2F8' },
    { id: 'gold', name: 'ذهبي فاخر', primary: '#92400E', secondary: '#D97706', accent: '#FBBF24', background: '#FFFBEB' },

    // ── Bold & Vibrant ──
    { id: 'crimson', name: 'أحمر جريء', primary: '#991B1B', secondary: '#DC2626', accent: '#EF4444', background: '#FEF2F2' },
    { id: 'sunset', name: 'غروب دافئ', primary: '#C2410C', secondary: '#F97316', accent: '#FB923C', background: '#FFF7ED' },
    { id: 'electric', name: 'كهربائي', primary: '#7C3AED', secondary: '#06B6D4', accent: '#2DD4BF', background: '#FAFAFA' },

    // ── Dark Themes ──
    { id: 'midnight', name: 'منتصف الليل', primary: '#6366F1', secondary: '#8B5CF6', accent: '#A78BFA', background: '#0F172A' },
    { id: 'dark-emerald', name: 'زمرد داكن', primary: '#10B981', secondary: '#34D399', accent: '#6EE7B7', background: '#022C22' },
    { id: 'dark-amber', name: 'كهرماني داكن', primary: '#F59E0B', secondary: '#FBBF24', accent: '#FDE68A', background: '#1C1917' },

    // ── Soft & Pastel ──
    { id: 'pastel-dream', name: 'ألوان هادئة', primary: '#8B5CF6', secondary: '#EC4899', accent: '#F9A8D4', background: '#FFF1F2' },
    { id: 'soft-sky', name: 'سماء ناعمة', primary: '#3B82F6', secondary: '#67E8F9', accent: '#BAE6FD', background: '#F0F9FF' },
    { id: 'lavender', name: 'لافندر', primary: '#7C3AED', secondary: '#C084FC', accent: '#E9D5FF', background: '#FAF5FF' },

    // ── Professional Services ──
    { id: 'law', name: 'قانوني', primary: '#1E293B', secondary: '#7C2D12', accent: '#B45309', background: '#F8FAFC' },
    { id: 'finance', name: 'مالي', primary: '#14532D', secondary: '#166534', accent: '#22C55E', background: '#F0FDF4' },
    { id: 'consulting', name: 'استشاري', primary: '#1E3A5F', secondary: '#3B82F6', accent: '#60A5FA', background: '#F8FAFC' },

    // ── Neutral & Versatile ──
    { id: 'slate', name: 'رمادي عصري', primary: '#475569', secondary: '#64748B', accent: '#94A3B8', background: '#F8FAFC' },
    { id: 'warm-neutral', name: 'محايد دافئ', primary: '#44403C', secondary: '#78716C', accent: '#A8A29E', background: '#FAF9F6' },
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
    style?: 'simple' | 'columns' | 'centered'
    showLogo?: boolean
    showCopyright?: boolean
    copyrightText?: string | null
    columns?: FooterColumn[]
    showSocialLinks?: boolean
    socialLinks?: SocialLink[]
    showContactInfo?: boolean
    backgroundColor?: string | null
    textColor?: string | null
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
    cardVariant?: 'default' | 'premium' | 'glass' | 'flat' | 'outlined'
    headingStyle?: 'gradient' | 'solid' | 'underline'
}

// ═══════════════════════════════════════════════════════════════════════════
// Hero Section Enhanced Settings (Phase 4)
// ═══════════════════════════════════════════════════════════════════════════

export type HeroTransitionStyle = 'fade' | 'slide' | 'zoom' | 'blur' | 'flip' | 'kenburns'

export interface HeroSlideshowImage {
    url: string
    alt?: string
}

export interface HeroSlideshow {
    images: HeroSlideshowImage[]
    interval?: number        // seconds between slides (3-15, default 5)
    transition?: HeroTransitionStyle
    transitionDuration?: number  // ms (300-2000, default 800)
    autoPlay?: boolean
    pauseOnHover?: boolean
    showIndicators?: boolean
    showArrows?: boolean
    overlay?: string
    overlayOpacity?: number
}

export type HeroIntroAnimation = 'none' | 'fade-up' | 'fade-down' | 'slide-right' | 'slide-left' | 'zoom-in' | 'blur-in' | 'typewriter'
export type HeroOutroAnimation = 'none' | 'fade-out' | 'slide-up' | 'zoom-out' | 'blur-out'

export interface HeroContentAnimation {
    intro?: HeroIntroAnimation
    stagger?: boolean          // stagger children elements
    staggerDelay?: number      // ms between children (50-300, default 120)
}

export type HeroBgShape = 'none' | 'shatter' | 'paint-splash' | 'geometric' | 'liquid' | 'waves-abstract' | 'dots-grid' | 'circles'

export type HeroMaskStyle = 'none' | 'brush-stroke' | 'torn-paper' | 'distressed' | 'deckle-edge' | 'painted' | 'diagonal-rough' | 'wave-rough' | 'custom'

export interface HeroCustomMask {
    noiseType?: 'turbulence' | 'fractalNoise'
    frequencyX?: number    // 0.005–0.1 (roughness horizontal)
    frequencyY?: number    // 0.005–0.1 (roughness vertical)
    octaves?: number       // 1–6 (detail level)
    scale?: number         // 10–80 (displacement intensity)
    seed?: number          // 1–100 (randomisation)
    blur?: number          // 0–5 (edge softness)
    inset?: number         // 0–80 (px inset from edges in viewBox)
    borderRadius?: number  // 0–40 (corner rounding in viewBox)
}

export interface HeroBackground {
    type: 'color' | 'gradient' | 'image' | 'video' | 'slideshow'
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
    slideshow?: HeroSlideshow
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
    bgShape?: HeroBgShape
    bgShapeColor?: string
    bgShapeOpacity?: number  // 0-100
    maskStyle?: HeroMaskStyle
    maskWidth?: number   // 80-120, default 100 (percentage)
    maskHeight?: number  // 80-120, default 100 (percentage)
    customMask?: HeroCustomMask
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
    contentAnimation?: HeroContentAnimation
    textColor?: string
    headingSize?: 'default' | 'large' | 'xl'
}

// ═══════════════════════════════════════════════════════════════════════════
// Auth Style Settings (Visual Customization for Auth UI)
// ═══════════════════════════════════════════════════════════════════════════

export interface AuthStyleSettings {
    // ─── Modal Layout ─────────────────────────────────────
    /** Modal visual style */
    modal_style: 'glass' | 'solid' | 'gradient' | 'minimal'
    /** Modal position on screen */
    modal_position: 'center' | 'right' | 'left'
    /** Modal max width */
    modal_size: 'sm' | 'md' | 'lg'
    /** Show decorative background pattern behind modal */
    show_backdrop_pattern: boolean

    // ─── Form Style ───────────────────────────────────────
    /** Input field visual style */
    input_style: 'default' | 'filled' | 'underline' | 'pill'
    /** Input border radius */
    input_radius: 'none' | 'sm' | 'md' | 'lg' | 'full'
    /** Show floating labels on inputs */
    floating_labels: boolean
    /** Show input icons (email, lock, phone icons) */
    show_input_icons: boolean

    // ─── Button Style ─────────────────────────────────────
    /** Primary button visual style */
    button_style: 'solid' | 'gradient' | 'outline' | 'glass'
    /** Button border radius */
    button_radius: 'none' | 'sm' | 'md' | 'lg' | 'full'
    /** Button size */
    button_size: 'sm' | 'md' | 'lg'
    /** Show shimmer effect on primary button */
    button_shimmer: boolean

    // ─── Header Auth Buttons ──────────────────────────────
    /** Header login button style */
    header_login_style: 'text' | 'outline' | 'ghost' | 'pill'
    /** Header signup button style */
    header_signup_style: 'solid' | 'gradient' | 'pill' | 'glow'

    // ─── Animation ────────────────────────────────────────
    /** Modal entrance animation */
    modal_animation: 'fade' | 'slide-up' | 'scale' | 'none'
    /** Form field entrance animation */
    field_animation: 'fade' | 'slide' | 'none'
    /** Tab switch animation */
    tab_animation: 'slide' | 'fade' | 'none'

    // ─── Branding in Modal ────────────────────────────────
    /** Show logo in modal header */
    show_logo: boolean
    /** Show tenant name in modal header */
    show_tenant_name: boolean
    /** Modal header style */
    header_style: 'gradient' | 'solid' | 'minimal' | 'none'
    /** Show decorative divider between header and form */
    show_header_divider: boolean
}

export const AUTH_STYLE_DEFAULTS: AuthStyleSettings = {
    // Modal
    modal_style: 'glass',
    modal_position: 'center',
    modal_size: 'md',
    show_backdrop_pattern: true,
    // Form
    input_style: 'default',
    input_radius: 'lg',
    floating_labels: false,
    show_input_icons: true,
    // Button
    button_style: 'gradient',
    button_radius: 'lg',
    button_size: 'md',
    button_shimmer: true,
    // Header buttons
    header_login_style: 'ghost',
    header_signup_style: 'gradient',
    // Animation
    modal_animation: 'scale',
    field_animation: 'fade',
    tab_animation: 'slide',
    // Branding
    show_logo: true,
    show_tenant_name: true,
    header_style: 'gradient',
    show_header_divider: true,
}

// ═══════════════════════════════════════════════════════════════════════════
// Auth Settings (Tenant Landing Page Authentication)
// ═══════════════════════════════════════════════════════════════════════════

export interface AuthSettings {
    /** Allow login from the tenant landing page */
    allow_login: boolean
    /** Allow self-signup (customer registration) from the tenant landing page */
    allow_signup: boolean
    /** Enabled login/signup methods */
    login_methods: ('email' | 'phone')[]
    /** Allowed phone country codes for phone auth (e.g. ["+966", "+971"]) */
    phone_country_codes: string[]
    /** Whether new signups require manager approval before activation */
    signup_requires_approval: boolean
    /** Where to redirect after login: 'auto' = role-based default, or a specific path */
    redirect_after_login: 'auto' | string
    /** Default role for self-signup users */
    signup_default_role: 'customer' | 'support_agent'
    /** Custom login button text (defaults to "تسجيل الدخول") */
    login_button_text?: string | null
    /** Custom signup button text (defaults to "إنشاء حساب") */
    signup_button_text?: string | null

    // ─── Phone OTP Settings ───────────────────────────────────
    /** OTP delivery method: 'whatsapp' uses tenant's WhatsApp channel, 'sms' uses Supabase SMS, 'both' tries WhatsApp first then falls back to SMS */
    otp_method: 'whatsapp' | 'sms' | 'both'
    /** WhatsApp template name for OTP delivery (must be Meta-approved AUTHENTICATION category) */
    otp_whatsapp_template_name?: string | null
    /** WhatsApp template language code (default: 'ar') */
    otp_whatsapp_template_language?: string | null
    /** OTP code expiry in seconds (default: 300 = 5 minutes) */
    otp_expiry_seconds: number
    /** Maximum OTP verification attempts before code is invalidated (default: 5) */
    otp_max_attempts: number
    /** Cooldown in seconds before a new OTP can be sent to the same phone (default: 60) */
    otp_cooldown_seconds: number
    /** SMS provider: 'supabase' uses Supabase built-in phone auth, 'twilio_direct' calls Twilio API directly */
    sms_provider: 'supabase' | 'twilio_direct'

    // ─── Session / Remember Me Settings ─────────────────────
    /** Whether to show "Remember Me" checkbox on login forms */
    remember_me_enabled: boolean
    /** Session duration in hours when "Remember Me" is checked (default: 168 = 7 days) */
    remember_me_hours: number
    /** Default session duration in hours when "Remember Me" is NOT checked (default: 24) */
    default_session_hours: number

    // ─── Visual Style Overrides ──────────────────────────
    /** Auth UI visual customization settings */
    auth_style?: Partial<AuthStyleSettings>
}

export const AUTH_SETTINGS_DEFAULTS: AuthSettings = {
    allow_login: true,
    allow_signup: false,
    login_methods: ['email'],
    phone_country_codes: ['+966', '+967', '+971'],
    signup_requires_approval: false,
    redirect_after_login: 'auto',
    signup_default_role: 'customer',
    login_button_text: null,
    signup_button_text: null,
    // Phone OTP defaults
    otp_method: 'whatsapp',
    otp_whatsapp_template_name: null,
    otp_whatsapp_template_language: null,
    otp_expiry_seconds: 300,
    otp_max_attempts: 5,
    otp_cooldown_seconds: 60,
    sms_provider: 'supabase',
    // Session / Remember Me defaults
    remember_me_enabled: true,
    remember_me_hours: 168,
    default_session_hours: 24,
}

// ═══════════════════════════════════════════════════════════════════════════
// Web Chat Widget Settings
// ═══════════════════════════════════════════════════════════════════════════

export interface WebChatSettings {
    enabled?: boolean
    position?: 'bottom-right' | 'bottom-left'
    welcome_message?: string
    placeholder_text?: string
    offline_message?: string
    primary_color?: string  // Override from tenant primary if set
    icon_style?: 'bot' | 'chat' | 'headset' | 'custom'
    icon_size?: 'sm' | 'md' | 'lg'
    window_height?: 'compact' | 'default' | 'tall'
    show_branding?: boolean
    show_suggestions?: boolean
    show_sound_toggle?: boolean
    show_handoff_button?: boolean
    show_ticket_button?: boolean
    show_new_conversation_button?: boolean
    auto_open_delay_seconds?: number | null  // null = don't auto open
    require_name_for_visitor?: boolean
    header_title?: string
    header_subtitle?: string
    border_radius?: 'none' | 'sm' | 'md' | 'lg' | 'full'
    animation?: 'slide-up' | 'fade' | 'scale' | 'none'
}

export const WEB_CHAT_SETTINGS_DEFAULTS: WebChatSettings = {
    enabled: false,
    position: 'bottom-right',
    welcome_message: 'مرحباً! كيف يمكنني مساعدتك؟',
    placeholder_text: 'اكتب رسالتك هنا...',
    offline_message: 'نحن غير متاحين حالياً. يرجى ترك رسالة وسنعود إليك.',
    icon_style: 'chat',
    icon_size: 'md',
    window_height: 'default',
    show_branding: true,
    show_suggestions: true,
    show_sound_toggle: true,
    show_handoff_button: true,
    show_ticket_button: true,
    show_new_conversation_button: true,
    auto_open_delay_seconds: null,
    require_name_for_visitor: false,
    header_title: 'المساعد الذكي',
    header_subtitle: 'مدعوم بالذكاء الاصطناعي',
    border_radius: 'lg',
    animation: 'slide-up',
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
    auth_settings?: AuthSettings
    web_chat_settings?: WebChatSettings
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

// ═══════════════════════════════════════════════════════════════════════════
// WhatsApp Forwarding Settings (Products Section)
// ═══════════════════════════════════════════════════════════════════════════

export interface WhatsAppForwarding {
    /** Enable WhatsApp forwarding when clicking a product */
    enabled: boolean
    /** WhatsApp phone number with country code (e.g. "+966501234567") */
    phone_number: string
    /** Message template — supports placeholders: {product_name}, {product_price}, {product_badge} */
    message_template: string
    /** Open WhatsApp in a new tab (default: true) */
    open_in_new_tab: boolean
}

export const WHATSAPP_FORWARDING_DEFAULTS: WhatsAppForwarding = {
    enabled: false,
    phone_number: '',
    message_template: 'مرحباً، أرغب بالاستفسار عن المنتج: {product_name}',
    open_in_new_tab: true,
}

export interface ProductsSectionContent extends DynamicSectionContent {
    heading: string
    whatsapp_forwarding?: WhatsAppForwarding
}


