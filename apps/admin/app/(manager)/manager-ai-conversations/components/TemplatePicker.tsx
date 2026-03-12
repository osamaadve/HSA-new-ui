'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import {
  FileText, Search, Loader2,
  CheckCircle, AlertTriangle, Clock, Wrench, Info, Hand,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { validateTemplateCompatibility } from '@/lib/utils/whatsapp-template-validation'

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
}

export interface TemplateSelectMeta {
  type: 'whatsapp_template'
  template_name: string
  template_language: string
  template_params: Record<string, string>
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

  // Load categories + templates when opened
  const loadData = useCallback(async () => {
    setLoading(true)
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
    } catch { /* silent */ }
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

  // Handle WhatsApp Business template selection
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

    const displayText = `[قالب واتساب: ${tpl.name}]`
    onSelect(displayText, {
      type: 'whatsapp_template',
      template_name: tpl.name,
      template_language: tpl.language,
      template_params: {},
    })
    setOpen(false)
    setSearch('')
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

      {/* WhatsApp Business Templates section — shown when window closed */}
      {showWaTemplates && (
        <div className="border-b">
          <div className="px-3 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/30 flex items-center gap-1.5">
            <AlertTriangle className="h-3 w-3" />
            قوالب واتساب (مطلوب — النافذة مغلقة)
          </div>
          {waLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
            </div>
          ) : waTemplates.length === 0 ? (
            <div className="text-center py-3 text-[10px] text-muted-foreground">
              لا توجد قوالب واتساب معتمدة
            </div>
          ) : (
            <div className="max-h-[140px] overflow-y-auto">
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
                  return (
                    <button
                      key={tpl.id}
                      onClick={() => handleWaSelect(tpl)}
                      disabled={hasError}
                      className={cn(
                        'w-full text-right px-3 py-2 transition-colors border-b border-border/50 last:border-0',
                        hasError
                          ? 'opacity-50 cursor-not-allowed bg-red-50/30'
                          : 'hover:bg-amber-50/80 dark:hover:bg-amber-950/20'
                      )}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-xs font-mono font-medium">{tpl.name}</span>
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
                        <p className="text-[10px] text-muted-foreground line-clamp-1" dir="auto">
                          {tpl.body_text}
                        </p>
                      )}
                      {hasError && (
                        <p className="text-[9px] text-red-500 mt-0.5">{v.errors[0]?.message_ar}</p>
                      )}
                    </button>
                  )
                })}
            </div>
          )}
        </div>
      )}

      {/* Conversation Reply Templates list */}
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
    </div>
  )
}
