"use client"

import { useState, useEffect } from "react"
import { useForm, useFieldArray, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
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
import {
    updateServiceSchema,
    serviceToFormValues,
    formValuesToPayload,
    type UpdateServiceFormValues,
    type ServiceCatalogEntry,
    type SectionOption,
    type Category,
} from "@/lib/validations/service-catalog"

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
    const [availableSections, setAvailableSections] = useState<SectionOption[]>([])

    const form = useForm<UpdateServiceFormValues>({
        resolver: zodResolver(updateServiceSchema) as Resolver<UpdateServiceFormValues>,
        defaultValues: serviceToFormValues(service),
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
        form.reset(serviceToFormValues(service))
    }, [service, form])

    // Fetch categories and sections for linking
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
        
        const fetchSections = async () => {
            try {
                const response = await fetch(`/api/admin/tenants/${tenantId}/services`)
                if (response.ok) {
                    const data = await response.json()
                    if (data.success && data.data) {
                        // Derive unique sections from services
                        const sectionsMap = new Map<string, string>()
                        data.data.forEach((svc: { section_code: string; section_name_ar: string }) => {
                            if (!sectionsMap.has(svc.section_code)) {
                                sectionsMap.set(svc.section_code, svc.section_name_ar)
                            }
                        })
                        setAvailableSections(
                            Array.from(sectionsMap.entries()).map(([value, label]) => ({ value, label }))
                        )
                    }
                }
            } catch (error) {
                console.error("Failed to fetch sections:", error)
            }
        }
        
        if (open) {
            fetchCategories()
            fetchSections()
        }
    }, [tenantId, open])

    const handleSectionCodeChange = (value: string) => {
        form.setValue("section_code", value)
        const section = availableSections.find(s => s.value === value)
        if (section) {
            form.setValue("section_name_ar", section.label)
        }
    }

    const onSubmit = async (values: UpdateServiceFormValues) => {
        try {
            setLoading(true)

            // Transform form values to API payload
            const payload = formValuesToPayload(values)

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
                        تعديل بيانات الخدمة &quot;{service.service_name_ar}&quot;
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
                                                            {availableSections.map(s => (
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
