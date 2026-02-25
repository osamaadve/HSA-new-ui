'use client'

import { useState, useEffect } from 'react'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Loader2, Timer, MessageCircle, CheckCircle2 } from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import { createSupabaseClient } from '@/lib/supabase'

interface Priority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours: number
    resolution_time_hours: number
    is_default: boolean
}

interface PriorityEditDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    priority: Priority | null
    onSuccess?: () => void
}

export function PriorityEditDialog({
    open,
    onOpenChange,
    priority,
    onSuccess
}: PriorityEditDialogProps) {
    const [formData, setFormData] = useState({
        name: '',
        level: 1,
        color: '#3B82F6',
        response_time_hours: 4,
        resolution_time_hours: 24,
        is_default: false
    })
    const [saving, setSaving] = useState(false)
    const { toast } = useToast()
    const supabase = createSupabaseClient()

    useEffect(() => {
        if (priority) {
            setFormData({
                name: priority.name,
                level: priority.level,
                color: priority.color || '#3B82F6',
                response_time_hours: priority.response_time_hours,
                resolution_time_hours: priority.resolution_time_hours,
                is_default: priority.is_default
            })
        }
    }, [priority])

    const handleSave = async () => {
        if (!priority) return

        try {
            setSaving(true)

            const { data, error } = await supabase.rpc('admin_update_tenant_priority', {
                p_priority_id: priority.id,
                p_name: formData.name,
                p_level: formData.level,
                p_color: formData.color,
                p_response_time_hours: formData.response_time_hours,
                p_resolution_time_hours: formData.resolution_time_hours,
                p_is_default: formData.is_default
            })

            if (error) throw error

            if (data?.success) {
                toast({
                    title: 'تم الحفظ',
                    description: 'تم تحديث إعدادات الأولوية بنجاح'
                })
                onOpenChange(false)
                onSuccess?.()
            } else {
                throw new Error(data?.error || 'فشل في حفظ التغييرات')
            }
        } catch (error: unknown) {
            toast({
                title: 'خطأ',
                description: error instanceof Error ? error.message : 'حدث خطأ أثناء الحفظ',
                variant: 'destructive'
            })
        } finally {
            setSaving(false)
        }
    }

    if (!priority) return null

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <div
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: formData.color }}
                        />
                        تعديل الأولوية: {priority.name}
                    </DialogTitle>
                    <DialogDescription>
                        تعديل إعدادات SLA لهذا المستوى من الأولوية
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-6 py-4">
                    {/* Basic Info */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">اسم الأولوية</Label>
                            <Input
                                id="name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="level">المستوى</Label>
                            <Input
                                id="level"
                                type="number"
                                min={1}
                                max={10}
                                value={formData.level}
                                onChange={(e) => setFormData({ ...formData, level: parseInt(e.target.value) || 1 })}
                            />
                        </div>
                    </div>

                    {/* Color */}
                    <div className="space-y-2">
                        <Label htmlFor="color">اللون</Label>
                        <div className="flex items-center gap-3">
                            <Input
                                id="color"
                                type="color"
                                value={formData.color}
                                onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                                className="w-16 h-10 p-1 cursor-pointer"
                            />
                            <Input
                                value={formData.color}
                                onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                                className="flex-1"
                                placeholder="#3B82F6"
                            />
                        </div>
                    </div>

                    {/* SLA Times */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="response" className="flex items-center gap-2">
                                <MessageCircle className="h-4 w-4 text-blue-500" />
                                مهلة الاستجابة (ساعات)
                            </Label>
                            <Input
                                id="response"
                                type="number"
                                min={1}
                                max={168}
                                value={formData.response_time_hours}
                                onChange={(e) => setFormData({ 
                                    ...formData, 
                                    response_time_hours: parseInt(e.target.value) || 1 
                                })}
                            />
                            <p className="text-xs text-muted-foreground">
                                الوقت المتاح للرد الأول على التذكرة
                            </p>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="resolution" className="flex items-center gap-2">
                                <Timer className="h-4 w-4 text-green-500" />
                                مهلة الحل (ساعات)
                            </Label>
                            <Input
                                id="resolution"
                                type="number"
                                min={1}
                                max={720}
                                value={formData.resolution_time_hours}
                                onChange={(e) => setFormData({ 
                                    ...formData, 
                                    resolution_time_hours: parseInt(e.target.value) || 1 
                                })}
                            />
                            <p className="text-xs text-muted-foreground">
                                الوقت المتاح لحل التذكرة بالكامل
                            </p>
                        </div>
                    </div>

                    {/* Default Toggle */}
                    <div className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="space-y-0.5">
                            <Label htmlFor="is-default" className="flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4" />
                                الأولوية الافتراضية
                            </Label>
                            <p className="text-xs text-muted-foreground">
                                تعيين كأولوية افتراضية للتذاكر الجديدة
                            </p>
                        </div>
                        <Switch
                            id="is-default"
                            checked={formData.is_default}
                            onCheckedChange={(checked) => setFormData({ ...formData, is_default: checked })}
                        />
                    </div>

                    {/* Preview */}
                    <div className="p-4 bg-muted/50 rounded-lg">
                        <h4 className="text-sm font-medium mb-3">معاينة SLA</h4>
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div className="flex items-center gap-2">
                                <MessageCircle className="h-4 w-4 text-blue-500" />
                                <span className="text-muted-foreground">الاستجابة:</span>
                                <span className="font-medium">{formData.response_time_hours} ساعة</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Timer className="h-4 w-4 text-green-500" />
                                <span className="text-muted-foreground">الحل:</span>
                                <span className="font-medium">{formData.resolution_time_hours} ساعة</span>
                            </div>
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={saving}
                    >
                        إلغاء
                    </Button>
                    <Button onClick={handleSave} disabled={saving}>
                        {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                        حفظ التغييرات
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
