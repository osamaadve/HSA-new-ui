'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import {
  FileText, Search, Loader2, Eye, Send, X, User, MessageSquare,
  CheckCircle, AlertTriangle, Clock, Wrench, Info, Hand,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { validateTemplateCompatibility } from '@/lib/utils/whatsapp-template-validation'
import WhatsAppTemplatePreview, { renderTemplateHeader } from '@/components/whatsapp/WhatsAppTemplatePreview'

// =====================================================
// TYPES
// =====================================================

interface TemplateCategory {
  id: string
  name: string
  icon: string | null
  color: string | null
  template_count: number
}

interface Template {
  id: string
  name: string
  content: string
  category_id: string | null
  category_name: string
  category_icon: string | null
  category_color: string | null
  shortcut: string | null
  variables: string[]
  platforms: string[]
  use_count: number
}

interface WaTemplate {
  id: string
  name: string
  language: string
  body_text: string | null
  header_text: string | null
  header_format: string | null
  parameter_count: number
  status: string
  category: string
  components: unknown[] | null
  // Stats from API (optional)
  total_sent?: number
  last_used_at?: string | null
}

export interface TemplateSelectMeta {
  type: 'whatsapp_template'
  template_name: string
  template_language: string
  template_params: Record<string, string>
  template_header_params?: Record<string, string>
}

interface TemplatePickerProps {
  channel: string
  contactName?: string | null
  agentName?: string
  ticketNumber?: string | null
  windowOpen?: boolean
  onSelect: (renderedContent: string, meta?: TemplateSelectMeta) => void
  className?: string
}

// =====================================================
// ICON MAPS
// =====================================================

const categoryIconMap: Record<string, typeof Hand> = {
  'hand': Hand, 'wrench': Wrench, 'info': Info,
  'alert-triangle': AlertTriangle, 'check-circle': CheckCircle, 'clock': Clock,
}

const channelLabels: Record<string, string> = {
  whatsapp: 'واتساب', messenger: 'ماسنجر', instagram: 'انستغرام',
  telegram: 'تليجرام', tiktok: 'تيك توك',
}

// =====================================================
// COMPONENT
// =====================================================

export default function TemplatePicker({
  channel, contactName, agentName, ticketNumber, windowOpen = true, onSelect, className,
}: TemplatePickerProps) {
  const [open, setOpen] = useState(false)
  const [categories, setCategories] = useState<TemplateCategory[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // WhatsApp Business templates (Meta-approved)
  const [waTemplates, setWaTemplates] = useState<WaTemplate[]>([])
  const [waLoading, setWaLoading] = useState(false)
  const showWaTemplates = channel === 'whatsapp' && !windowOpen

  // Selected WhatsApp template for parameter input
  const [selectedWaTemplate, setSelectedWaTemplate] = useState<WaTemplate | null>(null)
  const [paramValues, setParamValues] = useState<Record<string, string>>({})
  const [showPreview, setShowPreview] = useState(false)
  const [headerParamValues, setHeaderParamValues] = useState<Record<string, string>>({})
  const [loadError, setLoadError] = useState(false)

  // Load categories + templates when opened
  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    try {
      const fetches: Promise<void>[] = [
        fetch('/api/manager/conversation-templates/categories')
          .then(r => r.ok ? r.json() : { data: [] })
          .then(d => setCategories(d.data || [])),
        fetch(`/api/manager/conversation-templates?platform=${channel}&active_only=true`)
          .then(r => r.ok ? r.json() : { data: [] })
          .then(d => setTemplates(d.data || [])),
      ]

      // Also load WhatsApp Business templates if needed
      if (showWaTemplates) {
        setWaLoading(true)
        fetches.push(
          fetch('/api/manager/whatsapp-templates?status=APPROVED&active_only=true')
            .then(r => r.ok ? r.json() : { templates: [] })
            .then(d => setWaTemplates(d.templates || []))
            .finally(() => setWaLoading(false))
        )
      }

      await Promise.all(fetches)
    } catch (err) {
      console.error('TemplatePicker: Failed to load templates', err)
      setLoadError(true)
    }
    finally { setLoading(false) }
  }, [channel, showWaTemplates])

  useEffect(() => {
    if (open) {
      loadData()
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [open, loadData])

  // Render variables in template content
  const renderContent = (content: string): string => {
    return content
      .replace(/\{\{customer_name\}\}/g, contactName || 'العميل')
      .replace(/\{\{agent_name\}\}/g, agentName || 'الوكيل')
      .replace(/\{\{ticket_number\}\}/g, ticketNumber || '#---')
      .replace(/\{\{platform\}\}/g, channelLabels[channel] || channel)
      .replace(/\{\{date\}\}/g, new Date().toLocaleDateString('ar-SA'))
  }

  // Handle conversation template selection
  const handleSelect = async (tpl: Template) => {
    // Increment use count in background
    fetch(`/api/manager/conversation-templates/${tpl.id}/use`, { method: 'POST' }).catch(() => {})
    
    const rendered = renderContent(tpl.content)
    onSelect(rendered)
    setOpen(false)
    setSearch('')
    setSelectedCatId(null)
  }

  // Count header parameters from header_text (TEXT headers with {{1}}, {{2}} etc.)
  const countHeaderParams = (tpl: WaTemplate): number => {
    if (!tpl.header_text || tpl.header_format !== 'TEXT') return 0
    const matches = tpl.header_text.match(/\{\{\d+\}\}/g)
    return matches ? matches.length : 0
  }

  // Handle WhatsApp Business template selection - now opens param input if needed
  const handleWaSelect = (tpl: WaTemplate) => {
    // Validate compatibility before selecting
    const validation = validateTemplateCompatibility({
      name: tpl.name,
      status: tpl.status,
      category: tpl.category,
      language: tpl.language,
      parameter_count: tpl.parameter_count,
      header_format: tpl.header_format,
      header_text: tpl.header_text,
      body_text: tpl.body_text,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      components: tpl.components as any,
    }, 'conversation')

    if (!validation.compatible) {
      // Don't select — show error inline (handled by the UI below)
      return
    }

    // Count header params from header_text
    const headerParamCount = countHeaderParams(tpl)
    const totalInputsNeeded = tpl.parameter_count + headerParamCount

    // If template has parameters (body or header), open parameter input view
    if (totalInputsNeeded > 0) {
      setSelectedWaTemplate(tpl)
      // Auto-fill body {{1}} with customer name
      const initialParams: Record<string, string> = {}
      if (contactName && tpl.parameter_count >= 1) {
        initialParams['1'] = contactName
      }
      setParamValues(initialParams)
      setHeaderParamValues({})
      setShowPreview(false)
      return
    }

    // No params — confirm immediately
    confirmWaTemplateSelection(tpl, {}, {})
  }

  // Confirm WhatsApp template selection with filled params
  const confirmWaTemplateSelection = (tpl: WaTemplate, params: Record<string, string>, hdrParams: Record<string, string>) => {
    const displayText = `[قالب واتساب: ${tpl.name}]`
    onSelect(displayText, {
      type: 'whatsapp_template',
      template_name: tpl.name,
      template_language: tpl.language,
      template_params: params,
      template_header_params: Object.keys(hdrParams).length > 0 ? hdrParams : undefined,
    })
    setSelectedWaTemplate(null)
    setParamValues({})
    setHeaderParamValues({})
    setShowPreview(false)
    setOpen(false)
    setSearch('')
  }

  // Render template body with filled parameters for preview
  const renderWaTemplatePreview = (tpl: WaTemplate, params: Record<string, string>): string => {
    let text = tpl.body_text || ''
    for (let i = 1; i <= tpl.parameter_count; i++) {
      const value = params[String(i)] || `{{${i}}}`
      text = text.replace(new RegExp(`\{\{${i}\}\}`, 'g'), value)
    }
    return text
  }

  // Check if all required params are filled (body + header)
  const areAllParamsFilled = (tpl: WaTemplate, params: Record<string, string>): boolean => {
    for (let i = 1; i <= tpl.parameter_count; i++) {
      if (!params[String(i)]?.trim()) return false
    }
    // Also check header params
    const hdrCount = countHeaderParams(tpl)
    for (let i = 1; i <= hdrCount; i++) {
      if (!headerParamValues[String(i)]?.trim()) return false
    }
    return true
  }

  // Get placeholder text for each parameter position
  const getParamPlaceholder = (index: number): string => {
    if (index === 1) return contactName || 'اسم العميل'
    if (index === 2) return 'تفاصيل إضافية'
    return `قيمة ${index}`
  }

  // Filter templates
  const filtered = templates.filter(tpl => {
    if (selectedCatId && tpl.category_id !== selectedCatId) return false
    if (search) {
      const q = search.toLowerCase()
      // Shortcut match (e.g. typing "/hello")
      if (q.startsWith('/') && tpl.shortcut?.toLowerCase().startsWith(q)) return true
      if (tpl.name.toLowerCase().includes(q)) return true
      if (tpl.content.toLowerCase().includes(q)) return true
      return false
    }
    return true
  })

  // Group by category
  const grouped = filtered.reduce<Record<string, Template[]>>((acc, tpl) => {
    const key = tpl.category_name || 'بدون فئة'
    if (!acc[key]) acc[key] = []
    acc[key].push(tpl)
    return acc
  }, {})

  if (!open) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className={cn('gap-1.5', className)}
      >
        <FileText className="h-3.5 w-3.5" />
        قوالب الردود
      </Button>
    )
  }

  return (
    <div className={cn('border rounded-lg bg-background shadow-lg', className)}>
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b">
        <span className="text-sm font-semibold flex items-center gap-1.5">
          <FileText className="h-4 w-4 text-primary" />
          اختر قالب رد
        </span>
        <Button variant="ghost" size="sm" onClick={() => { setOpen(false); setSearch(''); setSelectedCatId(null) }}>
          إغلاق
        </Button>
      </div>

      {/* Search */}
      <div className="p-2 border-b">
        <div className="relative">
          <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="بحث أو اكتب اختصار /..."
            className="h-8 text-sm pr-8"
          />
        </div>
      </div>

      {/* Category pills */}
      {categories.length > 0 && (
        <div className="flex gap-1.5 p-2 border-b flex-wrap">
          <Badge
            variant={!selectedCatId ? 'default' : 'outline'}
            className="cursor-pointer text-xs"
            onClick={() => setSelectedCatId(null)}
          >
            الكل
          </Badge>
          {categories.filter(c => c.template_count > 0).map(cat => {
            const IconComp = cat.icon ? categoryIconMap[cat.icon] : null
            return (
              <Badge
                key={cat.id}
                variant={selectedCatId === cat.id ? 'default' : 'outline'}
                className="cursor-pointer text-xs gap-1"
                onClick={() => setSelectedCatId(cat.id === selectedCatId ? null : cat.id)}
              >
                {IconComp && <IconComp className="h-3 w-3" />}
                {cat.name}
              </Badge>
            )
          })}
        </div>
      )}

      {/* WhatsApp Template Parameter Input View */}
      {selectedWaTemplate && (
        <div className="border-b bg-gradient-to-b from-green-50/50 to-white dark:from-green-950/10 dark:to-background">
          <div className="px-3 py-2 border-b bg-green-100/50 dark:bg-green-950/30 flex items-center justify-between">
            <span className="text-xs font-semibold text-green-800 dark:text-green-300 flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5" />
              إعداد القالب: {selectedWaTemplate.name}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => { setSelectedWaTemplate(null); setParamValues({}); setHeaderParamValues({}); setShowPreview(false) }}
            >
              <X className="h-3 w-3 ml-1" />
              إلغاء
            </Button>
          </div>

          <div className="p-3 space-y-3">
            {/* Header parameter inputs (for TEXT headers with {{1}}) */}
            {countHeaderParams(selectedWaTemplate) > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-medium text-blue-600 flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  متغيرات الرأس ({countHeaderParams(selectedWaTemplate)} متغير)
                </p>
                {Array.from({ length: countHeaderParams(selectedWaTemplate) }, (_, i) => (
                  <div key={`hdr-${i}`} className="flex items-center gap-2">
                    <span className="text-[10px] font-mono bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 px-1.5 py-0.5 rounded shrink-0">
                      رأس {`{{${i + 1}}}`}
                    </span>
                    <Input
                      placeholder={`قيمة رأس ${i + 1}`}
                      value={headerParamValues[String(i + 1)] || ''}
                      onChange={e => setHeaderParamValues(p => ({ ...p, [String(i + 1)]: e.target.value }))}
                      className="h-7 text-sm border-blue-200"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Body parameter inputs */}
            {selectedWaTemplate.parameter_count > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-medium text-muted-foreground flex items-center gap-1">
                  <User className="h-3 w-3" />
                  متغيرات النص ({selectedWaTemplate.parameter_count} متغير)
                </p>
                {Array.from({ length: selectedWaTemplate.parameter_count }, (_, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-[10px] font-mono bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-1.5 py-0.5 rounded shrink-0">
                      {`{{${i + 1}}}`}
                    </span>
                    <Input
                      placeholder={getParamPlaceholder(i + 1)}
                      value={paramValues[String(i + 1)] || ''}
                      onChange={e => setParamValues(p => ({ ...p, [String(i + 1)]: e.target.value }))}
                      className="h-7 text-sm"
                    />
                    {i === 0 && contactName && !paramValues['1'] && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-[10px] px-2 shrink-0"
                        onClick={() => setParamValues(p => ({ ...p, '1': contactName }))}
                      >
                        استخدم اسم العميل
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Preview toggle */}
            <Button
              variant="outline"
              size="sm"
              className="w-full h-7 text-xs gap-1"
              onClick={() => setShowPreview(!showPreview)}
            >
              <Eye className="h-3 w-3" />
              {showPreview ? 'إخفاء المعاينة' : 'معاينة الرسالة'}
            </Button>

            {/* Preview content — using shared WhatsAppTemplatePreview */}
            {showPreview && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-medium text-green-700 dark:text-green-400 flex items-center gap-1">
                  <Eye className="h-3 w-3" />
                  معاينة الرسالة كما ستظهر للعميل
                </p>
                <WhatsAppTemplatePreview
                  templateName={selectedWaTemplate.name}
                  headerText={selectedWaTemplate.header_format === 'TEXT' && selectedWaTemplate.header_text
                    ? renderTemplateHeader(selectedWaTemplate.header_text, headerParamValues, countHeaderParams(selectedWaTemplate))
                    : null}
                  headerFormat={selectedWaTemplate.header_format}
                  bodyText={renderWaTemplatePreview(selectedWaTemplate, paramValues)}
                  buttons={(selectedWaTemplate.components as Array<{ type: string; buttons?: Array<{ type: string; text: string; url?: string }> }> | null)
                    ?.find(c => c.type === 'BUTTONS')
                    ?.buttons || null}
                  language={selectedWaTemplate.language}
                  category={selectedWaTemplate.category}
                  compact
                />
              </div>
            )}

            {/* U07: Copy template content button */}
            {showPreview && (
              <Button
                variant="outline"
                size="sm"
                className="w-full h-6 text-[10px] gap-1"
                onClick={() => {
                  const text = renderWaTemplatePreview(selectedWaTemplate, paramValues)
                  navigator.clipboard.writeText(text).catch(() => {})
                }}
              >
                نسخ محتوى القالب
              </Button>
            )}

            {/* Confirm button */}
            <Button
              className="w-full h-8 text-sm gap-1.5 bg-green-600 hover:bg-green-700"
              disabled={!areAllParamsFilled(selectedWaTemplate, paramValues)}
              onClick={() => confirmWaTemplateSelection(selectedWaTemplate, paramValues, headerParamValues)}
            >
              <Send className="h-3.5 w-3.5" />
              تأكيد واختيار القالب
            </Button>

            {!areAllParamsFilled(selectedWaTemplate, paramValues) && (
              <p className="text-[9px] text-amber-600 text-center">
                أكمل جميع المتغيرات للمتابعة
              </p>
            )}
          </div>
        </div>
      )}

      {/* WhatsApp Business Templates section — shown when window closed */}
      {showWaTemplates && !selectedWaTemplate && (
        <div className="border-b">
          <div className="px-3 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-3 w-3" />
              قوالب واتساب (مطلوب — النافذة مغلقة)
            </span>
            <span className="text-[9px] font-normal opacity-70">
              💡 اختر قالب «فتح الباب» لإعادة فتح المحادثة
            </span>
          </div>
          {waLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
            </div>
          ) : waTemplates.length === 0 ? (
            <div className="text-center py-4 space-y-2">
              <p className="text-[10px] text-muted-foreground">
                لا توجد قوالب واتساب معتمدة
              </p>
              <div className="flex items-center justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-[10px] h-6 px-2"
                  onClick={async () => {
                    setWaLoading(true)
                    try {
                      await fetch('/api/manager/whatsapp-templates/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force_refresh: true }) })
                      const r = await fetch('/api/manager/whatsapp-templates?status=APPROVED&active_only=true')
                      if (r.ok) { const d = await r.json(); setWaTemplates(d.templates || []) }
                    } catch { /* ignore */ }
                    finally { setWaLoading(false) }
                  }}
                >
                  مزامنة القوالب
                </Button>
                <a
                  href="https://business.facebook.com/wa/manage/message-templates/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] text-blue-600 hover:underline"
                >
                  إنشاء قالب في Meta ↗
                </a>
              </div>
            </div>
          ) : (
            <div className="max-h-[160px] overflow-y-auto">
              {waTemplates
                .filter(t => !search || t.name.toLowerCase().includes(search.toLowerCase()) || t.body_text?.toLowerCase().includes(search.toLowerCase()))
                .map(tpl => {
                  const v = validateTemplateCompatibility({
                    name: tpl.name, status: tpl.status, category: tpl.category,
                    language: tpl.language, parameter_count: tpl.parameter_count,
                    header_format: tpl.header_format, header_text: tpl.header_text,
                    body_text: tpl.body_text,
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    components: tpl.components as any,
                  }, 'conversation')
                  const hasError = !v.compatible
                  const hasWarning = v.warnings.some(w => w.severity === 'warning')
                  const isDoorOpener = tpl.category === 'UTILITY' && tpl.parameter_count <= 2
                  return (
                    <button
                      key={tpl.id}
                      onClick={() => handleWaSelect(tpl)}
                      disabled={hasError}
                      className={cn(
                        'w-full text-right px-3 py-2 transition-colors border-b border-border/50 last:border-0',
                        hasError
                          ? 'opacity-50 cursor-not-allowed bg-red-50/30'
                          : isDoorOpener
                            ? 'hover:bg-green-50/80 dark:hover:bg-green-950/20 bg-green-50/30'
                            : 'hover:bg-amber-50/80 dark:hover:bg-amber-950/20'
                      )}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-mono font-medium">{tpl.name}</span>
                          {isDoorOpener && (
                            <Badge variant="outline" className="text-[8px] h-4 px-1 bg-green-100 text-green-700 border-green-300">
                              مُوصى به
                            </Badge>
                          )}
                          {tpl.parameter_count > 0 && (
                            <span className="text-[8px] text-muted-foreground">
                              ({tpl.parameter_count} متغير)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {hasError && <AlertTriangle className="h-3 w-3 text-red-500" />}
                          {!hasError && hasWarning && <Info className="h-3 w-3 text-amber-500" />}
                          {!hasError && !hasWarning && <CheckCircle className="h-3 w-3 text-emerald-500" />}
                          <span className="text-[9px] text-muted-foreground">
                            {tpl.language.toUpperCase()} · {tpl.category}
                          </span>
                        </div>
                      </div>
                      {tpl.body_text && (
                        <p className="text-[10px] text-muted-foreground line-clamp-2" dir="auto">
                          {tpl.body_text}
                        </p>
                      )}
                      {/* Stats row */}
                      {(tpl.total_sent !== undefined || tpl.last_used_at) && (
                        <div className="flex items-center gap-2 mt-1 text-[8px] text-muted-foreground">
                          {tpl.total_sent !== undefined && (
                            <span>📤 {tpl.total_sent} مرسل</span>
                          )}
                          {tpl.last_used_at && (
                            <span>🕐 آخر استخدام: {new Date(tpl.last_used_at).toLocaleDateString('ar-SA')}</span>
                          )}
                        </div>
                      )}
                      {hasError && (
                        <p className="text-[9px] text-red-500 mt-0.5">{v.errors[0]?.message_ar}</p>
                      )}
                      {!hasError && hasWarning && (
                        <p className="text-[9px] text-amber-600 mt-0.5">{v.warnings[0]?.message_ar}</p>
                      )}
                    </button>
                  )
                })}
            </div>
          )}
        </div>
      )}

      {/* Load error state */}
      {loadError && (
        <div className="p-4 text-center space-y-2 border-b">
          <p className="text-xs text-destructive flex items-center justify-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5" />
            فشل تحميل القوالب
          </p>
          <Button variant="outline" size="sm" className="text-xs" onClick={loadData}>
            إعادة المحاولة
          </Button>
        </div>
      )}

      {/* Conversation Reply Templates list — hidden when WhatsApp window is closed (only WA Business templates can be sent) */}
      {!showWaTemplates && (
        <div className="max-h-[250px] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-6 text-sm text-muted-foreground">
              {search ? 'لا توجد نتائج للبحث' : 'لا توجد قوالب لهذه المنصة'}
            </div>
          ) : (
            Object.entries(grouped).map(([catName, tpls]) => (
              <div key={catName}>
                <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground bg-muted/50 sticky top-0">
                  {catName}
                </div>
                {tpls.map(tpl => (
                  <button
                    key={tpl.id}
                    onClick={() => handleSelect(tpl)}
                    className="w-full text-right px-3 py-2.5 hover:bg-accent/50 transition-colors border-b border-border/50 last:border-0"
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-sm font-medium">{tpl.name}</span>
                      {tpl.shortcut && (
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1 rounded">
                          {tpl.shortcut}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {renderContent(tpl.content)}
                    </p>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
