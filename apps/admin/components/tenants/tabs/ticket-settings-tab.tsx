"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Save, Clock } from "lucide-react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"

import { Tenant } from "@/lib/types/tenant"
import { CreatePriorityModal } from "../create-priority-modal"
import { EditPriorityModal } from "../edit-priority-modal"
import { CreateCategoryModal } from "../create-category-modal"
import { EditCategoryModal } from "../edit-category-modal"
import { HierarchicalCategoriesView } from "../hierarchical-categories-view"

interface TenantPriority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours: number
    resolution_time_hours: number
    is_default: boolean
    created_at: string
}

interface TenantCategory {
    id: string
    name: string
    description: string
    parent_id: string | null
    parent_name: string | null
    is_active: boolean
    child_count: number
    ticket_count: number
    created_at: string
    default_priority_id?: string | null
    default_priority_name?: string | null
    default_team_id?: string | null
    default_team_name?: string | null
    priority_color?: string | null
    response_time_hours?: number | null
    resolution_time_hours?: number | null
    // Phase 3: Category-level SLA
    sla_response_hours?: number | null
    sla_resolution_hours?: number | null
    icon?: string | null
    section_code?: string | null
}

interface TicketSettingsTabProps {
    tenant: Tenant
}

// ... within TicketSettingsTab function ...
// ... in categoryColumns definition ...
const categoryColumns: ColumnDef<TenantCategory>[] = [
    {
        accessorKey: "name",
        header: "الاسم",
        cell: ({ row }) => (
            <div className="flex flex-col">
                <span className="font-medium">{row.original.name}</span>
                {row.original.parent_name && (
                    <span className="text-xs text-muted-foreground">
                        الأب: {row.original.parent_name}
                    </span>
                )}
            </div>
        ),
    },
    {
        accessorKey: "description",
        header: "الوصف",
        cell: ({ row }) => (
            <span className="text-sm truncate max-w-[200px]" title={row.original.description || ""}>
                {row.original.description || "-"}
            </span>
        ),
    },
    {
        header: "الأولوية الافتراضية",
        accessorKey: "default_priority_name",
        cell: ({ row }) => (row.original.default_priority_name ? (
            <Badge variant="outline">{row.original.default_priority_name}</Badge>
        ) : "-"),
    },
    {
        header: "الفريق الافتراضي",
        accessorKey: "default_team_name",
        cell: ({ row }) => (row.original.default_team_name ? (
            <Badge variant="outline">{row.original.default_team_name}</Badge>
        ) : "-"),
    },
    {
        header: "SLA",
        id: "sla",
        cell: ({ row }) => {
            const cat = row.original
            // Show category SLA if set, otherwise show priority SLA
            const responseHours = cat.sla_response_hours || cat.response_time_hours
            const resolutionHours = cat.sla_resolution_hours || cat.resolution_time_hours
            const isCategorySLA = cat.sla_response_hours || cat.sla_resolution_hours
            
            if (!responseHours && !resolutionHours) return "-"
            
            return (
                <div className={`flex flex-col gap-1 text-xs ${isCategorySLA ? '' : 'opacity-60'}`}>
                    {responseHours && (
                        <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{responseHours}س استجابة</span>
                        </div>
                    )}
                    {resolutionHours && (
                        <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{resolutionHours}س حل</span>
                        </div>
                    )}
                </div>
            )
        },
    },
    {
        accessorKey: "child_count",
        header: "الفئات الفرعية",
        cell: ({ row }) => row.original.child_count || 0,
    },
    {
        accessorKey: "ticket_count",
        header: "التذاكر",
        cell: ({ row }) => row.original.ticket_count || 0,
    },
    {
        accessorKey: "is_active",
        header: "الحالة",
        cell: ({ row }) => (
            <Badge variant={row.original.is_active ? "default" : "secondary"}>
                {row.original.is_active ? "نشط" : "غير نشط"}
            </Badge>
        ),
    },
]

const globalSettingsSchema = z.object({
    priority_mode: z.enum(['auto', 'semi_auto', 'manual']),
    require_category_selection: z.boolean(),
    show_sla_preview: z.boolean(),
    allow_customer_priority_selection: z.boolean(),
    auto_assign_on_create: z.boolean(),
})

type GlobalSettingsFormValues = z.infer<typeof globalSettingsSchema>

export function TicketSettingsTab({ tenant }: TicketSettingsTabProps) {
    const { toast } = useToast()
    const [priorities, setPriorities] = useState<TenantPriority[]>([])
    const [categories, setCategories] = useState<TenantCategory[]>([])
    const [loadingPriorities, setLoadingPriorities] = useState(true)
    const [loadingCategories, setLoadingCategories] = useState(true)

    // Modal states
    const [createPriorityOpen, setCreatePriorityOpen] = useState(false)
    const [editPriorityOpen, setEditPriorityOpen] = useState(false)
    const [selectedPriority, setSelectedPriority] = useState<TenantPriority | null>(null)
    const [createCategoryOpen, setCreateCategoryOpen] = useState(false)
    const [editCategoryOpen, setEditCategoryOpen] = useState(false)
    const [selectedCategory, setSelectedCategory] = useState<TenantCategory | null>(null)

    const [globalSettingsLoading, setGlobalSettingsLoading] = useState(false)

    const form = useForm<GlobalSettingsFormValues>({
        resolver: zodResolver(globalSettingsSchema),
        defaultValues: {
            priority_mode: 'auto',
            require_category_selection: true,
            show_sla_preview: true,
            allow_customer_priority_selection: false,
            auto_assign_on_create: true,
        }
    })

    const fetchPriorities = async () => {
        try {
            setLoadingPriorities(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/priorities`)
            if (!response.ok) throw new Error("فشل في جلب الأولويات")
            const data = await response.json()

            if (data.success && data.priorities) {
                setPriorities(data.priorities)
            } else {
                throw new Error(data.error || "فشل في جلب الأولويات")
            }
        } catch (error) {
            console.error("Error fetching priorities:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تحميل الأولويات",
                variant: "destructive",
            })
            setPriorities([])
        } finally {
            setLoadingPriorities(false)
        }
    }

    const fetchCategories = async () => {
        try {
            setLoadingCategories(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories`)
            if (!response.ok) throw new Error("فشل في جلب الفئات")
            const data = await response.json()

            if (data.success && data.categories) {
                setCategories(data.categories)
            } else {
                throw new Error(data.error || "فشل في جلب الفئات")
            }
        } catch (error) {
            console.error("Error fetching categories:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تحميل الفئات",
                variant: "destructive",
            })
            setCategories([])
        } finally {
            setLoadingCategories(false)
        }
    }

    // Fetch Global Settings
    useEffect(() => {
        const fetchGlobalSettings = async () => {
            try {
                const res = await fetch(`/api/admin/tenants/${tenant.id}/ticket-settings`)
                if (res.ok) {
                    const data = await res.json()
                    if (!data.error) {
                        form.reset({
                            priority_mode: data.priority_mode || 'auto',
                            require_category_selection: data.require_category_selection !== undefined ? data.require_category_selection : true,
                            show_sla_preview: data.show_sla_preview !== undefined ? data.show_sla_preview : true,
                            allow_customer_priority_selection: data.allow_customer_priority_selection !== undefined ? data.allow_customer_priority_selection : false,
                            auto_assign_on_create: data.auto_assign_on_create !== undefined ? data.auto_assign_on_create : true,
                        })
                    }
                }
            } catch (e) {
                console.error("Failed to fetch ticket settings", e)
            }
        }
        fetchGlobalSettings()
        fetchPriorities()
        fetchCategories()
    }, [tenant.id, form])

    const onGlobalSubmit = async (data: GlobalSettingsFormValues) => {
        try {
            setGlobalSettingsLoading(true)
            const res = await fetch(`/api/admin/tenants/${tenant.id}/ticket-settings`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            })

            const result = await res.json()

            if (!res.ok || result.error) {
                throw new Error(result.error || "فشل في تحديث الإعدادات")
            }

            toast({ title: "تم بنجاح", description: "تم تحديث الإعدادات العامة بنجاح", variant: "success" })
        } catch (e) {
            console.error("Error updating global settings:", e)
            toast({ title: "خطأ", description: "فشل في تحديث الإعدادات", variant: "destructive" })
        } finally {
            setGlobalSettingsLoading(false)
        }
    }

    const handleDeletePriority = async (priorityId: string) => {
        if (!confirm("هل أنت متأكد أنك تريد حذف هذه الأولوية؟")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/priorities/${priorityId}`, {
                method: "DELETE",
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل في حذف الأولوية")
            }

            toast({
                title: "تم بنجاح",
                description: "تم حذف الأولوية بنجاح",
                variant: "success",
            })
            fetchPriorities()
        } catch (error) {
            console.error("Error deleting priority:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في حذف الأولوية",
                variant: "destructive",
            })
        }
    }

    const handleDeleteCategory = async (categoryId: string) => {
        if (!confirm("هل أنت متأكد أنك تريد حذف هذه الفئة؟")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories/${categoryId}`, {
                method: "DELETE",
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل في حذف الفئة")
            }

            toast({
                title: "تم بنجاح",
                description: "تم حذف الفئة بنجاح",
                variant: "success",
            })
            fetchCategories()
        } catch (error) {
            console.error("Error deleting category:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في حذف الفئة",
                variant: "destructive",
            })
        }
    }

    const priorityColumns: ColumnDef<TenantPriority>[] = [

        {
            accessorKey: "level",
            header: "المستوى",
            cell: ({ row }) => (
                <div className="font-medium">المستوى {row.original.level}</div>
            ),
        },
        {
            accessorKey: "name",
            header: "الاسم",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: row.original.color }}
                    />
                    <span className="font-medium">{row.original.name}</span>
                    {row.original.is_default && (
                        <Badge variant="secondary" className="text-xs">افتراضي</Badge>
                    )}
                </div>
            ),
        },
        {
            accessorKey: "response_time_hours",
            header: "وقت استجابة SLA",
            cell: ({ row }) => (
                <span>{row.original.response_time_hours} ساعة</span>
            ),
        },
        {
            accessorKey: "resolution_time_hours",
            header: "وقت حل SLA",
            cell: ({ row }) => (
                <span>{row.original.resolution_time_hours} ساعة</span>
            ),
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const priority = row.original

                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">فتح القائمة</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>الإجراءات</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(priority.id)}>
                                نسخ المعرف
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => {
                                setSelectedPriority(priority)
                                setEditPriorityOpen(true)
                            }}>
                                تعديل الأولوية
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                className="text-red-600"
                                onClick={() => handleDeletePriority(priority.id)}
                            >
                                حذف الأولوية
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        },
    ]

    const categoryColumns: ColumnDef<TenantCategory>[] = [
        {
            accessorKey: "name",
            header: "Name",
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-medium">{row.original.name}</span>
                    {row.original.parent_name && (
                        <span className="text-xs text-muted-foreground">
                            Parent: {row.original.parent_name}
                        </span>
                    )}
                </div>
            ),
        },
        {
            accessorKey: "description",
            header: "Description",
            cell: ({ row }) => (
                <span className="text-sm">{row.original.description || "-"}</span>
            ),
        },
        {
            accessorKey: "child_count",
            header: "Subcategories",
            cell: ({ row }) => row.original.child_count || 0,
        },
        {
            accessorKey: "ticket_count",
            header: "Tickets",
            cell: ({ row }) => row.original.ticket_count || 0,
        },
        {
            accessorKey: "is_active",
            header: "Status",
            cell: ({ row }) => (
                <Badge variant={row.original.is_active ? "default" : "secondary"}>
                    {row.original.is_active ? "Active" : "Inactive"}
                </Badge>
            ),
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const category = row.original

                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">فتح القائمة</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>الإجراءات</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(category.id)}>
                                نسخ المعرف
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => {
                                setSelectedCategory(category)
                                setEditCategoryOpen(true)
                            }}>
                                تعديل الفئة
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                className="text-red-600"
                                onClick={() => handleDeleteCategory(category.id)}
                            >
                                حذف الفئة
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        },
    ]

    return (
        <div className="space-y-4">
            <Tabs defaultValue="priorities" className="space-y-4">
                <TabsList>
                    <TabsTrigger value="priorities">الأولويات و SLA</TabsTrigger>
                    <TabsTrigger value="categories">الفئات</TabsTrigger>
                    <TabsTrigger value="general">التكوين العام</TabsTrigger>
                </TabsList>

                <TabsContent value="priorities">
                    <Card>
                        <CardHeader>
                            <div className="flex justify-between items-center">
                                <div>
                                    <CardTitle>أولويات التذاكر ({priorities.length})</CardTitle>
                                    <CardDescription>
                                        تحديد مستويات الأولوية وأوقات استجابة SLA الخاصة بها.
                                    </CardDescription>
                                </div>
                                <Button onClick={() => setCreatePriorityOpen(true)}>
                                    <Plus className="ml-2 h-4 w-4" />
                                    إنشاء أولوية
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <DataTable
                                columns={priorityColumns}
                                data={priorities}
                                searchKey="name"
                                loading={loadingPriorities}
                            />
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="categories">
                    <Card>
                        <CardHeader>
                            <div className="flex justify-between items-center">
                                <div>
                                    <CardTitle>فئات التذاكر ({categories.length})</CardTitle>
                                    <CardDescription>
                                        تنظيم التذاكر في فئات هرمية.
                                    </CardDescription>
                                </div>
                                <Button onClick={() => setCreateCategoryOpen(true)}>
                                    <Plus className="ml-2 h-4 w-4" />
                                    إنشاء فئة
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <HierarchicalCategoriesView
                                categories={categories}
                                onEdit={(category) => {
                                    setSelectedCategory(category)
                                    setEditCategoryOpen(true)
                                }}
                                onDelete={handleDeleteCategory}
                                loading={loadingCategories}
                            />
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="general">
                    <Card>
                        <CardHeader>
                            <CardTitle>تكوين التذكرة العام</CardTitle>
                            <CardDescription>تكوين كيفية إنشاء التذاكر وتعيينها بشكل عام.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Form {...form}>
                                <form onSubmit={form.handleSubmit(onGlobalSubmit)} className="space-y-6">

                                    <FormField
                                        control={form.control}
                                        name="priority_mode"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>وضع تعيين الأولوية</FormLabel>
                                                <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="اختر الوضع" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="auto">تلقائي (بناءً على الفئة الفرعية)</SelectItem>
                                                        <SelectItem value="semi_auto">شبه تلقائي (اقتراح مع تجاوز)</SelectItem>
                                                        <SelectItem value="manual">مطلوب اختيار يدوي</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                {/* Declarative Impact Preview */}
                                                <div className="mt-2 p-3 rounded-md bg-muted text-sm">
                                                    <strong className="text-foreground">ماذا سيحدث:</strong>
                                                    {field.value === 'auto' && (
                                                        <ul className="list-disc list-inside mt-1 text-muted-foreground space-y-1">
                                                            <li>تكون الأولوية <strong className="text-foreground">مخفية</strong> في نموذج العميل</li>
                                                            <li>يتم تعيين الأولوية <strong className="text-foreground">تلقائيًا</strong> بناءً على الفئة الفرعية المحددة</li>
                                                            <li>يتم حساب الموعد النهائي لاتفاقية مستوى الخدمة (SLA) فور إنشاء التذكرة</li>
                                                            <li>يرى العملاء فقط وقت الاستجابة المتوقع (إذا تم تمكين المعاينة)</li>
                                                        </ul>
                                                    )}
                                                    {field.value === 'semi_auto' && (
                                                        <ul className="list-disc list-inside mt-1 text-muted-foreground space-y-1">
                                                            <li>يتم <strong className="text-foreground">اقتراح</strong> الأولوية بناءً على الفئة الفرعية</li>
                                                            <li>يمكن للوكلاء <strong className="text-foreground">تجاوز</strong> الأولوية المقترحة</li>
                                                            <li>يرى العملاء الأولوية المقترحة (للقراءة فقط ما لم يُسمح بالتجاوز)</li>
                                                            <li>مثالي لتحديد الأولويات الموجه مع تجاوز الخبراء</li>
                                                        </ul>
                                                    )}
                                                    {field.value === 'manual' && (
                                                        <ul className="list-disc list-inside mt-1 text-muted-foreground space-y-1">
                                                            <li>يجب <strong className="text-foreground">اختيار</strong> الأولوية من قبل المستخدم/الوكيل</li>
                                                            <li>لا يوجد تعيين تلقائي للأولوية من الفئة الفرعية</li>
                                                            <li>تحكم كامل ولكن يتطلب فرزًا يدويًا</li>
                                                            <li>خطر أعلى من تحديد الأولويات غير المتسق</li>
                                                        </ul>
                                                    )}
                                                </div>
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="require_category_selection"
                                        render={({ field }) => (
                                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                                <div className="space-y-0.5">
                                                    <FormLabel>طلب اختيار الفئة</FormLabel>
                                                    <FormDescription>إجبار المستخدمين/الوكلاء على اختيار فئة عند إنشاء تذكرة.</FormDescription>
                                                </div>
                                                <FormControl>
                                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="allow_customer_priority_selection"
                                        render={({ field }) => (
                                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                                <div className="space-y-0.5">
                                                    <FormLabel>السماح للعميل باختيار الأولوية</FormLabel>
                                                    <FormDescription>إذا تم التمكين، يمكن للعملاء اختيار الأولوية (مثل: عالية، منخفضة) عند تقديم التذاكر.</FormDescription>
                                                </div>
                                                <FormControl>
                                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="auto_assign_on_create"
                                        render={({ field }) => (
                                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                                <div className="space-y-0.5">
                                                    <FormLabel>تعيين تلقائي عند الإنشاء</FormLabel>
                                                    <FormDescription>تشغيل قواعد التعيين تلقائيًا عند إنشاء تذكرة.</FormDescription>
                                                </div>
                                                <FormControl>
                                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />

                                    <div className="flex justify-end">
                                        <Button type="submit" disabled={globalSettingsLoading}>
                                            {globalSettingsLoading ? "جاري الحفظ..." : <><Save className="ml-2 h-4 w-4" /> حفظ التكوين</>}
                                        </Button>
                                    </div>
                                </form>
                            </Form>
                        </CardContent>
                    </Card>
                </TabsContent>

            </Tabs>

            {/* Modals */}
            <CreatePriorityModal
                tenant={tenant}
                open={createPriorityOpen}
                onOpenChange={setCreatePriorityOpen}
                onSuccess={fetchPriorities}
            />
            <EditPriorityModal
                tenant={tenant}
                priority={selectedPriority}
                open={editPriorityOpen}
                onOpenChange={setEditPriorityOpen}
                onSuccess={fetchPriorities}
            />
            <CreateCategoryModal
                tenant={tenant}
                open={createCategoryOpen}
                onOpenChange={setCreateCategoryOpen}
                onSuccess={fetchCategories}
                categories={categories}
            />
            <EditCategoryModal
                tenant={tenant}
                category={selectedCategory}
                open={editCategoryOpen}
                onOpenChange={setEditCategoryOpen}
                onSuccess={fetchCategories}
                categories={categories}
            />
        </div>
    )
}
