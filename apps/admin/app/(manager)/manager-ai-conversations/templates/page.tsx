'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  FileText, Search, Plus, Pencil, Trash2, ArrowLeft, Loader2,
  Phone, MessageCircle, Instagram, Send, Music2, Hash, RefreshCw,
  CheckCircle, AlertTriangle, Clock, Wrench, Info, Hand,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/use-toast'
import { cn } from '@/lib/utils'
import Link from 'next/link'

// =====================================================
// TYPES
// =====================================================

interface TemplateCategory {
  id: string
  name: string
  name_en: string | null
  icon: string | null
  color: string | null
  sort_order: number
  is_active: boolean
  template_count: number
}

interface Template {
  id: string
  name: string
  content: string
  content_en: string | null
  category_id: string | null
  category_name: string
  category_icon: string | null
  category_color: string | null
  tags: string[]
  platforms: string[]
  shortcut: string | null
  variables: string[]
  use_count: number
  last_used_at: string | null
  is_active: boolean
  sort_order: number
  created_at: string
}

// =====================================================
// PLATFORM & CATEGORY ICON CONFIG
// =====================================================

const platformIcons: Record<string, { icon: typeof Phone; label: string; color: string }> = {
  whatsapp: { icon: Phone, label: 'واتساب', color: 'text-success' },
  messenger: { icon: MessageCircle, label: 'ماسنجر', color: 'text-primary' },
  instagram: { icon: Instagram, label: 'انستغرام', color: 'text-primary' },
  telegram: { icon: Send, label: 'تليجرام', color: 'text-primary' },
  tiktok: { icon: Music2, label: 'تيك توك', color: 'text-foreground' },
}

const categoryIconMap: Record<string, typeof Hand> = {
  'hand': Hand,
  'wrench': Wrench,
  'info': Info,
  'alert-triangle': AlertTriangle,
  'check-circle': CheckCircle,
  'clock': Clock,
}

const categoryColorMap: Record<string, string> = {
  blue: 'bg-primary/10 text-primary border-primary/30',
  amber: 'bg-warning/10 text-warning border-warning/30',
  sky: 'bg-primary/10 text-primary border-primary/30',
  red: 'bg-destructive/10 text-destructive border-destructive/30',
  green: 'bg-success/10 text-success border-success/30',
  purple: 'bg-primary/10 text-primary border-primary/30',
}

const ALL_PLATFORMS = ['whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok']

// =====================================================
// MAIN PAGE
// =====================================================

export default function TemplateManagementPage() {
  const { toast } = useToast()

  const [categories, setCategories] = useState<TemplateCategory[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  // Form dialog
  const [formOpen, setFormOpen] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null)
  const [saving, setSaving] = useState(false)

  // Form fields
  const [formName, setFormName] = useState('')
  const [formContent, setFormContent] = useState('')
  const [formContentEn, setFormContentEn] = useState('')
  const [formCategoryId, setFormCategoryId] = useState<string>('')
  const [formShortcut, setFormShortcut] = useState('')
  const [formTags, setFormTags] = useState('')
  const [formPlatforms, setFormPlatforms] = useState<string[]>(ALL_PLATFORMS)

  // Category form dialog
  const [catFormOpen, setCatFormOpen] = useState(false)
  const [catName, setCatName] = useState('')
  const [catNameEn, setCatNameEn] = useState('')
  const [catIcon, setCatIcon] = useState('')
  const [catColor, setCatColor] = useState('')
  const [savingCat, setSavingCat] = useState(false)

  // Load data
  const loadCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/manager/conversation-templates/categories')
      if (res.ok) {
        const data = await res.json()
        setCategories(data.data || [])
      }
    } catch { /* silent */ }
  }, [])

  const loadTemplates = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (selectedCategoryId) params.set('category_id', selectedCategoryId)
      if (searchQuery) params.set('search', searchQuery)
      const res = await fetch(`/api/manager/conversation-templates?${params}`)
      if (res.ok) {
        const data = await res.json()
        setTemplates(data.data || [])
      }
    } catch { /* silent */ }
    finally { setLoading(false) }
  }, [selectedCategoryId, searchQuery])

  useEffect(() => { loadCategories() }, [loadCategories])
  useEffect(() => { loadTemplates() }, [loadTemplates])

  // Open create form
  const openCreateForm = () => {
    setEditingTemplate(null)
    setFormName('')
    setFormContent('')
    setFormContentEn('')
    setFormCategoryId(selectedCategoryId || '')
    setFormShortcut('')
    setFormTags('')
    setFormPlatforms(ALL_PLATFORMS)
    setFormOpen(true)
  }

  // Open edit form
  const openEditForm = (tpl: Template) => {
    setEditingTemplate(tpl)
    setFormName(tpl.name)
    setFormContent(tpl.content)
    setFormContentEn(tpl.content_en || '')
    setFormCategoryId(tpl.category_id || '')
    setFormShortcut(tpl.shortcut || '')
    setFormTags(tpl.tags.join(', '))
    setFormPlatforms(tpl.platforms)
    setFormOpen(true)
  }

  // Save template
  const saveTemplate = async () => {
    if (!formName.trim() || !formContent.trim()) {
      toast({ title: 'خطأ', description: 'الاسم والمحتوى مطلوبان', variant: 'destructive' })
      return
    }
    setSaving(true)

    // Auto-detect variables
    const vars = [...formContent.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1])
    const tags = formTags.split(',').map(t => t.trim()).filter(Boolean)

    try {
      if (editingTemplate) {
        const res = await fetch(`/api/manager/conversation-templates/${editingTemplate.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formName.trim(),
            content: formContent.trim(),
            content_en: formContentEn.trim() || null,
            category_id: formCategoryId || null,
            shortcut: formShortcut.trim() || null,
            tags,
            platforms: formPlatforms,
            variables: vars,
          }),
        })
        if (res.ok) {
          toast({ title: 'تم التحديث', description: 'تم تحديث القالب بنجاح' })
          setFormOpen(false)
          loadTemplates()
        } else {
          toast({ title: 'خطأ', description: 'فشل تحديث القالب', variant: 'destructive' })
        }
      } else {
        const res = await fetch('/api/manager/conversation-templates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formName.trim(),
            content: formContent.trim(),
            content_en: formContentEn.trim() || null,
            category_id: formCategoryId || null,
            shortcut: formShortcut.trim() || null,
            tags,
            platforms: formPlatforms,
            variables: vars,
          }),
        })
        if (res.ok) {
          toast({ title: 'تم الإنشاء', description: 'تم إنشاء القالب بنجاح' })
          setFormOpen(false)
          loadTemplates()
          loadCategories()
        } else {
          toast({ title: 'خطأ', description: 'فشل إنشاء القالب', variant: 'destructive' })
        }
      }
    } catch {
      toast({ title: 'خطأ', description: 'حدث خطأ غير متوقع', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  // Delete template
  const deleteTemplate = async (id: string) => {
    try {
      const res = await fetch(`/api/manager/conversation-templates/${id}`, { method: 'DELETE' })
      if (res.ok) {
        toast({ title: 'تم الحذف', description: 'تم حذف القالب' })
        loadTemplates()
        loadCategories()
      }
    } catch { /* silent */ }
  }

  // Save category
  const saveCategory = async () => {
    if (!catName.trim()) return
    setSavingCat(true)
    try {
      const res = await fetch('/api/manager/conversation-templates/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: catName.trim(),
          name_en: catNameEn.trim() || null,
          icon: catIcon || null,
          color: catColor || null,
        }),
      })
      if (res.ok) {
        toast({ title: 'تم الإنشاء', description: 'تم إنشاء الفئة بنجاح' })
        setCatFormOpen(false)
        setCatName('')
        setCatNameEn('')
        setCatIcon('')
        setCatColor('')
        loadCategories()
      }
    } catch { /* silent */ }
    finally { setSavingCat(false) }
  }

  // Toggle platform in form
  const togglePlatform = (platform: string) => {
    setFormPlatforms(prev =>
      prev.includes(platform) ? prev.filter(p => p !== platform) : [...prev, platform]
    )
  }

  // Detected variables from content
  const detectedVars = [...formContent.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1])

  const totalTemplates = categories.reduce((sum, c) => sum + c.template_count, 0)

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/manager-ai-conversations">
            <Button variant="ghost" size="icon"><ArrowLeft className="h-5 w-5" /></Button>
          </Link>
          <div>
            <h1 className="text-3xl font-heading font-bold tracking-tight flex items-center gap-3">
              <FileText className="h-8 w-8 text-primary" />
              قوالب الردود
            </h1>
            <p className="text-muted-foreground mt-1">
              إدارة قوالب الردود السريعة للمحادثات عبر جميع المنصات
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { loadTemplates(); loadCategories() }}>
            <RefreshCw className="h-4 w-4 ms-1.5" />
            تحديث
          </Button>
          <Button onClick={openCreateForm} className="gap-1.5">
            <Plus className="h-4 w-4" />
            قالب جديد
          </Button>
        </div>
      </div>

      {/* Main layout: sidebar + content */}
      <div className="flex gap-6">
        {/* Category Sidebar */}
        <div className="w-56 shrink-0 hidden lg:block space-y-2">
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm font-semibold">الفئات</CardTitle>
            </CardHeader>
            <CardContent className="p-2 space-y-1">
              <button
                onClick={() => setSelectedCategoryId(null)}
                className={cn(
                  'w-full text-end px-3 py-2 rounded-md text-sm transition-colors flex items-center justify-between',
                  !selectedCategoryId ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted'
                )}
              >
                <span>الكل</span>
                <Badge variant="secondary" className="text-xs">{totalTemplates}</Badge>
              </button>
              {categories.map(cat => {
                const IconComp = cat.icon ? categoryIconMap[cat.icon] : null
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategoryId(cat.id === selectedCategoryId ? null : cat.id)}
                    className={cn(
                      'w-full text-end px-3 py-2 rounded-md text-sm transition-colors flex items-center justify-between gap-2',
                      selectedCategoryId === cat.id ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted'
                    )}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {IconComp && <IconComp className="h-3.5 w-3.5 shrink-0" />}
                      {cat.name}
                    </span>
                    <Badge variant="secondary" className="text-xs shrink-0">{cat.template_count}</Badge>
                  </button>
                )
              })}
              <button
                onClick={() => setCatFormOpen(true)}
                className="w-full text-end px-3 py-2 rounded-md text-sm text-muted-foreground hover:bg-muted transition-colors flex items-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                فئة جديدة
              </button>
            </CardContent>
          </Card>
        </div>

        {/* Templates Content */}
        <div className="flex-1 space-y-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="بحث بالاسم، المحتوى، الاختصار أو الوسم..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pe-10"
            />
          </div>

          {/* Mobile category filter */}
          <div className="flex gap-2 flex-wrap lg:hidden">
            <Badge
              variant={!selectedCategoryId ? 'default' : 'outline'}
              className="cursor-pointer"
              onClick={() => setSelectedCategoryId(null)}
            >
              الكل ({totalTemplates})
            </Badge>
            {categories.map(cat => (
              <Badge
                key={cat.id}
                variant={selectedCategoryId === cat.id ? 'default' : 'outline'}
                className="cursor-pointer"
                onClick={() => setSelectedCategoryId(cat.id === selectedCategoryId ? null : cat.id)}
              >
                {cat.name} ({cat.template_count})
              </Badge>
            ))}
          </div>

          {/* Templates List */}
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : templates.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-16">
                <FileText className="h-16 w-16 text-muted-foreground/30 mb-4" />
                <p className="text-lg font-medium">لا توجد قوالب</p>
                <p className="text-sm text-muted-foreground mb-4">
                  {searchQuery ? 'جرب تغيير البحث' : 'أنشئ أول قالب للبدء'}
                </p>
                <Button onClick={openCreateForm} className="gap-1.5">
                  <Plus className="h-4 w-4" /> إنشاء قالب
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {templates.map(tpl => {
                const CatIcon = tpl.category_icon ? categoryIconMap[tpl.category_icon] : null
                const colorClass = tpl.category_color ? categoryColorMap[tpl.category_color] : 'bg-muted text-foreground border-border'

                return (
                  <Card key={tpl.id} className="hover:shadow-card-soft transition-shadow">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex items-center gap-2">
                          {CatIcon && (
                            <Avatar className="h-8 w-8">
                              <AvatarFallback className={cn('text-xs', colorClass)}>
                                <CatIcon className="h-4 w-4" />
                              </AvatarFallback>
                            </Avatar>
                          )}
                          <div>
                            <h3 className="font-semibold">{tpl.name}</h3>
                            <div className="flex items-center gap-2 mt-0.5">
                              {tpl.category_name && (
                                <Badge variant="outline" className={cn('text-xs', colorClass)}>
                                  {tpl.category_name}
                                </Badge>
                              )}
                              {tpl.shortcut && (
                                <span className="text-xs text-muted-foreground font-mono bg-muted px-1.5 py-0.5 rounded">
                                  {tpl.shortcut}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditForm(tpl)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteTemplate(tpl.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2 whitespace-pre-wrap leading-relaxed">
                        {tpl.content}
                      </p>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Platform icons */}
                          <div className="flex items-center gap-1">
                            {tpl.platforms.map(p => {
                              const cfg = platformIcons[p]
                              if (!cfg) return null
                              const PIcon = cfg.icon
                              return <span key={p} title={cfg.label}><PIcon className={cn('h-3.5 w-3.5', cfg.color)} /></span>
                            })}
                          </div>
                          {/* Tags */}
                          {tpl.tags.length > 0 && (
                            <div className="flex items-center gap-1">
                              {tpl.tags.slice(0, 3).map(tag => (
                                <Badge key={tag} variant="secondary" className="text-[10px] px-1.5">
                                  <Hash className="h-2.5 w-2.5 ms-0.5" />{tag}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          استخدم {tpl.use_count} مرة
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* ================================================= */}
      {/* CREATE/EDIT TEMPLATE DIALOG                        */}
      {/* ================================================= */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              {editingTemplate ? 'تعديل القالب' : 'إنشاء قالب جديد'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {/* Name */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">الاسم *</label>
              <Input value={formName} onChange={e => setFormName(e.target.value)} placeholder="مثال: رسالة ترحيب" />
            </div>

            {/* Shortcut */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">الاختصار</label>
              <Input value={formShortcut} onChange={e => setFormShortcut(e.target.value)} placeholder="مثال: /hello" className="font-mono" dir="ltr" />
            </div>

            {/* Content Arabic */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">المحتوى (عربي) *</label>
              <Textarea
                value={formContent}
                onChange={e => setFormContent(e.target.value)}
                placeholder="اكتب محتوى القالب... استخدم {{customer_name}} للمتغيرات"
                rows={4}
              />
            </div>

            {/* Content English */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">المحتوى (إنجليزي) - اختياري</label>
              <Textarea
                value={formContentEn}
                onChange={e => setFormContentEn(e.target.value)}
                placeholder="Optional English version..."
                rows={3}
                dir="ltr"
              />
            </div>

            {/* Category */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">الفئة</label>
              <Select value={formCategoryId} onValueChange={setFormCategoryId}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر فئة..." />
                </SelectTrigger>
                <SelectContent>
                  {categories.map(cat => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Platforms */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">المنصات المستهدفة</label>
              <div className="flex flex-wrap gap-3">
                {ALL_PLATFORMS.map(p => {
                  const cfg = platformIcons[p]
                  if (!cfg) return null
                  const PIcon = cfg.icon
                  return (
                    <label key={p} className="flex items-center gap-1.5 cursor-pointer">
                      <Checkbox
                        checked={formPlatforms.includes(p)}
                        onCheckedChange={() => togglePlatform(p)}
                      />
                      <PIcon className={cn('h-4 w-4', cfg.color)} />
                      <span className="text-sm">{cfg.label}</span>
                    </label>
                  )
                })}
              </div>
            </div>

            {/* Tags */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">الوسوم (مفصولة بفاصلة)</label>
              <Input value={formTags} onChange={e => setFormTags(e.target.value)} placeholder="مثال: ترحيب, تحية, جديد" />
            </div>

            {/* Detected variables */}
            {detectedVars.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">المتغيرات المكتشفة</label>
                <div className="flex gap-2 flex-wrap">
                  {detectedVars.map(v => (
                    <Badge key={v} variant="outline" className="font-mono text-xs">
                      {`{{${v}}}`}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Preview */}
            {formContent && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">معاينة</label>
                <div className="bg-muted rounded-lg p-3 text-sm whitespace-pre-wrap">
                  {formContent
                    .replace(/\{\{customer_name\}\}/g, 'أحمد محمد')
                    .replace(/\{\{agent_name\}\}/g, 'سارة')
                    .replace(/\{\{ticket_number\}\}/g, '#1234')
                    .replace(/\{\{platform\}\}/g, 'واتساب')
                    .replace(/\{\{date\}\}/g, new Date().toLocaleDateString('ar-SA'))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>إلغاء</Button>
              <Button onClick={saveTemplate} disabled={saving || !formName.trim() || !formContent.trim()} className="gap-1.5">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {editingTemplate ? 'حفظ التعديلات' : 'إنشاء القالب'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ================================================= */}
      {/* CREATE CATEGORY DIALOG                             */}
      {/* ================================================= */}
      <Dialog open={catFormOpen} onOpenChange={setCatFormOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>إنشاء فئة جديدة</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">الاسم (عربي) *</label>
              <Input value={catName} onChange={e => setCatName(e.target.value)} placeholder="مثال: ترحيب" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">الاسم (إنجليزي)</label>
              <Input value={catNameEn} onChange={e => setCatNameEn(e.target.value)} placeholder="e.g. Welcome" dir="ltr" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">الأيقونة</label>
              <Select value={catIcon} onValueChange={setCatIcon}>
                <SelectTrigger><SelectValue placeholder="اختر..." /></SelectTrigger>
                <SelectContent>
                  {Object.entries(categoryIconMap).map(([key, Icon]) => (
                    <SelectItem key={key} value={key}>
                      <span className="flex items-center gap-2"><Icon className="h-4 w-4" />{key}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">اللون</label>
              <Select value={catColor} onValueChange={setCatColor}>
                <SelectTrigger><SelectValue placeholder="اختر..." /></SelectTrigger>
                <SelectContent>
                  {Object.entries(categoryColorMap).map(([key, cls]) => (
                    <SelectItem key={key} value={key}>
                      <span className={cn('px-2 py-0.5 rounded text-xs', cls)}>{key}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCatFormOpen(false)}>إلغاء</Button>
              <Button onClick={saveCategory} disabled={savingCat || !catName.trim()}>
                {savingCat ? <Loader2 className="h-4 w-4 animate-spin" /> : 'إنشاء'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
