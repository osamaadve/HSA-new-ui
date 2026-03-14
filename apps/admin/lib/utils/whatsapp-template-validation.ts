/**
 * WhatsApp Template Compatibility Validation
 * 
 * Validates whether a synced Meta template is compatible with our system's
 * send capabilities. Checks header format, button params, parameter count, etc.
 */

export interface TemplateValidationInput {
  name: string
  status: string
  category: string
  language: string
  parameter_count: number
  header_format?: string | null
  header_text?: string | null
  body_text?: string | null
  components?: Array<{
    type: string
    format?: string
    text?: string
    buttons?: Array<{
      type: string
      text: string
      url?: string
      example?: string[]
    }>
  }> | null
}

export interface TemplateValidationResult {
  compatible: boolean
  warnings: TemplateWarning[]
  errors: TemplateWarning[]
}

export interface TemplateWarning {
  code: string
  message_ar: string
  message_en: string
  severity: 'error' | 'warning' | 'info'
}

/**
 * Template usage context — determines which filtering/validation rules apply.
 * - 'broadcast' / 'broadcast_custom': Custom message broadcast (MARKETING or UTILITY)
 * - 'broadcast_product': Product catalog broadcast (MARKETING preferred)
 * - 'broadcast_service': Service catalog broadcast (MARKETING preferred)
 * - 'conversation': AI conversation takeover re-engage (UTILITY preferred)
 */
export type TemplateContext =
  | 'broadcast'
  | 'broadcast_custom'
  | 'broadcast_product'
  | 'broadcast_service'
  | 'conversation'

/**
 * Validate a WhatsApp template for compatibility with our broadcast/conversation system.
 * 
 * @param template - Template data from the API
 * @param context - Where the template is being used
 * @returns Validation result with errors and warnings
 */
export function validateTemplateCompatibility(
  template: TemplateValidationInput,
  context: TemplateContext = 'broadcast'
): TemplateValidationResult {
  const isBroadcast = context.startsWith('broadcast')
  const warnings: TemplateWarning[] = []
  const errors: TemplateWarning[] = []

  // 1. Status check
  if (template.status !== 'APPROVED') {
    errors.push({
      code: 'STATUS_NOT_APPROVED',
      message_ar: `القالب غير معتمد (الحالة: ${template.status}). يجب اعتماده من Meta أولاً.`,
      message_en: `Template not approved (status: ${template.status}). Must be approved by Meta first.`,
      severity: 'error',
    })
  }

  // 1b. Category must match context
  if (isBroadcast && template.category === 'AUTHENTICATION') {
    errors.push({
      code: 'AUTH_TEMPLATE_FOR_BROADCAST',
      message_ar: 'قوالب المصادقة (AUTHENTICATION) غير مناسبة للبث الجماعي. استخدم قالب تسويقي (MARKETING) أو خدمي (UTILITY).',
      message_en: 'Authentication templates are not suitable for broadcasts. Use MARKETING or UTILITY.',
      severity: 'error',
    })
  }

  if (context === 'conversation' && template.category === 'AUTHENTICATION') {
    errors.push({
      code: 'AUTH_TEMPLATE_FOR_CONVERSATION',
      message_ar: 'قوالب المصادقة (AUTHENTICATION) غير مناسبة لإعادة فتح المحادثات.',
      message_en: 'Authentication templates are not suitable for re-engaging conversations.',
      severity: 'error',
    })
  }

  // 2. Header format check — we only support TEXT headers (and no header)
  if (template.header_format && template.header_format !== 'TEXT') {
    const formatLabel = template.header_format === 'IMAGE' ? 'صورة'
      : template.header_format === 'VIDEO' ? 'فيديو'
      : template.header_format === 'DOCUMENT' ? 'مستند'
      : template.header_format

    if (isBroadcast) {
      warnings.push({
        code: 'MEDIA_HEADER_UNSUPPORTED',
        message_ar: `الرأس يتطلب ${formatLabel} — الرسائل الجماعية الجماعي لا يدعم إرسال وسائط في الرأس حالياً. سيتم إرسال القالب بدون رأس.`,
        message_en: `Header requires ${template.header_format} media — broadcast doesn't support media headers yet. Template will be sent without header.`,
        severity: 'warning',
      })
    } else {
      warnings.push({
        code: 'MEDIA_HEADER_UNSUPPORTED',
        message_ar: `الرأس يتطلب ${formatLabel} — إرسال المحادثة لا يدعم وسائط الرأس حالياً.`,
        message_en: `Header requires ${template.header_format} media — not supported in conversation sends.`,
        severity: 'warning',
      })
    }
  }

  // 3. Check for dynamic URL buttons (we don't support {{1}} in button URLs)
  if (template.components) {
    for (const comp of template.components) {
      if (comp.type === 'BUTTONS' && comp.buttons) {
        for (const btn of comp.buttons) {
          if (btn.type === 'URL' && btn.url?.includes('{{')) {
            warnings.push({
              code: 'DYNAMIC_URL_BUTTON',
              message_ar: `زر "${btn.text}" يحتوي رابط ديناميكي ({{1}}) — لن يتم تعبئة الرابط تلقائياً. سيستخدم الرابط الافتراضي.`,
              message_en: `Button "${btn.text}" has dynamic URL — won't be auto-populated. Default URL will be used.`,
              severity: 'warning',
            })
          }
        }
      }
    }
  }

  // 4. Category suitability hints (non-blocking)
  if (context === 'conversation' && template.category === 'MARKETING') {
    warnings.push({
      code: 'MARKETING_FOR_CONVERSATION',
      message_ar: 'قوالب تسويقية ليست مثالية لإعادة فتح المحادثة. يُفضل استخدام قالب خدمي (UTILITY) كفتح باب.',
      message_en: 'Marketing templates are not ideal for re-engaging. Consider using a UTILITY template as door-opener.',
      severity: 'info',
    })
  }

  if ((context === 'broadcast_product' || context === 'broadcast_service') && template.category === 'UTILITY') {
    warnings.push({
      code: 'UTILITY_FOR_CATALOG_BROADCAST',
      message_ar: 'القوالب الخدمية (UTILITY) مسموح بها لكن القوالب التسويقية (MARKETING) أنسب لبث المنتجات والخدمات.',
      message_en: 'UTILITY templates are allowed but MARKETING templates are more suitable for product/service broadcasts.',
      severity: 'info',
    })
  }

  // 5. Structural validation — parameter count vs context requirements
  //
  // Product/Service modes: broadcast-sender auto-fills {{1}} = customer name,
  // and the UI lets the user fill remaining params. For product/service broadcasts,
  // the recommended template structure is {{1}} = name, {{2}} = catalog details.
  // A template with 0 params can't personalize at all.
  // A template with only 1 param ({{1}} = name) has no slot for catalog data.
  //
  // Conversation mode: broadcast-sender auto-fills {{1}} = customer name only.
  // Templates with many params are problematic because there's no UI to fill them.

  if ((context === 'broadcast_product' || context === 'broadcast_service') && template.parameter_count < 2) {
    if (template.parameter_count === 0) {
      warnings.push({
        code: 'NO_PARAMS_FOR_CATALOG',
        message_ar: 'القالب لا يحتوي متغيرات — لن يتم تخصيصه باسم العميل أو تفاصيل الكتالوج. يُفضل قالب يحتوي {{1}} لاسم العميل و{{2}} لتفاصيل المنتجات/الخدمات.',
        message_en: 'Template has no parameters — it won\'t be personalized with customer name or catalog details. Prefer a template with {{1}} for name and {{2}} for catalog data.',
        severity: 'warning',
      })
    } else {
      // parameter_count === 1
      warnings.push({
        code: 'MISSING_CATALOG_PARAM',
        message_ar: context === 'broadcast_product'
          ? 'القالب يحتوي {{1}} فقط (اسم العميل) — لا يوجد {{2}} لتفاصيل المنتجات. الرسالة لن تحتوي تفاصيل الكتالوج.'
          : 'القالب يحتوي {{1}} فقط (اسم العميل) — لا يوجد {{2}} لتفاصيل الخدمات. الرسالة لن تحتوي تفاصيل الكتالوج.',
        message_en: 'Template only has {{1}} (customer name) — no {{2}} for catalog details. Message won\'t include catalog data.',
        severity: 'warning',
      })
    }
  }

  // Product/service mode: check body text actually contains {{2}} placeholder
  if ((context === 'broadcast_product' || context === 'broadcast_service') && template.parameter_count >= 2 && template.body_text) {
    if (!template.body_text.includes('{{2}}')) {
      warnings.push({
        code: 'BODY_MISSING_CATALOG_PLACEHOLDER',
        message_ar: 'القالب يحتوي متغيرات لكن النص الأساسي لا يحتوي {{2}} — تأكد أن القالب يعرض تفاصيل المنتجات/الخدمات في المكان الصحيح.',
        message_en: 'Template has parameters but body text doesn\'t contain {{2}} — ensure catalog details are shown in the right place.',
        severity: 'warning',
      })
    }
  }

  // Conversation mode: error if template has too many params (user can fill max 2)
  // Templates with >2 params are blocked because the UI can only reasonably handle 1-2 inputs
  if (context === 'conversation' && template.parameter_count > 2) {
    errors.push({
      code: 'TOO_MANY_PARAMS_FOR_CONVERSATION',
      message_ar: `القالب يحتوي ${template.parameter_count} متغيرات — الحد الأقصى للمحادثات هو 2 متغيرات (اسم العميل + تفاصيل إضافية).`,
      message_en: `Template has ${template.parameter_count} parameters — maximum for conversations is 2 (customer name + extra details).`,
      severity: 'error',
    })
  }

  // Conversation mode: 0 params is fine but info
  if (context === 'conversation' && template.parameter_count === 0) {
    warnings.push({
      code: 'NO_PERSONALIZATION',
      message_ar: 'القالب لا يحتوي متغيرات — الرسالة ستكون عامة بدون اسم العميل.',
      message_en: 'Template has no parameters — message will be generic without customer name.',
      severity: 'info',
    })
  }

  // Broadcast custom mode: high param count warning (user fills manually)
  if (context === 'broadcast_custom' && template.parameter_count > 5) {
    warnings.push({
      code: 'HIGH_PARAM_COUNT',
      message_ar: `القالب يحتوي ${template.parameter_count} متغيرات — تأكد من تعبئة جميعها. Meta سترفض الرسالة إذا كانت ناقصة.`,
      message_en: `Template has ${template.parameter_count} parameters — ensure all are filled. Meta will reject if any are missing.`,
      severity: 'warning',
    })
  }

  // Generic broadcast (legacy context): high param count warning
  if (context === 'broadcast' && template.parameter_count > 5) {
    warnings.push({
      code: 'HIGH_PARAM_COUNT',
      message_ar: `القالب يحتوي ${template.parameter_count} متغيرات — تأكد من تعبئة جميعها. Meta سترفض الرسالة إذا كانت ناقصة.`,
      message_en: `Template has ${template.parameter_count} parameters — ensure all are filled. Meta will reject if any are missing.`,
      severity: 'warning',
    })
  }

  // 6. Empty body check
  if (!template.body_text?.trim()) {
    warnings.push({
      code: 'EMPTY_BODY',
      message_ar: 'القالب لا يحتوي نص أساسي — تأكد من أن القالب يحتوي محتوى.',
      message_en: 'Template has no body text — ensure template has content.',
      severity: 'warning',
    })
  }

  // 7. Language mismatch info (non-blocking)
  if (template.language !== 'ar' && isBroadcast) {
    warnings.push({
      code: 'NON_ARABIC_TEMPLATE',
      message_ar: `القالب باللغة "${template.language}" وليس العربية — تأكد أن جمهور الرسائل الجماعية يفهم هذه اللغة.`,
      message_en: `Template language is "${template.language}", not Arabic — ensure your audience understands this language.`,
      severity: 'info',
    })
  }

  const compatible = errors.length === 0

  return { compatible, warnings, errors }
}

/**
 * Get a combined list of all issues (errors first, then warnings) for display
 */
export function getValidationMessages(result: TemplateValidationResult): TemplateWarning[] {
  return [...result.errors, ...result.warnings]
}

/**
 * Quick check: is a template fully compatible (no errors, no warnings)?
 */
export function isFullyCompatible(result: TemplateValidationResult): boolean {
  return result.errors.length === 0 && result.warnings.length === 0
}

/**
 * Filter and sort templates for a given context.
 * Returns templates in recommended order: fully compatible first, then with warnings, incompatible last.
 * Incompatible templates (errors) are included but marked — the UI should show them as disabled.
 */
export function filterTemplatesForContext(
  templates: TemplateValidationInput[],
  context: TemplateContext
): Array<TemplateValidationInput & { _validation: TemplateValidationResult }> {
  return templates
    .map(tpl => ({
      ...tpl,
      _validation: validateTemplateCompatibility(tpl, context),
    }))
    .sort((a, b) => {
      // Compatible first, then warnings, then errors
      const aScore = a._validation.errors.length > 0 ? 2 : a._validation.warnings.length > 0 ? 1 : 0
      const bScore = b._validation.errors.length > 0 ? 2 : b._validation.warnings.length > 0 ? 1 : 0
      return aScore - bScore
    })
}
