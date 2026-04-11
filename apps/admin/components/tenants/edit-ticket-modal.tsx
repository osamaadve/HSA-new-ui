"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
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
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { DistrictSelect } from "./district-select"
import { ServiceSelect } from "./service-select"

const editTicketSchema = z.object({
    subject: z.string().min(3, "Subject must be at least 3 characters").max(200).optional(),
    description: z.string().min(10, "Description must be at least 10 characters").optional(),
    status: z.enum(["open", "in_progress", "pending", "resolved", "closed"]).optional(),
    priority_id: z.string().uuid("Invalid priority").optional(),
    category_id: z.string().uuid("Invalid category").optional().nullable(),
    assignee_id: z.string().uuid("Invalid assignee").optional().nullable(),
    team_id: z.string().uuid("Invalid team").optional().nullable(),
    source: z.enum(["web", "email", "api", "chat", "phone", "whatsapp", "messenger", "instagram", "telegram", "tiktok"]).optional(),
    due_date: z.string().optional().nullable(),
    // Phase 3: District and service fields
    district_id: z.string().uuid().optional().nullable(),
    service_catalog_id: z.string().uuid().optional().nullable(),
})

type EditTicketFormValues = z.infer<typeof editTicketSchema>

interface TenantTicket {
    id: string
    ticket_number: number
    subject: string
    description: string
    status: "open" | "in_progress" | "pending" | "resolved" | "closed"
    priority_id: string
    priority_name?: string
    category_id: string | null
    category_name?: string | null
    requester_id: string
    requester_name?: string
    assignee_id: string | null
    assignee_name?: string | null
    team_id: string | null
    team_name?: string | null
    source: "web" | "email" | "api" | "chat" | "phone" | "whatsapp" | "messenger" | "instagram" | "telegram" | "tiktok"
    due_date: string | null
    // Phase 3
    district_id?: string | null
    district_name?: string | null
    service_catalog_id?: string | null
    service_name?: string | null
}

interface EditTicketModalProps {
    tenant: Tenant
    ticket: TenantTicket | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    priorities: Array<{ id: string; name: string }>
    categories: Array<{ id: string; name: string }>
    users: Array<{ id: string; full_name: string; email: string }>
    teams: Array<{ id: string; name: string }>
}

export function EditTicketModal({
    tenant,
    ticket,
    open,
    onOpenChange,
    onSuccess,
    priorities,
    categories,
    users,
    teams,
}: EditTicketModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)

    const form = useForm<EditTicketFormValues>({
        resolver: zodResolver(editTicketSchema),
        defaultValues: {
            subject: "",
            description: "",
            status: "open",
            source: "web",
            district_id: null,
            service_catalog_id: null,
        },
    })

    useEffect(() => {
        if (ticket && open) {
            form.reset({
                subject: ticket.subject,
                description: ticket.description,
                status: ticket.status,
                priority_id: ticket.priority_id,
                category_id: ticket.category_id,
                assignee_id: ticket.assignee_id,
                team_id: ticket.team_id,
                source: ticket.source,
                due_date: ticket.due_date || undefined,
                district_id: ticket.district_id || null,
                service_catalog_id: ticket.service_catalog_id || null,
            })
        }
    }, [ticket, open, form])

    const onSubmit = async (data: EditTicketFormValues) => {
        if (!ticket) return

        try {
            setIsLoading(true)

            // Only send changed fields
            const changedFields: Partial<EditTicketFormValues> = {}
            Object.keys(data).forEach((key) => {
                const fieldKey = key as keyof EditTicketFormValues
                if (data[fieldKey] !== undefined && data[fieldKey] !== ticket[fieldKey]) {
                    ;(changedFields as Record<string, unknown>)[fieldKey] = data[fieldKey]
                }
            })

            if (Object.keys(changedFields).length === 0) {
                toast({
                    title: "لا توجد تغييرات",
                    description: "لم يتم تعديل أي حقول",
                })
                return
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/tickets/${ticket.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changedFields),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to update ticket")
            }

            toast({
                title: "نجاح",
                description: "تم تحديث التذكرة بنجاح",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error updating ticket:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل تحديث التذكرة",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    if (!ticket) return null

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>تعديل التذكرة #{ticket.ticket_number}</DialogTitle>
                    <DialogDescription>
                        تحديث تفاصيل التذكرة في {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="subject"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الموضوع</FormLabel>
                                    <FormControl>
                                        <Input {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الوصف</FormLabel>
                                    <FormControl>
                                        <Textarea rows={4} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="status"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>الحالة</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="اختر الحالة" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="open">Open</SelectItem>
                                                <SelectItem value="in_progress">In Progress</SelectItem>
                                                <SelectItem value="pending">Pending</SelectItem>
                                                <SelectItem value="resolved">Resolved</SelectItem>
                                                <SelectItem value="closed">Closed</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="source"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>المصدر</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="اختر المصدر" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="web">Web</SelectItem>
                                                <SelectItem value="email">Email</SelectItem>
                                                <SelectItem value="api">API</SelectItem>
                                                <SelectItem value="chat">Chat</SelectItem>
                                                <SelectItem value="phone">Phone</SelectItem>
                                                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                                                <SelectItem value="messenger">Messenger</SelectItem>
                                                <SelectItem value="instagram">Instagram</SelectItem>
                                                <SelectItem value="telegram">Telegram</SelectItem>
                                                <SelectItem value="tiktok">TikTok</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="priority_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>الأولوية</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="اختر الأولوية" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {priorities.map((priority) => (
                                                    <SelectItem key={priority.id} value={priority.id}>
                                                        {priority.name}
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
                                name="category_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>الفئة</FormLabel>
                                        <Select
                                            onValueChange={(value) =>
                                                field.onChange(value === "none" ? null : value)
                                            }
                                            defaultValue={field.value || "none"}
                                        >
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="اختر الفئة" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="none">لا يوجد</SelectItem>
                                                {categories.map((category) => (
                                                    <SelectItem key={category.id} value={category.id}>
                                                        {category.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="assignee_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>المكلف</FormLabel>
                                        <Select
                                            onValueChange={(value) =>
                                                field.onChange(value === "none" ? null : value)
                                            }
                                            defaultValue={field.value || "none"}
                                        >
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="اختر المكلف" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="none">غير معين</SelectItem>
                                                {users
                                                    .filter((u) => u.id !== ticket.requester_id)
                                                    .map((user) => (
                                                        <SelectItem key={user.id} value={user.id}>
                                                            {user.full_name}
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
                                name="team_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>الفريق</FormLabel>
                                        <Select
                                            onValueChange={(value) =>
                                                field.onChange(value === "none" ? null : value)
                                            }
                                            defaultValue={field.value || "none"}
                                        >
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="اختر الفريق" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="none">لا يوجد فريق</SelectItem>
                                                {teams.map((team) => (
                                                    <SelectItem key={team.id} value={team.id}>
                                                        {team.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="due_date"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>تاريخ الاستحقاق</FormLabel>
                                    <FormControl>
                                        <Input type="datetime-local" {...field} value={field.value || ""} />
                                    </FormControl>
                                    <FormDescription>
                                        موعد نهائي اختياري لحل التذكرة
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Phase 3: District and Service Selectors */}
                        <FormField
                            control={form.control}
                            name="district_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>المنطقة</FormLabel>
                                    <FormControl>
                                        <DistrictSelect
                                            tenantId={tenant.id}
                                            value={field.value}
                                            onValueChange={field.onChange}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="service_catalog_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الخدمة المرتبطة</FormLabel>
                                    <FormControl>
                                        <ServiceSelect
                                            tenantId={tenant.id}
                                            value={field.value}
                                            onValueChange={field.onChange}
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        ربط التذكرة بخدمة من كتالوج الخدمات
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="rounded-lg bg-muted p-4 col-span-1 md:col-span-2">
                            <h4 className="font-medium mb-2">معلومات التذكرة</h4>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                                <div>
                                    <span className="text-muted-foreground">تذكرة #:</span>{" "}
                                    <span className="font-medium">{ticket.ticket_number}</span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">مقدم الطلب:</span>{" "}
                                    <span className="font-medium">{ticket.requester_name || "غير معروف"}</span>
                                </div>
                            </div>
                        </div>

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
                                {isLoading ? "جاري الحفظ..." : "حفظ التغييرات"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
