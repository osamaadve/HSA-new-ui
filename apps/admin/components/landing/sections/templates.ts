/**
 * Section Templates
 * Pre-built section designs for quick landing page creation
 */

import type { LandingPageSection } from '@/lib/types/landing-page'

export interface SectionTemplate {
    id: string
    name: string
    nameAr: string
    description: string
    descriptionAr: string
    category: 'hero' | 'features' | 'services' | 'testimonials' | 'faq' | 'contact' | 'gallery' | 'pricing' | 'statistics' | 'about'
    thumbnail?: string
    section: Partial<LandingPageSection>
}

/**
 * Hero Section Templates
 */
export const heroTemplates: SectionTemplate[] = [
    {
        id: 'hero-centered',
        name: 'Centered Hero',
        nameAr: 'بطل مركزي',
        description: 'Classic centered hero with heading, subheading, and CTA button',
        descriptionAr: 'قسم بطل كلاسيكي مع عنوان وعنوان فرعي وزر دعوة للعمل',
        category: 'hero',
        section: {
            section_type: 'hero',
            content: {
                heading: 'Welcome to Our Platform',
                headingAr: 'مرحباً بكم في منصتنا',
                subheading: 'Discover amazing products and services',
                subheadingAr: 'اكتشف منتجات وخدمات مذهلة',
                layout: { variant: 'centered', height: 'large' },
                ctas: [
                    { text: 'Get Started', textAr: 'ابدأ الآن', href: '#contact', variant: 'primary' },
                    { text: 'Learn More', textAr: 'اعرف المزيد', href: '#features', variant: 'secondary' },
                ],
            },
        },
    },
    {
        id: 'hero-split-image',
        name: 'Split with Image',
        nameAr: 'منقسم مع صورة',
        description: 'Hero with text on one side and image on the other',
        descriptionAr: 'قسم بطل مع نص في جانب وصورة في الجانب الآخر',
        category: 'hero',
        section: {
            section_type: 'hero',
            content: {
                heading: 'Transform Your Business',
                headingAr: 'حوّل أعمالك',
                subheading: 'With our innovative solutions',
                subheadingAr: 'مع حلولنا المبتكرة',
                layout: { variant: 'split-image-right', height: 'large' },
                media: { type: 'image', url: '', alt: '' },
                ctas: [
                    { text: 'Start Free Trial', textAr: 'ابدأ التجربة المجانية', href: '#', variant: 'primary' },
                ],
            },
        },
    },
    {
        id: 'hero-video-background',
        name: 'Video Background',
        nameAr: 'خلفية فيديو',
        description: 'Hero with video background and overlay',
        descriptionAr: 'قسم بطل مع خلفية فيديو وطبقة شفافة',
        category: 'hero',
        section: {
            section_type: 'hero',
            content: {
                heading: 'Experience the Difference',
                headingAr: 'اختبر الفرق',
                subheading: 'See what makes us unique',
                subheadingAr: 'اكتشف ما يميزنا',
                layout: { variant: 'centered', height: 'screen' },
                background: { type: 'video', overlay: 0.6 },
                ctas: [
                    { text: 'Watch Demo', textAr: 'شاهد العرض', href: '#', variant: 'primary' },
                ],
            },
        },
    },
]

/**
 * Features Section Templates
 */
export const featuresTemplates: SectionTemplate[] = [
    {
        id: 'features-grid-3',
        name: '3-Column Features Grid',
        nameAr: 'شبكة 3 أعمدة',
        description: 'Features displayed in a 3-column grid with icons',
        descriptionAr: 'المميزات معروضة في شبكة من 3 أعمدة مع أيقونات',
        category: 'features',
        section: {
            section_type: 'features',
            content: {
                heading: 'Why Choose Us',
                headingAr: 'لماذا تختارنا',
                subheading: 'Discover our key features',
                subheadingAr: 'اكتشف مميزاتنا الرئيسية',
                items: [
                    { icon: 'rocket', title: 'Fast', titleAr: 'سريع', description: 'Lightning fast performance', descriptionAr: 'أداء سريع كالبرق' },
                    { icon: 'shield-check', title: 'Secure', titleAr: 'آمن', description: 'Enterprise-grade security', descriptionAr: 'أمان على مستوى المؤسسات' },
                    { icon: 'lightbulb', title: 'Smart', titleAr: 'ذكي', description: 'AI-powered insights', descriptionAr: 'رؤى مدعومة بالذكاء الاصطناعي' },
                ],
            },
        },
    },
    {
        id: 'features-alternating',
        name: 'Alternating Features',
        nameAr: 'مميزات متناوبة',
        description: 'Features with alternating text and image layout',
        descriptionAr: 'مميزات مع تخطيط متناوب للنص والصورة',
        category: 'features',
        section: {
            section_type: 'features',
            content: {
                heading: 'Powerful Features',
                headingAr: 'مميزات قوية',
                layout: 'alternating',
                items: [
                    { icon: 'bar-chart', title: 'Analytics', titleAr: 'التحليلات', description: 'Deep insights into your data', descriptionAr: 'رؤى عميقة لبياناتك' },
                    { icon: 'refresh-cw', title: 'Automation', titleAr: 'الأتمتة', description: 'Automate repetitive tasks', descriptionAr: 'أتمت المهام المتكررة' },
                ],
            },
        },
    },
]

/**
 * Testimonials Section Templates
 */
export const testimonialsTemplates: SectionTemplate[] = [
    {
        id: 'testimonials-cards',
        name: 'Testimonial Cards',
        nameAr: 'بطاقات الشهادات',
        description: 'Customer testimonials in card layout',
        descriptionAr: 'شهادات العملاء في تخطيط البطاقات',
        category: 'testimonials',
        section: {
            section_type: 'testimonials',
            content: {
                heading: 'What Our Customers Say',
                headingAr: 'ماذا يقول عملاؤنا',
                items: [
                    { name: 'Ahmed', nameEn: 'Ahmed', content: 'خدمة ممتازة!', contentEn: 'Excellent service!', rating: 5, role: 'CEO', avatar_url: '' },
                    { name: 'Sarah', nameEn: 'Sarah', content: 'أفضل تجربة!', contentEn: 'Best experience!', rating: 5, role: 'Manager', avatar_url: '' },
                ],
            },
        },
    },
    {
        id: 'testimonials-carousel',
        name: 'Testimonial Carousel',
        nameAr: 'عرض شهادات متحرك',
        description: 'Rotating testimonial carousel',
        descriptionAr: 'عرض شهادات متحرك ودوار',
        category: 'testimonials',
        section: {
            section_type: 'testimonials',
            content: {
                heading: 'Customer Stories',
                headingAr: 'قصص العملاء',
                layout: 'carousel',
                autoplay: true,
                items: [],
            },
        },
    },
]

/**
 * FAQ Section Templates
 */
export const faqTemplates: SectionTemplate[] = [
    {
        id: 'faq-accordion',
        name: 'FAQ Accordion',
        nameAr: 'أسئلة قابلة للطي',
        description: 'Expandable FAQ accordion',
        descriptionAr: 'أسئلة شائعة قابلة للتوسيع',
        category: 'faq',
        section: {
            section_type: 'faq',
            content: {
                heading: 'Frequently Asked Questions',
                headingAr: 'الأسئلة الشائعة',
                items: [
                    { question: 'What is your return policy?', questionAr: 'ما هي سياسة الإرجاع؟', answer: 'We offer 30-day returns.', answerAr: 'نقدم إرجاع خلال 30 يوم.' },
                    { question: 'How do I contact support?', questionAr: 'كيف أتواصل مع الدعم؟', answer: 'Email us or call our hotline.', answerAr: 'راسلنا أو اتصل بخطنا الساخن.' },
                ],
            },
        },
    },
]

/**
 * Contact Section Templates
 */
export const contactTemplates: SectionTemplate[] = [
    {
        id: 'contact-form-info',
        name: 'Contact Form with Info',
        nameAr: 'نموذج اتصال مع معلومات',
        description: 'Contact form alongside contact information',
        descriptionAr: 'نموذج اتصال بجانب معلومات التواصل',
        category: 'contact',
        section: {
            section_type: 'contact',
            content: {
                heading: 'Get in Touch',
                headingAr: 'تواصل معنا',
                showForm: true,
                showInfo: true,
                showMap: false,
                channels: [],
            },
        },
    },
    {
        id: 'contact-social',
        name: 'Contact with Social Links',
        nameAr: 'تواصل مع روابط اجتماعية',
        description: 'Contact section with social media buttons',
        descriptionAr: 'قسم تواصل مع أزرار وسائل التواصل الاجتماعي',
        category: 'contact',
        section: {
            section_type: 'contact',
            content: {
                heading: 'Connect With Us',
                headingAr: 'تواصل معنا',
                showForm: true,
                showSocial: true,
                channels: [],
            },
        },
    },
]

/**
 * Pricing Section Templates
 */
export const pricingTemplates: SectionTemplate[] = [
    {
        id: 'pricing-3-tiers',
        name: '3-Tier Pricing',
        nameAr: 'تسعير 3 مستويات',
        description: 'Classic 3-tier pricing table',
        descriptionAr: 'جدول تسعير كلاسيكي من 3 مستويات',
        category: 'pricing',
        section: {
            section_type: 'pricing',
            content: {
                heading: 'Simple Pricing',
                headingAr: 'تسعير بسيط',
                subheading: 'Choose the plan that fits your needs',
                subheadingAr: 'اختر الخطة التي تناسب احتياجاتك',
                items: [
                    { name: 'Basic', nameAr: 'أساسي', price: 9, currency: 'SAR', features: ['Feature 1', 'Feature 2'] },
                    { name: 'Pro', nameAr: 'احترافي', price: 29, currency: 'SAR', features: ['Everything in Basic', 'Feature 3', 'Feature 4'], highlighted: true },
                    { name: 'Enterprise', nameAr: 'مؤسسات', price: 99, currency: 'SAR', features: ['Everything in Pro', 'Feature 5', 'Priority Support'] },
                ],
            },
        },
    },
]

/**
 * Statistics Section Templates
 */
export const statisticsTemplates: SectionTemplate[] = [
    {
        id: 'statistics-counters',
        name: 'Animated Counters',
        nameAr: 'عدادات متحركة',
        description: 'Statistics with animated number counters',
        descriptionAr: 'إحصائيات مع عدادات أرقام متحركة',
        category: 'statistics',
        section: {
            section_type: 'statistics',
            content: {
                heading: 'Our Impact',
                headingAr: 'تأثيرنا',
                items: [
                    { label: 'Customers', labelAr: 'عملاء', value: 10000, icon: 'users' },
                    { label: 'Projects', labelAr: 'مشاريع', value: 500, icon: 'folder' },
                    { label: 'Countries', labelAr: 'دول', value: 25, icon: 'globe' },
                    { label: 'Team Members', labelAr: 'أعضاء الفريق', value: 50, icon: 'user-check' },
                ],
            },
        },
    },
]

/**
 * Gallery Section Templates
 */
export const galleryTemplates: SectionTemplate[] = [
    {
        id: 'gallery-grid',
        name: 'Image Grid',
        nameAr: 'شبكة صور',
        description: 'Image gallery in grid layout',
        descriptionAr: 'معرض صور في تخطيط شبكي',
        category: 'gallery',
        section: {
            section_type: 'gallery',
            content: {
                heading: 'Our Gallery',
                headingAr: 'معرض الصور',
                columns: 4,
                items: [],
            },
        },
    },
    {
        id: 'gallery-masonry',
        name: 'Masonry Gallery',
        nameAr: 'معرض متعدد الأحجام',
        description: 'Pinterest-style masonry gallery',
        descriptionAr: 'معرض بأسلوب Pinterest متعدد الأحجام',
        category: 'gallery',
        section: {
            section_type: 'gallery',
            content: {
                heading: 'Portfolio',
                headingAr: 'أعمالنا',
                layout: 'masonry',
                items: [],
            },
        },
    },
]

/**
 * All templates combined
 */
export const allTemplates: SectionTemplate[] = [
    ...heroTemplates,
    ...featuresTemplates,
    ...testimonialsTemplates,
    ...faqTemplates,
    ...contactTemplates,
    ...pricingTemplates,
    ...statisticsTemplates,
    ...galleryTemplates,
]

/**
 * Get templates by category
 */
export function getTemplatesByCategory(category: SectionTemplate['category']): SectionTemplate[] {
    return allTemplates.filter(t => t.category === category)
}

/**
 * Get template by ID
 */
export function getTemplateById(id: string): SectionTemplate | undefined {
    return allTemplates.find(t => t.id === id)
}

/**
 * Apply template to create a new section
 */
export function applyTemplate(
    template: SectionTemplate,
    configId: string,
    orderIndex: number
): Partial<LandingPageSection> {
    return {
        config_id: configId,
        section_key: `${template.category}-${Date.now()}`,
        section_type: template.category,
        is_visible: true,
        display_order: orderIndex,
        style_overrides: {},
        content: template.section.content || {},
    }
}
