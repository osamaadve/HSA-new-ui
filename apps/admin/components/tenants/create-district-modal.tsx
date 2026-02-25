"use client"

import { useState } from "react"
import { useForm, type Resolver } from "react-hook-form"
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
    code: z.string().min(2, "الرمز مطلوب (حرفين على الأقل)").max(50),
    name_ar: z.string().min(2, "الاسم بالعربي مطلوب").max(100),
    name_en: z.string().max(100).optional().nullable(),
    display_order: z.coerce.number().int().min(0).default(0),
    is_active: z.boolean().default(true),
})

type FormValues = z.infer<typeof formSchema>

interface CreateDistrictModalProps {
    tenantId: string
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function CreateDistrictModal({
    tenantId,
    open,
    onOpenChange,
    onSuccess,
}: CreateDistrictModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema) as Resolver<FormValues>,
        defaultValues: {
            code: "",
            name_ar: "",
            name_en: "",
            display_order: 0,
            is_active: true,
        },
    })

    const onSubmit = async (values: FormValues) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenantId}/districts`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل في إنشاء المديرية")
            }

            toast({
                title: "تم الإنشاء",
                description: "تم إنشاء المديرية بنجاح",
            })

            form.reset()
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
                    <DialogTitle>إضافة مديرية جديدة</DialogTitle>
                    <DialogDescription>
                        أضف مديرية جديدة لتصنيف المستخدمين والتذاكر حسب المنطقة الجغرافية.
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
                                        <Input placeholder="MUZ" {...field} />
                                    </FormControl>
                                    <FormDescription>
                                        رمز فريد للمديرية (بالإنجليزية)
                                    </FormDescription>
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
                                        <Input placeholder="المظفر" {...field} />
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
                                    <FormLabel>الاسم بالإنجليزي (اختياري)</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Al-Mudhaffar" {...field} value={field.value || ""} />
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
                                            هل هذه المديرية نشطة ومتاحة للاختيار؟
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
                                إنشاء
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
