"use client"

import { useState } from "react"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"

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
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"

const createPrioritySchema = z.object({
    name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل").max(50),
    level: z.coerce.number().int().min(1, "المستوى يجب أن يكون 1 على الأقل").max(10, "المستوى يجب أن يكون 10 كحد أقصى"),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "يجب أن يكون لوناً سداسي عشري صالحاً"),
    response_time_hours: z.coerce.number().int().min(1, "يجب أن يكون ساعة واحدة على الأقل").max(720, "يجب أن يكون 720 ساعة كحد أقصى"),
    resolution_time_hours: z.coerce.number().int().min(1, "يجب أن يكون ساعة واحدة على الأقل").max(720, "يجب أن يكون 720 ساعة كحد أقصى"),
    is_default: z.boolean().default(false),
})

type CreatePriorityFormValues = z.infer<typeof createPrioritySchema>

interface CreatePriorityModalProps {
    tenant: Tenant
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function CreatePriorityModal({
    tenant,
    open,
    onOpenChange,
    onSuccess,
}: CreatePriorityModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)

    const form = useForm<CreatePriorityFormValues>({
        resolver: zodResolver(createPrioritySchema) as Resolver<CreatePriorityFormValues>,
        defaultValues: {
            name: "",
            level: 5,
            color: "#808080",
            response_time_hours: 4,
            resolution_time_hours: 24,
            is_default: false,
        },
    })

    const onSubmit = async (data: CreatePriorityFormValues) => {
        try {
            setIsLoading(true)

            const response = await fetch(`/api/admin/tenants/${tenant.id}/priorities`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to create priority")
            }

            toast({
                title: "تم بنجاح",
                description: "تم إنشاء الأولوية بنجاح",
            })

            form.reset()
            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error creating priority:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في إنشاء الأولوية",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>إنشاء أولوية جديدة</DialogTitle>
                    <DialogDescription>
                        إضافة مستوى أولوية جديد للتذاكر في {tenant.name}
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
                                        <Input placeholder="مثال: حرجة، عالية، عادية" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="level"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>المستوى (1-10) *</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={1} max={10} {...field} />
                                    </FormControl>
                                    <FormDescription>1 = أعلى أولوية</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="color"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اللون *</FormLabel>
                                    <FormControl>
                                        <div className="flex gap-2">
                                            <Input type="color" className="w-16 h-10" {...field} />
                                            <Input
                                                type="text"
                                                placeholder="#808080"
                                                className="flex-1"
                                                {...field}
                                            />
                                        </div>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="response_time_hours"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>وقت الاستجابة SLA (ساعات) *</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={1} max={720} {...field} />
                                    </FormControl>
                                    <FormDescription>
                                        وقت الاستجابة المتوقع بالساعات
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="resolution_time_hours"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>وقت الحل SLA (ساعات) *</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={1} max={720} {...field} />
                                    </FormControl>
                                    <FormDescription>
                                        وقت الحل المتوقع بالساعات
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="is_default"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                                    <FormControl>
                                        <Checkbox
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                    <div className="space-y-1 leading-none mr-2">
                                        <FormLabel>
                                            تعيين كأولوية افتراضية
                                        </FormLabel>
                                        <FormDescription>
                                            التذاكر الجديدة ستستخدم هذه الأولوية افتراضياً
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
                                {isLoading ? "جاري الإنشاء..." : "إنشاء الأولوية"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
