"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangle, FolderTree, Folder } from "lucide-react"

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

const editCategorySchema = z.object({
    name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل").max(100).optional(),
    description: z.string().optional(),
    category_type: z.enum(["root", "subcategory"]),
    parent_id: z.string().uuid("فئة أب غير صالحة").optional().nullable(),
    is_active: z.boolean().optional(),
    default_priority_id: z.string().uuid("الأولوية مطلوبة").optional().nullable(),
    default_team_id: z.string().uuid("فريق غير صالح").optional().nullable(),
    // Phase 3: SLA fields
    sla_response_hours: z.coerce.number().int().positive().optional().nullable(),
    sla_resolution_hours: z.coerce.number().int().positive().optional().nullable(),
    icon: z.string().max(50).optional().nullable(),
    section_code: z.string().max(20).optional().nullable(),
}).refine((data) => {
    // If it's a subcategory, parent_id is required
    if (data.category_type === 'subcategory' && !data.parent_id) {
        return false;
    }
    return true;
}, {
    message: "الفئة الأب مطلوبة للفئات الفرعية",
    path: ["parent_id"]
}).refine((data) => {
    // If it's a subcategory, priority is required
    if (data.category_type === 'subcategory' && !data.default_priority_id) {
        return false;
    }
    return true;
}, {
    message: "الأولوية الافتراضية مطلوبة للفئات الفرعية",
    path: ["default_priority_id"]
})

type EditCategoryFormValues = z.infer<typeof editCategorySchema>

interface TenantCategory {
    id: string
    name: string
    description: string
    parent_id: string | null
    parent_name: string | null
    is_active: boolean
    default_priority_id?: string | null
    default_team_id?: string | null
    // Phase 3: SLA fields
    sla_response_hours?: number | null
    sla_resolution_hours?: number | null
    icon?: string | null
    section_code?: string | null
}

interface EditCategoryModalProps {
    tenant: Tenant
    category: TenantCategory | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    categories: Array<{ id: string; name: string; parent_name?: string | null }>
}

export function EditCategoryModal({
    tenant,
    category,
    open,
    onOpenChange,
    onSuccess,
    categories,
}: EditCategoryModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)
    const [priorities, setPriorities] = useState<Array<{ id: string; name: string; color?: string; response_time_hours?: number; resolution_time_hours?: number }>>([])
    const [teams, setTeams] = useState<Array<{ id: string; name: string; distribution_type?: string }>>([])
    const [showDependencyWarning, setShowDependencyWarning] = useState(false)

    const form = useForm<EditCategoryFormValues>({
        resolver: zodResolver(editCategorySchema),
        defaultValues: {
            name: "",
            description: "",
            category_type: "root",
            parent_id: null,
            is_active: true,
            default_priority_id: null,
            default_team_id: null,
            sla_response_hours: null,
            sla_resolution_hours: null,
            icon: null,
            section_code: null,
        },
    })

    useEffect(() => {
        if (category && open) {
            form.reset({
                name: category.name,
                description: category.description || "",
                category_type: category.parent_id ? "subcategory" : "root",
                parent_id: category.parent_id,
                is_active: category.is_active,
                default_priority_id: category.default_priority_id || null,
                default_team_id: category.default_team_id || null,
                sla_response_hours: category.sla_response_hours || null,
                sla_resolution_hours: category.sla_resolution_hours || null,
                icon: category.icon || null,
                section_code: category.section_code || null,
            })
            // Reset warning
            setShowDependencyWarning(false)
        }
    }, [category, open, form])

    // Fetch Priorities and Teams when modal opens
    useEffect(() => {
        if (open) {
            const fetchData = async () => {
                try {
                    // Fetch Priorities
                    const pRes = await fetch(`/api/admin/tenants/${tenant.id}/priorities`)
                    if (pRes.ok) {
                        const pData = await pRes.json()
                        // API returns { success: true, priorities: [...] }
                        setPriorities(Array.isArray(pData) ? pData : (pData.priorities || pData.data || []))
                    }

                    // Fetch Teams
                    const tRes = await fetch(`/api/admin/tenants/${tenant.id}/teams?limit=100`)
                    if (tRes.ok) {
                        const tData = await tRes.json()
                        setTeams(tData.teams || tData.data || [])
                    }
                } catch (e) {
                    console.error("Failed to fetch dependencies", e)
                }
            }
            fetchData()
        }
    }, [open, tenant.id])

    // Detect if critical fields changed to show warning
    const watchedPriority = form.watch("default_priority_id")
    const watchedTeam = form.watch("default_team_id")

    useEffect(() => {
        if (category) {
            const priorityChanged = watchedPriority !== (category.default_priority_id || null)
            const teamChanged = watchedTeam !== (category.default_team_id || null)

            // If critical fields changed, verify if we should warn
            if (priorityChanged || teamChanged) {
                // Ideally we check if there are active tickets. 
                // For now, we assume if it's an existing category, it might have tickets.
                setShowDependencyWarning(true)
            } else {
                setShowDependencyWarning(false)
            }
        }
    }, [watchedPriority, watchedTeam, category])

    const onSubmit = async (data: EditCategoryFormValues) => {
        if (!category) return

        try {
            setIsLoading(true)

            // Build payload based on category type
            const payload = {
                name: data.name,
                description: data.description,
                is_active: data.is_active,
                // If root category, clear parent and defaults
                parent_id: data.category_type === 'root' ? null : data.parent_id,
                default_priority_id: data.category_type === 'root' ? null : data.default_priority_id,
                default_team_id: data.category_type === 'root' ? null : (data.default_team_id === 'none' ? null : data.default_team_id),
                // Phase 3: SLA fields
                sla_response_hours: data.sla_response_hours || null,
                sla_resolution_hours: data.sla_resolution_hours || null,
                icon: data.icon || null,
                section_code: data.section_code || null,
            }

            // Only send changed fields
            const changedFields: Partial<typeof payload> = {}
            const payloadKeys = Object.keys(payload) as Array<keyof typeof payload>
            payloadKeys.forEach((key) => {
                const val = payload[key]
                const orig = category[key as keyof TenantCategory]

                // If both falsy (null vs undefined vs ""), skip
                if (!val && !orig) return;

                if (val !== orig) {
                    ;(changedFields as Record<string, unknown>)[key] = val
                }
            })

            if (Object.keys(changedFields).length === 0) {
                toast({
                    title: "لا توجد تغييرات",
                    description: "لم يتم تعديل أي حقول",
                })
                return
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories/${category.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changedFields),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to update category")
            }

            toast({
                title: "تم بنجاح",
                description: "تم تحديث الفئة بنجاح",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error updating category:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تحديث الفئة",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    if (!category) return null

    // Filter out current category and its children from parent options
    const availableParents = categories.filter(
        (cat) => cat.id !== category.id && !cat.parent_name
    )

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>تعديل الفئة</DialogTitle>
                    <DialogDescription>
                        تحديث إعدادات الفئة للمستأجر {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
                                    <FormLabel>الاسم</FormLabel>
                                    <FormControl>
                                        <Input {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
                                    <FormLabel>الوصف</FormLabel>
                                    <FormControl>
                                        <Textarea rows={3} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Category Type Toggle */}
                        <FormField
                            control={form.control}
                            name="category_type"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2 space-y-3">
                                    <FormLabel>نوع الفئة</FormLabel>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={(value) => {
                                                field.onChange(value)
                                                // Reset related fields when switching to root
                                                if (value === 'root') {
                                                    form.setValue('parent_id', null)
                                                    form.setValue('default_priority_id', null)
                                                    form.setValue('default_team_id', null)
                                                }
                                            }}
                                            value={field.value}
                                            className="grid grid-cols-2 gap-4"
                                        >
                                            <div>
                                                <RadioGroupItem
                                                    value="root"
                                                    id="edit-root"
                                                    className="peer sr-only"
                                                />
                                                <Label
                                                    htmlFor="edit-root"
                                                    className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                                >
                                                    <Folder className="mb-2 h-6 w-6" />
                                                    <span className="text-sm font-medium">فئة رئيسية</span>
                                                    <span className="text-xs text-muted-foreground text-center mt-1">
                                                        فئة عليا
                                                    </span>
                                                </Label>
                                            </div>
                                            <div>
                                                <RadioGroupItem
                                                    value="subcategory"
                                                    id="edit-subcategory"
                                                    className="peer sr-only"
                                                />
                                                <Label
                                                    htmlFor="edit-subcategory"
                                                    className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                                >
                                                    <FolderTree className="mb-2 h-6 w-6" />
                                                    <span className="text-sm font-medium">فئة فرعية</span>
                                                    <span className="text-xs text-muted-foreground text-center mt-1">
                                                        مع أولوية تلقائية
                                                    </span>
                                                </Label>
                                            </div>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Subcategory-specific fields */}
                        {form.watch("category_type") === "subcategory" && (
                            <>
                                <FormField
                                    control={form.control}
                                    name="parent_id"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>الفئة الأب *</FormLabel>
                                            <Select
                                                onValueChange={field.onChange}
                                                value={field.value || undefined}
                                            >
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="اختر الفئة الأب" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {availableParents.map((cat) => (
                                                        <SelectItem key={cat.id} value={cat.id}>
                                                            {cat.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <FormDescription>
                                                ستظهر هذه الفئة الفرعية تحت الفئة الأب المحددة
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                {/* Declarative Impact Preview */}
                                <Alert className="col-span-1 md:col-span-2 bg-blue-50 border-blue-200 dark:bg-blue-950 dark:border-blue-800">
                                    <AlertTriangle className="h-4 w-4 text-blue-600" />
                                    <AlertTitle className="text-blue-800 dark:text-blue-200">قواعد الأتمتة</AlertTitle>
                                    <AlertDescription className="text-blue-700 dark:text-blue-300 text-sm">
                                        عندما يختار العميل هذه الفئة الفرعية:
                                        <ul className="list-disc list-inside mt-1 space-y-1">
                                            <li>سيتم <strong>تعيين الأولوية تلقائيًا</strong> بناءً على اختيارك أدناه</li>
                                            <li>سيتم <strong>حساب الموعد النهائي لاتفاقية مستوى الخدمة (SLA)</strong> بناءً على وقت الاستجابة للأولوية</li>
                                            {form.watch("default_team_id") && form.watch("default_team_id") !== "none" && (
                                                <li>سيتم <strong>توجيه التذكرة تلقائيًا</strong> إلى الفريق المحدد</li>
                                            )}
                                        </ul>
                                    </AlertDescription>
                                </Alert>

                                {showDependencyWarning && (
                                    <Alert variant="destructive" className="col-span-1 md:col-span-2">
                                        <AlertTriangle className="h-4 w-4" />
                                        <AlertTitle>تحذير التغيير</AlertTitle>
                                        <AlertDescription>
                                            سيؤثر تغيير الإعدادات الافتراضية على كيفية تعيين <strong>التذاكر المستقبلية</strong>.
                                            ستحتفظ التذاكر النشطة الحالية بأولويتها وتعيينها الحالي.
                                        </AlertDescription>
                                    </Alert>
                                )}

                                <FormField
                                    control={form.control}
                                    name="default_priority_id"
                                    render={({ field }) => {
                                        const selectedPriority = priorities.find(p => p.id === field.value)
                                        return (
                                            <FormItem>
                                                <FormLabel>الأولوية الافتراضية *</FormLabel>
                                                <Select
                                                    onValueChange={field.onChange}
                                                    defaultValue={field.value || undefined}
                                                >
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="اختر الأولوية الافتراضية" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        {priorities.map((priority) => (
                                                            <SelectItem key={priority.id} value={priority.id}>
                                                                <div className="flex items-center gap-2">
                                                                    <div
                                                                        className="h-3 w-3 rounded-full"
                                                                        style={{ backgroundColor: priority.color || '#ccc' }}
                                                                    />
                                                                    <span>{priority.name}</span>
                                                                    {priority.response_time_hours ? (
                                                                        <span className="text-xs text-muted-foreground">
                                                                            ({priority.response_time_hours}س SLA)
                                                                        </span>
                                                                    ) : (
                                                                        <span className="flex items-center gap-1 text-xs text-amber-600">
                                                                            <AlertTriangle className="h-3 w-3" />
                                                                            <span>لا يوجد SLA</span>
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                {/* Impact Preview for selected priority */}
                                                {selectedPriority && (
                                                    <div className="mt-2 p-2 rounded-md bg-muted text-xs">
                                                        <strong>التأثير:</strong> سيكون للتذاكر الجديدة{' '}
                                                        {selectedPriority.response_time_hours ? (
                                                            <span className="text-green-600 font-medium">
                                                                {selectedPriority.response_time_hours} ساعات استجابة SLA
                                                            </span>
                                                        ) : (
                                                            <span className="text-amber-600 font-medium">
                                                                بدون موعد نهائي لاتفاقية مستوى الخدمة (قم بالتكوين في إعدادات الأولوية)
                                                            </span>
                                                        )}
                                                        {selectedPriority.resolution_time_hours && (
                                                            <span> و {selectedPriority.resolution_time_hours} ساعات هدف الحل</span>
                                                        )}
                                                    </div>
                                                )}
                                                <FormMessage />
                                            </FormItem>
                                        )
                                    }}
                                />

                                <FormField
                                    control={form.control}
                                    name="default_team_id"
                                    render={({ field }) => {
                                        const selectedTeam = teams.find(t => t.id === field.value)
                                        return (
                                            <FormItem>
                                                <FormLabel>الفريق الافتراضي</FormLabel>
                                                <Select
                                                    onValueChange={field.onChange}
                                                    defaultValue={field.value || undefined}
                                                >
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="اختر الفريق الافتراضي (اختياري)" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="none">لا يوجد فريق افتراضي</SelectItem>
                                                        {teams.map((team) => (
                                                            <SelectItem key={team.id} value={team.id}>
                                                                {team.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                {/* Impact Preview for selected team */}
                                                {selectedTeam && (
                                                    <div className="mt-2 p-2 rounded-md bg-muted text-xs">
                                                        <strong>التأثير:</strong> سيتم{' '}
                                                        <span className="text-green-600 font-medium">
                                                            توجيه التذاكر الجديدة تلقائيًا إلى {selectedTeam.name}
                                                        </span>
                                                        {' '}وتعيينها عبر {selectedTeam.distribution_type || 'round_robin'}
                                                    </div>
                                                )}
                                                <FormMessage />
                                            </FormItem>
                                        )
                                    }}
                                />
                            </>
                        )}

                        {/* Phase 3: SLA Fields */}
                        <div className="col-span-1 md:col-span-2 border-t pt-4 mt-2">
                            <h4 className="text-sm font-medium mb-3">إعدادات SLA (اختياري)</h4>
                            <div className="grid grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="sla_response_hours"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>SLA الاستجابة (ساعات)</FormLabel>
                                            <FormControl>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    placeholder="24"
                                                    {...field}
                                                    value={field.value || ""}
                                                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                                                />
                                            </FormControl>
                                            <FormDescription>
                                                يتجاوز SLA الأولوية
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="sla_resolution_hours"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>SLA الحل (ساعات)</FormLabel>
                                            <FormControl>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    placeholder="72"
                                                    {...field}
                                                    value={field.value || ""}
                                                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                                                />
                                            </FormControl>
                                            <FormDescription>
                                                الوقت المطلوب لحل التذكرة
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        </div>

                        <FormField
                            control={form.control}
                            name="is_active"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2 flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                                    <FormControl>
                                        <Checkbox
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                    <div className="space-y-1 leading-none mr-2">
                                        <FormLabel>نشط</FormLabel>
                                        <FormDescription>
                                            الفئة متاحة لتعيين التذاكر
                                        </FormDescription>
                                    </div>
                                </FormItem>
                            )}
                        />

                        <DialogFooter className="col-span-1 md:col-span-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                                disabled={isLoading}
                            >
                                إلغاء
                            </Button>
                            <Button type="submit" disabled={isLoading}>
                                {isLoading ? "جاري الحفظ..." : "حفظ التغييرات"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
