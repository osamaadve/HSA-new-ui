"use client"

import { useState, useEffect } from "react"
import { useForm, useFieldArray } from "react-hook-form"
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
    name_ar: z.string().min(2).max(200).optional(),
    name_en: z.string().max(200).optional().nullable(),
    description_ar: z.string().optional().nullable(),
    description_en: z.string().optional().nullable(),
    short_description_ar: z.string().max(500).optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    price: z.coerce.number().positive().optional().nullable(),
    sale_price: z.coerce.number().positive().optional().nullable(),
    currency: z.string().max(3).optional(),
    thumbnail_url: z.string().url().optional().nullable().or(z.literal("")),
    images: z.array(z.object({
        url: z.string().url(),
        alt_ar: z.string().optional(),
        order: z.coerce.number().optional()
    })).optional(),
    video_url: z.string().url().optional().nullable().or(z.literal("")),
    sku: z.string().max(50).optional().nullable(),
    stock_quantity: z.coerce.number().int().optional(),
    track_inventory: z.boolean().optional(),
    low_stock_threshold: z.coerce.number().int().optional(),
    tags: z.array(z.object({ value: z.string() })).optional(),
    specifications: z.array(z.object({
        key_ar: z.string(),
        value_ar: z.string()
    })).optional(),
    is_featured: z.boolean().optional(),
    is_active: z.boolean().optional(),
})

type FormValues = z.infer<typeof formSchema>

interface Product {
    id: string
    name_ar: string
    name_en?: string | null
    description_ar?: string | null
    description_en?: string | null
    short_description_ar?: string | null
    category_id?: string | null
    price?: number | null
    sale_price?: number | null
    currency?: string
    thumbnail_url?: string | null
    images?: { url: string; alt_ar?: string; order?: number }[]
    video_url?: string | null
    sku?: string | null
    stock_quantity?: number
    track_inventory?: boolean
    low_stock_threshold?: number
    tags?: string[]
    specifications?: { key_ar: string; value_ar: string }[]
    is_featured?: boolean
    is_active?: boolean
}

interface ProductCategory {
    id: string
    name_ar: string
}

interface EditProductModalProps {
    tenantId: string
    product: Product
    categories: ProductCategory[]
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function EditProductModal({
    tenantId,
    product,
    categories,
    open,
    onOpenChange,
    onSuccess,
}: EditProductModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)

    const transformToFormValues = (p: Product): FormValues => ({
        name_ar: p.name_ar,
        name_en: p.name_en || "",
        description_ar: p.description_ar || "",
        description_en: p.description_en || "",
        short_description_ar: p.short_description_ar || "",
        category_id: p.category_id,
        price: p.price,
        sale_price: p.sale_price,
        currency: p.currency || "SAR",
        thumbnail_url: p.thumbnail_url || "",
        images: (p.images || []).map((img, idx) => ({ ...img, order: img.order || idx + 1 })),
        video_url: p.video_url || "",
        sku: p.sku || "",
        stock_quantity: p.stock_quantity || 0,
        track_inventory: p.track_inventory ?? false,
        low_stock_threshold: p.low_stock_threshold || 5,
        tags: (p.tags || []).map(t => ({ value: t })),
        specifications: p.specifications || [],
        is_featured: p.is_featured ?? false,
        is_active: p.is_active ?? true,
    })

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: transformToFormValues(product),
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

    useEffect(() => {
        form.reset(transformToFormValues(product))
    }, [product, form])

    const onSubmit = async (values: FormValues) => {
        try {
            setLoading(true)

            const payload = {
                ...values,
                tags: values.tags?.map(t => t.value).filter(v => v.trim()),
                thumbnail_url: values.thumbnail_url || null,
                video_url: values.video_url || null,
            }

            const response = await fetch(`/api/admin/tenants/${tenantId}/products/${product.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل في تحديث المنتج")
            }

            toast({
                title: "تم التحديث",
                description: "تم تحديث المنتج بنجاح",
            })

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
                    <DialogTitle>تعديل المنتج</DialogTitle>
                    <DialogDescription>
                        تعديل بيانات المنتج "{product.name_ar}"
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <ScrollArea className="h-[60vh] pl-4">
                            <Tabs defaultValue="basic" className="w-full">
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
                                                    <Input {...field} value={field.value || ""} />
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
                                                    <Input {...field} value={field.value || ""} />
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
                                                <FormLabel>الوصف التفصيلي</FormLabel>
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
                                        {tagFields?.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2">
                                                <Input {...form.register(`tags.${index}.value`)} />
                                                <Button type="button" variant="ghost" size="icon" onClick={() => removeTag(index)}>
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button type="button" variant="outline" size="sm" onClick={() => appendTag({ value: "" })}>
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
                                                        <SelectItem value="SAR">ريال سعودي</SelectItem>
                                                        <SelectItem value="USD">دولار أمريكي</SelectItem>
                                                        <SelectItem value="AED">درهم إماراتي</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <div>
                                        <FormLabel>المواصفات</FormLabel>
                                        {specFields?.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2">
                                                <Input {...form.register(`specifications.${index}.key_ar`)} placeholder="المواصفة" className="w-1/3" />
                                                <Input {...form.register(`specifications.${index}.value_ar`)} placeholder="القيمة" className="flex-1" />
                                                <Button type="button" variant="ghost" size="icon" onClick={() => removeSpec(index)}>
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button type="button" variant="outline" size="sm" onClick={() => appendSpec({ key_ar: "", value_ar: "" })}>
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
                                                    <Input {...field} value={field.value || ""} />
                                                </FormControl>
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
                                                </div>
                                                <FormControl>
                                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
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
                                                    <FormLabel>الكمية</FormLabel>
                                                    <FormControl>
                                                        <Input type="number" min={0} {...field} onChange={(e) => field.onChange(Number(e.target.value))} />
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
                                                        <Input type="number" min={0} {...field} onChange={(e) => field.onChange(Number(e.target.value))} />
                                                    </FormControl>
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
                                                    <FormLabel>نشط</FormLabel>
                                                    <FormControl>
                                                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                                                    </FormControl>
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="is_featured"
                                            render={({ field }) => (
                                                <FormItem className="flex items-center justify-between rounded-lg border p-3 border-amber-200 bg-amber-50/50">
                                                    <FormLabel className="flex items-center gap-2">
                                                        <Star className="h-4 w-4 text-amber-500" />
                                                        مميز
                                                    </FormLabel>
                                                    <FormControl>
                                                        <Switch checked={field.value} onCheckedChange={field.onChange} />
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
                                                        <Input {...field} value={field.value || ""} />
                                                        {field.value && (
                                                            <img src={field.value} alt="" className="h-10 w-10 rounded object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
                                                        )}
                                                    </div>
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <div>
                                        <FormLabel className="flex items-center gap-2">
                                            <Image className="h-4 w-4" />
                                            معرض الصور
                                        </FormLabel>
                                        {imageFields?.map((field, index) => (
                                            <div key={field.id} className="flex items-center gap-2 mb-2 p-2 border rounded">
                                                <span className="text-muted-foreground text-sm w-6">{index + 1}</span>
                                                <Input {...form.register(`images.${index}.url`)} placeholder="رابط الصورة" className="flex-1" />
                                                <Input {...form.register(`images.${index}.alt_ar`)} placeholder="وصف" className="w-32" />
                                                <Button type="button" variant="ghost" size="icon" onClick={() => removeImage(index)}>
                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
                                            </div>
                                        ))}
                                        <Button type="button" variant="outline" size="sm" onClick={() => appendImage({ url: "", alt_ar: "", order: (imageFields?.length || 0) + 1 })}>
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
                                                    <Input {...field} value={field.value || ""} />
                                                </FormControl>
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
                                حفظ التغييرات
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
