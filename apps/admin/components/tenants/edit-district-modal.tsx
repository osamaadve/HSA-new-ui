"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2 } from "lucide-react"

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
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"

const formSchema = z.object({
    code: z.string().min(2).max(50).optional(),
    name_ar: z.string().min(2).max(100).optional(),
    name_en: z.string().max(100).optional().nullable(),
    display_order: z.coerce.number().int().min(0).optional(),
    is_active: z.boolean().optional(),
})

type FormValues = z.infer<typeof formSchema>

interface District {
    id: string
    code: string
    name_ar: string
    name_en: string | null
    display_order: number
    is_active: boolean
}

interface EditDistrictModalProps {
    tenantId: string
    district: District
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function EditDistrictModal({
    tenantId,
    district,
    open,
    onOpenChange,
    onSuccess,
}: EditDistrictModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            code: district.code,
            name_ar: district.name_ar,
            name_en: district.name_en || "",
            display_order: district.display_order,
            is_active: district.is_active,
        },
    })

    useEffect(() => {
        form.reset({
            code: district.code,
            name_ar: district.name_ar,
            name_en: district.name_en || "",
            display_order: district.display_order,
            is_active: district.is_active,
        })
    }, [district, form])

    const onSubmit = async (values: FormValues) => {
        try {
            setLoading(true)
            const response = await fetch(
                `/api/admin/tenants/${tenantId}/districts/${district.id}`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(values),
                }
            )

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل في تحديث المديرية")
            }

            toast({
                title: "تم التحديث",
                description: "تم تحديث المديرية بنجاح",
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
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>تعديل المديرية</DialogTitle>
                    <DialogDescription>
                        تعديل بيانات المديرية "{district.name_ar}"
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="code"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الرمز</FormLabel>
                                    <FormControl>
                                        <Input {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="name_ar"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الاسم بالعربي</FormLabel>
                                    <FormControl>
                                        <Input {...field} />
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
                                    <FormLabel>الاسم بالإنجليزي</FormLabel>
                                    <FormControl>
                                        <Input {...field} value={field.value || ""} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="display_order"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>ترتيب العرض</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={0} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="is_active"
                            render={({ field }) => (
                                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                                    <div className="space-y-0.5">
                                        <FormLabel>نشط</FormLabel>
                                        <FormDescription>
                                            هل هذه المديرية نشطة؟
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

                        <DialogFooter>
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
