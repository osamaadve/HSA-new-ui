"use client"

import { useState, useEffect } from "react"
import { useForm, type FieldPath } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Calendar as CalendarIcon, Trash2, Plus, Save, X} from "lucide-react"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
import { format } from "date-fns"
import { ar } from "date-fns/locale"

import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { Tenant } from "@/lib/types/tenant"

// Types matching Backend API
interface Holiday {
    date: string
    name: string
}

const DAYS = [
    { key: "monday", label: "الاثنين" },
    { key: "tuesday", label: "الثلاثاء" },
    { key: "wednesday", label: "الأربعاء" },
    { key: "thursday", label: "الخميس" },
    { key: "friday", label: "الجمعة" },
    { key: "saturday", label: "السبت" },
    { key: "sunday", label: "الأحد" },
] as const

// Schema for business settings (NO escalation - that's in Escalation Settings tab)
// Schema for business settings (NO escalation - that's in Escalation Settings tab)
const businessSettingsSchema = z.object({
    timezone: z.string().min(1, "المنطقة الزمنية مطلوبة"),
    working_hours: z.record(z.object({
        enabled: z.boolean(),
        start: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "تنسيق الوقت غير صالح (HH:MM)"),
        end: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "تنسيق الوقت غير صالح (HH:MM)"),
    })),
})

type BusinessSettingsFormValues = z.infer<typeof businessSettingsSchema>

interface BusinessSettingsTabProps {
    tenant: Tenant
}

export function BusinessSettingsTab({ tenant }: BusinessSettingsTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.business_settings')
    const [isLoading, setIsLoading] = useState(false)
    const [holidays, setHolidays] = useState<Holiday[]>([])
    const [newHolidayDate, setNewHolidayDate] = useState<Date | undefined>(undefined)
    const [newHolidayName, setNewHolidayName] = useState("")

    const form = useForm<BusinessSettingsFormValues>({
        resolver: zodResolver(businessSettingsSchema),
        defaultValues: {
            timezone: "UTC",
            working_hours: DAYS.reduce((acc, day) => ({
                ...acc,
                [day.key]: { enabled: true, start: "09:00", end: "17:00" }
            }), {})
        },
    })

    // Fetch Settings
    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await fetch(`/api/admin/tenants/${tenant.id}/business-settings`)
                if (res.ok) {
                    const data = await res.json()
                    // API returns flat data directly (not nested under data.data)
                    if (data && !data.error) {
                        form.reset({
                            timezone: data.timezone || "UTC",
                            working_hours: data.working_hours || form.getValues().working_hours,
                        })
                        setHolidays(data.holidays || [])
                    }
                }
            } catch (e) {
                console.error("Failed to load business settings", e)
            }
        }
        fetchSettings()

    }, [tenant.id, form])

    const onSubmit = async (data: BusinessSettingsFormValues) => {
        try {
            setIsLoading(true)
            const payload = {
                ...data,
                holidays // Include current holidays state
            }

            const res = await fetch(`/api/admin/tenants/${tenant.id}/business-settings`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            if (!res.ok) throw new Error("فشل حفظ الإعدادات")

            toast({
                title: "تم بنجاح",
                description: "تم حفظ إعدادات العمل بنجاح",
                variant: "success",
            })
        } catch (e) {
            console.error("Error saving settings:", e)
            toast({
                title: "خطأ",
                description: "فشل حفظ الإعدادات",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    const addHoliday = () => {
        if (!newHolidayDate || !newHolidayName) return

        const dateStr = format(newHolidayDate, "yyyy-MM-dd")
        // Check duplicate
        if (holidays.some(h => h.date === dateStr)) {
            toast({ title: "خطأ", description: "عطلة لهذا التاريخ موجودة بالفعل", variant: "destructive" })
            return
        }

        const updated = [...holidays, { date: dateStr, name: newHolidayName }]
        setHolidays(updated)
        setNewHolidayDate(undefined)
        setNewHolidayName("")
    }

    const removeHoliday = (date: string) => {
        setHolidays(holidays.filter(h => h.date !== date))
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                {/* Declarative Impact Alert */}
                <div className="p-4 rounded-lg bg-primary/10 border border-primary/30 dark:bg-primary/30 dark:border-primary mb-6">
                    <h4 className="font-semibold text-primary dark:text-primary mb-2">كيف تؤثر إعدادات العمل على التذاكر</h4>
                    <ul className="list-disc list-inside text-sm text-primary dark:text-primary space-y-1">
                        <li><strong>مواعيد SLA النهائية:</strong> يتم احتسابها باستخدام ساعات العمل فقط (يتم استبعاد الوقت خارج العمل)</li>
                        <li><strong>العطلات:</strong> يتم تخطيها تلقائياً في حسابات SLA</li>
                        <li><strong>التصعيد التلقائي:</strong> التكوين في علامة تبويب إعدادات التصعيد</li>
                        <li><strong>المنطقة الزمنية:</strong> جميع أوقات SLA تعرض في المنطقة الزمنية المكونة</li>
                    </ul>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>الإعدادات العامة</CardTitle>
                        <CardDescription>
                            تكوين المنطقة الزمنية لحسابات SLA وعرض المواعيد النهائية
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <FormField
                            control={form.control}
                            name="timezone"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>المنطقة الزمنية</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر المنطقة الزمنية" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {/* Simplified Timezone List */}
                                            <SelectItem value="UTC">توقيت عالمي منسق (UTC)</SelectItem>
                                            <SelectItem value="America/New_York">التوقيت الشرقي (ET)</SelectItem>
                                            <SelectItem value="America/Los_Angeles">التوقيت الباسيفيكي (PT)</SelectItem>
                                            <SelectItem value="Europe/London">لندن (GMT)</SelectItem>
                                            <SelectItem value="Europe/Paris">باريس (CET)</SelectItem>
                                            <SelectItem value="Asia/Dubai">دبي (GST)</SelectItem>
                                            <SelectItem value="Asia/Riyadh">الرياض (AST)</SelectItem>
                                            <SelectItem value="Asia/Tokyo">طوكيو (JST)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>ساعات العمل</CardTitle>
                        <CardDescription>
                            يعمل عداد SLA التنازلي فقط خلال ساعات العمل الممكّنة. يتم تخطي الأيام المعطلة في حسابات الموعد النهائي.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {DAYS.map((day) => (
                                <div key={day.key} className="flex items-center justify-between p-3 border rounded-lg">
                                    <div className="flex items-center space-x-4">
                                        <FormField
                                            control={form.control}
                                            name={`working_hours.${day.key}.enabled` as FieldPath<BusinessSettingsFormValues>}
                                            render={({ field }) => (
                                                <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                                                    <FormControl>
                                                        <Switch
                                                            checked={Boolean(field.value)}
                                                            onCheckedChange={field.onChange}
                                                            disabled={!canEdit}
                                                        />
                                                    </FormControl>
                                                    <FormLabel className="font-medium w-24">
                                                        {day.label}
                                                    </FormLabel>
                                                </FormItem>
                                            )}
                                        />
                                    </div>

                                    {form.watch(`working_hours.${day.key}.enabled` as FieldPath<BusinessSettingsFormValues>) && (
                                        <div className="flex items-center space-x-2">
                                            <FormField
                                                control={form.control}
                                                name={`working_hours.${day.key}.start` as FieldPath<BusinessSettingsFormValues>}
                                                render={({ field }) => (
                                                    <FormItem className="space-y-0">
                                                        <FormControl>
                                                            <Input type="time" className="w-32" {...field} value={String(field.value || '')} disabled={!canEdit} />
                                                        </FormControl>
                                                    </FormItem>
                                                )}
                                            />
                                            <span className="text-muted-foreground">-</span>
                                            <FormField
                                                control={form.control}
                                                name={`working_hours.${day.key}.end` as FieldPath<BusinessSettingsFormValues>}
                                                render={({ field }) => (
                                                    <FormItem className="space-y-0">
                                                        <FormControl>
                                                            <Input type="time" className="w-32" {...field} value={String(field.value || '')} disabled={!canEdit} />
                                                        </FormControl>
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                    )}
                                    {!form.watch(`working_hours.${day.key}.enabled` as FieldPath<BusinessSettingsFormValues>) && (
                                        <span className="text-sm text-muted-foreground italic pe-4">مغلق</span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>العطلات</CardTitle>
                        <CardDescription>
                            يتم استبعاد تواريخ العطلات من حسابات SLA. تمتد المواعيد النهائية تلقائياً لتتجاوز العطلات.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-end">
                            <div className="grid gap-2 flex-1">
                                <FormLabel>اسم العطلة</FormLabel>
                                <Input
                                    placeholder="مثال: عيد الاضحى "
                                    value={newHolidayName}
                                    onChange={(e) => setNewHolidayName(e.target.value)}
                                    className="w-full sm:w-[200px]"
                                />
                            </div>
                            <div className="grid gap-2">
                                <FormLabel>التاريخ</FormLabel>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant={newHolidayDate ? "default" : "outline"}
                                            className={cn(
                                                "w-[240px] justify-start text-start font-normal gap-2",
                                                newHolidayDate && "bg-primary text-primary-foreground hover:bg-primary/90"
                                            )}
                                        >
                                            <CalendarIcon className="h-4 w-4" />
                                            {newHolidayDate ? (
                                                <span className="font-medium">{format(newHolidayDate, "EEEE، d MMMM yyyy", { locale: ar })}</span>
                                            ) : (
                                                <span className="text-muted-foreground">اختر تاريخاً</span>
                                            )}
                                            {newHolidayDate && (
                                                <X 
                                                    className="h-4 w-4 me-auto hover:bg-primary-foreground/20 rounded-full p-0.5" 
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        setNewHolidayDate(undefined)
                                                    }}
                                                />
                                            )}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <div className="p-3 border-b bg-muted/50">
                                            <p className="text-sm font-medium text-center">
                                                {newHolidayDate ? format(newHolidayDate, "MMMM yyyy", { locale: ar }) : "اختر تاريخاً"}
                                            </p>
                                        </div>
                                        <Calendar
                                            mode="single"
                                            selected={newHolidayDate}
                                            onSelect={(date) => {
                                                console.log("Date selected:", date)
                                                setNewHolidayDate(date)
                                            }}
                                            disabled={(date) => {
                                                // Get today's date at midnight
                                                const today = new Date()
                                                today.setHours(0, 0, 0, 0)
                                                // Get the clicked date at midnight
                                                const clickedDate = new Date(date)
                                                clickedDate.setHours(0, 0, 0, 0)
                                                // Disable only if clicked date is strictly before today
                                                return clickedDate.getTime() < today.getTime()
                                            }}
                                        />
                                        <div className="p-2 border-t bg-muted/30 flex gap-2 justify-center">
                                            <Button 
                                                type="button" 
                                                variant="ghost" 
                                                size="sm"
                                                onClick={() => setNewHolidayDate(new Date())}
                                            >
                                                اليوم
                                            </Button>
                                            <Button 
                                                type="button" 
                                                variant="ghost" 
                                                size="sm"
                                                onClick={() => {
                                                    const tomorrow = new Date()
                                                    tomorrow.setDate(tomorrow.getDate() + 1)
                                                    setNewHolidayDate(tomorrow)
                                                }}
                                            >
                                                غداً
                                            </Button>
                                            <Button 
                                                type="button" 
                                                variant="ghost" 
                                                size="sm"
                                                onClick={() => {
                                                    const nextWeek = new Date()
                                                    nextWeek.setDate(nextWeek.getDate() + 7)
                                                    setNewHolidayDate(nextWeek)
                                                }}
                                            >
                                                بعد أسبوع
                                            </Button>
                                        </div>
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <Button 
                                type="button" 
                                onClick={addHoliday} 
                                disabled={!canEdit || !newHolidayDate || !newHolidayName}
                                className="w-full sm:w-auto"
                            >
                                <Plus className="w-4 h-4 ms-2" /> إضافة
                            </Button>
                        </div>

                        <div className="rounded-md border">
                            {holidays.length === 0 ? (
                                <div className="p-4 text-center text-sm text-muted-foreground">
                                    لا توجد عطلات مضافة
                                </div>
                            ) : (
                                <div className="divide-y">
                                    {holidays.map((holiday) => (
                                        <div key={holiday.date} className="flex items-center justify-between p-3">
                                            <div className="flex items-center gap-3">
                                                <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                                                <span className="font-medium">{holiday.name}</span>
                                                <span className="text-sm text-muted-foreground">
                                                    {format(new Date(holiday.date), "PPP")}
                                                </span>
                                            </div>
                                            {canEdit && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="text-destructive hover:text-destructive"
                                                    onClick={() => removeHoliday(holiday.date)}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {canEdit && (
                    <div className="flex justify-end">
                        <Button type="submit" disabled={isLoading}>
                            {isLoading ? (
                                <>جاري الحفظ...</>
                            ) : (
                                <>
                                    <Save className="ms-2 h-4 w-4" /> حفظ الإعدادات
                                </>
                            )}
                        </Button>
                    </div>
                )}
            </form>
        </Form>
    )
}
