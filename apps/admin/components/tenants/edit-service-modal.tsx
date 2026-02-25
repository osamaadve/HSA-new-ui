"use client"

import { useState, useEffect } from "react"
import { useForm, useFieldArray, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2, Plus, X, Image, Star, Video, Trash2 } from "lucide-react"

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
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const SECTION_CODES = [
    { value: "traffic", label: "المرور والنقل" },
    { value: "civil_id", label: "الأحوال المدنية" },
    { value: "real_estate", label: "العقارات والمساحة" },
    { value: "labor", label: "العمل والشؤون الاجتماعية" },
    { value: "health", label: "الصحة" },
    { value: "education", label: "التعليم" },
    { value: "commerce", label: "التجارة والصناعة" },
    { value: "general", label: "خدمات عامة" },
]

const formSchema = z.object({
    section_code: z.string().min(2).max(20).optional(),
    section_name_ar: z.string().min(2).max(100).optional(),
    service_name_ar: z.string().min(2).max(200).optional(),
    description_ar: z.string().optional().nullable(),
    agency_name_ar: z.string().max(200).optional().nullable(),
    conditions: z.array(z.object({ value: z.string() })).default([]),
    required_documents: z.array(z.object({ value: z.string() })).default([]),
    fees_text: z.string().max(100).optional().nullable(),
    fees_amount: z.coerce.number().int().optional().nullable(),
    duration_text: z.string().max(100).optional().nullable(),
    duration_hours: z.coerce.number().int().optional().nullable(),
    workflow: z.array(z.object({
        step: z.coerce.number(),
        text: z.string()
    })).default([]),
    legal_reference: z.string().optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    is_active: z.boolean().optional(),
    // Media fields
    thumbnail_url: z.string().url().optional().nullable().or(z.literal("")),
    images: z.array(z.object({
        url: z.string().url(),
        alt_ar: z.string().optional(),
        alt_en: z.string().optional(),
        order: z.coerce.number().optional()
    })).default([]),
    video_url: z.string().url().optional().nullable().or(z.literal("")),
    gallery_enabled: z.boolean().optional(),
    is_featured: z.boolean().optional(),
})

type FormValues = z.infer<typeof formSchema>

interface ServiceCatalogEntry {
    id: string
    section_code: string
    section_name_ar: string
    service_name_ar: string
    description_ar: string | null
    agency_name_ar: string | null
    conditions: string[]
    required_documents: string[]
    fees_text: string | null
    fees_amount: number | null
    duration_text: string | null
    duration_hours: number | null
    workflow: { step: number; text: string }[]
    legal_reference: string | null
    category_id: string | null
    is_active: boolean
    // Media fields
    thumbnail_url?: string | null
    images?: { url: string; alt_ar?: string; alt_en?: string; order?: number }[]
    video_url?: string | null
    gallery_enabled?: boolean
    is_featured?: boolean
}

interface Category {
    id: string
    name: string
}

interface EditServiceModalProps {
    tenantId: string
    service: ServiceCatalogEntry
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function EditServiceModal({
    tenantId,
    service,
    open,
    onOpenChange,
    onSuccess,
}: EditServiceModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [categories, setCategories] = useState<Category[]>([])

    // Transform arrays to form format
    const transformToFormValues = (svc: ServiceCatalogEntry): FormValues => ({
        section_code: svc.section_code,
        section_name_ar: svc.section_name_ar,
        service_name_ar: svc.service_name_ar,
        description_ar: svc.description_ar || "",
        agency_name_ar: svc.agency_name_ar || "",
        conditions: (svc.conditions || []).map(v => ({ value: v })),
        required_documents: (svc.required_documents || []).map(v => ({ value: v })),
        fees_text: svc.fees_text || "",
        fees_amount: svc.fees_amount,
        duration_text: svc.duration_text || "",
        duration_hours: svc.duration_hours,
        workflow: svc.workflow || [],
        legal_reference: svc.legal_reference || "",
        category_id: svc.category_id,
        is_active: svc.is_active,
        // Media fields
        thumbnail_url: svc.thumbnail_url || "",
        images: (svc.images || []).map((img, idx) => ({ ...img, order: img.order || idx + 1 })),
        video_url: svc.video_url || "",
        gallery_enabled: svc.gallery_enabled ?? true,
        is_featured: svc.is_featured ?? false,
    })

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema) as Resolver<FormValues>,
        defaultValues: transformToFormValues(service),
    })

    const { fields: conditionFields, append: appendCondition, remove: removeCondition } = useFieldArray({
        control: form.control,
        name: "conditions"
    })

    const { fields: documentFields, append: appendDocument, remove: removeDocument } = useFieldArray({
        control: form.control,
        name: "required_documents"
    })

    const { fields: workflowFields, append: appendWorkflow, remove: removeWorkflow } = useFieldArray({
        control: form.control,
        name: "workflow"
    })

    const { fields: imageFields, append: appendImage, remove: removeImage } = useFieldArray({
        control: form.control,
        name: "images"
    })

    // Reset form when service changes
    useEffect(() => {
        form.reset(transformToFormValues(service))
    }, [service, form])

    // Fetch categories for linking
    useEffect(() => {
        const fetchCategories = async () => {
            try {
                const response = await fetch(`/api/admin/tenants/${tenantId}/categories`)
                if (response.ok) {
                    const data = await response.json()
                    if (data.categories) {
                        setCategories(data.categories)
                    }
                }
            } catch (error) {
                console.error("Failed to fetch categories:", error)
            }
        }
        if (open) {
            fetchCategories()
        }
    }, [tenantId, open])

    const handleSectionCodeChange = (value: string) => {
        form.setValue("section_code", value)
        const section = SECTION_CODES.find(s => s.value === value)
        if (section) {
            form.setValue("section_name_ar", section.label)
        }
    }

    const onSubmit = async (values: FormValues) => {
        try {
            setLoading(true)

            // Transform arrays from {value: string}[] to string[]
            const payload = {
                ...values,
                conditions: values.conditions.map(c => c.value).filter(v => v.trim()),
                required_documents: values.required_documents.map(d => d.value).filter(v => v.trim()),
                workflow: values.workflow.filter(w => w.text.trim()),
            }

            const response = await fetch(
                `/api/admin/tenants/${tenantId}/services/${service.id}`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                }
            )

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل في تحديث الخدمة")
            }

            toast({
                title: "تم التحديث",
                description: "تم تحديث الخدمة بنجاح",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "Operation failed",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh]">
                <DialogHeader>
                    <DialogTitle>تعديل الخدمة</DialogTitle>
                    <DialogDescription>
                        تعديل بيانات الخدمة "{service.service_name_ar}"
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <ScrollArea className="h-[60vh] pl-4">
                            <Tabs defaultValue="basic" className="w-full">
                                <TabsList className="grid w-full grid-cols-5 mb-4">
                                    <TabsTrigger value="basic">أساسي</TabsTrigger>
                                    <TabsTrigger value="requirements">المتطلبات</TabsTrigger>
                                    <TabsTrigger value="fees">الرسوم والمدة</TabsTrigger>
                                    <TabsTrigger value="workflow">الإجراءات</TabsTrigger>
                                    <TabsTrigger value="media">الوسائط</TabsTrigger>
                                </TabsList>

                                <TabsContent value="basic" className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name="section_code"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>القسم</FormLabel>
                                                    <Select onValueChange={handleSectionCodeChange} value={field.value ?? ""}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="اختر القسم" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            {SECTION_CODES.map(s => (
                                                                <SelectItem key={s.value} value={s.value}>
                                                                    {s.label}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="section_name_ar"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>اسم القسم</FormLabel>
                                                    <FormControl>
                                                        <Input {...field} value={field.value || ""} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>

                                    <FormField
                                        control={form.control}
                                        name="service_name_ar"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>اسم الخدمة</FormLabel>
                                                <FormControl>
                                                    <Input {...field} value={field.value || ""} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="description_ar"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>الوصف</FormLabel>
                                                <FormControl>
                                                    <Textarea
                                                        className="min-h-[100px]"
                                                        {...field}
                                                        value={field.value || ""}
                                                    />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="agency_name_ar"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>الجهة المسؤولة</FormLabel>
                                                <FormControl>
                                                    <Input {...field} value={field.value || ""} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="category_id"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>الفئة المرتبطة</FormLabel>
                                                <Select 
                                                    onValueChange={(val) => field.onChange(val === "none" ? null : val)} 
                                                    value={field.value ?? "none"}
                                                >
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="اختر الفئة" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="none">بدون فئة</SelectItem>
                                                        {categories.map(cat => (
                                                            <SelectItem key={cat.id} value={cat.id}>
                                                                {cat.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </TabsContent>

                                <TabsContent value="requirements" className="space-y-4">
                                    <div>
                                        <FormLabel>الشروط</FormLabel>
                                        <FormDescription className="mb-2">
                                            شروط الحصول على الخدمة
                                        </FormDescription>
                                        {conditionFields.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2">
                                                <Input
                                                    {...form.register(`conditions.${index}.value`)}
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeCondition(index)}
                                                >
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => appendCondition({ value: "" })}
                                        >
                                            <Plus className="h-4 w-4 ml-2" />
                                            إضافة شرط
                                        </Button>
                                    </div>

                                    <div>
                                        <FormLabel>الوثائق المطلوبة</FormLabel>
                                        <FormDescription className="mb-2">
                                            المستندات اللازمة لتقديم الطلب
                                        </FormDescription>
                                        {documentFields.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2">
                                                <Input
                                                    {...form.register(`required_documents.${index}.value`)}
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeDocument(index)}
                                                >
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => appendDocument({ value: "" })}
                                        >
                                            <Plus className="h-4 w-4 ml-2" />
                                            إضافة وثيقة
                                        </Button>
                                    </div>
                                </TabsContent>

                                <TabsContent value="fees" className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name="fees_text"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>الرسوم (نص)</FormLabel>
                                                    <FormControl>
                                                        <Input {...field} value={field.value || ""} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="fees_amount"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>المبلغ (رقمي)</FormLabel>
                                                    <FormControl>
                                                        <Input
                                                            type="number"
                                                            min={0}
                                                            {...field}
                                                            value={field.value || ""}
                                                            onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                                                        />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name="duration_text"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>المدة (نص)</FormLabel>
                                                    <FormControl>
                                                        <Input {...field} value={field.value || ""} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="duration_hours"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>المدة (ساعات)</FormLabel>
                                                    <FormControl>
                                                        <Input
                                                            type="number"
                                                            min={0}
                                                            {...field}
                                                            value={field.value || ""}
                                                            onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                                                        />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>

                                    <FormField
                                        control={form.control}
                                        name="legal_reference"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>المرجع القانوني</FormLabel>
                                                <FormControl>
                                                    <Input {...field} value={field.value || ""} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </TabsContent>

                                <TabsContent value="workflow" className="space-y-4">
                                    <div>
                                        <FormLabel>خطوات الإجراء</FormLabel>
                                        <FormDescription className="mb-2">
                                            الخطوات المطلوبة لإتمام الخدمة بالترتيب
                                        </FormDescription>
                                        {workflowFields.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2">
                                                <span className="w-8 text-center text-muted-foreground">
                                                    {index + 1}
                                                </span>
                                                <Input
                                                    {...form.register(`workflow.${index}.text`)}
                                                />
                                                <input
                                                    type="hidden"
                                                    {...form.register(`workflow.${index}.step`, { valueAsNumber: true })}
                                                    value={index + 1}
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeWorkflow(index)}
                                                >
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => appendWorkflow({ step: workflowFields.length + 1, text: "" })}
                                        >
                                            <Plus className="h-4 w-4 ml-2" />
                                            إضافة خطوة
                                        </Button>
                                    </div>

                                    <FormField
                                        control={form.control}
                                        name="is_active"
                                        render={({ field }) => (
                                            <FormItem className="flex items-center justify-between rounded-lg border p-3">
                                                <div className="space-y-0.5">
                                                    <FormLabel>نشط</FormLabel>
                                                    <FormDescription>
                                                        هل هذه الخدمة متاحة للعرض؟
                                                    </FormDescription>
                                                </div>
                                                <FormControl>
                                                    <Switch
                                                        checked={field.value}
                                                        onCheckedChange={field.onChange}
                                                    />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />
                                </TabsContent>

                                <TabsContent value="media" className="space-y-4">
                                    <FormField
                                        control={form.control}
                                        name="thumbnail_url"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>صورة مصغرة</FormLabel>
                                                <FormControl>
                                                    <div className="flex gap-2">
                                                        <Input
                                                            placeholder="https://example.com/image.jpg"
                                                            {...field}
                                                            value={field.value || ""}
                                                        />
                                                        {field.value && (
                                                            <img
                                                                src={field.value}
                                                                alt="Thumbnail preview"
                                                                className="h-10 w-10 rounded object-cover"
                                                                onError={(e) => (e.currentTarget.style.display = 'none')}
                                                            />
                                                        )}
                                                    </div>
                                                </FormControl>
                                                <FormDescription>رابط الصورة المصغرة للعرض في القوائم</FormDescription>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <div>
                                        <FormLabel className="flex items-center gap-2">
                                            <Image className="h-4 w-4" />
                                            معرض الصور
                                        </FormLabel>
                                        <FormDescription className="mb-2">
                                            أضف صور إضافية للخدمة
                                        </FormDescription>
                                        {imageFields.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2 p-2 border rounded">
                                                <span className="text-muted-foreground text-sm w-6">{index + 1}</span>
                                                <Input
                                                    {...form.register(`images.${index}.url`)}
                                                    placeholder="رابط الصورة"
                                                    className="flex-1"
                                                />
                                                <Input
                                                    {...form.register(`images.${index}.alt_ar`)}
                                                    placeholder="وصف الصورة"
                                                    className="w-32"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeImage(index)}
                                                >
                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => appendImage({ url: "", alt_ar: "", order: imageFields.length + 1 })}
                                        >
                                            <Plus className="h-4 w-4 ml-2" />
                                            إضافة صورة
                                        </Button>
                                    </div>

                                    <FormField
                                        control={form.control}
                                        name="video_url"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="flex items-center gap-2">
                                                    <Video className="h-4 w-4" />
                                                    رابط الفيديو
                                                </FormLabel>
                                                <FormControl>
                                                    <Input
                                                        placeholder="https://youtube.com/watch?v=..."
                                                        {...field}
                                                        value={field.value || ""}
                                                    />
                                                </FormControl>
                                                <FormDescription>رابط فيديو يوتيوب أو فيميو</FormDescription>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name="gallery_enabled"
                                            render={({ field }) => (
                                                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                                                    <div className="space-y-0.5">
                                                        <FormLabel>تفعيل المعرض</FormLabel>
                                                        <FormDescription>
                                                            عرض الصور في صفحة الخدمة
                                                        </FormDescription>
                                                    </div>
                                                    <FormControl>
                                                        <Switch
                                                            checked={field.value}
                                                            onCheckedChange={field.onChange}
                                                        />
                                                    </FormControl>
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="is_featured"
                                            render={({ field }) => (
                                                <FormItem className="flex items-center justify-between rounded-lg border p-3 border-amber-200 bg-amber-50/50">
                                                    <div className="space-y-0.5">
                                                        <FormLabel className="flex items-center gap-2">
                                                            <Star className="h-4 w-4 text-amber-500" />
                                                            خدمة مميزة
                                                        </FormLabel>
                                                        <FormDescription>
                                                            عرض في الصفحة الرئيسية
                                                        </FormDescription>
                                                    </div>
                                                    <FormControl>
                                                        <Switch
                                                            checked={field.value}
                                                            onCheckedChange={field.onChange}
                                                        />
                                                    </FormControl>
                                                </FormItem>
                                            )}
                                        />
                                    </div>
                                </TabsContent>
                            </Tabs>
                        </ScrollArea>

                        <DialogFooter className="mt-4">
                            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                إلغاء
                            </Button>
                            <Button type="submit" disabled={loading}>
                                {loading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                حفظ التغييرات
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
