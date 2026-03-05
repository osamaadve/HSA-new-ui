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

interface TemplatePickerProps {
  channel: string
  contactName?: string | null
  agentName?: string
  ticketNumber?: string | null
  onSelect: (renderedContent: string) => void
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
  channel, contactName, agentName, ticketNumber, onSelect, className,
}: TemplatePickerProps) {
  const [open, setOpen] = useState(false)
  const [categories, setCategories] = useState<TemplateCategory[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Load categories + templates when opened
  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [catRes, tplRes] = await Promise.all([
        fetch('/api/manager/conversation-templates/categories'),
        fetch(`/api/manager/conversation-templates?platform=${channel}&active_only=true`),
      ])
      if (catRes.ok) {
        const catData = await catRes.json()
        setCategories(catData.data || [])
      }
      if (tplRes.ok) {
        const tplData = await tplRes.json()
        setTemplates(tplData.data || [])
      }
    } catch { /* silent */ }
    finally { setLoading(false) }
  }, [channel])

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

  // Handle template selection
  const handleSelect = async (tpl: Template) => {
    // Increment use count in background
    fetch(`/api/manager/conversation-templates/${tpl.id}/use`, { method: 'POST' }).catch(() => {})
    
    const rendered = renderContent(tpl.content)
    onSelect(rendered)
    setOpen(false)
    setSearch('')
    setSelectedCatId(null)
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

      {/* Template list */}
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
