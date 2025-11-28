"use client"

import { useState } from "react"
import { notFound, useRouter } from "next/navigation"
import { Save, X } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SelectField, SelectItem } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { toast } from "@/components/ui/use-toast"
import { companies } from "@/data/companies"

export default function EditCompanyPage({ params }: { params: { companyId: string } }) {
    const router = useRouter()
    const company = companies.find((c) => c.id === params.companyId)

    const [formData, setFormData] = useState({
        name: company?.name || "",
        domain: company?.domain || "",
        status: company?.status || "نشطة",
        maxUsers: "100",
        subscriptionTier: "professional",
    })

    if (!company) {
        notFound()
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        toast({
            title: "تم الحفظ",
            description: `تم تحديث ${formData.name} بنجاح`,
            variant: "success",
        })
        router.push(`/companies/${company.id}`)
    }

    return (
        <AppShell
            title={`تعديل ${company.name}`}
            description="تحديث معلومات الشركة والإعدادات"
            breadcrumbs={[
                { label: "الرئيسية", href: "/dashboard" },
                { label: "إدارة الشركات", href: "/companies" },
                { label: company.name, href: `/companies/${company.id}` },
                { label: "تعديل" },
            ]}
            activeHref="/companies"
        >
            <form onSubmit={handleSubmit}>
                <div className="space-y-6">
                    {/* Basic Information */}
                    <section className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
                        <h2 className="mb-4 text-lg font-semibold">المعلومات الأساسية</h2>
                        <div className="grid gap-4 md:grid-cols-2">
                            <Input
                                label="اسم الشركة"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                required
                            />
                            <Input
                                label="النطاق"
                                value={formData.domain}
                                onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
                                helperText="مثال: company.hsa.com"
                                required
                                dir="ltr"
                            />
                        </div>
                    </section>

                    {/* Status & Subscription */}
                    <section className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
                        <h2 className="mb-4 text-lg font-semibold">الحالة والاشتراك</h2>
                        <div className="grid gap-4 md:grid-cols-3">
                            <SelectField
                                label="حالة الشركة"
                                value={formData.status}
                                onValueChange={(value) => setFormData({ ...formData, status: value })}
                            >
                                <SelectItem value="نشطة">نشطة</SelectItem>
                                <SelectItem value="معلقة">معلقة</SelectItem>
                                <SelectItem value="محذوفة">محذوفة</SelectItem>
                            </SelectField>

                            <SelectField
                                label="مستوى الاشتراك"
                                value={formData.subscriptionTier}
                                onValueChange={(value) => setFormData({ ...formData, subscriptionTier: value })}
                            >
                                <SelectItem value="basic">أساسي</SelectItem>
                                <SelectItem value="professional">احترافي</SelectItem>
                                <SelectItem value="enterprise">مؤسسي</SelectItem>
                            </SelectField>

                            <Input
                                label="الحد الأقصى للمستخدمين"
                                type="number"
                                value={formData.maxUsers}
                                onChange={(e) => setFormData({ ...formData, maxUsers: e.target.value })}
                                required
                            />
                        </div>
                    </section>

                    {/* Database Information */}
                    <section className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
                        <h2 className="mb-4 text-lg font-semibold">معلومات قاعدة البيانات</h2>
                        <div className="space-y-4">
                            <div>
                                <p className="text-sm text-muted-foreground">اسم قاعدة البيانات</p>
                                <p className="font-mono text-sm">tenant_{company.id}_hsa</p>
                                <Badge variant="outline" className="mt-2">للقراءة فقط</Badge>
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground">معرف الشركة</p>
                                <p className="font-mono text-sm">{company.id}</p>
                                <Badge variant="outline" className="mt-2">للقراءة فقط</Badge>
                            </div>
                        </div>
                    </section>

                    {/* Action Buttons */}
                    <div className="flex justify-end gap-3">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => router.push(`/companies/${company.id}`)}
                        >
                            <X className="h-4 w-4" />
                            إلغاء
                        </Button>
                        <Button type="submit">
                            <Save className="h-4 w-4" />
                            حفظ التغييرات
                        </Button>
                    </div>
                </div>
            </form>
        </AppShell>
    )
}
