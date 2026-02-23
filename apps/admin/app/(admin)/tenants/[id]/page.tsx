"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
    Building2,
    Users,
    Server,
    Activity,
    Database,
    ArrowLeft,
    Settings,
    Shield,
} from "lucide-react"
import { format } from "date-fns"
import { LucideIcon } from "lucide-react"

const FEATURE_CONFIG: Record<string, { label: string; icon: LucideIcon }> = {
    sso: { label: "تكامل SSO", icon: Shield },
    api_access: { label: "وصول API", icon: Server },
    custom_domain: { label: "نطاق مخصص", icon: Database },
    audit_logs: { label: "سجلات المراجعة", icon: Activity },
    white_label: { label: "العلامة البيضاء", icon: Building2 },
}

import { AppShell } from "@/components/layout/app-shell"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/components/ui/use-toast"
import { systemAdminNavigation } from "@/lib/navigation"
import { Tenant } from "@/lib/types/tenant"
import { TenantStatusBadge } from "@/components/tenants/tenant-status-badge"
import { TenantActions } from "@/components/tenants/tenant-actions"
import { EditTenantModal } from "@/components/tenants/edit-tenant-modal"
import { UserManagementTab } from "@/components/tenants/tabs/user-management-tab"
import { TeamManagementTab } from "@/components/tenants/tabs/team-management-tab"
import { TicketSettingsTab } from "@/components/tenants/tabs/ticket-settings-tab"
import { KnowledgeBaseTab } from "@/components/tenants/tabs/knowledge-base-tab"
import { IntegrationsTab } from "@/components/tenants/tabs/integrations-tab"
import { NotificationSettingsTab } from "@/components/tenants/tabs/notification-settings-tab"
import { BusinessSettingsTab } from "@/components/tenants/tabs/business-settings-tab"
import { EscalationSettingsTab } from "@/components/tenants/tabs/escalation-settings-tab"
import { LandingPageTab } from "@/components/tenants/tabs/landing-page-tab"
import { DistrictsTab } from "@/components/tenants/tabs/districts-tab"
import { ServiceCatalogTab } from "@/components/tenants/tabs/service-catalog-tab"
import { ProductsTab } from "@/components/tenants/tabs/products-tab"

export default function TenantDetailPage() {
    const params = useParams()
    const searchParams = useSearchParams()
    const router = useRouter()
    const { toast } = useToast()
    const [tenant, setTenant] = useState<Tenant | null>(null)
    const [loading, setLoading] = useState(true)
    const [editModalOpen, setEditModalOpen] = useState(false)

    const fetchTenant = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${params.id}`)
            if (!response.ok) throw new Error("Failed to fetch tenant")
            const data = await response.json()
            setTenant(data.tenant)
        } catch (error) {
            console.error("Error fetching tenant:", error)
            toast({
                title: "خطأ",
                description: "فشل تحميل تفاصيل المستأجر",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        if (params.id) {
            fetchTenant()
        }
    }, [params.id])

    useEffect(() => {
        if (searchParams.get("edit") === "true") {
            setEditModalOpen(true)
        }
    }, [searchParams])

    if (loading) {
        return (
            <AppShell navigation={systemAdminNavigation} title="جاري التحميل..." breadcrumbs={[]}>
                <div className="flex h-[50vh] items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
            </AppShell>
        )
    }

    if (!tenant) {
        return (
            <AppShell navigation={systemAdminNavigation} title="غير موجود" breadcrumbs={[]}>
                <div className="flex flex-col items-center justify-center py-12">
                    <h2 className="text-xl font-semibold">المستأجر غير موجود</h2>
                    <Button variant="link" onClick={() => router.push("/tenants")}>
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        العودة للمستأجرين
                    </Button>
                </div>
            </AppShell>
        )
    }

    return (
        <>
            <AppShell
                navigation={systemAdminNavigation}
                title={tenant.name}
                description={`${tenant.subdomain}.${process.env.NEXT_PUBLIC_DOMAIN || 'yourdomain.com'}`}
                breadcrumbs={[
                    { label: "لوحة التحكم", href: "/dashboard" },
                    { label: "المستأجرين", href: "/tenants" },
                    { label: tenant.name },
                ]}
                activeHref="/tenants"
                actions={
                    <div className="flex items-center gap-2">
                        <TenantActions tenant={tenant} onUpdate={fetchTenant} />
                    </div>
                }
            >
                <div className="space-y-6">
                    {/* Header Stats */}
                    <div className="grid gap-4 md:grid-cols-3">
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">الحالة</CardTitle>
                                <Activity className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <TenantStatusBadge status={tenant.status} />
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">الخطة</CardTitle>
                                <Building2 className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold capitalize">{tenant.subscription_tier}</div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">المستخدمون</CardTitle>
                                <Users className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{tenant.user_count || 0}</div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Tabs for detailed views */}
                    <Tabs defaultValue="overview" className="space-y-4">
                        <TabsList>
                            <TabsTrigger value="overview">نظرة عامة</TabsTrigger>
                            <TabsTrigger value="users">المستخدمون</TabsTrigger>
                            <TabsTrigger value="teams">الفرق</TabsTrigger>
                            <TabsTrigger value="tickets">التذاكر</TabsTrigger>
                            <TabsTrigger value="knowledge">قاعدة المعرفة</TabsTrigger>
                            <TabsTrigger value="integrations">التكاملات</TabsTrigger>
                            <TabsTrigger value="notifications">الإشعارات</TabsTrigger>
                            <TabsTrigger value="escalation">التصعيد</TabsTrigger>
                            <TabsTrigger value="settings">الإعدادات</TabsTrigger>
                            <TabsTrigger value="landing-page">الصفحة المقصودة</TabsTrigger>
                            <TabsTrigger value="districts">المديريات</TabsTrigger>
                            <TabsTrigger value="services">كتالوج الخدمات</TabsTrigger>
                            <TabsTrigger value="products">المنتجات</TabsTrigger>
                        </TabsList>

                        <TabsContent value="overview" className="space-y-4">
                            <div className="grid gap-4 md:grid-cols-2">
                                <Card>
                                    <CardHeader>
                                        <CardTitle>التفاصيل</CardTitle>
                                        <CardDescription>تفاصيل إعدادات المستأجر</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <p className="text-sm font-medium text-muted-foreground">معرف المستأجر</p>
                                                <p className="font-mono text-sm">{tenant.id}</p>
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-muted-foreground">المخطط</p>
                                                <p className="font-mono text-sm">{tenant.schema_name}</p>
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-muted-foreground">تاريخ الإنشاء</p>
                                                <p className="text-sm">{format(new Date(tenant.created_at), "PPpp")}</p>
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-muted-foreground">الاشتراك</p>
                                                <p className="text-sm capitalize">{tenant.subscription_tier}</p>
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-muted-foreground">حجم الشركة</p>
                                                <p className="text-sm">{tenant.settings?.company_size || "غير محدد"}</p>
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-muted-foreground">الصناعة</p>
                                                <p className="text-sm">{tenant.settings?.industry || "غير محدد"}</p>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader>
                                        <CardTitle>الميزات</CardTitle>
                                        <CardDescription>الميزات المفعلة لهذا المستأجر</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="space-y-2">
                                            {tenant.features && Object.entries(tenant.features).length > 0 ? (
                                                Object.entries(tenant.features).map(([key, enabled]) => {
                                                    if (!enabled) return null
                                                    const config = FEATURE_CONFIG[key] || { label: key.replace(/_/g, " "), icon: Shield }
                                                    const Icon = config.icon

                                                    return (
                                                        <div key={key} className="flex items-center justify-between rounded-lg border p-3">
                                                            <div className="flex items-center gap-2">
                                                                <Icon className="h-4 w-4 text-primary" />
                                                                <span className="text-sm font-medium capitalize">{config.label}</span>
                                                            </div>
                                                            <Badge variant="outline">مفعل</Badge>
                                                        </div>
                                                    )
                                                })
                                            ) : (
                                                <div className="text-sm text-muted-foreground text-center py-4">
                                                    لا توجد ميزات مفعلة
                                                </div>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        </TabsContent>

                        <TabsContent value="users">
                            <Card>
                                <CardHeader>
                                    <CardTitle>المستخدمون</CardTitle>
                                    <CardDescription>
                                        إدارة مستخدمي هذا المستأجر.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <UserManagementTab tenant={tenant} />
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="teams">
                            <Card>
                                <CardHeader>
                                    <CardTitle>الفرق</CardTitle>
                                    <CardDescription>
                                        إدارة الفرق وتوزيع التذاكر.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <TeamManagementTab tenant={tenant} />
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="tickets">
                            <TicketSettingsTab tenant={tenant} />
                        </TabsContent>

                        <TabsContent value="knowledge">
                            <KnowledgeBaseTab tenant={tenant} />
                        </TabsContent>

                        <TabsContent value="integrations">
                            <IntegrationsTab tenant={tenant} />
                        </TabsContent>

                        <TabsContent value="notifications">
                            <NotificationSettingsTab tenantId={tenant.id} />
                        </TabsContent>

                        <TabsContent value="escalation">
                            <EscalationSettingsTab tenantId={tenant.id} />
                        </TabsContent>

                        <TabsContent value="settings">
                            <Card>
                                <CardHeader>
                                    <CardTitle>إعدادات العمل</CardTitle>
                                    <CardDescription>
                                        إدارة ساعات العمل والعطلات وقواعد التصعيد
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <BusinessSettingsTab tenant={tenant} />
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="landing-page">
                            <LandingPageTab tenant={tenant} />
                        </TabsContent>

                        <TabsContent value="districts">
                            <Card>
                                <CardHeader>
                                    <CardTitle>المديريات</CardTitle>
                                    <CardDescription>
                                        إدارة المديريات والمناطق الجغرافية
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <DistrictsTab tenant={tenant} />
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="services">
                            <Card>
                                <CardHeader>
                                    <CardTitle>كتالوج الخدمات</CardTitle>
                                    <CardDescription>
                                        إدارة كتالوج الخدمات الحكومية والمدنية
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <ServiceCatalogTab tenant={tenant} />
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="products">
                            <Card>
                                <CardHeader>
                                    <CardTitle>المنتجات والفئات</CardTitle>
                                    <CardDescription>
                                        إدارة المنتجات وفئات المنتجات
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <ProductsTab tenant={tenant} />
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>
                </div>
            </AppShell>

            <EditTenantModal
                tenant={tenant}
                open={editModalOpen}
                onOpenChange={(open) => {
                    setEditModalOpen(open)
                    if (!open) {
                        // Remove edit param from URL
                        const newSearchParams = new URLSearchParams(searchParams.toString())
                        newSearchParams.delete("edit")
                        router.replace(`/tenants/${tenant.id}?${newSearchParams.toString()}`)
                    }
                }}
                onSuccess={fetchTenant}
            />
        </>
    )
}
