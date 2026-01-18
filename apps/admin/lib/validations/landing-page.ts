/**
 * Zod validation schemas for Landing Page System
 * Generated: 2026-01-18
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

// Section content validation
export const sectionContentSchema = z.record(z.any())

// Landing page section validation
export const landingPageSectionSchema = z.object({
    section_type: z.enum([
        'hero',
        'features',
        'services',
        'about',
        'statistics',
        'testimonials',
        'faq',
        'contact',
        'custom'
    ]),
    section_key: z.string().min(1).max(100),
    is_visible: z.boolean(),
    display_order: z.number().int().positive(),
    content: sectionContentSchema,
    style_overrides: z.record(z.any()).optional(),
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

// Specific section content schemas for better validation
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
    show_form: z.boolean().optional()
})
