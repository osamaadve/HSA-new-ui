/**
 * Create New Ticket Page - DARK MODE COMPATIBLE
 * 
 * Uses theme-aware colors for proper dark mode support
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Upload, X, Clock, Send, Info, AlertTriangle, Calendar } from 'lucide-react'
import { CustomerServiceSelect } from '@/components/customer/service-select'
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
    const [businessHours, setBusinessHours] = useState<{
        working_hours: Record<string, { enabled: boolean; start: string; end: string }>
        holidays: Array<{ name: string; date: string }>
        timezone: string
    } | null>(null)
    const [loading, setLoading] = useState(false)
    const [submitting, setSubmitting] = useState(false)

    const [formData, setFormData] = useState({
        subject: '',
        category_id: '',
        priority_id: '',
        description: '',
        service_catalog_id: '' as string | null, // Civil Services: Optional service selection
    })

    const [errors, setErrors] = useState<Record<string, string>>({})
    const [attachments, setAttachments] = useState<File[]>([])

    // Dynamic business hours status based on actual tenant settings
    const getBusinessHoursStatus = () => {
        const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
        const dayKeys = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
        
        const timezone = businessHours?.timezone || 'Asia/Riyadh'
        const now = new Date()
        const localTime = new Date(now.toLocaleString('en-US', { timeZone: timezone }))
        const day = localTime.getDay()
        const hour = localTime.getHours()
        const minute = localTime.getMinutes()
        const currentDate = localTime.toISOString().split('T')[0]
        
        // Check if today is a holiday
        const todayHoliday = businessHours?.holidays?.find(h => h.date === currentDate)
        if (todayHoliday) {
            return {
                isOutside: true,
                status: `عطلة - ${todayHoliday.name}`,
                message: `اليوم عطلة رسمية (${todayHoliday.name}). سنعود بعد انتهاء العطلة.`,
                icon: '🎉'
            }
        }
        
        // Get today's working hours config
        const dayKey = dayKeys[day]
        const todayConfig = businessHours?.working_hours?.[dayKey]
        
        // Day is disabled (weekend or non-working day)
        if (!todayConfig?.enabled) {
            // Find next working day
            let nextDay = day
            let daysToAdd = 0
            for (let i = 1; i <= 7; i++) {
                nextDay = (day + i) % 7
                const nextDayConfig = businessHours?.working_hours?.[dayKeys[nextDay]]
                if (nextDayConfig?.enabled) {
                    daysToAdd = i
                    break
                }
            }
            const nextDayName = dayNames[(day + daysToAdd) % 7]
            const nextDayConfig = businessHours?.working_hours?.[dayKeys[(day + daysToAdd) % 7]]
            
            return {
                isOutside: true,
                status: 'عطلة',
                message: `اليوم ${dayNames[day]} - يوم عطلة. سنعود يوم ${nextDayName} الساعة ${nextDayConfig?.start || '9:00'}`,
                icon: '🏖️'
            }
        }
        
        // Parse start and end times
        const [startHour, startMinute] = (todayConfig.start || '09:00').split(':').map(Number)
        const [endHour, endMinute] = (todayConfig.end || '17:00').split(':').map(Number)
        
        const currentTimeMinutes = hour * 60 + minute
        const startTimeMinutes = startHour * 60 + startMinute
        const endTimeMinutes = endHour * 60 + endMinute
        
        // Before start time
        if (currentTimeMinutes < startTimeMinutes) {
            const hoursUntil = Math.floor((startTimeMinutes - currentTimeMinutes) / 60)
            const minutesUntil = (startTimeMinutes - currentTimeMinutes) % 60
            const timeStr = hoursUntil > 0 ? `${hoursUntil} ساعة` : `${minutesUntil} دقيقة`
            return {
                isOutside: true,
                status: 'قبل ساعات العمل',
                message: `سنبدأ العمل الساعة ${todayConfig.start} (بعد ${timeStr})`,
                icon: '🌅'
            }
        }
        
        // After end time
        if (currentTimeMinutes >= endTimeMinutes) {
            // Find next working day
            let nextDay = day
            let nextDayConfig = null
            for (let i = 1; i <= 7; i++) {
                nextDay = (day + i) % 7
                nextDayConfig = businessHours?.working_hours?.[dayKeys[nextDay]]
                if (nextDayConfig?.enabled) break
            }
            const nextDayName = dayNames[nextDay]
            
            return {
                isOutside: true,
                status: 'بعد ساعات العمل',
                message: `انتهى دوام اليوم. سنعود ${nextDay === (day + 1) % 7 ? 'غداً' : `يوم ${nextDayName}`} الساعة ${nextDayConfig?.start || '9:00'}`,
                icon: '🌙'
            }
        }
        
        // During business hours
        const minutesLeft = endTimeMinutes - currentTimeMinutes
        const hoursLeft = Math.floor(minutesLeft / 60)
        const minsLeft = minutesLeft % 60
        const timeLeftStr = hoursLeft > 0 ? `${hoursLeft} ساعة` : `${minsLeft} دقيقة`
        
        return {
            isOutside: false,
            status: 'نحن متاحون الآن',
            message: `فريق الدعم متاح حتى الساعة ${todayConfig.end} (${timeLeftStr} متبقية)`,
            icon: '✅'
        }
    }
    
    // Get working days summary from actual data
    const getWorkingDaysSummary = () => {
        if (!businessHours?.working_hours) {
            return { workDays: 'الأحد - الخميس', workHours: '9:00 ص - 5:00 م', offDays: 'الجمعة - السبت' }
        }
        
        const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
        const dayKeys = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
        
        const workingDays: string[] = []
        const offDays: string[] = []
        let commonStart = ''
        let commonEnd = ''
        
        dayKeys.forEach((key, idx) => {
            const config = businessHours.working_hours[key]
            if (config?.enabled) {
                workingDays.push(dayNames[idx])
                if (!commonStart) commonStart = config.start
                if (!commonEnd) commonEnd = config.end
            } else {
                offDays.push(dayNames[idx])
            }
        })
        
        return {
            workDays: workingDays.length > 2 
                ? `${workingDays[0]} - ${workingDays[workingDays.length - 1]}`
                : workingDays.join('، '),
            workHours: `${commonStart || '9:00'} - ${commonEnd || '17:00'}`,
            offDays: offDays.length > 0 ? offDays.join('، ') : 'لا يوجد'
        }
    }
    
    // Get upcoming holidays within the next N days
    const getUpcomingHolidays = (daysAhead: number = 7) => {
        if (!businessHours?.holidays || businessHours.holidays.length === 0) return []
        
        const timezone = businessHours?.timezone || 'Asia/Riyadh'
        const now = new Date()
        const localNow = new Date(now.toLocaleString('en-US', { timeZone: timezone }))
        const today = localNow.toISOString().split('T')[0]
        
        const futureDate = new Date(localNow)
        futureDate.setDate(futureDate.getDate() + daysAhead)
        const futureLimit = futureDate.toISOString().split('T')[0]
        
        return businessHours.holidays.filter(h => 
            h.date >= today && h.date <= futureLimit
        ).sort((a, b) => a.date.localeCompare(b.date))
    }
    
    // Calculate SLA impact from business hours and generate smart message
    const getSlaImpact = () => {
        if (!selectedPriority) return null
        
        const status = getBusinessHoursStatus()
        const resolutionHours = selectedPriority.resolution_time_hours || 24
        const upcomingHolidays = getUpcomingHolidays(Math.ceil(resolutionHours / 24) + 1)
        
        // Count non-working days within SLA window
        const countNonWorkingDays = () => {
            if (!businessHours?.working_hours) return 0
            
            const dayKeys = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
            const timezone = businessHours?.timezone || 'Asia/Riyadh'
            const now = new Date()
            const localNow = new Date(now.toLocaleString('en-US', { timeZone: timezone }))
            
            let nonWorkingDays = 0
            const daysToCheck = Math.ceil(resolutionHours / 8) + 2
            
            for (let i = 0; i < daysToCheck; i++) {
                const checkDate = new Date(localNow)
                checkDate.setDate(checkDate.getDate() + i)
                const dayKey = dayKeys[checkDate.getDay()]
                const dateStr = checkDate.toISOString().split('T')[0]
                
                if (!businessHours.working_hours[dayKey]?.enabled) {
                    nonWorkingDays++
                } else if (businessHours.holidays?.some(h => h.date === dateStr)) {
                    nonWorkingDays++
                }
            }
            return nonWorkingDays
        }
        
        const nonWorkingDays = countNonWorkingDays()
        const isOutside = status.isOutside
        const hasHoliday = upcomingHolidays.length > 0
        const holidayName = hasHoliday ? upcomingHolidays[0].name : ''
        const isTodayHoliday = status.status.includes('عطلة -')
        
        // Determine if there's any impact
        const hasImpact = isOutside || hasHoliday || nonWorkingDays > 0
        
        // Generate smart professional message based on scenario
        let message = ''
        
        if (!hasImpact) {
            message = ''
        } else if (isTodayHoliday && hasHoliday && upcomingHolidays.length > 1) {
            // Today is holiday and more holidays coming
            message = `نحن في فترة إجازة حالياً. سيتم البدء بمعالجة طلبك فور انتهاء العطلة.`
        } else if (isTodayHoliday) {
            // Today is a holiday
            message = `اليوم عطلة رسمية (${holidayName}). سيتم التعامل مع طلبك في أول يوم عمل.`
        } else if (isOutside && hasHoliday) {
            // Outside hours AND holiday coming within SLA window
            const nextWorkStart = status.message.includes('غداً') ? 'غداً' : status.message.split('سنعود')[1]?.split('الساعة')[0]?.trim() || ''
            message = `الدعم متوقف حالياً وسيستأنف ${nextWorkStart}. قد تتأخر الاستجابة بسبب عطلة "${holidayName}" خلال هذه الفترة.`
        } else if (isOutside) {
            // Only outside business hours
            const isWeekend = status.status === 'عطلة'
            if (isWeekend) {
                message = `أنت ترسل طلبك في عطلة نهاية الأسبوع. سيتم البدء بمعالجته في بداية أسبوع العمل القادم.`
            } else if (status.status === 'بعد ساعات العمل') {
                message = `انتهى الدوام لهذا اليوم. سيتم التعامل مع طلبك في بداية ساعات العمل القادمة.`
            } else if (status.status === 'قبل ساعات العمل') {
                message = `لم يبدأ الدوام بعد. سيتم معالجة طلبك فور بدء ساعات العمل اليوم.`
            } else {
                message = `الدعم غير متاح حالياً. سيتم معالجة طلبك خلال ساعات العمل الرسمية.`
            }
        } else if (hasHoliday) {
            // During business hours but holiday coming within SLA window
            const holidayDate = new Date(upcomingHolidays[0].date)
            const today = new Date()
            const daysUntil = Math.ceil((holidayDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
            
            if (daysUntil <= 1) {
                message = `تنبيه: غداً عطلة "${holidayName}"، مما قد يؤثر على وقت الحل المتوقع.`
            } else {
                message = `تنبيه: هناك عطلة "${holidayName}" خلال ${daysUntil} أيام، وقد يتأثر وقت الحل.`
            }
        } else if (nonWorkingDays > 0) {
            // Weekends fall within resolution window
            message = `يشمل وقت الحل ${nonWorkingDays} ${nonWorkingDays > 1 ? 'أيام' : 'يوم'} عطلة، وسيتم احتساب ساعات العمل الفعلية فقط.`
        }
        
        return {
            hasImpact,
            message,
            upcomingHolidays,
            estimatedDelayDays: nonWorkingDays
        }
    }

    useEffect(() => {
        loadFormData()
    }, [])

    const loadFormData = async () => {
        try {
            setLoading(true)
            const [categoriesRes, prioritiesRes, settingsRes, businessHoursRes] = await Promise.all([
                fetch('/api/customer/categories'),
                fetch('/api/customer/priorities'),
                fetch('/api/customer/ticket-settings'),
                fetch('/api/business-hours'),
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
            
            if (businessHoursRes.ok) {
                const hoursData = await businessHoursRes.json()
                setBusinessHours(hoursData)
            }
        } catch (error) {
            console.error('Error loading form data:', error)
        } finally {
            setLoading(false)
        }
    }

    const handleCategoryChange = (categoryId: string) => {
        setFormData(prev => ({ ...prev, category_id: categoryId, service_catalog_id: null }))
        const selectedCategory = categories.find(c => c.id === categoryId)

        if (
            selectedCategory?.default_priority_id &&
            (ticketSettings?.priority_mode === 'auto' || ticketSettings?.priority_mode === 'semi_auto')
        ) {
            setFormData(prev => ({ ...prev, priority_id: selectedCategory.default_priority_id! }))
        }
    }

    // Handle service selection - can auto-set category
    const handleServiceChange = (serviceId: string | null, categoryId?: string | null) => {
        setFormData(prev => ({
            ...prev,
            service_catalog_id: serviceId,
            // Auto-set category if service has one and no category selected yet
            category_id: (!prev.category_id && categoryId) ? categoryId : prev.category_id
        }))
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
                throw new Error(error instanceof Error ? error.message : 'Failed to create ticket')
            }

            const result = await response.json()

            toast({
                title: 'تم إنشاء التذكرة',
                description: `رقم التذكرة: #${result.data.ticket_number}`,
            })

            router.push(`/my-tickets/${result.data.id}`)
        } catch (error: unknown) {
            toast({
                title: 'فشل في الإنشاء',
                description: error instanceof Error ? error.message : 'حدث خطأ',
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

                {/* Service Selection - Civil Services Feature */}
                <CustomerServiceSelect
                    value={formData.service_catalog_id}
                    onValueChange={handleServiceChange}
                    categoryId={formData.category_id || undefined}
                />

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

                {/* Simple SLA Estimate with Delay Notice */}
                {ticketSettings?.show_sla_preview && selectedPriority && formData.category_id && (
                    <Card className={`border ${getSlaImpact()?.hasImpact 
                        ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800' 
                        : 'bg-muted/30 border-muted'}`}>
                        <CardContent className="p-3">
                            <div className="flex items-center gap-3">
                                <Clock className={`h-5 w-5 flex-shrink-0 ${
                                    getSlaImpact()?.hasImpact 
                                        ? 'text-amber-600 dark:text-amber-400' 
                                        : 'text-muted-foreground'
                                }`} />
                                <div className="flex-1">
                                    {/* Main estimate */}
                                    <p className={`text-sm font-medium ${
                                        getSlaImpact()?.hasImpact 
                                            ? 'text-amber-900 dark:text-amber-100' 
                                            : 'text-foreground'
                                    }`}>
                                        ⏱️ استجابة خلال {selectedPriority.response_time_hours} ساعة • حل خلال {selectedPriority.resolution_time_hours} ساعة عمل
                                    </p>
                                    
                                    {/* Smart delay message - only shows if there's an impact */}
                                    {getSlaImpact()?.hasImpact && getSlaImpact()?.message && (
                                        <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                                            ⚠️ {getSlaImpact()?.message}
                                        </p>
                                    )}
                                </div>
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
