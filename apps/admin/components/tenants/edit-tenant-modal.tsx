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
import { Tenant, UpdateTenantRequest, TenantStatus, SubscriptionTier } from "@/lib/types/tenant"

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
                title: "تم الحفظ",
                description: `تم تحديث ${formData.name} بنجاح`,
                variant: "success",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error) {
            toast({
                title: "خطأ",
                description: "فشل في تحديث المستأجر",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Modal open={open} onOpenChange={onOpenChange}>
            <ModalContent className="sm:max-w-2xl">
                <ModalHeader>
                    <ModalTitle>تعديل {tenant?.name}</ModalTitle>
                    <ModalDescription>تحديث معلومات وإعدادات المستأجر</ModalDescription>
                </ModalHeader>

                <div className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Input
                            label="اسم المستأجر"
                            value={formData.name}
                            onChange={(e) =>
                                setFormData({ ...formData, name: e.target.value })
                            }
                        />
                        <Input
                            label="النطاق الفرعي"
                            value={tenant?.subdomain || ""}
                            disabled
                        />
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        <SelectField
                            label="الحالة"
                            value={formData.status}
                            onValueChange={(value) =>
                                setFormData({ ...formData, status: value as TenantStatus })
                            }
                        >
                            <SelectItem value="active">نشط</SelectItem>
                            <SelectItem value="suspended">معلق</SelectItem>
                            <SelectItem value="archived">مؤرشف</SelectItem>
                        </SelectField>

                        <SelectField
                            label="مستوى الاشتراك"
                            value={formData.subscription_tier}
                            onValueChange={(value) =>
                                setFormData({ ...formData, subscription_tier: value as SubscriptionTier })
                            }
                        >
                            <SelectItem value="professional">احترافي</SelectItem>
                            <SelectItem value="enterprise">مؤسسي</SelectItem>
                        </SelectField>
                    </div>

                    {tenant && (
                        <div className="rounded-xl border border-border bg-muted/30 p-4">
                            <p className="text-sm font-medium">معلومات قاعدة البيانات</p>
                            <div className="mt-2 space-y-1">
                                <p className="text-xs text-muted-foreground">
                                    المخطط: <span className="font-mono">{tenant.schema_name}</span>
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    المعرّف: <span className="font-mono">{tenant.id}</span>
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                <ModalFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        <X className="h-4 w-4" />
                        إلغاء
                    </Button>
                    <Button onClick={handleSave} disabled={loading}>
                        <Save className="h-4 w-4" />
                        حفظ التغييرات
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    )
}
