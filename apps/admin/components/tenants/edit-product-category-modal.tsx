"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2, Star, ImageIcon, X } from "lucide-react"
import { MediaPickerDialog } from "@/components/media/media-picker-dialog"
import { type MediaFileItem, getPublicUrl } from "@/components/media/media-card"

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

const formSchema = z.object({
    name_ar: z.string().min(2).max(100).optional(),
    name_en: z.string().max(100).optional().nullable(),
    description_ar: z.string().optional().nullable(),
    description_en: z.string().optional().nullable(),
    parent_id: z.string().uuid().optional().nullable(),
    icon: z.string().max(50).optional().nullable(),
    color: z.string().max(20).optional().nullable(),
    image_media_id: z.string().uuid().optional().nullable(),
    display_order: z.coerce.number().int().optional(),
    is_featured: z.boolean().optional(),
    is_active: z.boolean().optional(),
})

type FormValues = z.infer<typeof formSchema>

interface ProductCategory {
    id: string
    parent_id?: string | null
    name_ar: string
    name_en?: string | null
    description_ar?: string | null
    description_en?: string | null
    icon?: string | null
    color?: string | null
    image_media_id?: string | null
    display_order?: number
    is_featured?: boolean
    is_active?: boolean
}

interface EditProductCategoryModalProps {
    tenantId: string
    category: ProductCategory
    categories: ProductCategory[]
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function EditProductCategoryModal({
    tenantId,
    category,
    categories,
    open,
    onOpenChange,
    onSuccess,
}: EditProductCategoryModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [mediaPickerOpen, setMediaPickerOpen] = useState(false)
    const [selectedMedia, setSelectedMedia] = useState<MediaFileItem | null>(null)

    const apiBasePath = `/api/admin/tenants/${tenantId}/media`

    const transformToFormValues = (cat: ProductCategory): FormValues => ({
        name_ar: cat.name_ar,
        name_en: cat.name_en || "",
        description_ar: cat.description_ar || "",
        description_en: cat.description_en || "",
        parent_id: cat.parent_id,
        icon: cat.icon || "",
        color: cat.color || "#3b82f6",
        image_media_id: cat.image_media_id || null,
        display_order: cat.display_order || 0,
        is_featured: cat.is_featured ?? false,
        is_active: cat.is_active ?? true,
    })

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: transformToFormValues(category),
    })

    useEffect(() => {
        form.reset(transformToFormValues(category))
    }, [category, form])

    const onSubmit = async (values: FormValues) => {
        try {
            setLoading(true)

            const payload = {
                ...values,
                image_media_id: values.image_media_id || null,
            }

            const response = await fetch(`/api/admin/tenants/${tenantId}/product-categories/${category.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل في تحديث الفئة")
            }

            toast({
                title: "تم التحديث",
                description: "تم تحديث الفئة بنجاح",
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
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>تعديل الفئة</DialogTitle>
                    <DialogDescription>
                        تعديل بيانات الفئة &quot;{category.name_ar}&quot;
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name_ar"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اسم الفئة (عربي)</FormLabel>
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
                                    <FormLabel>اسم الفئة (إنجليزي)</FormLabel>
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
                                        <Textarea {...field} value={field.value || ""} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="parent_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الفئة الأب</FormLabel>
                                    <Select 
                                        onValueChange={(val) => field.onChange(val === "none" ? null : val)} 
                                        value={field.value ?? "none"}
                                    >
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر الفئة الأب" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="none">فئة رئيسية</SelectItem>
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

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="icon"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>الأيقونة</FormLabel>
                                        <FormControl>
                                            <Input {...field} value={field.value || ""} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="color"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>اللون</FormLabel>
                                        <FormControl>
                                            <div className="flex gap-2">
                                                <Input
                                                    type="color"
                                                    className="w-12 h-10 p-1"
                                                    {...field}
                                                    value={field.value || "#3b82f6"}
                                                />
                                                <Input {...field} value={field.value || ""} className="flex-1" />
                                            </div>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="image_media_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>صورة الفئة</FormLabel>
                                    <FormControl>
                                        <div className="flex items-center gap-3">
                                            {selectedMedia ? (
                                                <div className="relative h-16 w-16 overflow-hidden rounded-lg border">
                                                    <img
                                                        src={selectedMedia.source_type === 'external_url' ? (selectedMedia.external_url || '') : selectedMedia.file_path ? getPublicUrl(selectedMedia.file_path) : ''}
                                                        alt={selectedMedia.alt_text_ar || selectedMedia.original_file_name}
                                                        className="h-full w-full object-cover"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedMedia(null)
                                                            field.onChange(null)
                                                        }}
                                                        className="absolute -end-1 -top-1 rounded-full bg-destructive p-0.5 text-destructive-foreground shadow-sm"
                                                    >
                                                        <X className="h-3 w-3" />
                                                    </button>
                                                </div>
                                            ) : field.value ? (
                                                <div className="flex h-16 w-16 items-center justify-center rounded-lg border bg-muted">
                                                    <ImageIcon className="h-6 w-6 text-muted-foreground" />
                                                </div>
                                            ) : (
                                                <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed">
                                                    <ImageIcon className="h-6 w-6 text-muted-foreground" />
                                                </div>
                                            )}
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setMediaPickerOpen(true)}
                                            >
                                                {selectedMedia || field.value ? "تغيير الصورة" : "اختيار صورة"}
                                            </Button>
                                        </div>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <MediaPickerDialog
                            open={mediaPickerOpen}
                            onOpenChange={setMediaPickerOpen}
                            apiBasePath={apiBasePath}
                            fileTypeFilter="image"
                            maxSelect={1}
                            onSelect={(files) => {
                                if (files.length > 0) {
                                    setSelectedMedia(files[0])
                                    form.setValue('image_media_id', files[0].id)
                                }
                            }}
                        />

                        <FormField
                            control={form.control}
                            name="display_order"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>ترتيب العرض</FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            min={0}
                                            {...field}
                                            value={field.value ?? 0}
                                            onChange={(e) => field.onChange(Number(e.target.value))}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="is_active"
                                render={({ field }) => (
                                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                                        <FormLabel>نشط</FormLabel>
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
                                    <FormItem className="flex items-center justify-between rounded-lg border p-3 border-warning/30 bg-warning/10">
                                        <FormLabel className="flex items-center gap-2">
                                            <Star className="h-4 w-4 text-warning" />
                                            مميز
                                        </FormLabel>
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

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                إلغاء
                            </Button>
                            <Button type="submit" disabled={loading}>
                                {loading && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                                حفظ التغييرات
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
