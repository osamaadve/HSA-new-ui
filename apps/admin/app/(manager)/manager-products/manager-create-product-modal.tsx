"use client"

import { useState } from "react"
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

const formSchema = z.object({
    name_ar: z.string().min(2, "الاسم العربي مطلوب").max(200),
    name_en: z.string().max(200).optional().nullable(),
    description_ar: z.string().optional().nullable(),
    description_en: z.string().optional().nullable(),
    short_description_ar: z.string().max(500).optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    price: z.coerce.number().positive().optional().nullable(),
    sale_price: z.coerce.number().positive().optional().nullable(),
    currency: z.string().max(3).default("SAR"),
    thumbnail_url: z.string().url().optional().nullable().or(z.literal("")),
    images: z.array(z.object({
        url: z.string().url(),
        alt_ar: z.string().optional(),
        order: z.coerce.number().optional()
    })).default([]),
    video_url: z.string().url().optional().nullable().or(z.literal("")),
    sku: z.string().max(50).optional().nullable(),
    stock_quantity: z.coerce.number().int().default(0),
    track_inventory: z.boolean().default(false),
    low_stock_threshold: z.coerce.number().int().default(5),
    tags: z.array(z.object({ value: z.string() })).default([]),
    specifications: z.array(z.object({
        key_ar: z.string(),
        value_ar: z.string()
    })).default([]),
    is_featured: z.boolean().default(false),
    is_active: z.boolean().default(true),
})

type FormValues = z.infer<typeof formSchema>

interface ProductCategory {
    id: string
    name_ar: string
}

interface ManagerCreateProductModalProps {
    categories: ProductCategory[]
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function ManagerCreateProductModal({
    categories,
    open,
    onOpenChange,
    onSuccess,
}: ManagerCreateProductModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [activeTab, setActiveTab] = useState("basic")

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema) as Resolver<FormValues>,
        defaultValues: {
            name_ar: "",
            name_en: "",
            description_ar: "",
            description_en: "",
            short_description_ar: "",
            category_id: null,
            price: null,
            sale_price: null,
            currency: "SAR",
            thumbnail_url: "",
            images: [],
            video_url: "",
            sku: "",
            stock_quantity: 0,
            track_inventory: false,
            low_stock_threshold: 5,
            tags: [],
            specifications: [],
            is_featured: false,
            is_active: true,
        },
    })

    const { fields: imageFields, append: appendImage, remove: removeImage } = useFieldArray({
        control: form.control,
        name: "images"
    })

    const { fields: tagFields, append: appendTag, remove: removeTag } = useFieldArray({
        control: form.control,
        name: "tags"
    })

    const { fields: specFields, append: appendSpec, remove: removeSpec } = useFieldArray({
        control: form.control,
        name: "specifications"
    })

    const onSubmit = async (values: FormValues) => {
        try {
            setLoading(true)

            // 1. Check for Duplicate Name
            const nameCheckRes = await fetch(`/api/manager/products?search=${encodeURIComponent(values.name_ar.trim())}&limit=10`)
            if (nameCheckRes.ok) {
                const checkData = await nameCheckRes.json()
                if (checkData.success && checkData.data) {
                    const isDuplicate = checkData.data.some((p: any) => 
                        p.name_ar.trim().toLowerCase() === values.name_ar.trim().toLowerCase()
                    )
                    if (isDuplicate) {
                        setLoading(false)
                        setActiveTab("basic")
                        form.setError("name_ar", {
                            type: "manual",
                            message: "يوجد منتج بنفس الاسم مسبقاً في كتالوج المنتجات"
                        })
                        toast({
                            title: "الاسم مكرر",
                            description: "لا يمكن إضافة منتج بنفس الاسم لمنتج موجود مسبقاً",
                            variant: "destructive",
                        })
                        form.setFocus("name_ar")
                        return
                    }
                }
            }

            // 2. Check for Duplicate SKU
            if (values.sku && values.sku.trim()) {
                const skuCheckRes = await fetch(`/api/manager/products?search=${encodeURIComponent(values.sku.trim())}&limit=10`)
                if (skuCheckRes.ok) {
                    const skuData = await skuCheckRes.json()
                    if (skuData.success && skuData.data) {
                        const isDuplicateSku = skuData.data.some((p: any) => 
                            p.sku && p.sku.trim().toLowerCase() === values.sku!.trim().toLowerCase()
                        )
                        if (isDuplicateSku) {
                            setLoading(false)
                            setActiveTab("inventory")
                            form.setError("sku", {
                                type: "manual",
                                message: "رمز SKU مستخدم مسبقاً لمنتج آخر"
                            })
                            toast({
                                title: "الرمز مكرر",
                                description: "يجب أن يكون رمز SKU فريداً لكل منتج",
                                variant: "destructive",
                            })
                            form.setFocus("sku")
                            return
                        }
                    }
                }
            }

            const payload = {
                ...values,
                tags: values.tags.map(t => t.value).filter(v => v.trim()),
                thumbnail_url: values.thumbnail_url || null,
                video_url: values.video_url || null,
            }

            const response = await fetch(`/api/manager/products`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل في إنشاء المنتج")
            }

            toast({
                title: "تم الإنشاء",
                description: "تم إنشاء المنتج بنجاح",
            })

            form.reset()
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
                    <DialogTitle>إضافة منتج جديد</DialogTitle>
                    <DialogDescription>
                        أضف منتج جديد إلى كتالوج المنتجات.
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <ScrollArea className="h-[60vh] pl-4">
                            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                                <TabsList className="grid w-full grid-cols-4 mb-4">
                                    <TabsTrigger value="basic">أساسي</TabsTrigger>
                                    <TabsTrigger value="pricing">التسعير</TabsTrigger>
                                    <TabsTrigger value="inventory">المخزون</TabsTrigger>
                                    <TabsTrigger value="media">الوسائط</TabsTrigger>
                                </TabsList>

                                <TabsContent value="basic" className="space-y-4">
                                    <FormField
                                        control={form.control}
                                        name="name_ar"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>اسم المنتج (عربي)</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="مثال: هاتف ذكي" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="name_en"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>اسم المنتج (إنجليزي)</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="Smart Phone" {...field} value={field.value || ""} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="short_description_ar"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>وصف مختصر</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="وصف قصير للمنتج" {...field} value={field.value || ""} />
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
                                                <FormLabel>الوصف التفصيلي</FormLabel>
                                                <FormControl>
                                                    <Textarea
                                                        placeholder="وصف تفصيلي للمنتج..."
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
                                        name="category_id"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>الفئة</FormLabel>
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
                                                                {cat.name_ar}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <div>
                                        <FormLabel>الوسوم</FormLabel>
                                        <FormDescription className="mb-2">
                                            أضف وسوم للمنتج للبحث السريع
                                        </FormDescription>
                                        {tagFields.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2">
                                                <Input
                                                    {...form.register(`tags.${index}.value`)}
                                                    placeholder="وسم"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeTag(index)}
                                                >
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => appendTag({ value: "" })}
                                        >
                                            <Plus className="h-4 w-4 ml-2" />
                                            إضافة وسم
                                        </Button>
                                    </div>
                                </TabsContent>

                                <TabsContent value="pricing" className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name="price"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>السعر</FormLabel>
                                                    <FormControl>
                                                        <Input
                                                            type="number"
                                                            min={0}
                                                            step="0.01"
                                                            placeholder="100.00"
                                                            {...field}
                                                            value={field.value || ""}
                                                            onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                                                        />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="sale_price"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>سعر التخفيض</FormLabel>
                                                    <FormControl>
                                                        <Input
                                                            type="number"
                                                            min={0}
                                                            step="0.01"
                                                            placeholder="80.00"
                                                            {...field}
                                                            value={field.value || ""}
                                                            onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                                                        />
                                                    </FormControl>
                                                    <FormDescription>اتركه فارغاً إذا لم يكن هناك تخفيض</FormDescription>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>

                                    <FormField
                                        control={form.control}
                                        name="currency"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>العملة</FormLabel>
                                                <Select onValueChange={field.onChange} value={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="YER">ريال يمني (YER)</SelectItem>
                                                        <SelectItem value="SAR">ريال سعودي (SAR)</SelectItem>
                                                        <SelectItem value="USD">دولار أمريكي (USD)</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <div>
                                        <FormLabel>المواصفات</FormLabel>
                                        <FormDescription className="mb-2">
                                            أضف مواصفات المنتج
                                        </FormDescription>
                                        {specFields.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2">
                                                <Input
                                                    {...form.register(`specifications.${index}.key_ar`)}
                                                    placeholder="المواصفة (مثل: اللون)"
                                                    className="w-1/3"
                                                />
                                                <Input
                                                    {...form.register(`specifications.${index}.value_ar`)}
                                                    placeholder="القيمة (مثل: أحمر)"
                                                    className="flex-1"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeSpec(index)}
                                                >
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => appendSpec({ key_ar: "", value_ar: "" })}
                                        >
                                            <Plus className="h-4 w-4 ml-2" />
                                            إضافة مواصفة
                                        </Button>
                                    </div>
                                </TabsContent>

                                <TabsContent value="inventory" className="space-y-4">
                                    <FormField
                                        control={form.control}
                                        name="sku"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>رمز المنتج (SKU)</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="PRD-001" {...field} value={field.value || ""} />
                                                </FormControl>
                                                <FormDescription>رمز فريد للمنتج</FormDescription>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="track_inventory"
                                        render={({ field }) => (
                                            <FormItem className="flex items-center justify-between rounded-lg border p-3">
                                                <div className="space-y-0.5">
                                                    <FormLabel>تتبع المخزون</FormLabel>
                                                    <FormDescription>
                                                        تفعيل تتبع الكميات المتوفرة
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

                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name="stock_quantity"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>الكمية المتوفرة</FormLabel>
                                                    <FormControl>
                                                        <Input
                                                            type="number"
                                                            min={0}
                                                            {...field}
                                                            onChange={(e) => field.onChange(Number(e.target.value))}
                                                        />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="low_stock_threshold"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>حد التنبيه</FormLabel>
                                                    <FormControl>
                                                        <Input
                                                            type="number"
                                                            min={0}
                                                            {...field}
                                                            onChange={(e) => field.onChange(Number(e.target.value))}
                                                        />
                                                    </FormControl>
                                                    <FormDescription>التنبيه عند انخفاض المخزون</FormDescription>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name="is_active"
                                            render={({ field }) => (
                                                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                                                    <div className="space-y-0.5">
                                                        <FormLabel>نشط</FormLabel>
                                                        <FormDescription>
                                                            عرض المنتج للعملاء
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
                                                            منتج مميز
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
                                            أضف صور إضافية للمنتج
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
                                                <FormDescription>رابط يوتيوب أو فيميو</FormDescription>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </TabsContent>
                            </Tabs>
                        </ScrollArea>

                        <DialogFooter className="mt-4">
                            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                إلغاء
                            </Button>
                            <Button type="submit" disabled={loading}>
                                {loading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                إنشاء المنتج
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
