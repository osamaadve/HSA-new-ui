'use client'

import { cn } from '@/lib/utils'
import { FileText, ExternalLink } from 'lucide-react'

// =====================================================
// WhatsApp Template Preview Component
// =====================================================
// Shared component for rendering WhatsApp template previews
// in a WhatsApp-style message bubble. Used by:
//   - AI Chat Conversations (TemplatePicker preview + chat bubble)
//   - Broadcast new page (template preview)
//   - Broadcast detail page (sent template info)
// =====================================================

export interface WhatsAppTemplatePreviewProps {
  /** Template name (for header badge) */
  templateName?: string
  /** Header text (TEXT format only) */
  headerText?: string | null
  /** Header format type */
  headerFormat?: string | null
  /** Body text with {{N}} placeholders already resolved */
  bodyText: string
  /** Footer text */
  footerText?: string | null
  /** Button components from template */
  buttons?: Array<{
    type: string
    text: string
    url?: string
  }> | null
  /** Template language code */
  language?: string
  /** Template category */
  category?: string
  /** Compact mode (smaller text, no name badge) */
  compact?: boolean
  /** Additional className */
  className?: string
}

/**
 * Render a WhatsApp template body text with parameters filled in.
 * Replaces {{N}} with the corresponding param value.
 */
export function renderTemplateBody(
  bodyText: string,
  params: Record<string, string>,
  paramCount: number
): string {
  let text = bodyText
  for (let i = 1; i <= paramCount; i++) {
    const value = params[String(i)] || `{{${i}}}`
    text = text.replace(new RegExp(`\\{\\{${i}\\}\\}`, 'g'), value)
  }
  return text
}

/**
 * Render header text with header parameters filled in.
 */
export function renderTemplateHeader(
  headerText: string,
  headerParams: Record<string, string>,
  headerParamCount: number
): string {
  let text = headerText
  for (let i = 1; i <= headerParamCount; i++) {
    const value = headerParams[String(i)] || `{{${i}}}`
    text = text.replace(new RegExp(`\\{\\{${i}\\}\\}`, 'g'), value)
  }
  return text
}

/**
 * Count {{N}} placeholders in a text string.
 */
export function countPlaceholders(text: string | null | undefined): number {
  if (!text) return 0
  const matches = text.match(/\{\{\d+\}\}/g)
  return matches ? matches.length : 0
}

/**
 * Render a WhatsApp-style template preview bubble.
 */
export default function WhatsAppTemplatePreview({
  templateName,
  headerText,
  headerFormat,
  bodyText,
  footerText,
  buttons,
  language,
  category,
  compact = false,
  className,
}: WhatsAppTemplatePreviewProps) {
  const hasHeader = headerText && headerFormat === 'TEXT'
  const hasFooter = footerText?.trim()
  const hasButtons = buttons && buttons.length > 0

  return (
    <div className={cn(
      'rounded-lg border overflow-hidden',
      'bg-[#dcf8c6] dark:bg-green-950/40 border-green-200 dark:border-green-800',
      className
    )}>
      {/* Template name badge */}
      {templateName && !compact && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-100/80 dark:bg-green-900/40 border-b border-green-200 dark:border-green-800">
          <FileText className="h-3 w-3 text-green-600" />
          <span className="text-[10px] font-medium text-green-700 dark:text-green-400">
            قالب واتساب
          </span>
          <span className="text-[9px] font-mono bg-green-200/60 dark:bg-green-800/60 text-green-800 dark:text-green-300 px-1.5 py-0.5 rounded">
            {templateName}
          </span>
          {language && (
            <span className="text-[8px] text-green-600/70 me-auto">{language.toUpperCase()}</span>
          )}
          {category && (
            <span className="text-[8px] text-green-600/70">{category}</span>
          )}
        </div>
      )}

      {/* Message content */}
      <div className={cn('px-3 space-y-1', compact ? 'py-2' : 'py-2.5')} dir="auto">
        {/* Header */}
        {hasHeader && (
          <p className={cn(
            'font-bold text-green-900 dark:text-green-200',
            compact ? 'text-xs' : 'text-sm'
          )}>
            {headerText}
          </p>
        )}

        {/* Non-TEXT header indicator */}
        {headerFormat && headerFormat !== 'TEXT' && (
          <div className="flex items-center gap-1 text-[10px] text-green-600/80 italic">
            {headerFormat === 'IMAGE' && '🖼️ صورة'}
            {headerFormat === 'VIDEO' && '🎬 فيديو'}
            {headerFormat === 'DOCUMENT' && '📄 مستند'}
          </div>
        )}

        {/* Body */}
        <p className={cn(
          'whitespace-pre-wrap text-green-900 dark:text-green-200',
          compact ? 'text-[11px]' : 'text-sm'
        )}>
          {bodyText}
        </p>

        {/* Footer */}
        {hasFooter && (
          <p className={cn(
            'text-green-600/70 dark:text-green-500/70 italic',
            compact ? 'text-[9px]' : 'text-[10px]'
          )}>
            {footerText}
          </p>
        )}
      </div>

      {/* Buttons */}
      {hasButtons && (
        <div className="border-t border-green-200 dark:border-green-800">
          {buttons!.map((btn, i) => (
            <div
              key={i}
              className={cn(
                'flex items-center justify-center gap-1.5 px-3 py-2 text-center',
                'text-blue-600 dark:text-blue-400',
                compact ? 'text-[10px]' : 'text-xs',
                i < buttons!.length - 1 && 'border-b border-green-200 dark:border-green-800'
              )}
            >
              {btn.type === 'URL' && <ExternalLink className="h-3 w-3" />}
              {btn.text}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
