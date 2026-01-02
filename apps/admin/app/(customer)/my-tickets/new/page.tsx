/**
 * Create New Ticket Page
 * 
 * Form for customers to submit new support tickets.
 * Includes validation, category selection, priority modes, SLA preview, and file attachments.
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Upload, X, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/use-toast'

interface Category {
    id: string
    name: string
    parent_id?: string | null
    default_priority_id?: string | null
}

interface Priority {
    id: string
    name: string
    level: number
    response_time_hours?: number
    resolution_time_hours?: number
    color?: string
}

interface TicketSettings {
    priority_mode: 'auto' | 'semi_auto' | 'manual'
    allow_customer_priority_selection: boolean
    show_sla_preview: boolean
}

export default function NewTicketPage() {
    const router = useRouter()
    const { toast } = useToast()

    const [categories, setCategories] = useState<Category[]>([])
    const [priorities, setPriorities] = useState<Priority[]>([])
    const [ticketSettings, setTicketSettings] = useState<TicketSettings | null>(null)
    const [loading, setLoading] = useState(false)
    const [submitting, setSubmitting] = useState(false)

    const [formData, setFormData] = useState({
        subject: '',
        category_id: '',
        priority_id: '',
        description: '',
    })

    const [errors, setErrors] = useState<Record<string, string>>({})
    const [attachments, setAttachments] = useState<File[]>([])

    useEffect(() => {
        loadFormData()
    }, [])

    const loadFormData = async () => {
        try {
            setLoading(true)
            // Load categories, priorities, and ticket settings
            const [categoriesRes, prioritiesRes, settingsRes] = await Promise.all([
                fetch('/api/customer/categories'),
                fetch('/api/customer/priorities'),
                fetch('/api/customer/ticket-settings'),
            ])

            if (categoriesRes.ok) {
                const catData = await categoriesRes.json()
                setCategories(catData.data || [])
            }

            if (prioritiesRes.ok) {
                const priData = await prioritiesRes.json()
                setPriorities(priData.data || [])
                // Set default priority (normal/medium) only if manual mode or not loaded yet
                const normalPriority = priData.data?.find((p: Priority) => p.level === 2)
                if (normalPriority) {
                    setFormData(prev => ({ ...prev, priority_id: normalPriority.id }))
                }
            }

            if (settingsRes.ok) {
                const settingsData = await settingsRes.json()
                setTicketSettings(settingsData)
            }
        } catch (error) {
            console.error('Error loading form data:', error)
        } finally {
            setLoading(false)
        }
    }

    // Handle category change - auto-populate priority based on mode
    const handleCategoryChange = (categoryId: string) => {
        setFormData(prev => ({ ...prev, category_id: categoryId }))

        const selectedCategory = categories.find(c => c.id === categoryId)

        // Auto-populate priority from category's default if applicable
        if (
            selectedCategory?.default_priority_id &&
            (ticketSettings?.priority_mode === 'auto' || ticketSettings?.priority_mode === 'semi_auto')
        ) {
            setFormData(prev => ({ ...prev, priority_id: selectedCategory.default_priority_id! }))
        }
    }

    // Get current selected priority info
    const selectedPriority = priorities.find(p => p.id === formData.priority_id)

    // Determine if priority field should be shown
    const shouldShowPrioritySelector = () => {
        if (!ticketSettings) return true // Default: show
        if (ticketSettings.allow_customer_priority_selection) return true
        if (ticketSettings.priority_mode === 'manual') return true
        return false
    }

    // Determine if priority suggestion should be shown (semi-auto mode)
    const shouldShowPrioritySuggestion = () => {
        return ticketSettings?.priority_mode === 'semi_auto' && !ticketSettings?.allow_customer_priority_selection
    }

    const validate = () => {
        const newErrors: Record<string, string> = {}

        if (!formData.subject || formData.subject.length < 5) {
            newErrors.subject = 'الموضوع يجب أن يكون 5 أحرف على الأقل'
        }

        if (!formData.category_id) {
            newErrors.category_id = 'يرجى اختيار تصنيف'
        }

        if (!formData.description || formData.description.length < 20) {
            newErrors.description = 'الوصف يجب أن يكون 20 حرف على الأقل'
        }

        // Priority validation only in manual mode
        if (ticketSettings?.priority_mode === 'manual' && !formData.priority_id) {
            newErrors.priority_id = 'يرجى اختيار الأولوية'
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || [])
        // Limit to 5 files, max 10MB each
        const validFiles = files.filter(f => f.size <= 10 * 1024 * 1024).slice(0, 5)
        setAttachments(prev => [...prev, ...validFiles].slice(0, 5))
    }

    const removeFile = (index: number) => {
        setAttachments(prev => prev.filter((_, i) => i !== index))
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!validate()) {
            toast({
                title: 'خطأ في النموذج',
                description: 'يرجى تصحيح الأخطاء والمحاولة مرة أخرى',
                variant: 'destructive',
            })
            return
        }

        try {
            setSubmitting(true)

            const response = await fetch('/api/customer/tickets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.message || 'Failed to create ticket')
            }

            const result = await response.json()

            toast({
                title: 'تم إنشاء التذكرة بنجاح',
                description: `رقم التذكرة: #${result.data.ticket_number}`,
            })

            // Redirect to customer ticket detail
            router.push(`/my-tickets/${result.data.id}`)
        } catch (error: any) {
            toast({
                title: 'فشل في إنشاء التذكرة',
                description: error.message || 'حدث خطأ غير متوقع',
                variant: 'destructive',
            })
        } finally {
            setSubmitting(false)
        }
    }

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="mx-auto max-w-3xl space-y-6">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => router.back()}>
                    <ArrowRight className="h-5 w-5" />
                </Button>
                <div>
                    <h1 className="text-3xl font-bold">طلب دعم جديد</h1>
                    <p className="text-muted-foreground">املأ النموذج أدناه لإرسال طلب الدعم</p>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>تفاصيل الطلب</CardTitle>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {/* Subject */}
                        <div className="space-y-2">
                            <Label htmlFor="subject">
                                الموضوع <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="subject"
                                value={formData.subject}
                                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                                placeholder="مثال: مشكلة في تسجيل الدخول"
                                className={errors.subject ? 'border-destructive' : ''}
                            />
                            {errors.subject && (
                                <p className="text-sm text-destructive">{errors.subject}</p>
                            )}
                        </div>

                        {/* Category */}
                        <div className="space-y-2">
                            <Label htmlFor="category">
                                التصنيف <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="category"
                                value={formData.category_id}
                                onChange={(e) => handleCategoryChange(e.target.value)}
                                className={`w-full rounded-md border ${errors.category_id ? 'border-destructive' : 'border-input'
                                    } bg-background px-3 py-2`}
                            >
                                <option value="">اختر التصنيف...</option>
                                {/* Only show leaf categories (those without children) */}
                                {categories
                                    .filter(cat => {
                                        // A category is a leaf if no other category has it as parent
                                        const hasChildren = categories.some(c => c.parent_id === cat.id)
                                        return !hasChildren
                                    })
                                    .map((cat) => {
                                        // Find parent name for context if it has a parent
                                        const parent = cat.parent_id ? categories.find(c => c.id === cat.parent_id) : null
                                        const displayName = parent ? `${parent.name} - ${cat.name}` : cat.name
                                        return (
                                            <option key={cat.id} value={cat.id}>
                                                {displayName}
                                            </option>
                                        )
                                    })}
                            </select>
                            {errors.category_id && (
                                <p className="text-sm text-destructive">{errors.category_id}</p>
                            )}
                        </div>

                        {/* Priority - Conditional Rendering Based on Mode */}
                        {shouldShowPrioritySelector() && (
                            <div className="space-y-2">
                                <Label>
                                    الأولوية
                                    {ticketSettings?.priority_mode === 'manual' && (
                                        <span className="text-destructive"> *</span>
                                    )}
                                </Label>
                                <div className="flex gap-4 flex-wrap">
                                    {priorities.map((priority) => (
                                        <label key={priority.id} className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="priority"
                                                value={priority.id}
                                                checked={formData.priority_id === priority.id}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, priority_id: e.target.value })
                                                }
                                                className="h-4 w-4"
                                            />
                                            <span
                                                className="flex items-center gap-1"
                                                style={{ color: priority.color }}
                                            >
                                                {priority.name}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                                {errors.priority_id && (
                                    <p className="text-sm text-destructive">{errors.priority_id}</p>
                                )}
                            </div>
                        )}

                        {/* Priority Suggestion (Semi-Auto Mode) */}
                        {shouldShowPrioritySuggestion() && selectedPriority && (
                            <div className="rounded-lg border bg-muted/50 p-3">
                                <p className="text-sm text-muted-foreground mb-2">
                                    الأولوية المقترحة بناءً على نوع المشكلة:
                                </p>
                                <Badge
                                    variant="outline"
                                    style={{ borderColor: selectedPriority.color, color: selectedPriority.color }}
                                >
                                    {selectedPriority.name}
                                </Badge>
                            </div>
                        )}

                        {/* SLA Preview */}
                        {ticketSettings?.show_sla_preview && formData.category_id && selectedPriority && (
                            <Card className="bg-muted/30 border-dashed">
                                <CardContent className="p-4">
                                    <h4 className="font-medium mb-2 flex items-center gap-2">
                                        <Clock className="h-4 w-4 text-muted-foreground" />
                                        SLA المتوقع
                                    </h4>
                                    <div className="flex gap-6 text-sm">
                                        {selectedPriority.response_time_hours && (
                                            <div>
                                                <span className="text-muted-foreground block">وقت الاستجابة:</span>
                                                <span className="font-semibold text-foreground">{selectedPriority.response_time_hours} ساعة عمل</span>
                                            </div>
                                        )}
                                        {selectedPriority.resolution_time_hours && (
                                            <div>
                                                <span className="text-muted-foreground block">وقت الحل:</span>
                                                <span className="font-semibold text-foreground">{selectedPriority.resolution_time_hours} ساعة عمل</span>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        )}

                        {/* Description */}
                        <div className="space-y-2">
                            <Label htmlFor="description">
                                وصف المشكلة <span className="text-destructive">*</span>
                            </Label>
                            <Textarea
                                id="description"
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                placeholder="اشرح المشكلة بالتفصيل..."
                                rows={6}
                                className={errors.description ? 'border-destructive' : ''}
                            />
                            {errors.description && (
                                <p className="text-sm text-destructive">{errors.description}</p>
                            )}
                            <p className="text-xs text-muted-foreground">
                                {formData.description.length} / 5000 حرف
                            </p>
                        </div>

                        {/* Attachments */}
                        <div className="space-y-2">
                            <Label htmlFor="attachments">المرفقات (اختياري)</Label>
                            <div className="space-y-2">
                                <label
                                    htmlFor="file-upload"
                                    className="flex cursor-pointer items-center justify-center gap-2 rounded-md border-2 border-dashed border-muted-foreground/25 p-4 transition hover:border-muted-foreground/50"
                                >
                                    <Upload className="h-4 w-4" />
                                    <span className="text-sm">اختر ملفات للرفع</span>
                                    <input
                                        id="file-upload"
                                        type="file"
                                        multiple
                                        onChange={handleFileChange}
                                        className="hidden"
                                        accept="image/*,.pdf,.doc,.docx"
                                    />
                                </label>
                                {attachments.length > 0 && (
                                    <div className="space-y-2">
                                        {attachments.map((file, index) => (
                                            <div
                                                key={index}
                                                className="flex items-center justify-between rounded-md border p-2"
                                            >
                                                <span className="text-sm">{file.name}</span>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => removeFile(index)}
                                                >
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <p className="text-xs text-muted-foreground">
                                    الحد الأقصى: 5 ملفات، 10 ميجابايت لكل ملف
                                </p>
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="flex gap-4">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => router.back()}
                                disabled={submitting}
                            >
                                إلغاء
                            </Button>
                            <Button type="submit" disabled={submitting} className="flex-1">
                                {submitting ? 'جارٍ الإرسال...' : 'إرسال الطلب'}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    )
}

