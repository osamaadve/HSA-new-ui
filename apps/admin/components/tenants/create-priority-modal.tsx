"use client"

import { useState } from "react"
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
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"

const createPrioritySchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters").max(50),
    level: z.coerce.number().int().min(1, "Level must be at least 1").max(10, "Level must be at most 10"),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid hex color"),
    response_time_hours: z.coerce.number().int().min(1, "Must be at least 1 hour").max(720, "Must be at most 720 hours"),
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
        resolver: zodResolver(createPrioritySchema),
        defaultValues: {
            name: "",
            level: 5,
            color: "#808080",
            response_time_hours: 24,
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
                title: "Success",
                description: "Priority created successfully",
            })

            form.reset()
            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error creating priority:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to create priority",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create New Priority</DialogTitle>
                    <DialogDescription>
                        Add a new ticket priority level to {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Name *</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g., Critical, High, Normal" {...field} />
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
                                        <FormLabel>Level (1-10) *</FormLabel>
                                        <FormControl>
                                            <Input type="number" min={1} max={10} {...field} />
                                        </FormControl>
                                        <FormDescription>1 = Highest priority</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="color"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Color *</FormLabel>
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
                        </div>

                        <FormField
                            control={form.control}
                            name="response_time_hours"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>SLA Response Time (hours) *</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={1} max={720} {...field} />
                                    </FormControl>
                                    <FormDescription>
                                        Expected response time in hours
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
                                    <div className="space-y-1 leading-none">
                                        <FormLabel>
                                            Set as default priority
                                        </FormLabel>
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
                                {isLoading ? "Creating..." : "Create Priority"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
