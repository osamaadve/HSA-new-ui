import { z } from "zod"

// Shared validation messages (Arabic)
const messages = {
    required: "هذا الحقل مطلوب",
    minLength: (min: number) => `يجب أن يكون على الأقل ${min} أحرف`,
    maxLength: (max: number) => `يجب ألا يتجاوز ${max} حرف`,
    invalidUrl: "رابط غير صالح",
    invalidNumber: "يجب أن يكون رقماً صحيحاً",
    positiveNumber: "يجب أن يكون رقماً موجباً",
    invalidUuid: "معرف غير صالح",
}

// Helper to handle empty strings as null for optional URL fields
const optionalUrl = z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    z.string().url({ message: messages.invalidUrl }).nullable()
)

// Helper to handle empty strings as null for optional text fields
const optionalText = (maxLength?: number) => {
    let schema = z.string()
    if (maxLength) {
        schema = schema.max(maxLength, { message: messages.maxLength(maxLength) })
    }
    return z.preprocess(
        (v) => (v === "" || v === undefined ? null : v),
        schema.nullable()
    )
}

// Helper for optional positive integers
const optionalPositiveInt = z.preprocess(
    (v) => {
        if (v === "" || v === undefined || v === null) return null
        const num = Number(v)
        return isNaN(num) ? v : num
    },
    z.number({ invalid_type_error: messages.invalidNumber })
        .int({ message: messages.invalidNumber })
        .nonnegative({ message: messages.positiveNumber })
        .nullable()
)

// Workflow step schema
const workflowStepSchema = z.object({
    step: z.coerce.number().int().positive(),
    text: z.string().min(1, { message: messages.required })
})

// Image schema
const imageSchema = z.object({
    url: z.string().url({ message: messages.invalidUrl }),
    alt_ar: z.string().optional(),
    alt_en: z.string().optional(),
    order: z.coerce.number().int().nonnegative().optional()
})

// Condition/Document item schema (for form arrays)
const formArrayItemSchema = z.object({
    value: z.string()
})

// Base schema with all fields for creating a service
export const createServiceSchema = z.object({
    // Required fields
    section_code: z.string()
        .min(2, { message: "يجب اضافة او اختيار قسم من القائمة" })
        .max(20, { message: messages.maxLength(20) }),
    section_name_ar: z.string()
        .min(2, { message: messages.minLength(2) })
        .max(100, { message: messages.maxLength(100) }),
    service_name_ar: z.string()
        .min(2, { message: messages.minLength(2) })
        .max(200, { message: messages.maxLength(200) }),
    
    // Optional text fields
    description_ar: optionalText(),
    agency_name_ar: optionalText(200),
    fees_text: optionalText(100),
    duration_text: optionalText(100),
    legal_reference: optionalText(),
    
    // Optional numeric fields
    fees_amount: optionalPositiveInt,
    duration_hours: optionalPositiveInt,
    display_order: optionalPositiveInt,
    
    // Array fields
    conditions: z.array(formArrayItemSchema).default([]),
    required_documents: z.array(formArrayItemSchema).default([]),
    workflow: z.array(workflowStepSchema).default([]),
    
    // Relations
    category_id: z.preprocess(
        (v) => (v === "" || v === undefined || v === "none" ? null : v),
        z.string().uuid({ message: messages.invalidUuid }).nullable()
    ),
    
    // Boolean flags
    is_active: z.boolean().default(true),
    gallery_enabled: z.boolean().default(true),
    is_featured: z.boolean().default(false),
    
    // Media fields
    thumbnail_url: optionalUrl,
    video_url: optionalUrl,
    images: z.array(imageSchema).default([]),
})

// Update schema - all fields are optional for partial updates
export const updateServiceSchema = z.object({
    // Text fields - optional for updates
    section_code: z.string()
        .min(2, { message: "يجب اضافة او اختيار قسم من القائمة" })
        .max(20, { message: messages.maxLength(20) })
        .optional(),
    section_name_ar: z.string()
        .min(2, { message: messages.minLength(2) })
        .max(100, { message: messages.maxLength(100) })
        .optional(),
    service_name_ar: z.string()
        .min(2, { message: messages.minLength(2) })
        .max(200, { message: messages.maxLength(200) })
        .optional(),
    
    // Optional text fields
    description_ar: optionalText(),
    agency_name_ar: optionalText(200),
    fees_text: optionalText(100),
    duration_text: optionalText(100),
    legal_reference: optionalText(),
    
    // Optional numeric fields
    fees_amount: optionalPositiveInt,
    duration_hours: optionalPositiveInt,
    display_order: optionalPositiveInt,
    
    // Array fields
    conditions: z.array(formArrayItemSchema).default([]),
    required_documents: z.array(formArrayItemSchema).default([]),
    workflow: z.array(workflowStepSchema).default([]),
    
    // Relations
    category_id: z.preprocess(
        (v) => (v === "" || v === undefined || v === "none" ? null : v),
        z.string().uuid({ message: messages.invalidUuid }).nullable()
    ),
    
    // Boolean flags
    is_active: z.boolean().optional(),
    gallery_enabled: z.boolean().optional(),
    is_featured: z.boolean().optional(),
    
    // Media fields
    thumbnail_url: optionalUrl,
    video_url: optionalUrl,
    images: z.array(imageSchema).default([]),
})

// Type exports
export type CreateServiceFormValues = z.infer<typeof createServiceSchema>
export type UpdateServiceFormValues = z.infer<typeof updateServiceSchema>

// Default values for create form
export const createServiceDefaults: CreateServiceFormValues = {
    section_code: "",
    section_name_ar: "",
    service_name_ar: "",
    description_ar: null,
    agency_name_ar: null,
    conditions: [],
    required_documents: [],
    fees_text: null,
    fees_amount: null,
    duration_text: null,
    duration_hours: null,
    workflow: [],
    legal_reference: null,
    category_id: null,
    display_order: null,
    is_active: true,
    thumbnail_url: null,
    images: [],
    video_url: null,
    gallery_enabled: true,
    is_featured: false,
}

// Service catalog entry interface (for data from API)
export interface ServiceCatalogEntry {
    id: string
    section_code: string
    section_name_ar: string
    service_name_ar: string
    description_ar: string | null
    agency_name_ar: string | null
    conditions: string[]
    required_documents: string[]
    fees_text: string | null
    fees_amount: number | null
    duration_text: string | null
    duration_hours: number | null
    workflow: { step: number; text: string }[]
    legal_reference: string | null
    category_id: string | null
    category_name?: string | null
    is_active: boolean
    display_order?: number | null
    created_at: string
    updated_at?: string
    // Media fields
    thumbnail_url?: string | null
    images?: { url: string; alt_ar?: string; alt_en?: string; order?: number }[]
    video_url?: string | null
    gallery_enabled?: boolean
    is_featured?: boolean
}

// Transform service entry to form values (for edit form)
export function serviceToFormValues(service: ServiceCatalogEntry): UpdateServiceFormValues {
    return {
        section_code: service.section_code,
        section_name_ar: service.section_name_ar,
        service_name_ar: service.service_name_ar,
        description_ar: service.description_ar,
        agency_name_ar: service.agency_name_ar,
        conditions: (service.conditions || []).map(v => ({ value: v })),
        required_documents: (service.required_documents || []).map(v => ({ value: v })),
        fees_text: service.fees_text,
        fees_amount: service.fees_amount,
        duration_text: service.duration_text,
        duration_hours: service.duration_hours,
        workflow: service.workflow || [],
        legal_reference: service.legal_reference,
        category_id: service.category_id,
        display_order: service.display_order ?? null,
        is_active: service.is_active,
        thumbnail_url: service.thumbnail_url || null,
        images: (service.images || []).map((img, idx) => ({
            ...img,
            order: img.order ?? idx + 1
        })),
        video_url: service.video_url || null,
        gallery_enabled: service.gallery_enabled ?? true,
        is_featured: service.is_featured ?? false,
    }
}

// Transform form values to API payload
export function formValuesToPayload(values: CreateServiceFormValues | UpdateServiceFormValues) {
    return {
        ...values,
        conditions: values.conditions?.map(c => c.value).filter(v => v.trim()) || [],
        required_documents: values.required_documents?.map(d => d.value).filter(v => v.trim()) || [],
        workflow: values.workflow?.filter(w => w.text.trim()) || [],
    }
}

// Section option interface
export interface SectionOption {
    value: string
    label: string
}

// Category interface
export interface Category {
    id: string
    name: string
}
