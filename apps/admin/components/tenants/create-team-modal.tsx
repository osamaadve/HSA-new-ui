"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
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
import { Textarea } from "@/components/ui/textarea"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"

const formSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    description: z.string().optional(),
    distribution_method: z.enum(["round_robin", "load_balanced", "manual"]).default("manual"),
    max_active_tickets_per_user: z.string().optional(),
})

interface CreateTeamModalProps {
    tenant: Tenant
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function CreateTeamModal({
    tenant,
    open,
    onOpenChange,
    onSuccess,
}: CreateTeamModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: "",
            description: "",
            distribution_method: "manual",
            max_active_tickets_per_user: "",
        },
    })

    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        try {
            setLoading(true)

            const payload = {
                name: values.name,
                description: values.description,
                settings: {
                    distribution_method: values.distribution_method,
                    max_active_tickets_per_user: values.max_active_tickets_per_user
                        ? parseInt(values.max_active_tickets_per_user)
                        : undefined,
                },
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/teams`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "Failed to create team")
            }

            toast({
                title: "Success",
                description: "Team created successfully",
            })
            form.reset()
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error creating team:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to create team",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create Team</DialogTitle>
                    <DialogDescription>
                        Add a new team to {tenant.name}.
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Team Name</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Level 1 Support" {...field} />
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
                                    <FormLabel>Description</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Handles general inquiries..." {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="distribution_method"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Distribution Method</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select method" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="manual">Manual Assignment</SelectItem>
                                                <SelectItem value="round_robin">Round Robin</SelectItem>
                                                <SelectItem value="load_balanced">Load Balanced</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormDescription>
                                            How tickets are assigned.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="max_active_tickets_per_user"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Max Active Tickets</FormLabel>
                                        <FormControl>
                                            <Input type="number" placeholder="Optional" {...field} />
                                        </FormControl>
                                        <FormDescription>
                                            Limit per agent.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                                disabled={loading}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" disabled={loading}>
                                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Create Team
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
