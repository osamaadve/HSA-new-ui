"use client"

import { useState, useEffect } from "react"
import { Save, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
} from "@/components/ui/modal"
import { SelectField, SelectItem } from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { Tenant, UpdateTenantRequest } from "@/lib/types/tenant"

interface EditTenantModalProps {
    tenant: Tenant | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function EditTenantModal({ tenant, open, onOpenChange, onSuccess }: EditTenantModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [formData, setFormData] = useState<UpdateTenantRequest>({
        name: "",
        status: "active",
        subscription_tier: "professional",
    })

    useEffect(() => {
        if (tenant) {
            setFormData({
                name: tenant.name,
                status: tenant.status,
                subscription_tier: tenant.subscription_tier,
            })
        }
    }, [tenant])

    const handleSave = async () => {
        if (!tenant) return

        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData),
            })

            if (!response.ok) throw new Error("Failed to update tenant")

            toast({
                title: "Saved",
                description: `${formData.name} updated successfully`,
                variant: "success",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to update tenant",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Modal open={open} onOpenChange={onOpenChange}>
            <ModalContent className="max-w-2xl">
                <ModalHeader>
                    <ModalTitle>Edit {tenant?.name}</ModalTitle>
                    <ModalDescription>Update tenant information and settings</ModalDescription>
                </ModalHeader>

                <div className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Input
                            label="Tenant Name"
                            value={formData.name}
                            onChange={(e) =>
                                setFormData({ ...formData, name: e.target.value })
                            }
                        />
                        <Input
                            label="Subdomain"
                            value={tenant?.subdomain || ""}
                            disabled
                        />
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        <SelectField
                            label="Status"
                            value={formData.status}
                            onValueChange={(value) =>
                                setFormData({ ...formData, status: value as any })
                            }
                        >
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="suspended">Suspended</SelectItem>
                            <SelectItem value="inactive">Inactive</SelectItem>
                        </SelectField>

                        <SelectField
                            label="Subscription Tier"
                            value={formData.subscription_tier}
                            onValueChange={(value) =>
                                setFormData({ ...formData, subscription_tier: value as any })
                            }
                        >
                            <SelectItem value="professional">Professional</SelectItem>
                            <SelectItem value="enterprise">Enterprise</SelectItem>
                        </SelectField>
                    </div>

                    {tenant && (
                        <div className="rounded-xl border border-border bg-muted/30 p-4">
                            <p className="text-sm font-medium">Database Information</p>
                            <div className="mt-2 space-y-1">
                                <p className="text-xs text-muted-foreground">
                                    Schema: <span className="font-mono">{tenant.schema_name}</span>
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    ID: <span className="font-mono">{tenant.id}</span>
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                <ModalFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        <X className="h-4 w-4" />
                        Cancel
                    </Button>
                    <Button onClick={handleSave} disabled={loading}>
                        <Save className="h-4 w-4" />
                        Save Changes
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    )
}
