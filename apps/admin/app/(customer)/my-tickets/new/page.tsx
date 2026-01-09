/**
 * Create New Ticket Page - DARK MODE COMPATIBLE
 * 
 * Uses theme-aware colors for proper dark mode support
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Upload, X, Clock, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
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

    const handleCategoryChange = (categoryId: string) => {
        setFormData(prev => ({ ...prev, category_id: categoryId }))
        const selectedCategory = categories.find(c => c.id === categoryId)

        if (
            selectedCategory?.default_priority_id &&
            (ticketSettings?.priority_mode === 'auto' || ticketSettings?.priority_mode === 'semi_auto')
        ) {
            setFormData(prev => ({ ...prev, priority_id: selectedCategory.default_priority_id! }))
        }
    }

    const selectedPriority = priorities.find(p => p.id === formData.priority_id)

    const shouldShowPrioritySelector = () => {
        if (!ticketSettings) return true
        if (ticketSettings.allow_customer_priority_selection) return true
        if (ticketSettings.priority_mode === 'manual') return true
        return false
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
        if (ticketSettings?.priority_mode === 'manual' && !formData.priority_id) {
            newErrors.priority_id = 'يرجى اختيار الأولوية'
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || [])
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
                description: 'يرجى تصحيح الأخطاء',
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
                title: 'تم إنشاء التذكرة',
                description: `رقم التذكرة: #${result.data.ticket_number}`,
            })

            router.push(`/my-tickets/${result.data.id}`)
        } catch (error: any) {
            toast({
                title: 'فشل في الإنشاء',
                description: error.message || 'حدث خطأ',
                variant: 'destructive',
            })
        } finally {
            setSubmitting(false)
        }
    }

    const leafCategories = categories
        .filter(cat => !categories.some(c => c.parent_id === cat.id))
        .map(cat => {
            const parent = cat.parent_id ? categories.find(c => c.id === cat.parent_id) : null
            return {
                ...cat,
                displayName: parent ? `${parent.name} > ${cat.name}` : cat.name
            }
        })

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="max-w-2xl mx-auto px-4 py-4">
            {/* Header */}
            <div className="flex items-center gap-2 mb-4">
                <Button variant="ghost" size="sm" onClick={() => router.back()}>
                    <ArrowRight className="h-4 w-4" />
                </Button>
                <div>
                    <h1 className="text-lg font-bold text-foreground">طلب دعم جديد</h1>
                    <p className="text-xs text-muted-foreground">أرسل استفسارك أو مشكلتك</p>
                </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
                {/* Subject */}
                <div className="space-y-1.5">
                    <Label htmlFor="subject" className="text-sm">
                        الموضوع <span className="text-destructive">*</span>
                    </Label>
                    <Input
                        id="subject"
                        value={formData.subject}
                        onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                        placeholder="مثال: مشكلة في تسجيل الدخول"
                        className={`h-9 text-sm ${errors.subject ? 'border-destructive' : ''}`}
                    />
                    {errors.subject && (
                        <p className="text-xs text-destructive">{errors.subject}</p>
                    )}
                </div>

                {/* Category */}
                <div className="space-y-1.5">
                    <Label htmlFor="category" className="text-sm">
                        التصنيف <span className="text-destructive">*</span>
                    </Label>
                    <select
                        id="category"
                        value={formData.category_id}
                        onChange={(e) => handleCategoryChange(e.target.value)}
                        className={`w-full h-9 rounded-md border text-sm px-3 bg-background text-foreground ${errors.category_id ? 'border-destructive' : 'border-input'
                            }`}
                    >
                        <option value="">اختر التصنيف...</option>
                        {leafCategories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                                {cat.displayName}
                            </option>
                        ))}
                    </select>
                    {errors.category_id && (
                        <p className="text-xs text-destructive">{errors.category_id}</p>
                    )}
                </div>

                {/* Priority */}
                {shouldShowPrioritySelector() && priorities.length > 0 && (
                    <div className="space-y-1.5">
                        <Label className="text-sm">الأولوية</Label>
                        <div className="flex flex-wrap gap-2">
                            {priorities.map((priority) => (
                                <button
                                    key={priority.id}
                                    type="button"
                                    onClick={() => setFormData({ ...formData, priority_id: priority.id })}
                                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all border ${formData.priority_id === priority.id
                                            ? 'ring-2 ring-offset-2 ring-offset-background'
                                            : 'opacity-60 hover:opacity-100'
                                        }`}
                                    style={{
                                        backgroundColor: `${priority.color}20`,
                                        color: priority.color,
                                        borderColor: priority.color,
                                    }}
                                >
                                    {priority.name}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* SLA Preview */}
                {ticketSettings?.show_sla_preview && selectedPriority && formData.category_id && (
                    <Card className="bg-muted/50 border-dashed">
                        <CardContent className="p-3">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Clock className="h-3.5 w-3.5" />
                                <span>SLA المتوقع:</span>
                                {selectedPriority.response_time_hours && (
                                    <span>استجابة {selectedPriority.response_time_hours}س</span>
                                )}
                                {selectedPriority.response_time_hours && selectedPriority.resolution_time_hours && (
                                    <span>•</span>
                                )}
                                {selectedPriority.resolution_time_hours && (
                                    <span>حل {selectedPriority.resolution_time_hours}س</span>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Description */}
                <div className="space-y-1.5">
                    <Label htmlFor="description" className="text-sm">
                        وصف المشكلة <span className="text-destructive">*</span>
                    </Label>
                    <Textarea
                        id="description"
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        placeholder="اشرح المشكلة بالتفصيل..."
                        rows={4}
                        className={`text-sm ${errors.description ? 'border-destructive' : ''}`}
                    />
                    <div className="flex justify-between text-xs text-muted-foreground">
                        {errors.description ? (
                            <span className="text-destructive">{errors.description}</span>
                        ) : (
                            <span>اكتب 20 حرف على الأقل</span>
                        )}
                        <span>{formData.description.length}/5000</span>
                    </div>
                </div>

                {/* Attachments */}
                <div className="space-y-1.5">
                    <Label className="text-sm">المرفقات (اختياري)</Label>
                    <label
                        htmlFor="file-upload"
                        className="flex cursor-pointer items-center justify-center gap-2 rounded-md border-2 border-dashed border-border p-3 transition hover:border-muted-foreground text-sm text-muted-foreground"
                    >
                        <Upload className="h-4 w-4" />
                        اختر ملفات (حد أقصى 5)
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
                        <div className="flex flex-wrap gap-2">
                            {attachments.map((file, index) => (
                                <div
                                    key={index}
                                    className="flex items-center gap-1 bg-muted rounded px-2 py-1 text-xs"
                                >
                                    <span className="truncate max-w-[150px] text-foreground">{file.name}</span>
                                    <button type="button" onClick={() => removeFile(index)}>
                                        <X className="h-3 w-3 text-muted-foreground hover:text-destructive" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Actions */}
                <div className="flex gap-2 pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => router.back()}
                        disabled={submitting}
                        className="h-9"
                    >
                        إلغاء
                    </Button>
                    <Button type="submit" disabled={submitting} className="flex-1 h-9">
                        {submitting ? (
                            'جارٍ الإرسال...'
                        ) : (
                            <>
                                <Send className="ml-1 h-3.5 w-3.5" />
                                إرسال الطلب
                            </>
                        )}
                    </Button>
                </div>
            </form>
        </div>
    )
}
