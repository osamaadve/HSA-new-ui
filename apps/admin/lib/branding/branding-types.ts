/**
 * Platform Branding Types
 * 
 * TypeScript interfaces for the centralized system-level branding configuration.
 * Controls platform identity across admin panel, login, system landing page, emails, and PWA.
 * 
 * NOTE: Tenant-specific landing pages use their own LandingPageConfig types
 * from lib/types/landing-page.ts and are NOT affected by these types.
 */

// ═══════════════════════════════════════════════════════════════════════════
// Landing Page Sub-Types
// ═══════════════════════════════════════════════════════════════════════════

export interface LandingFeatureItem {
  icon: string
  title: string
  description: string
  colSpan?: string
}

export interface LandingAboutCard {
  icon: string
  title: string
  description: string
}

export interface LandingNavLink {
  name: string
  href: string
}

export interface LandingFooterColumn {
  title: string
  links: Array<{ label: string; href: string }>
}

export interface LandingSocialLink {
  platform: string
  url: string
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Platform Branding Interface
// ═══════════════════════════════════════════════════════════════════════════

export interface PlatformBranding {
  id: string

  // Identity
  platform_name: string
  platform_name_en: string
  tagline: string
  tagline_en: string
  platform_description: string | null

  // Logo
  logo_light_url: string | null
  logo_dark_url: string | null
  logo_icon_url: string | null
  favicon_url: string | null

  // Colors (Light Mode)
  color_primary: string
  color_primary_foreground: string
  color_secondary: string
  color_accent: string
  color_gradient_from: string | null
  color_gradient_to: string | null

  // Colors (Dark Mode) - Optional, falls back to light mode if not set
  color_primary_dark: string | null
  color_primary_dark_foreground: string | null
  color_secondary_dark: string | null
  color_accent_dark: string | null
  color_gradient_from_dark: string | null
  color_gradient_to_dark: string | null

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - BACKGROUND LAYER (App Canvas)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode backgrounds
  bg_light: string
  bg_light_subtle: string
  bg_light_muted: string
  
  // Dark mode backgrounds
  bg_dark: string
  bg_dark_subtle: string
  bg_dark_muted: string

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - SURFACE LAYER (Cards, Panels, Tables)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode surfaces
  surface_light: string
  surface_light_variant: string
  surface_light_elevated: string
  
  // Dark mode surfaces
  surface_dark: string
  surface_dark_variant: string
  surface_dark_elevated: string

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - COMPONENT LAYER (Interactive Elements)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode component backgrounds
  component_bg_light: string
  component_bg_light_muted: string
  component_bg_light_subtle: string
  
  // Dark mode component backgrounds
  component_bg_dark: string
  component_bg_dark_muted: string
  component_bg_dark_subtle: string

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - BORDERS & DIVIDERS
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode borders
  border_light: string
  border_light_subtle: string
  divider_light: string
  
  // Dark mode borders
  border_dark: string
  border_dark_subtle: string
  divider_dark: string

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - TEXT COLORS (Foreground)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode text (on dark backgrounds - typically for dark theme)
  text_light: string
  text_light_muted: string
  text_light_subtle: string
  
  // Dark mode text (on light backgrounds - typically for light theme)
  text_dark: string
  text_dark_muted: string
  text_dark_subtle: string

  // Typography
  font_heading: string
  font_body: string

  // Language & Direction
  default_language: 'ar' | 'en'
  default_direction: 'ltr' | 'rtl'
  auto_detect_direction: boolean

  // System Landing Page Content
  landing_hero_badge: string | null
  landing_hero_heading: string | null
  landing_hero_subheading: string | null
  landing_hero_cta_text: string | null
  landing_hero_cta_url: string | null
  landing_hero_secondary_cta_text: string | null
  landing_hero_secondary_cta_url: string | null
  landing_features: LandingFeatureItem[]
  landing_features_heading: string | null
  landing_features_description: string | null
  landing_about_heading: string | null
  landing_about_subheading: string | null
  landing_about_content: string | null
  landing_about_content_secondary: string | null
  landing_about_cards: LandingAboutCard[]
  landing_nav_links: LandingNavLink[]
  landing_footer_columns: LandingFooterColumn[]
  landing_social_links: LandingSocialLink[]
  landing_trust_badges: string[]

  // Footer / Legal
  copyright_text: string | null
  powered_by_text: string | null
  powered_by_text_en: string | null
  privacy_policy_url: string | null
  terms_of_service_url: string | null

  // Email
  email_logo_url: string | null
  email_footer_text: string | null

  // PWA / Meta
  pwa_theme_color: string
  meta_title_suffix: string

  // Flags
  show_powered_by: boolean
  custom_css: string | null

  // Audit
  created_at: string
  updated_at: string
  updated_by: string | null
}

// ═══════════════════════════════════════════════════════════════════════════
// Defaults (used as fallback when DB is unavailable)
// ═══════════════════════════════════════════════════════════════════════════

export const PLATFORM_BRANDING_DEFAULTS: Omit<PlatformBranding, 'id' | 'created_at' | 'updated_at' | 'updated_by'> = {
  // Identity
  platform_name: 'منصة اينوفا',
  platform_name_en: 'Enova Platform',
  tagline: 'الادارة الذكية',
  tagline_en: 'Smart Management',
  platform_description: 'تمكين فرق الدعم من خلال الأتمتة الذكية، التكامل السلس، والرؤى اللحظية.',

  // Logo
  logo_light_url: '/branding/logo-gradient-d.svg',
  logo_dark_url: '/branding/logo-gradient-w.svg',
  logo_icon_url: null,
  favicon_url: null,

  // Colors (Light Mode)
  color_primary: '#7038BE',
  color_primary_foreground: '#FFFFFF',
  color_secondary: '#42C4BE',
  color_accent: '#4F5BD5',
  color_gradient_from: '#7038BE',
  color_gradient_to: '#42C4BE',

  // Colors (Dark Mode) - Defaults to light mode colors
  color_primary_dark: null,  // Falls back to color_primary
  color_primary_dark_foreground: '#FFFFFF',
  color_secondary_dark: null,  // Falls back to color_secondary
  color_accent_dark: null,  // Falls back to color_accent
  color_gradient_from_dark: null,  // Falls back to color_gradient_from
  color_gradient_to_dark: null,  // Falls back to color_gradient_to

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - BACKGROUND LAYER (App Canvas)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode backgrounds
  bg_light: '#FAFAFA',
  bg_light_subtle: '#F5F5F5',
  bg_light_muted: '#E5E5E5',
  
  // Dark mode backgrounds
  bg_dark: '#0A0A0A',
  bg_dark_subtle: '#141414',
  bg_dark_muted: '#1F1F1F',

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - SURFACE LAYER (Cards, Panels, Tables)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode surfaces
  surface_light: '#FFFFFF',
  surface_light_variant: '#FAFAFA',
  surface_light_elevated: '#FFFFFF',
  
  // Dark mode surfaces
  surface_dark: '#1A1A1A',
  surface_dark_variant: '#262626',
  surface_dark_elevated: '#2E2E2E',

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - COMPONENT LAYER (Interactive Elements)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode component backgrounds
  component_bg_light: '#FFFFFF',
  component_bg_light_muted: '#F5F5F5',
  component_bg_light_subtle: '#EBEBEB',
  
  // Dark mode component backgrounds
  component_bg_dark: '#1C1C1C',
  component_bg_dark_muted: '#2A2A2A',
  component_bg_dark_subtle: '#404040',

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - BORDERS & DIVIDERS
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode borders
  border_light: '#E5E5E5',
  border_light_subtle: '#F0F0F0',
  divider_light: '#E5E5E5',
  
  // Dark mode borders
  border_dark: '#2E2E2E',
  border_dark_subtle: '#1F1F1F',
  divider_dark: '#2E2E2E',

  // ═══════════════════════════════════════════════════════════════════════════
  // DESIGN SYSTEM - TEXT COLORS (Foreground)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Light mode text (on dark backgrounds - typically for dark theme)
  text_light: '#FFFFFF',
  text_light_muted: 'rgba(255, 255, 255, 0.7)',
  text_light_subtle: 'rgba(255, 255, 255, 0.5)',
  
  // Dark mode text (on light backgrounds - typically for light theme)
  text_dark: '#0A0A0A',
  text_dark_muted: 'rgba(10, 10, 10, 0.7)',
  text_dark_subtle: 'rgba(10, 10, 10, 0.5)',

  // Typography
  font_heading: 'Readex Pro',
  font_body: 'Readex Pro',

  // Language & Direction
  default_language: 'ar' as const,
  default_direction: 'rtl' as const,
  auto_detect_direction: true,

  // System Landing Page Content
  landing_hero_badge: 'مدعوم بتقنية RAG والذكاء الاصطناعي',
  landing_hero_heading: 'حول عمليات الدعم الفني',
  landing_hero_subheading: 'اختبر مستقبل إدارة اتفاقيات مستوى الخدمة وتوجيه التذاكر. مدعوم بالذكاء الاصطناعي لتوفير مرونة وشفافية لا مثيل لها.',
  landing_hero_cta_text: 'استكشف المميزات',
  landing_hero_cta_url: '#features',
  landing_hero_secondary_cta_text: 'شاهد العرض التوضيحي',
  landing_hero_secondary_cta_url: '#demo',
  landing_features: [
    { icon: 'Bot', title: 'الذكاء الاصطناعي وتقنية RAG', description: 'مدعوم بخوارزميات RAG المتقدمة للتعلم من بياناتك وتقديم استجابات دقيقة وسياقية تلقائيًا.', colSpan: 'lg:col-span-2' },
    { icon: 'Settings', title: 'أولويات ديناميكية', description: 'مصفوفة أولويات وتصنيف قابلة للتخصيص بالكامل لتتناسب مع منطق عملك.', colSpan: 'lg:col-span-1' },
    { icon: 'Clock', title: 'إدارة SLA', description: 'مراقبة دقيقة للجودة مع تتبع آلي لاتفاقيات مستوى الخدمة، وإشعارات بالمخالفات.', colSpan: 'lg:col-span-1' },
    { icon: 'GitBranch', title: 'التوجيه الذكي', description: 'توجيه ذكي للتذاكر بناءً على مهارات الوكيل، وتوافره، وعبء العمل الحالي.', colSpan: 'lg:col-span-2' },
    { icon: 'BarChart3', title: 'تحليلات تفصيلية', description: 'شفافية شاملة مع تقارير لحظية عن أداء الفريق والعمليات.', colSpan: 'lg:col-span-1' },
    { icon: 'ShieldCheck', title: 'إدارة التصعيد', description: 'إعدادات تصعيد قابلة للتخصيص لضمان عدم ترك أي تذكرة دون حل.', colSpan: 'lg:col-span-2' },
  ],
  landing_features_heading: 'صُمم لتحقيق التميز التشغيلي',
  landing_features_description: 'مجموعة شاملة من الأدوات المصممة لتبسيط الدعم، تحسين الجودة، وتمكين فريقك.',
  landing_about_heading: 'أكثر من مجرد تذاكر.',
  landing_about_subheading: 'إنها عناية ذكية.',
  landing_about_content: 'اينوفا ليست مجرد منصة؛ إنها نبض عمليات الدعم الخاصة بك. نحن نؤمن بأن الكفاءة الحقيقية تأتي من التناغم المثالي بين التعاطف البشري والذكاء الاصطناعي.',
  landing_about_content_secondary: 'من خلال دمج تقنية RAG، ومراقبة واتفاقيات مستوى الخدمة في الوقت الفعلي، والتواصل السلس عبر القنوات، قمنا ببناء نظام بيئي حيث تصنف الأولويات نفسها، وتتبع الفرق نموها الخاص، وينام المدراء بسلام وهم يعلمون أن الجودة لا يتم التنازل عنها أبداً.',
  landing_about_cards: [
    { icon: 'Layers', title: 'نظرة شاملة', description: 'لوحة تحكم موحدة تجلب الوضوح للفوضى، وتوفر رؤية 360 درجة لكل عملية.' },
    { icon: 'Zap', title: 'سرعة البرق', description: 'مبني للسرعة. من إنشاء التذكرة إلى حلها، تم تحسين كل تفاعل لزيادة الأداء.' },
    { icon: 'Heart', title: 'العميل أولاً', description: 'تم تصميم كل ميزة بهدف واحد: إبهار عملائك وحل مشاكلهم بشكل أسرع.' },
  ],
  landing_nav_links: [
    { name: 'الرئيسية', href: '#hero' },
    { name: 'المميزات', href: '#features' },
    { name: 'الربط والتكامل', href: '#integration' },
    { name: 'عن المنصة', href: '#about' },
  ],
  landing_footer_columns: [
    { title: 'المنتج', links: [{ label: 'المميزات', href: '#features' }, { label: 'التكاملات', href: '#integration' }, { label: 'الأسعار', href: '#' }, { label: 'التوثيق', href: '#' }, { label: 'سجل التغييرات', href: '#' }] },
    { title: 'الشركة', links: [{ label: 'من نحن', href: '#about' }, { label: 'الوظائف', href: '#' }, { label: 'المدونة', href: '#' }, { label: 'القانونية', href: '#' }, { label: 'اتصل بنا', href: '#' }] },
  ],
  landing_social_links: [],
  landing_trust_badges: ['ذكاء اصطناعي 100%', 'تحليلات لحظية', 'جاهزية 99.9%'],

  // Footer / Legal
  copyright_text: '© 2026 منصة اينوفا. جميع الحقوق محفوظة.',
  powered_by_text: 'مُشغل بواسطة منصة اينوفا',
  powered_by_text_en: 'Powered by Enova Platform',
  privacy_policy_url: null,
  terms_of_service_url: null,

  // Email
  email_logo_url: null,
  email_footer_text: '© 2026 منصة اينوفا. جميع الحقوق محفوظة.',

  // PWA / Meta
  pwa_theme_color: '#7038BE',
  meta_title_suffix: '| منصة اينوفا',

  // Flags
  show_powered_by: true,
  custom_css: null,
}
