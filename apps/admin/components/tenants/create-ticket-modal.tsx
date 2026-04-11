"use client"

import { useState } from "react"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { X } from "lucide-react"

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
import { RoutingPreview } from "@/components/tickets/routing-preview"

const createTicketSchema = z.object({
    subject: z.string().min(3, "Subject must be at least 3 characters").max(200),
    description: z.string().min(10, "Description must be at least 10 characters"),
    status: z.enum(["open", "in_progress", "pending", "resolved", "closed"]).default("open"),
    priority_id: z.string().uuid("Invalid priority"),
    category_id: z.string().uuid("Invalid category").optional(),
    requester_id: z.string().uuid("Invalid requester"),
    assignee_id: z.string().uuid("Invalid assignee").optional(),
    team_id: z.string().uuid("Invalid team").optional(),
    source: z.enum(["web", "email", "api", "chat", "phone", "whatsapp", "messenger", "instagram", "telegram", "tiktok"]).default("web"),
    tags: z.array(z.string()).optional(),
    due_date: z.string().optional(),
    // Phase 3: District and service fields
    district_id: z.string().uuid().optional().nullable(),
    service_catalog_id: z.string().uuid().optional().nullable(),
})

type CreateTicketFormValues = z.infer<typeof createTicketSchema>

interface CreateTicketModalProps {
    tenant: Tenant
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    priorities: Array<{ id: string; name: string }>
    categories: Array<{ id: string; name: string }>
    users: Array<{ id: string; full_name: string; email: string }>
    teams: Array<{ id: string; name: string }>
}

export function CreateTicketModal({
    tenant,
    open,
    onOpenChange,
    onSuccess,
    priorities,
    categories,
    users,
    teams,
}: CreateTicketModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)

    const form = useForm<CreateTicketFormValues>({
        resolver: zodResolver(createTicketSchema) as Resolver<CreateTicketFormValues>,
        defaultValues: {
            subject: "",
            description: "",
            status: "open",
            source: "web",
            tags: [],
            priority_id: "",
            requester_id: "",
            district_id: null,
            service_catalog_id: null,
        },
    })

    const onSubmit = async (data: CreateTicketFormValues) => {
        try {
            setIsLoading(true)

            const response = await fetch(`/api/admin/tenants/${tenant.id}/tickets`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to create ticket")
            }

            toast({
                title: "نجاح",
                description: "تم إنشاء التذكرة بنجاح",
            })

            form.reset()
            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error creating ticket:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل إنشاء التذكرة",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>إنشاء تذكرة جديدة</DialogTitle>
                    <DialogDescription>
                        إنشاء تذكرة دعم جديدة في {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="subject"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
                                    <FormLabel>الموضوع *</FormLabel>
                                    <FormControl>
                                        <Input placeholder="وصف مختصر للمشكلة" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
                                    <FormLabel>الوصف *</FormLabel>
                                    <FormControl>
                                        <Textarea
                                            placeholder="وصف تفصيلي للمشكلة"
                                            rows={4}
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="priority_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الأولوية *</FormLabel>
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
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر الفئة" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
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

                        <FormField
                            control={form.control}
                            name="requester_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>مقدم الطلب *</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر مقدم الطلب" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {users.map((user) => (
                                                <SelectItem key={user.id} value={user.id}>
                                                    {user.full_name} ({user.email})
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
                            name="assignee_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>المكلف</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر المكلف" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {users
                                                .filter((u) => u.id !== form.watch("requester_id"))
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
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر الفريق" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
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

                        <FormField
                            control={form.control}
                            name="source"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>المصدر *</FormLabel>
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

                        <FormField
                            control={form.control}
                            name="due_date"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
                                    <FormLabel>تاريخ الاستحقاق</FormLabel>
                                    <FormControl>
                                        <Input type="datetime-local" {...field} />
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

                        {/* NEW: Auto-routing preview */}
                        <div className="col-span-1 md:col-span-2">
                            <RoutingPreview
                                tenantId={tenant.id}
                                categoryId={form.watch('category_id')}
                                districtId={form.watch('district_id')}
                                serviceId={form.watch('service_catalog_id')}
                                priorityId={form.watch('priority_id')}
                            />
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
                                {isLoading ? "جاري الإنشاء..." : "إنشاء التذكرة"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
