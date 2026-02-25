"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangle, Loader2, FolderTree, Folder } from "lucide-react"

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

const createCategorySchema = z.object({
    name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل").max(100),
    description: z.string().optional(),
    category_type: z.enum(["root", "subcategory"]),
    parent_id: z.string().uuid("فئة أب غير صالحة").optional().nullable(),
    is_active: z.boolean(),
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

type CreateCategoryFormValues = z.infer<typeof createCategorySchema>

interface CreateCategoryModalProps {
    tenant: Tenant
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    categories: Array<{ id: string; name: string; parent_name?: string | null }>
}

export function CreateCategoryModal({
    tenant,
    open,
    onOpenChange,
    onSuccess,
    categories,
}: CreateCategoryModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)
    const [priorities, setPriorities] = useState<Array<{ id: string; name: string; color?: string; response_time_hours?: number; resolution_time_hours?: number }>>([])
    const [teams, setTeams] = useState<Array<{ id: string; name: string; distribution_type?: string }>>([])

    const form = useForm<CreateCategoryFormValues>({
        resolver: zodResolver(createCategorySchema),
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

    const onSubmit = async (data: CreateCategoryFormValues) => {
        try {
            setIsLoading(true)

            // Clean up values for submission
            const payload = {
                name: data.name,
                description: data.description,
                // If root category, parent_id should be null
                parent_id: data.category_type === 'root' ? null : data.parent_id,
                is_active: data.is_active,
                // Root categories don't need priority/team
                default_priority_id: data.category_type === 'root' ? null : data.default_priority_id,
                default_team_id: data.category_type === 'root' ? null : (data.default_team_id === 'none' ? null : data.default_team_id),
                // Phase 3: SLA fields
                sla_response_hours: data.sla_response_hours || null,
                sla_resolution_hours: data.sla_resolution_hours || null,
                icon: data.icon || null,
                section_code: data.section_code || null,
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to create category")
            }

            toast({
                title: "تم بنجاح",
                description: "تم إنشاء الفئة بنجاح",
            })

            form.reset()
            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error creating category:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في إنشاء الفئة",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    // Only show root categories or categories without parents as potential parents
    const availableParents = categories.filter((cat) => !cat.parent_name)

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>إنشاء فئة جديدة</DialogTitle>
                    <DialogDescription>
                        إضافة فئة تذاكر جديدة إلى {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
                                    <FormLabel>الاسم *</FormLabel>
                                    <FormControl>
                                        <Input placeholder="مثال: مشكلة تقنية، فواتير" {...field} />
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
                                        <Textarea
                                            placeholder="وصف مختصر لهذه الفئة"
                                            rows={3}
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Category Type Toggle - Explicit choice between Root and Subcategory */}
                        <FormField
                            control={form.control}
                            name="category_type"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2 space-y-3">
                                    <FormLabel>نوع الفئة *</FormLabel>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={(value) => {
                                                field.onChange(value)
                                                // Reset parent when switching to root
                                                if (value === 'root') {
                                                    form.setValue('parent_id', null)
                                                    form.setValue('default_priority_id', null)
                                                    form.setValue('default_team_id', null)
                                                }
                                            }}
                                            defaultValue={field.value}
                                            className="grid grid-cols-2 gap-4"
                                        >
                                            <div>
                                                <RadioGroupItem
                                                    value="root"
                                                    id="root"
                                                    className="peer sr-only"
                                                />
                                                <Label
                                                    htmlFor="root"
                                                    className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                                >
                                                    <Folder className="mb-2 h-6 w-6" />
                                                    <span className="text-sm font-medium">فئة رئيسية</span>
                                                    <span className="text-xs text-muted-foreground text-center mt-1">
                                                        فئة عليا تحتوي على فئات فرعية
                                                    </span>
                                                </Label>
                                            </div>
                                            <div>
                                                <RadioGroupItem
                                                    value="subcategory"
                                                    id="subcategory"
                                                    className="peer sr-only"
                                                />
                                                <Label
                                                    htmlFor="subcategory"
                                                    className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                                >
                                                    <FolderTree className="mb-2 h-6 w-6" />
                                                    <span className="text-sm font-medium">فئة فرعية</span>
                                                    <span className="text-xs text-muted-foreground text-center mt-1">
                                                        تحت فئة رئيسية مع أولوية تلقائية و SLA
                                                    </span>
                                                </Label>
                                            </div>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Show Parent selector and Priority/Team only for subcategories */}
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
                                                defaultValue={field.value || undefined}
                                            >
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="اختر الفئة الأب" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {availableParents.map((category) => (
                                                        <SelectItem key={category.id} value={category.id}>
                                                            {category.name}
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
                                                        <strong>التأثير:</strong> سيكون للتذاكر{' '}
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
                                                            توجيه التذاكر تلقائيًا إلى {selectedTeam.name}
                                                        </span>
                                                        {' '}وتعيينها عبر {selectedTeam.distribution_type || 'round_robin'}
                                                    </div>
                                                )}
                                                {!selectedTeam && field.value !== 'none' && !field.value && (
                                                    <div className="mt-2 p-2 rounded-md bg-muted text-xs text-muted-foreground">
                                                        <strong>ملاحظة:</strong> بدون فريق افتراضي، ستتطلب التذاكر تعيين يدوي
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
                                {isLoading ? "جاري الإنشاء..." : "إنشاء فئة"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
