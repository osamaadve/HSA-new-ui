/**
 * Chat Formatters for Services and Products
 * 
 * Formats service and product data for different chat channels:
 * - WhatsApp/Messenger (plain text with emojis)
 * - Web chat (markdown)
 * - Rich cards (structured data)
 */

export interface ServiceForChat {
    id: string
    service_name_ar: string
    service_name_en?: string
    section_name_ar?: string
    description_ar?: string
    fees_text?: string
    fees_amount?: number
    duration_text?: string
    duration_hours?: number
    conditions?: string[]
    required_documents?: string[]
    workflow?: { step: number; text: string }[]
    primary_image_url?: string
    is_featured?: boolean
}

export interface ProductForChat {
    id: string
    name_ar: string
    name_en?: string
    category_name_ar?: string
    description_ar?: string
    short_description_ar?: string
    price?: number
    sale_price?: number
    currency?: string
    primary_image_url?: string
    stock_quantity?: number
    is_featured?: boolean
    specifications?: { key_ar: string; value_ar: string }[]
}

// =====================================================
// WhatsApp/Messenger Text Formatters
// =====================================================

/**
 * Format a service for WhatsApp/Messenger display
 */
export function formatServiceForWhatsApp(service: ServiceForChat): string {
    const lines: string[] = []
    
    // Header with emoji
    lines.push(`📋 *${service.service_name_ar}*`)
    lines.push('━━━━━━━━━━━━━━')
    
    // Section
    if (service.section_name_ar) {
        lines.push(`📁 القسم: ${service.section_name_ar}`)
    }
    
    // Fees
    if (service.fees_text) {
        lines.push(`💰 الرسوم: ${service.fees_text}`)
    } else if (service.fees_amount !== undefined) {
        lines.push(`💰 الرسوم: ${service.fees_amount} ريال`)
    } else {
        lines.push(`💰 الرسوم: مجاني`)
    }
    
    // Duration
    if (service.duration_text) {
        lines.push(`⏱️ المدة: ${service.duration_text}`)
    } else if (service.duration_hours) {
        lines.push(`⏱️ المدة: ${service.duration_hours} ساعة`)
    }
    
    // Description (truncated)
    if (service.description_ar) {
        const desc = service.description_ar.length > 150 
            ? service.description_ar.substring(0, 150) + '...'
            : service.description_ar
        lines.push('')
        lines.push(desc)
    }
    
    // Conditions (if any, show first 3)
    if (service.conditions && service.conditions.length > 0) {
        lines.push('')
        lines.push('📝 الشروط:')
        service.conditions.slice(0, 3).forEach((condition, i) => {
            lines.push(`  ${i + 1}. ${condition}`)
        })
        if (service.conditions.length > 3) {
            lines.push(`  ... و${service.conditions.length - 3} شروط أخرى`)
        }
    }
    
    // Required documents (if any, show first 3)
    if (service.required_documents && service.required_documents.length > 0) {
        lines.push('')
        lines.push('📄 المستندات المطلوبة:')
        service.required_documents.slice(0, 3).forEach((doc, i) => {
            lines.push(`  • ${doc}`)
        })
        if (service.required_documents.length > 3) {
            lines.push(`  ... و${service.required_documents.length - 3} مستندات أخرى`)
        }
    }
    
    return lines.join('\n')
}

/**
 * Format a product for WhatsApp/Messenger display
 */
export function formatProductForWhatsApp(product: ProductForChat): string {
    const lines: string[] = []
    const currency = product.currency || 'SAR'
    const hasDiscount = product.sale_price && product.price && product.sale_price < product.price
    
    // Header with emoji
    lines.push(`🛍️ *${product.name_ar}*`)
    lines.push('━━━━━━━━━━━━━━')
    
    // Category
    if (product.category_name_ar) {
        lines.push(`📁 الفئة: ${product.category_name_ar}`)
    }
    
    // Price
    if (hasDiscount) {
        const discount = Math.round(((product.price! - product.sale_price!) / product.price!) * 100)
        lines.push(`💰 السعر: ~${product.price}~ ${product.sale_price} ${currency} (خصم ${discount}%)`)
    } else if (product.price) {
        lines.push(`💰 السعر: ${product.price} ${currency}`)
    }
    
    // Stock
    if (product.stock_quantity !== undefined) {
        if (product.stock_quantity > 0) {
            lines.push(`📦 المخزون: متوفر (${product.stock_quantity})`)
        } else {
            lines.push(`📦 المخزون: غير متوفر`)
        }
    }
    
    // Description
    if (product.short_description_ar || product.description_ar) {
        const desc = product.short_description_ar || product.description_ar!
        const truncated = desc.length > 150 ? desc.substring(0, 150) + '...' : desc
        lines.push('')
        lines.push(truncated)
    }
    
    // Specifications (first 3)
    if (product.specifications && product.specifications.length > 0) {
        lines.push('')
        lines.push('📋 المواصفات:')
        product.specifications.slice(0, 3).forEach(spec => {
            lines.push(`  • ${spec.key_ar}: ${spec.value_ar}`)
        })
    }
    
    return lines.join('\n')
}

/**
 * Format multiple services as a list for WhatsApp
 */
export function formatServiceListForWhatsApp(
    services: ServiceForChat[],
    title: string = 'الخدمات المتاحة'
): string {
    const lines: string[] = []
    
    lines.push(`📋 *${title}*`)
    lines.push('━━━━━━━━━━━━━━')
    lines.push('')
    
    services.forEach((service, i) => {
        const fees = service.fees_text || (service.fees_amount ? `${service.fees_amount} ريال` : 'مجاني')
        lines.push(`${i + 1}. *${service.service_name_ar}*`)
        lines.push(`   💰 ${fees} | ⏱️ ${service.duration_text || 'غير محدد'}`)
        lines.push('')
    })
    
    return lines.join('\n')
}

/**
 * Format multiple products as a list for WhatsApp
 */
export function formatProductListForWhatsApp(
    products: ProductForChat[],
    title: string = 'المنتجات المتاحة'
): string {
    const lines: string[] = []
    
    lines.push(`🛍️ *${title}*`)
    lines.push('━━━━━━━━━━━━━━')
    lines.push('')
    
    products.forEach((product, i) => {
        const currency = product.currency || 'SAR'
        const price = product.sale_price || product.price
        const priceText = price ? `${price} ${currency}` : 'غير محدد'
        
        lines.push(`${i + 1}. *${product.name_ar}*`)
        lines.push(`   💰 ${priceText}`)
        lines.push('')
    })
    
    return lines.join('\n')
}

// =====================================================
// Markdown Formatters (Web Chat)
// =====================================================

/**
 * Format a service for web chat (markdown)
 */
export function formatServiceForMarkdown(service: ServiceForChat): string {
    const lines: string[] = []
    
    // Header
    lines.push(`### 📋 ${service.service_name_ar}`)
    lines.push('')
    
    // Quick info table
    lines.push('| | |')
    lines.push('|---|---|')
    if (service.section_name_ar) {
        lines.push(`| 📁 القسم | ${service.section_name_ar} |`)
    }
    lines.push(`| 💰 الرسوم | ${service.fees_text || 'مجاني'} |`)
    if (service.duration_text) {
        lines.push(`| ⏱️ المدة | ${service.duration_text} |`)
    }
    lines.push('')
    
    // Description
    if (service.description_ar) {
        lines.push(service.description_ar)
        lines.push('')
    }
    
    // Conditions
    if (service.conditions && service.conditions.length > 0) {
        lines.push('**الشروط:**')
        service.conditions.forEach(condition => {
            lines.push(`- ${condition}`)
        })
        lines.push('')
    }
    
    // Required documents
    if (service.required_documents && service.required_documents.length > 0) {
        lines.push('**المستندات المطلوبة:**')
        service.required_documents.forEach(doc => {
            lines.push(`- ${doc}`)
        })
        lines.push('')
    }
    
    // Workflow
    if (service.workflow && service.workflow.length > 0) {
        lines.push('**خطوات التقديم:**')
        service.workflow
            .sort((a, b) => a.step - b.step)
            .forEach(step => {
                lines.push(`${step.step}. ${step.text}`)
            })
        lines.push('')
    }
    
    return lines.join('\n')
}

/**
 * Format a product for web chat (markdown)
 */
export function formatProductForMarkdown(product: ProductForChat): string {
    const lines: string[] = []
    const currency = product.currency || 'SAR'
    const hasDiscount = product.sale_price && product.price && product.sale_price < product.price
    
    // Header
    lines.push(`### 🛍️ ${product.name_ar}`)
    lines.push('')
    
    // Price
    if (hasDiscount) {
        const discount = Math.round(((product.price! - product.sale_price!) / product.price!) * 100)
        lines.push(`**السعر:** ~~${product.price} ${currency}~~ **${product.sale_price} ${currency}** (خصم ${discount}%)`)
    } else if (product.price) {
        lines.push(`**السعر:** ${product.price} ${currency}`)
    }
    lines.push('')
    
    // Category & Stock
    if (product.category_name_ar) {
        lines.push(`**الفئة:** ${product.category_name_ar}`)
    }
    if (product.stock_quantity !== undefined) {
        const stockText = product.stock_quantity > 0 ? `متوفر (${product.stock_quantity})` : 'غير متوفر'
        lines.push(`**المخزون:** ${stockText}`)
    }
    lines.push('')
    
    // Description
    if (product.description_ar) {
        lines.push(product.description_ar)
        lines.push('')
    }
    
    // Specifications
    if (product.specifications && product.specifications.length > 0) {
        lines.push('**المواصفات:**')
        lines.push('')
        lines.push('| المواصفة | القيمة |')
        lines.push('|---|---|')
        product.specifications.forEach(spec => {
            lines.push(`| ${spec.key_ar} | ${spec.value_ar} |`)
        })
        lines.push('')
    }
    
    return lines.join('\n')
}

// =====================================================
// Rich Card Data Structures
// =====================================================

export interface RichCardData {
    type: 'service' | 'product'
    id: string
    title: string
    subtitle?: string
    description?: string
    imageUrl?: string
    price?: string
    badges?: string[]
    actions?: {
        label: string
        action: string
        primary?: boolean
    }[]
    metadata?: Record<string, string>
}

/**
 * Convert a service to rich card data
 */
export function serviceToRichCard(service: ServiceForChat): RichCardData {
    const badges: string[] = []
    if (service.is_featured) badges.push('مميز')
    if (!service.fees_amount && !service.fees_text) badges.push('مجاني')
    
    return {
        type: 'service',
        id: service.id,
        title: service.service_name_ar,
        subtitle: service.section_name_ar,
        description: service.description_ar?.substring(0, 120),
        imageUrl: service.primary_image_url,
        price: service.fees_text || (service.fees_amount ? `${service.fees_amount} ريال` : 'مجاني'),
        badges,
        actions: [
            { label: 'عرض التفاصيل', action: `view_service:${service.id}`, primary: true },
            { label: 'تقديم طلب', action: `create_ticket:${service.id}` },
        ],
        metadata: {
            duration: service.duration_text || '',
            conditions_count: String(service.conditions?.length || 0),
            documents_count: String(service.required_documents?.length || 0),
        },
    }
}

/**
 * Convert a product to rich card data
 */
export function productToRichCard(product: ProductForChat): RichCardData {
    const currency = product.currency || 'SAR'
    const hasDiscount = product.sale_price && product.price && product.sale_price < product.price
    const badges: string[] = []
    
    if (product.is_featured) badges.push('مميز')
    if (hasDiscount) {
        const discount = Math.round(((product.price! - product.sale_price!) / product.price!) * 100)
        badges.push(`خصم ${discount}%`)
    }
    if (product.stock_quantity === 0) badges.push('نفذ')
    
    let priceText = ''
    if (hasDiscount) {
        priceText = `${product.sale_price} ${currency}`
    } else if (product.price) {
        priceText = `${product.price} ${currency}`
    }
    
    return {
        type: 'product',
        id: product.id,
        title: product.name_ar,
        subtitle: product.category_name_ar,
        description: product.short_description_ar || product.description_ar?.substring(0, 120),
        imageUrl: product.primary_image_url,
        price: priceText,
        badges,
        actions: [
            { label: 'عرض التفاصيل', action: `view_product:${product.id}`, primary: true },
            ...(product.stock_quantity !== 0 ? [{ label: 'أضف للسلة', action: `add_to_cart:${product.id}` }] : []),
        ],
        metadata: {
            original_price: hasDiscount ? `${product.price} ${currency}` : '',
            stock: String(product.stock_quantity ?? ''),
            sku: product.name_en || '',
        },
    }
}

// =====================================================
// Detection Helpers
// =====================================================

/**
 * Check if AI response mentions services and extract IDs
 */
export function extractServiceMentions(text: string): string[] {
    // Look for patterns like [service:uuid] or service_id:uuid
    const uuidPattern = /\[?service[_:]([a-f0-9-]{36})\]?/gi
    const results: string[] = []
    let match: RegExpExecArray | null
    while ((match = uuidPattern.exec(text)) !== null) {
        results.push(match[1])
    }
    return results
}

/**
 * Check if AI response mentions products and extract IDs
 */
export function extractProductMentions(text: string): string[] {
    // Look for patterns like [product:uuid] or product_id:uuid
    const uuidPattern = /\[?product[_:]([a-f0-9-]{36})\]?/gi
    const results: string[] = []
    let match: RegExpExecArray | null
    while ((match = uuidPattern.exec(text)) !== null) {
        results.push(match[1])
    }
    return results
}
