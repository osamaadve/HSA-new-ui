/**
 * WhatsApp Business Template Types
 * Types for the WhatsApp template management feature
 */

export interface WhatsAppTemplate {
  id: string
  meta_template_id: string
  name: string
  language: string
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION'
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'DISABLED' | 'IN_APPEAL' | 'PAUSED' | 'LIMIT_EXCEEDED'
  components: WhatsAppTemplateComponent[]
  parameter_count: number
  parameter_names: string[]
  body_text: string | null
  header_text: string | null
  header_format: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | null
  footer_text: string | null
  example_values: string[]
  quality_score: 'GREEN' | 'YELLOW' | 'RED' | null
  total_sends: number
  total_delivered: number
  total_read: number
  total_failed: number
  last_used_at: string | null
  last_synced_at: string
  is_active: boolean
  is_pinned: boolean
  created_at: string
  updated_at: string
}

export interface WhatsAppTemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS'
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'
  text?: string
  example?: {
    header_handle?: string[]
    body_text?: string[][]
  }
  buttons?: WhatsAppTemplateButton[]
}

export interface WhatsAppTemplateButton {
  type: 'URL' | 'PHONE_NUMBER' | 'QUICK_REPLY' | 'COPY_CODE'
  text: string
  url?: string
  phone_number?: string
  example?: string[]
}

export interface WhatsAppTemplateUsageStats {
  daily_stats: Array<{
    date: string
    sent: number
    delivered: number
    read: number
    failed: number
  }>
  totals: {
    sent: number
    delivered: number
    read: number
    failed: number
  }
  delivery_rate: number
  read_rate: number
}

export interface WhatsAppTemplateSyncResult {
  success: boolean
  synced_count: number
  new_count: number
  updated_count: number
  removed_count: number
  errors?: string[]
}

export interface WhatsAppTemplateListResponse {
  templates: WhatsAppTemplate[]
  meta: {
    total: number
    last_synced_at: string | null
  }
}

// Status display helpers
export const WA_TEMPLATE_STATUS_LABELS: Record<string, string> = {
  APPROVED: 'معتمد',
  PENDING: 'قيد المراجعة',
  REJECTED: 'مرفوض',
  DISABLED: 'معطل',
  IN_APPEAL: 'قيد الاستئناف',
  PAUSED: 'متوقف',
  LIMIT_EXCEEDED: 'تجاوز الحد',
}

export const WA_TEMPLATE_STATUS_COLORS: Record<string, string> = {
  APPROVED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  PENDING: 'bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
  REJECTED: 'bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400',
  DISABLED: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
  IN_APPEAL: 'bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400',
  PAUSED: 'bg-orange-100 text-orange-700 dark:bg-orange-950/30 dark:text-orange-400',
  LIMIT_EXCEEDED: 'bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400',
}

export const WA_TEMPLATE_CATEGORY_LABELS: Record<string, string> = {
  MARKETING: 'تسويقي',
  UTILITY: 'خدمي',
  AUTHENTICATION: 'مصادقة',
}

export const WA_TEMPLATE_CATEGORY_COLORS: Record<string, string> = {
  MARKETING: 'bg-purple-100 text-purple-700 dark:bg-purple-950/30 dark:text-purple-400',
  UTILITY: 'bg-sky-100 text-sky-700 dark:bg-sky-950/30 dark:text-sky-400',
  AUTHENTICATION: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400',
}

export const WA_TEMPLATE_QUALITY_COLORS: Record<string, string> = {
  GREEN: 'text-emerald-600',
  YELLOW: 'text-amber-600',
  RED: 'text-red-600',
}
