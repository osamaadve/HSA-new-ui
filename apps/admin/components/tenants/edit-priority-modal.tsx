"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangle, Loader2 } from "lucide-react"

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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

const editPrioritySchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters").max(50).optional(),
    level: z.coerce.number().int().min(1).max(10).optional(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid hex color").optional(),
    response_time_hours: z.coerce.number().int().min(1).max(720).optional(),
    is_default: z.boolean().optional(),
})

type EditPriorityFormValues = z.infer<typeof editPrioritySchema>

interface TenantPriority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours: number
    is_default: boolean
}

interface EditPriorityModalProps {
    tenant: Tenant
    priority: TenantPriority | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

interface PriorityDependencies {
    category_count: number
    categories: Array<{ id: string; name: string }>
    active_ticket_count: number
}

export function EditPriorityModal({
    tenant,
    priority,
    open,
    onOpenChange,
    onSuccess,
}: EditPriorityModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)
    const [dependencies, setDependencies] = useState<PriorityDependencies | null>(null)
    const [isLoadingDeps, setIsLoadingDeps] = useState(false)

    const form = useForm<EditPriorityFormValues>({
        resolver: zodResolver(editPrioritySchema),
        defaultValues: {
            name: "",
            level: 5,
            color: "#808080",
            response_time_hours: 24,
            is_default: false,
        },
    })

    useEffect(() => {
        if (priority && open) {
            form.reset({
                name: priority.name,
                level: priority.level,
                color: priority.color,
                response_time_hours: priority.response_time_hours,
                is_default: priority.is_default,
            })

            // Fetch dependencies
            const fetchDeps = async () => {
                try {
                    setIsLoadingDeps(true)
                    const res = await fetch(`/api/admin/tenants/${tenant.id}/priorities/${priority.id}/dependencies`)
                    if (res.ok) {
                        const data = await res.json()
                        setDependencies(data)
                    } else {
                        console.error("Failed to fetch dependencies")
                        setDependencies(null)
                    }
                } catch (e) {
                    console.error("Error fetching dependencies", e)
                    setDependencies(null)
                } finally {
                    setIsLoadingDeps(false)
                }
            }
            fetchDeps()
        } else {
            setDependencies(null)
        }
    }, [priority, open, form, tenant.id])

    const onSubmit = async (data: EditPriorityFormValues) => {
        if (!priority) return

        try {
            setIsLoading(true)

            // Only send changed fields
            const changedFields: Partial<EditPriorityFormValues> = {}
            Object.keys(data).forEach((key) => {
                const fieldKey = key as keyof EditPriorityFormValues
                if (data[fieldKey] !== undefined && data[fieldKey] !== priority[fieldKey]) {
                    changedFields[fieldKey] = data[fieldKey] as any
                }
            })

            if (Object.keys(changedFields).length === 0) {
                toast({
                    title: "No changes",
                    description: "No fields were modified",
                })
                return
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/priorities/${priority.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changedFields),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to update priority")
            }

            toast({
                title: "Success",
                description: "Priority updated successfully",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error updating priority:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to update priority",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    if (!priority) return null

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Edit Priority</DialogTitle>
                    <DialogDescription>
                        Update priority settings for {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        {/* Dependency Warning */}
                        {dependencies && (dependencies.category_count > 0 || dependencies.active_ticket_count > 0) && (
                            <Alert variant="destructive">
                                <AlertTriangle className="h-4 w-4" />
                                <AlertTitle>Attention</AlertTitle>
                                <AlertDescription>
                                    This priority is currently used by:
                                    <ul className="list-disc list-inside mt-1 text-xs">
                                        {dependencies.category_count > 0 && (
                                            <li>
                                                {dependencies.category_count} Categories
                                                <span className="text-muted-foreground ml-1">
                                                    (e.g., {dependencies.categories.slice(0, 3).map(c => c.name).join(", ")})
                                                </span>
                                            </li>
                                        )}
                                        {dependencies.active_ticket_count > 0 && (
                                            <li>{dependencies.active_ticket_count} Active Tickets</li>
                                        )}
                                    </ul>
                                </AlertDescription>
                            </Alert>
                        )}
                        {isLoadingDeps && !dependencies && (
                            <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>Checking dependencies...</span>
                            </div>
                        )}
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Name</FormLabel>
                                    <FormControl>
                                        <Input {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="level"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Level (1-10)</FormLabel>
                                        <FormControl>
                                            <Input type="number" min={1} max={10} {...field} />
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
                                        <FormLabel>Color</FormLabel>
                                        <FormControl>
                                            <div className="flex gap-2">
                                                <Input type="color" className="w-16 h-10" {...field} />
                                                <Input type="text" className="flex-1" {...field} />
                                            </div>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="response_time_hours"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>SLA Response Time (hours)</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={1} max={720} {...field} />
                                    </FormControl>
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
                                    <div className="space-y-1 leading-none">
                                        <FormLabel>Set as default priority</FormLabel>
                                        <FormDescription>
                                            New tickets will use this priority by default
                                        </FormDescription>
                                    </div>
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                                disabled={isLoading}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" disabled={isLoading}>
                                {isLoading ? "Saving..." : "Save Changes"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
