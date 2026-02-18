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

