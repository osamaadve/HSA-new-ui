"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
    ModalTrigger,
} from "@/components/ui/modal"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { AdminLevel } from "@/lib/types/system-admin"

const formSchema = z.object({
    full_name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Invalid email address"),
    password: z.string().min(8, "Password must be at least 8 characters").optional(),
    admin_level: z.enum(["super_admin", "admin", "support"] as [string, ...string[]]),
})

type FormValues = z.infer<typeof formSchema>

interface CreateAdminModalProps {
    onSuccess?: () => void
}

export function CreateAdminModal({ onSuccess }: CreateAdminModalProps) {
    const [open, setOpen] = useState(false)
    const [loading, setLoading] = useState(false)
    const { toast } = useToast()

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            full_name: "",
            email: "",
            password: "",
            admin_level: "admin",
        },
    })

    const onSubmit = async (values: FormValues) => {
        try {
            setLoading(true)

            const response = await fetch("/api/admin/system-admins", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || "Failed to create admin")
            }

            toast({
                title: "Success",
                description: "System admin created successfully",
            })

            setOpen(false)
            form.reset()
            onSuccess?.()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "Error",
                description: error instanceof Error ? error.message : "Something went wrong",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Modal open={open} onOpenChange={setOpen}>
            <ModalTrigger asChild>
                <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    Add System Admin
                </Button>
            </ModalTrigger>
            <ModalContent>
                <ModalHeader>
                    <ModalTitle>Add System Admin</ModalTitle>
                    <ModalDescription>
                        Create a new system administrator account.
                    </ModalDescription>
                </ModalHeader>

                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                    <div className="space-y-2">
                        <label htmlFor="full_name" className="text-sm font-medium">
                            Full Name
                        </label>
                        <Input
                            id="full_name"
                            placeholder="John Doe"
                            {...form.register("full_name")}
                        />
                        {form.formState.errors.full_name && (
                            <p className="text-sm text-red-500">
                                {form.formState.errors.full_name.message}
                            </p>
                        )}
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="email" className="text-sm font-medium">
                            Email
                        </label>
                        <Input
                            id="email"
                            type="email"
                            placeholder="john@example.com"
                            {...form.register("email")}
                        />
                        {form.formState.errors.email && (
                            <p className="text-sm text-red-500">
                                {form.formState.errors.email.message}
                            </p>
                        )}
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="password" className="text-sm font-medium">
                            Password (Optional)
                        </label>
                        <Input
                            id="password"
                            type="password"
                            placeholder="Leave empty to auto-generate"
                            {...form.register("password")}
                        />
                        <p className="text-xs text-muted-foreground">
                            If left empty, a random password will be generated.
                        </p>
                        {form.formState.errors.password && (
                            <p className="text-sm text-red-500">
                                {form.formState.errors.password.message}
                            </p>
                        )}
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="admin_level" className="text-sm font-medium">
                            Role
                        </label>
                        <Select
                            onValueChange={(value) => form.setValue("admin_level", value as AdminLevel)}
                            defaultValue={form.getValues("admin_level")}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Select a role" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="super_admin">Super Admin</SelectItem>
                                <SelectItem value="admin">Admin</SelectItem>
                                <SelectItem value="support">Support</SelectItem>
                            </SelectContent>
                        </Select>
                        {form.formState.errors.admin_level && (
                            <p className="text-sm text-red-500">
                                {form.formState.errors.admin_level.message}
                            </p>
                        )}
                    </div>

                    <ModalFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setOpen(false)}
                            disabled={loading}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={loading}>
                            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Create Admin
                        </Button>
                    </ModalFooter>
                </form>
            </ModalContent>
        </Modal>
    )
}
