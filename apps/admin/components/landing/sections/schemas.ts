/**
 * Zod Schemas for Landing Page Section Content
 * Provides runtime validation for section data
 */

import { z } from 'zod'

/**
 * Common content fields used across sections
 */
const headingSchema = z.string().min(1).max(200).optional()
const descriptionSchema = z.string().max(2000).optional()
const imageUrlSchema = z.string().url().or(z.string().startsWith('/')).optional()
const ctaUrlSchema = z.string().max(500).optional()

/**
 * Style overrides schema
 */
export const styleOverridesSchema = z.object({
    backgroundColor: z.string().optional(),
    backgroundImage: z.string().optional(),
    backgroundPosition: z.string().optional(),
    backgroundSize: z.string().optional(),
    padding: z.string().optional(),
    margin: z.string().optional(),
    borderRadius: z.string().optional(),
    boxShadow: z.string().optional(),
    textAlign: z.enum(['left', 'center', 'right']).optional(),
}).passthrough().optional()

/**
 * Hero CTA schema
 */
export const heroCtaSchema = z.object({
    text: z.string().min(1).max(100),
    url: ctaUrlSchema,
    style: z.enum(['primary', 'secondary', 'outline', 'ghost']).default('primary'),
    size: z.enum(['sm', 'md', 'lg']).default('md'),
    icon: z.string().optional(),
})

/**
 * Hero section content schema
 */
export const heroContentSchema = z.object({
    heading: headingSchema,
    subheading: z.string().max(500).optional(),
    description: descriptionSchema,
    ctas: z.array(heroCtaSchema).max(4).optional(),
    layout: z.object({
        variant: z.enum(['centered', 'left', 'right', 'split-image-left', 'split-image-right']).optional(),
        height: z.enum(['small', 'medium', 'large', 'screen']).optional(),
    }).optional(),
    background: z.object({
        type: z.enum(['color', 'gradient', 'image', 'video']).optional(),
        overlay: z.number().min(0).max(1).optional(),
        url: imageUrlSchema,
    }).optional(),
    media: z.object({
        type: z.enum(['image', 'video', 'animation']).optional(),
        url: imageUrlSchema,
        alt: z.string().optional(),
    }).optional(),
}).passthrough()

/**
 * Feature item schema
 */
export const featureItemSchema = z.object({
    icon: z.string().optional(),
    title: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    link_url: ctaUrlSchema,
    link_text: z.string().max(50).optional(),
})

/**
 * Features section content schema
 */
export const featuresContentSchema = z.object({
    heading: headingSchema,
    subheading: z.string().max(300).optional(),
    description: descriptionSchema,
    items: z.array(featureItemSchema).max(12).optional(),
    columns: z.number().min(1).max(6).optional(),
    layout: z.enum(['grid', 'alternating', 'list']).optional(),
}).passthrough()

/**
 * Service item schema
 */
export const serviceItemSchema = z.object({
    title: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    icon: z.string().optional(),
    image_url: imageUrlSchema,
    price: z.string().optional(),
    cta_text: z.string().max(50).optional(),
    cta_url: ctaUrlSchema,
})

/**
 * Services section content schema
 */
export const servicesContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    items: z.array(serviceItemSchema).max(20).optional(),
    use_catalog: z.boolean().optional(),
    catalog_category_id: z.string().uuid().optional(),
    max_items: z.number().min(1).max(50).optional(),
}).passthrough()

/**
 * Testimonial item schema
 */
export const testimonialItemSchema = z.object({
    name: z.string().min(1).max(100),
    role: z.string().max(100).optional(),
    company: z.string().max(100).optional(),
    content: z.string().min(1).max(1000),
    rating: z.number().min(1).max(5).optional(),
    avatar_url: imageUrlSchema,
})

/**
 * Testimonials section content schema
 */
export const testimonialsContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    items: z.array(testimonialItemSchema).max(20).optional(),
    layout: z.enum(['grid', 'carousel', 'list']).optional(),
    autoplay: z.boolean().optional(),
}).passthrough()

/**
 * FAQ item schema
 */
export const faqItemSchema = z.object({
    question: z.string().min(1).max(300),
    answer: z.string().min(1).max(2000),
})

/**
 * FAQ section content schema
 */
export const faqContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    items: z.array(faqItemSchema).max(30).optional(),
    allow_multiple_open: z.boolean().optional(),
}).passthrough()

/**
 * Contact channel schema
 */
export const contactChannelSchema = z.object({
    type: z.enum(['phone', 'email', 'whatsapp', 'location', 'hours']),
    label: z.string().max(100).optional(),
    value: z.string().min(1).max(500),
    icon: z.string().optional(),
})

/**
 * Contact section content schema
 */
export const contactContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    channels: z.array(contactChannelSchema).max(10).optional(),
    show_form: z.boolean().optional(),
    show_map: z.boolean().optional(),
    map_embed_url: z.string().url().optional(),
    form_fields: z.array(z.object({
        name: z.string(),
        type: z.enum(['text', 'email', 'phone', 'textarea', 'select']),
        label: z.string(),
        required: z.boolean().optional(),
        placeholder: z.string().optional(),
        options: z.array(z.string()).optional(),
    })).optional(),
}).passthrough()

/**
 * Gallery item schema
 */
export const galleryItemSchema = z.object({
    image_url: z.string().min(1),
    primary_image_url: imageUrlSchema,
    title: z.string().max(100).optional(),
    description: z.string().max(300).optional(),
    alt: z.string().max(200).optional(),
})

/**
 * Gallery section content schema
 */
export const galleryContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    items: z.array(galleryItemSchema).max(50).optional(),
    columns: z.number().min(1).max(6).optional(),
    layout: z.enum(['grid', 'masonry', 'carousel']).optional(),
    enable_lightbox: z.boolean().optional(),
}).passthrough()

/**
 * Pricing item schema
 */
export const pricingItemSchema = z.object({
    name: z.string().min(1).max(100),
    title: z.string().max(100).optional(),
    price: z.union([z.string(), z.number()]),
    period: z.string().max(50).optional(),
    currency: z.string().max(10).optional(),
    description: z.string().max(300).optional(),
    features: z.array(z.string().max(100)).max(20).optional(),
    cta_text: z.string().max(50).optional(),
    cta_url: ctaUrlSchema,
    recommended: z.boolean().optional(),
    highlighted: z.boolean().optional(),
})

/**
 * Pricing section content schema
 */
export const pricingContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    items: z.array(pricingItemSchema).max(6).optional(),
    show_toggle: z.boolean().optional(),
    toggle_labels: z.object({
        monthly: z.string().optional(),
        yearly: z.string().optional(),
    }).optional(),
}).passthrough()

/**
 * Statistics item schema
 */
export const statisticsItemSchema = z.object({
    label: z.string().min(1).max(100),
    value: z.union([z.string(), z.number()]),
    prefix: z.string().max(10).optional(),
    suffix: z.string().max(10).optional(),
    icon: z.string().optional(),
})

/**
 * Statistics section content schema
 */
export const statisticsContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    items: z.array(statisticsItemSchema).max(8).optional(),
    animate: z.boolean().optional(),
}).passthrough()

/**
 * About section content schema
 */
export const aboutContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    content: z.string().max(5000).optional(),
    image_url: imageUrlSchema,
    layout: z.enum(['text-left', 'text-right', 'centered']).optional(),
}).passthrough()

/**
 * Custom section content schema
 */
export const customContentSchema = z.object({
    heading: headingSchema,
    description: descriptionSchema,
    html: z.string().max(10000).optional(),
}).passthrough()

/**
 * Map section type to content schema
 */
export const sectionContentSchemas = {
    hero: heroContentSchema,
    features: featuresContentSchema,
    services: servicesContentSchema,
    testimonials: testimonialsContentSchema,
    faq: faqContentSchema,
    contact: contactContentSchema,
    gallery: galleryContentSchema,
    pricing: pricingContentSchema,
    statistics: statisticsContentSchema,
    about: aboutContentSchema,
    custom: customContentSchema,
} as const

/**
 * Section type enum
 */
export const sectionTypeSchema = z.enum([
    'hero', 'features', 'services', 'products', 'testimonials',
    'faq', 'contact', 'gallery', 'pricing', 'statistics', 'about', 'custom'
])

/**
 * Full section schema
 */
export const landingPageSectionSchema = z.object({
    id: z.string().uuid(),
    config_id: z.string().uuid(),
    section_key: z.string().min(1).max(100),
    section_type: sectionTypeSchema,
    is_visible: z.boolean().default(true),
    display_order: z.number().int().min(0),
    content: z.record(z.unknown()),
    style_overrides: styleOverridesSchema,
    created_at: z.string().datetime().optional(),
    updated_at: z.string().datetime().optional(),
})

/**
 * Validate section content based on type
 */
export function validateSectionContent(
    sectionType: keyof typeof sectionContentSchemas,
    content: unknown
): { success: true; data: unknown } | { success: false; errors: z.ZodError } {
    const schema = sectionContentSchemas[sectionType]
    if (!schema) {
        return { success: true, data: content }
    }
    
    const result = schema.safeParse(content)
    if (result.success) {
        return { success: true, data: result.data }
    }
    return { success: false, errors: result.error }
}

/**
 * Type-safe section content getter
 */
export type HeroContent = z.infer<typeof heroContentSchema>
export type FeaturesContent = z.infer<typeof featuresContentSchema>
export type ServicesContent = z.infer<typeof servicesContentSchema>
export type TestimonialsContent = z.infer<typeof testimonialsContentSchema>
export type FaqContent = z.infer<typeof faqContentSchema>
export type ContactContent = z.infer<typeof contactContentSchema>
export type GalleryContent = z.infer<typeof galleryContentSchema>
export type PricingContent = z.infer<typeof pricingContentSchema>
export type StatisticsContent = z.infer<typeof statisticsContentSchema>
export type AboutContent = z.infer<typeof aboutContentSchema>
export type CustomContent = z.infer<typeof customContentSchema>
export type SectionType = z.infer<typeof sectionTypeSchema>
export type LandingPageSectionData = z.infer<typeof landingPageSectionSchema>
