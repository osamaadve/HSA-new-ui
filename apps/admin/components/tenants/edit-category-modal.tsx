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
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"

const editCategorySchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters").max(100).optional(),
    description: z.string().optional(),
    parent_id: z.string().uuid("Invalid parent category").optional().nullable(),
    is_active: z.boolean().optional(),
})

type EditCategoryFormValues = z.infer<typeof editCategorySchema>

interface TenantCategory {
    id: string
    name: string
    description: string
    parent_id: string | null
    parent_name: string | null
    is_active: boolean
}

interface EditCategoryModalProps {
    tenant: Tenant
    category: TenantCategory | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    categories: Array<{ id: string; name: string; parent_name?: string | null }>
}

export function EditCategoryModal({
    tenant,
    category,
    open,
    onOpenChange,
    onSuccess,
    categories,
}: EditCategoryModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)

    const form = useForm<EditCategoryFormValues>({
        resolver: zodResolver(editCategorySchema),
        defaultValues: {
            name: "",
            description: "",
            parent_id: null,
            is_active: true,
        },
    })

    useEffect(() => {
        if (category && open) {
            form.reset({
                name: category.name,
                description: category.description || "",
                parent_id: category.parent_id,
                is_active: category.is_active,
            })
        }
    }, [category, open, form])

    const onSubmit = async (data: EditCategoryFormValues) => {
        if (!category) return

        try {
            setIsLoading(true)

            // Only send changed fields
            const changedFields: Partial<EditCategoryFormValues> = {}
            Object.keys(data).forEach((key) => {
                const fieldKey = key as keyof EditCategoryFormValues
                if (data[fieldKey] !== undefined && data[fieldKey] !== category[fieldKey]) {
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

            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories/${category.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changedFields),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to update category")
            }

            toast({
                title: "Success",
                description: "Category updated successfully",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error updating category:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to update category",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    if (!category) return null

    // Filter out current category and its children from parent options
    const availableParents = categories.filter(
        (cat) => cat.id !== category.id && !cat.parent_name
    )

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Edit Category</DialogTitle>
                    <DialogDescription>
                        Update category settings for {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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

                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Description</FormLabel>
                                    <FormControl>
                                        <Textarea rows={3} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="parent_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Parent Category</FormLabel>
                                    <Select
                                        onValueChange={(value) => 
                                            field.onChange(value === "none" ? null : value)
                                        }
                                        defaultValue={field.value || "none"}
                                    >
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="None (Root category)" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="none">None (Root category)</SelectItem>
                                            {availableParents.map((cat) => (
                                                <SelectItem key={cat.id} value={cat.id}>
                                                    {cat.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormDescription>
                                        Make this a subcategory under an existing category
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="is_active"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                                    <FormControl>
                                        <Checkbox
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                    <div className="space-y-1 leading-none">
                                        <FormLabel>Active</FormLabel>
                                        <FormDescription>
                                            Category is available for ticket assignment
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
