import { useState } from 'react'
import type { LandingPageSection } from '@/lib/types/landing-page'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Plus, GripVertical, Eye, EyeOff, Edit, Trash2 } from 'lucide-react'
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
    about: 'عن الشركة',
    statistics: 'الإحصائيات',
    testimonials: 'آراء العملاء',
    faq: 'الأسئلة الشائعة',
    contact: 'تواصل معنا',
    custom: 'قسم مخصص'
}

export function SectionBuilder({ sections, configId, tenantId, onUpdate }: Props) {
    const { toast } = useToast()
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
    const [editingSection, setEditingSection] = useState<LandingPageSection | null>(null)
    const [newSection, setNewSection] = useState({
        section_type: 'custom' as any,
        section_key: '',
        content: { heading: '', description: '' }
    })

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
                    <Plus className="h-4 w-4 ml-2" />
                    إضافة قسم
                </Button>
            </div>

            {sections.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                        <p className="text-muted-foreground mb-4">لا توجد أقسام بعد</p>
                        <Button onClick={() => setIsAddDialogOpen(true)}>
                            <Plus className="h-4 w-4 ml-2" />
                            إضافة قسم جديد
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-2">
                    {sections
                        .sort((a, b) => a.display_order - b.display_order)
                        .map((section) => (
                            <Card key={section.id} className={!section.is_visible ? 'opacity-60' : ''}>
                                <CardHeader className="flex flex-row items-center gap-4 py-4">
                                    <GripVertical className="h-5 w-5 text-muted-foreground cursor-move" />
                                    <div className="flex-1">
                                        <CardTitle className="text-base">
                                            {SECTION_TYPE_LABELS[section.section_type]} - {section.section_key}
                                        </CardTitle>
                                        <p className="text-sm text-muted-foreground">
                                            {section.content?.heading || 'بدون عنوان'}
                                        </p>
                                    </div>
                                    <div className="flex gap-2">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => handleToggleVisibility(section)}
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
                                        >
                                            <Edit className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => handleDeleteSection(section.id)}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </CardHeader>
                            </Card>
                        ))}
                </div>
            )}

            {/* Add Section Dialog */}
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogContent className="sm:max-w-[500px]" dir="rtl">
                    <DialogHeader>
                        <DialogTitle>إضافة قسم جديد</DialogTitle>
                        <DialogDescription>
                            اختر نوع القسم وأضف المحتوى الأساسي
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label>نوع القسم</Label>
                            <select
                                className="w-full px-3 py-2 border rounded-md"
                                value={newSection.section_type}
                                onChange={(e) => setNewSection({ ...newSection, section_type: e.target.value as any })}
                            >
                                {Object.entries(SECTION_TYPE_LABELS).map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </select>
                        </div>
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
                <DialogContent className="sm:max-w-[500px]" dir="rtl">
                    <DialogHeader>
                        <DialogTitle>تعديل القسم</DialogTitle>
                    </DialogHeader>
                    {editingSection && (
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label>العنوان</Label>
                                <Input
                                    defaultValue={editingSection.content?.heading || ''}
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
                                    defaultValue={editingSection.content?.description || ''}
                                    onChange={(e) => {
                                        setEditingSection({
                                            ...editingSection,
                                            content: { ...editingSection.content, description: e.target.value }
                                        })
                                    }}
                                    rows={4}
                                />
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditingSection(null)}>
                            إلغاء
                        </Button>
                        <Button onClick={() => {
                            if (editingSection) {
                                handleUpdateSection(editingSection.id, { content: editingSection.content })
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
