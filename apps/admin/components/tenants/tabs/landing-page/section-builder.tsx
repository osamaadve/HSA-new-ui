import { useState, useEffect } from 'react'
import type { LandingPageSection, HeroEnhancedContent } from '@/lib/types/landing-page'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Plus, GripVertical, Eye, EyeOff, Edit, Trash2, Database, FileText, ChevronUp, ChevronDown } from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
    FeaturesItemsEditor,
    StatisticsItemsEditor,
    TestimonialsItemsEditor,
    FaqItemsEditor,
    GalleryItemsEditor,
    PricingItemsEditor,
    ServicesItemsEditor,
    ProductsItemsEditor,
} from './section-item-editors'
import { SectionStyleEditor } from './section-style-editor'
import { HeroSettingsEditor } from './hero-settings-editor'
import { getTemplatesByCategory, type SectionTemplate } from '@/components/landing/sections/templates'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Paintbrush, FileText as ContentIcon } from 'lucide-react'

interface Props {
    sections: LandingPageSection[]
    configId?: string
    tenantId: string
    onUpdate: () => void
}

const SECTION_TYPE_LABELS: Record<string, string> = {
    hero: 'القسم الرئيسي',
    features: 'المميزات',
    services: 'الخدمات',
    products: 'المنتجات',
    about: 'عن الشركة',
    statistics: 'الإحصائيات',
    testimonials: 'آراء العملاء',
    faq: 'الأسئلة الشائعة',
    contact: 'تواصل معنا',
    gallery: 'معرض الصور',
    pricing: 'الأسعار',
    custom: 'قسم مخصص'
}

const DISPLAY_STYLES = [
    { value: 'grid', label: 'شبكة' },
    { value: 'list', label: 'قائمة' },
    { value: 'carousel', label: 'عرض متحرك' }
]

const MESSAGING_CHANNELS = [
    { value: 'whatsapp', label: 'واتساب' },
    { value: 'messenger', label: 'ماسنجر' },
    { value: 'telegram', label: 'تيليجرام' },
    { value: 'instagram', label: 'انستغرام' }
]

export function SectionBuilder({ sections, configId, tenantId, onUpdate }: Props) {
    const { toast } = useToast()
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
    const [editingSection, setEditingSection] = useState<LandingPageSection | null>(null)
    const [newSection, setNewSection] = useState({
        section_type: 'custom' as LandingPageSection['section_type'],
        section_key: '',
        content: { heading: '', description: '' }
    })
    const [productCategories, setProductCategories] = useState<{ id: string; name_ar: string; name_en?: string; product_count?: number }[]>([])
    const [categoriesLoading, setCategoriesLoading] = useState(false)

    // Fetch product categories when editing a products section in catalog mode
    useEffect(() => {
        if (
            editingSection?.section_type === 'products' &&
            editingSection?.content?.data_source === 'catalog'
        ) {
            setCategoriesLoading(true)
            fetch(`/api/admin/tenants/${tenantId}/product-categories`)
                .then(res => res.json())
                .then(json => {
                    if (json.success && Array.isArray(json.data)) {
                        setProductCategories(json.data)
                    }
                })
                .catch(() => { /* silent */ })
                .finally(() => setCategoriesLoading(false))
        }
    }, [editingSection?.section_type, editingSection?.content?.data_source, tenantId])

    const handleAddSection = async () => {
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/sections`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...newSection,
                    is_visible: true,
                    display_order: sections.length + 1
                })
            })

            if (!res.ok) throw new Error('فشل في إضافة القسم')

            toast({
                title: "نجاح",
                description: "تمت إضافة القسم بنجاح"
            })
            setIsAddDialogOpen(false)
            setNewSection({ section_type: 'custom', section_key: '', content: { heading: '', description: '' } })
            onUpdate()
        } catch (error) {
            console.error('Add section error:', error)
            toast({
                title: "خطأ",
                description: "فشل في إضافة القسم",
                variant: "destructive"
            })
        }
    }

    const handleUpdateSection = async (sectionId: string, updates: Partial<LandingPageSection>) => {
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/sections/${sectionId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updates)
            })

            if (!res.ok) throw new Error('فشل في تحديث القسم')

            toast({
                title: "نجاح",
                description: "تم تحديث القسم بنجاح"
            })
            setEditingSection(null)
            onUpdate()
        } catch (error) {
            console.error('Update section error:', error)
            toast({
                title: "خطأ",
                description: "فشل في تحديث القسم",
                variant: "destructive"
            })
        }
    }

    const handleDeleteSection = async (sectionId: string) => {
        if (!confirm('هل أنت متأكد من حذف هذا القسم؟')) return

        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/sections/${sectionId}`, {
                method: 'DELETE'
            })

            if (!res.ok) throw new Error('فشل في حذف القسم')

            toast({
                title: "نجاح",
                description: "تم حذف القسم"
            })
            onUpdate()
        } catch (error) {
            console.error('Delete section error:', error)
            toast({
                title: "خطأ",
                description: "فشل في حذف القسم",
                variant: "destructive"
            })
        }
    }

    const handleToggleVisibility = async (section: LandingPageSection) => {
        await handleUpdateSection(section.id, { is_visible: !section.is_visible })
    }

    const handleMoveSection = async (sectionId: string, direction: 'up' | 'down') => {
        const sortedSections = [...sections].sort((a, b) => a.display_order - b.display_order)
        const currentIndex = sortedSections.findIndex(s => s.id === sectionId)
        
        if (currentIndex === -1) return
        if (direction === 'up' && currentIndex === 0) return
        if (direction === 'down' && currentIndex === sortedSections.length - 1) return

        const swapIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1
        const currentSection = sortedSections[currentIndex]
        const swapSection = sortedSections[swapIndex]

        try {
            // Swap display orders
            await Promise.all([
                fetch(`/api/admin/tenants/${tenantId}/landing-page/sections/${currentSection.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ display_order: swapSection.display_order })
                }),
                fetch(`/api/admin/tenants/${tenantId}/landing-page/sections/${swapSection.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ display_order: currentSection.display_order })
                })
            ])
            onUpdate()
        } catch (error) {
            console.error('Move section error:', error)
            toast({
                title: "خطأ",
                description: "فشل في تغيير ترتيب القسم",
                variant: "destructive"
            })
        }
    }

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <div>
                    <h3 className="text-lg font-semibold">أقسام الصفحة</h3>
                    <p className="text-sm text-muted-foreground">
                        قم بإدارة وترتيب أقسام المحتوى في صفحتك
                    </p>
                </div>
                <Button onClick={() => setIsAddDialogOpen(true)}>
                    <Plus className="h-4 w-4 ms-2" />
                    إضافة قسم
                </Button>
            </div>

            {sections.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                        <p className="text-muted-foreground mb-4">لا توجد أقسام بعد</p>
                        <Button onClick={() => setIsAddDialogOpen(true)}>
                            <Plus className="h-4 w-4 ms-2" />
                            إضافة قسم جديد
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-2">
                    {[...sections]
                        .sort((a, b) => a.display_order - b.display_order)
                        .map((section) => (
                            <Card key={section.id} className={!section.is_visible ? 'opacity-60' : ''}>
                                <CardHeader className="flex flex-row items-center gap-4 py-4">
                                    <GripVertical className="h-5 w-5 text-muted-foreground cursor-move" />
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2">
                                            <CardTitle className="text-base">
                                                {SECTION_TYPE_LABELS[section.section_type]} - {section.section_key}
                                            </CardTitle>
                                            {section.content?.data_source === 'catalog' && (
                                                <span className="px-2 py-0.5 rounded-full text-xs bg-primary/10 text-primary flex items-center gap-1">
                                                    <Database className="h-3 w-3" />
                                                    ديناميكي
                                                </span>
                                            )}
                                            {section.content?.auto_channels && (
                                                <span className="px-2 py-0.5 rounded-full text-xs bg-success/10 text-success">
                                                    مراسلة تلقائية
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm text-muted-foreground">
                                            {section.content?.heading || 'بدون عنوان'}
                                        </p>
                                    </div>
                                    <div className="flex gap-1">
                                        {/* Reorder buttons */}
                                        <div className="flex flex-col">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-5 w-5"
                                                onClick={() => handleMoveSection(section.id, 'up')}
                                                disabled={[...sections].sort((a, b) => a.display_order - b.display_order)[0]?.id === section.id}
                                                title="تحريك لأعلى"
                                            >
                                                <ChevronUp className="h-3 w-3" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-5 w-5"
                                                onClick={() => handleMoveSection(section.id, 'down')}
                                                disabled={[...sections].sort((a, b) => a.display_order - b.display_order)[sections.length - 1]?.id === section.id}
                                                title="تحريك لأسفل"
                                            >
                                                <ChevronDown className="h-3 w-3" />
                                            </Button>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => handleToggleVisibility(section)}
                                            title={section.is_visible ? "إخفاء" : "إظهار"}
                                        >
                                            {section.is_visible ? (
                                                <Eye className="h-4 w-4" />
                                            ) : (
                                                <EyeOff className="h-4 w-4" />
                                            )}
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => setEditingSection(section)}
                                            title="تعديل"
                                        >
                                            <Edit className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => handleDeleteSection(section.id)}
                                            title="حذف"
                                        >
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                    </div>
                                </CardHeader>
                            </Card>
                        ))}
                </div>
            )}

            {/* Add Section Dialog */}
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogContent className="sm:max-w-[600px]" dir="rtl">
                    <DialogHeader>
                        <DialogTitle>إضافة قسم جديد</DialogTitle>
                        <DialogDescription>
                            اختر نوع القسم واختر قالباً جاهزاً أو أضف المحتوى يدوياً
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label>نوع القسم</Label>
                            <select
                                className="w-full px-3 py-2 border rounded-md"
                                value={newSection.section_type}
                                onChange={(e) => {
                                    const type = e.target.value as LandingPageSection['section_type']
                                    setNewSection({
                                        ...newSection,
                                        section_type: type,
                                        section_key: `${type}_${Date.now().toString(36)}`,
                                        content: { heading: '', description: '' }
                                    })
                                }}
                            >
                                {Object.entries(SECTION_TYPE_LABELS).map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </select>
                        </div>

                        {/* Template Picker (§7.3, §9.2) */}
                        {(() => {
                            const templates = getTemplatesByCategory(newSection.section_type as SectionTemplate['category'])
                            if (templates.length === 0) return null
                            return (
                                <div className="space-y-2">
                                    <Label>قالب جاهز (اختياري)</Label>
                                    <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                                        {templates.map((tpl) => (
                                            <button
                                                key={tpl.id}
                                                type="button"
                                                className="p-3 border rounded-lg text-end hover:border-primary hover:bg-primary/5 transition-colors text-sm"
                                                onClick={() => {
                                                    const tplContent = tpl.section.content || {}
                                                    setNewSection({
                                                        ...newSection,
                                                        section_key: `${newSection.section_type}_${Date.now().toString(36)}`,
                                                        content: {
                                                            heading: (tplContent as Record<string, string>).headingAr || (tplContent as Record<string, string>).heading || '',
                                                            description: (tplContent as Record<string, string>).descriptionAr || (tplContent as Record<string, string>).description || '',
                                                            ...tplContent,
                                                        }
                                                    })
                                                }}
                                            >
                                                <p className="font-medium">{tpl.nameAr}</p>
                                                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{tpl.descriptionAr}</p>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )
                        })()}

                        <div className="space-y-2">
                            <Label>المفتاح</Label>
                            <Input
                                value={newSection.section_key}
                                onChange={(e) => setNewSection({ ...newSection, section_key: e.target.value })}
                                placeholder="hero_main"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>العنوان</Label>
                            <Input
                                value={newSection.content.heading}
                                onChange={(e) => setNewSection({
                                    ...newSection,
                                    content: { ...newSection.content, heading: e.target.value }
                                })}
                                placeholder="عنوان القسم"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>الوصف (اختياري)</Label>
                            <Textarea
                                value={newSection.content.description || ''}
                                onChange={(e) => setNewSection({
                                    ...newSection,
                                    content: { ...newSection.content, description: e.target.value }
                                })}
                                placeholder="وصف القسم"
                                rows={3}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                            إلغاء
                        </Button>
                        <Button onClick={handleAddSection}>إضافة</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Edit Section Dialog */}
            <Dialog open={!!editingSection} onOpenChange={() => setEditingSection(null)}>
                <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto" dir="rtl">
                    <DialogHeader>
                        <DialogTitle>تعديل القسم - {editingSection ? SECTION_TYPE_LABELS[editingSection.section_type] : ''}</DialogTitle>
                    </DialogHeader>
                    {editingSection && (
                        <Tabs defaultValue="content" className="w-full">
                            <TabsList className="grid w-full grid-cols-2 mb-4">
                                <TabsTrigger value="content" className="flex items-center gap-2">
                                    <ContentIcon className="h-4 w-4" />
                                    المحتوى
                                </TabsTrigger>
                                <TabsTrigger value="style" className="flex items-center gap-2">
                                    <Paintbrush className="h-4 w-4" />
                                    التنسيق
                                </TabsTrigger>
                            </TabsList>

                            <TabsContent value="content" className="space-y-4">
                                {/* Hero Section - Enhanced Editor */}
                                {editingSection.section_type === 'hero' ? (
                                    <HeroSettingsEditor
                                        content={(editingSection.content as HeroEnhancedContent) || { heading: '' }}
                                        onChange={(content) => {
                                            setEditingSection({
                                                ...editingSection,
                                                content
                                            })
                                        }}
                                    />
                                ) : (
                                    <>
                                        {/* Common Fields */}
                                        <div className="space-y-2">
                                            <Label>العنوان</Label>
                                            <Input
                                                value={editingSection.content?.heading || ''}
                                                onChange={(e) => {
                                                    setEditingSection({
                                                        ...editingSection,
                                                        content: { ...editingSection.content, heading: e.target.value }
                                                    })
                                                }}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>الوصف</Label>
                                            <Textarea
                                                value={editingSection.content?.description || ''}
                                                onChange={(e) => {
                                                    setEditingSection({
                                                        ...editingSection,
                                                        content: { ...editingSection.content, description: e.target.value }
                                                    })
                                                }}
                                                rows={3}
                                            />
                                        </div>

                                        {/* Features Items Editor */}
                                        {editingSection.section_type === 'features' && (
                                            <div className="border rounded-lg p-4 bg-muted/30">
                                                <FeaturesItemsEditor
                                                    items={editingSection.content?.items || []}
                                                    onChange={(items) => {
                                                        setEditingSection({
                                                            ...editingSection,
                                                            content: { ...editingSection.content, items }
                                                        })
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* Statistics Items Editor */}
                                        {editingSection.section_type === 'statistics' && (
                                            <div className="border rounded-lg p-4 bg-muted/30">
                                                <StatisticsItemsEditor
                                                    items={editingSection.content?.items || []}
                                                    onChange={(items) => {
                                                        setEditingSection({
                                                            ...editingSection,
                                                            content: { ...editingSection.content, items }
                                                        })
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* Testimonials Items Editor */}
                                        {editingSection.section_type === 'testimonials' && (
                                            <div className="border rounded-lg p-4 bg-muted/30">
                                                <TestimonialsItemsEditor
                                                    items={editingSection.content?.items || []}
                                                    onChange={(items) => {
                                                        setEditingSection({
                                                            ...editingSection,
                                                            content: { ...editingSection.content, items }
                                                        })
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* FAQ Items Editor */}
                                        {editingSection.section_type === 'faq' && (
                                            <div className="border rounded-lg p-4 bg-muted/30">
                                                <FaqItemsEditor
                                                    items={editingSection.content?.items || []}
                                                    onChange={(items) => {
                                                        setEditingSection({
                                                            ...editingSection,
                                                            content: { ...editingSection.content, items }
                                                        })
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* Gallery Items Editor */}
                                        {editingSection.section_type === 'gallery' && (
                                            <div className="border rounded-lg p-4 bg-muted/30">
                                                <GalleryItemsEditor
                                                    items={editingSection.content?.items || []}
                                                    onChange={(items) => {
                                                        setEditingSection({
                                                            ...editingSection,
                                                            content: { ...editingSection.content, items }
                                                        })
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* Pricing Items Editor */}
                                        {editingSection.section_type === 'pricing' && (
                                            <div className="border rounded-lg p-4 bg-muted/30">
                                                <PricingItemsEditor
                                                    items={editingSection.content?.items || []}
                                                    onChange={(items) => {
                                                        setEditingSection({
                                                            ...editingSection,
                                                            content: { ...editingSection.content, items }
                                                        })
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* Services Static Items Editor */}
                                        {editingSection.section_type === 'services' && editingSection.content?.data_source !== 'catalog' && (
                                            <div className="border rounded-lg p-4 bg-muted/30">
                                                <ServicesItemsEditor
                                                    items={editingSection.content?.items || []}
                                                    onChange={(items) => {
                                                        setEditingSection({
                                                            ...editingSection,
                                                            content: { ...editingSection.content, items }
                                                        })
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* Products Static Items Editor */}
                                        {editingSection.section_type === 'products' && editingSection.content?.data_source !== 'catalog' && (
                                            <div className="border rounded-lg p-4 bg-muted/30">
                                                <ProductsItemsEditor
                                                    items={editingSection.content?.items || []}
                                                    onChange={(items) => {
                                                        setEditingSection({
                                                            ...editingSection,
                                                            content: { ...editingSection.content, items }
                                                        })
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* Services/Products Dynamic Data Source */}
                                        {(editingSection.section_type === 'services' || editingSection.section_type === 'products') && (
                                            <div className="border rounded-lg p-4 space-y-4 bg-muted/30">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <Database className="h-4 w-4" />
                                                    <Label className="font-semibold">مصدر البيانات</Label>
                                                </div>
                                                
                                                <div className="flex items-center justify-between">
                                                    <span className="text-sm">جلب من قاعدة البيانات تلقائياً</span>
                                                    <Switch
                                                        checked={editingSection.content?.data_source === 'catalog'}
                                                        onCheckedChange={(checked) => {
                                                            setEditingSection({
                                                                ...editingSection,
                                                                content: { 
                                                                    ...editingSection.content, 
                                                                    data_source: checked ? 'catalog' : 'static'
                                                                }
                                                            })
                                                        }}
                                                    />
                                                </div>

                                                {editingSection.content?.data_source === 'catalog' && (
                                                    <>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div className="space-y-2">
                                                                <Label>طريقة العرض</Label>
                                                                <Select
                                                                    value={editingSection.content?.display_style || 'grid'}
                                                                    onValueChange={(value) => {
                                                                        setEditingSection({
                                                                            ...editingSection,
                                                                            content: { ...editingSection.content, display_style: value }
                                                                        })
                                                                    }}
                                                                >
                                                                    <SelectTrigger>
                                                                        <SelectValue />
                                                                    </SelectTrigger>
                                                                    <SelectContent>
                                                                        {DISPLAY_STYLES.map(style => (
                                                                            <SelectItem key={style.value} value={style.value}>
                                                                                {style.label}
                                                                            </SelectItem>
                                                                        ))}
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                            <div className="space-y-2">
                                                                <Label>الحد الأقصى للعناصر</Label>
                                                                <Input
                                                                    type="number"
                                                                    min={1}
                                                                    max={20}
                                                                    value={editingSection.content?.max_items || 6}
                                                                    onChange={(e) => {
                                                                        setEditingSection({
                                                                            ...editingSection,
                                                                            content: { ...editingSection.content, max_items: parseInt(e.target.value) || 6 }
                                                                        })
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-sm">عرض المميزة فقط</span>
                                                            <Switch
                                                                checked={editingSection.content?.featured_only || false}
                                                                onCheckedChange={(checked) => {
                                                                    setEditingSection({
                                                                        ...editingSection,
                                                                        content: { ...editingSection.content, featured_only: checked }
                                                                    })
                                                                }}
                                                            />
                                                        </div>

                                                        {editingSection.section_type === 'services' && (
                                                            <div className="space-y-2">
                                                                <Label>تصفية حسب القسم (اختياري)</Label>
                                                                <Input
                                                                    value={editingSection.content?.section_code || ''}
                                                                    onChange={(e) => {
                                                                        setEditingSection({
                                                                            ...editingSection,
                                                                            content: { ...editingSection.content, section_code: e.target.value }
                                                                        })
                                                                    }}
                                                                    placeholder="مثال: traffic, service_id"
                                                                />
                                                            </div>
                                                        )}

                                                        {editingSection.section_type === 'products' && (
                                                            <div className="space-y-2">
                                                                <Label>تصفية حسب الفئة (اختياري)</Label>
                                                                <Select
                                                                    value={editingSection.content?.category_id || '_all'}
                                                                    onValueChange={(value) => {
                                                                        setEditingSection({
                                                                            ...editingSection,
                                                                            content: { ...editingSection.content, category_id: value === '_all' ? '' : value }
                                                                        })
                                                                    }}
                                                                >
                                                                    <SelectTrigger>
                                                                        <SelectValue placeholder={categoriesLoading ? 'جاري التحميل...' : 'جميع الفئات'} />
                                                                    </SelectTrigger>
                                                                    <SelectContent>
                                                                        <SelectItem value="_all">جميع الفئات</SelectItem>
                                                                        {productCategories.map(cat => (
                                                                            <SelectItem key={cat.id} value={cat.id}>
                                                                                {cat.name_ar}{cat.product_count != null ? ` (${cat.product_count})` : ''}
                                                                            </SelectItem>
                                                                        ))}
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        )}

                                        {/* Contact Section - Messaging Channels */}
                                        {editingSection.section_type === 'contact' && (
                                            <div className="border rounded-lg p-4 space-y-4 bg-muted/30">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <FileText className="h-4 w-4" />
                                                    <Label className="font-semibold">معلومات الاتصال</Label>
                                                </div>

                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="space-y-2">
                                                        <Label>البريد الإلكتروني</Label>
                                                        <Input
                                                            type="email"
                                                            value={editingSection.content?.email || ''}
                                                            onChange={(e) => {
                                                                setEditingSection({
                                                                    ...editingSection,
                                                                    content: { ...editingSection.content, email: e.target.value }
                                                                })
                                                            }}
                                                            placeholder="info@example.com"
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label>رقم الهاتف</Label>
                                                        <Input
                                                            value={editingSection.content?.phone || ''}
                                                            onChange={(e) => {
                                                                setEditingSection({
                                                                    ...editingSection,
                                                                    content: { ...editingSection.content, phone: e.target.value }
                                                                })
                                                            }}
                                                            placeholder="+966..."
                                                        />
                                                    </div>
                                                </div>

                                                <div className="space-y-2">
                                                    <Label>العنوان</Label>
                                                    <Input
                                                        value={editingSection.content?.address || ''}
                                                        onChange={(e) => {
                                                            setEditingSection({
                                                                ...editingSection,
                                                                content: { ...editingSection.content, address: e.target.value }
                                                            })
                                                        }}
                                                        placeholder="عنوان المكتب"
                                                    />
                                                </div>

                                                <div className="border-t pt-4 mt-4">
                                                    <div className="flex items-center justify-between mb-4">
                                                        <span className="text-sm font-medium">تفعيل أزرار المراسلة التلقائية</span>
                                                        <Switch
                                                            checked={editingSection.content?.auto_channels || false}
                                                            onCheckedChange={(checked) => {
                                                                setEditingSection({
                                                                    ...editingSection,
                                                                    content: { ...editingSection.content, auto_channels: checked }
                                                                })
                                                            }}
                                                        />
                                                    </div>
                                                    
                                                    {editingSection.content?.auto_channels && (
                                                        <div className="space-y-2">
                                                            <Label className="text-xs text-muted-foreground">
                                                                سيتم عرض أزرار القنوات المُفعّلة في إعدادات المراسلة تلقائياً
                                                            </Label>
                                                            <div className="flex flex-wrap gap-2">
                                                                {MESSAGING_CHANNELS.map(channel => {
                                                                    const channels = editingSection.content?.channels || []
                                                                    const isSelected = channels.includes(channel.value)
                                                                    return (
                                                                        <Button
                                                                            key={channel.value}
                                                                            type="button"
                                                                            size="sm"
                                                                            variant={isSelected ? "default" : "outline"}
                                                                            onClick={() => {
                                                                                const newChannels = isSelected
                                                                                    ? channels.filter((c: string) => c !== channel.value)
                                                                                    : [...channels, channel.value]
                                                                                setEditingSection({
                                                                                    ...editingSection,
                                                                                    content: { ...editingSection.content, channels: newChannels }
                                                                                })
                                                                            }}
                                                                        >
                                                                            {channel.label}
                                                                        </Button>
                                                                    )
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </TabsContent>

                            <TabsContent value="style" className="space-y-4">
                                <SectionStyleEditor
                                    styleOverrides={editingSection.style_overrides || {}}
                                    onChange={(overrides) => {
                                        setEditingSection({
                                            ...editingSection,
                                            style_overrides: overrides
                                        })
                                    }}
                                />
                            </TabsContent>
                        </Tabs>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditingSection(null)}>
                            إلغاء
                        </Button>
                        <Button onClick={() => {
                            if (editingSection) {
                                handleUpdateSection(editingSection.id, {
                                    content: editingSection.content,
                                    style_overrides: editingSection.style_overrides,
                                })
                            }
                        }}>
                            حفظ
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
