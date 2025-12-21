"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, UserCheck, MessageSquare } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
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
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"

const formSchema = z.object({
    reason: z.string().min(10, "يجب أن يكون السبب 10 أحرف على الأقل"),
})

interface RequestManagerReviewButtonProps {
    ticketId: string
    ticketNumber?: string
    isAlreadyRequested?: boolean
    onSuccess?: () => void
    variant?: "default" | "outline" | "ghost" | "secondary"
    size?: "default" | "sm" | "lg" | "icon"
    className?: string
}

export function RequestManagerReviewButton({
    ticketId,
    ticketNumber,
    isAlreadyRequested = false,
    onSuccess,
    variant = "outline",
    size = "default",
    className,
}: RequestManagerReviewButtonProps) {
    const { toast } = useToast()
    const [open, setOpen] = useState(false)
    const [loading, setLoading] = useState(false)

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            reason: "",
        },
    })

    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        try {
            setLoading(true)

            const response = await fetch(`/api/agent/tickets/${ticketId}/request-review`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    reason: values.reason,
                }),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل طلب مراجعة المدير")
            }

            toast({
                title: "نجاح",
                description: data.message || "تم إرسال طلب المراجعة للمدير",
            })
            form.reset()
            setOpen(false)
            onSuccess?.()
        } catch (error) {
            console.error("Error requesting manager review:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل طلب مراجعة المدير",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    if (isAlreadyRequested) {
        return (
            <Button 
                variant="ghost" 
                size={size} 
                disabled 
                className={className}
            >
                <UserCheck className="ml-2 h-4 w-4 text-amber-500" />
                طلب مراجعة معلق
            </Button>
        )
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant={variant} size={size} className={className}>
                    <MessageSquare className="ml-2 h-4 w-4" />
                    طلب مراجعة المدير
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[450px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <UserCheck className="h-5 w-5" />
                        طلب مراجعة المدير
                    </DialogTitle>
                    <DialogDescription>
                        سيتم إشعار مدير الفريق لمراجعة التذكرة {ticketNumber ? `#${ticketNumber}` : ""}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="reason"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>سبب طلب المراجعة *</FormLabel>
                                    <FormControl>
                                        <Textarea 
                                            placeholder="اشرح لماذا تحتاج مراجعة المدير لهذه التذكرة..."
                                            className="min-h-[100px]"
                                            {...field} 
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        سيساعد هذا المدير على فهم طبيعة المشكلة
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setOpen(false)}
                                disabled={loading}
                            >
                                إلغاء
                            </Button>
                            <Button type="submit" disabled={loading}>
                                {loading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                إرسال الطلب
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
