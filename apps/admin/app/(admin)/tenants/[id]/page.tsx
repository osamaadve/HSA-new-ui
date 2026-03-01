"use client"

import { useEffect, useState, useMemo, lazy, Suspense } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
    Building2,
    Users,
    Server,
    Activity,
    Database,
    ArrowLeft,
    Shield,
} from "lucide-react"
import { format } from "date-fns"
import { LucideIcon } from "lucide-react"
import { useAdminPermissions, PermissionKey } from "@/lib/hooks/use-admin-permissions"

const FEATURE_CONFIG: Record<string, { label: string; icon: LucideIcon }> = {
    sso: { label: "تكامل SSO", icon: Shield },
    api_access: { label: "وصول API", icon: Server },
    custom_domain: { label: "نطاق مخصص", icon: Database },
    audit_logs: { label: "سجلات المراجعة", icon: Activity },
    white_label: { label: "العلامة البيضاء", icon: Building2 },
}

// Tenant Settings Tab Configuration
interface TenantSettingsTab {
    id: string
    label: string
    permission: PermissionKey | null // null means always visible
}

const TENANT_SETTINGS_TABS: TenantSettingsTab[] = [
    {
        id: 'overview',
        label: 'نظرة عامة',
        permission: null, // Always visible
    },
    {
        id: 'users',
        label: 'المستخدمون',
        permission: 'tenant_settings.users',
    },
    {
        id: 'teams',
        label: 'الفرق',
        permission: 'tenant_settings.teams',
    },
    {
        id: 'tickets',
        label: 'التذاكر',
        permission: 'tenant_settings.tickets',
    },
    {
        id: 'knowledge',
        label: 'قاعدة المعرفة',
        permission: 'tenant_settings.knowledge_base',
    },
    {
        id: 'integrations',
        label: 'التكاملات',
        permission: 'tenant_settings.integrations',
    },
    {
        id: 'ai-settings',
        label: 'إعدادات القنوات',
        permission: 'tenant_settings.integrations',
    },
    {
        id: 'ai-limits',
        label: 'حدود AI',
        permission: 'tenant_settings.integrations',
    },
    {
        id: 'ai-credentials',
        label: 'مفاتيح API',
        permission: 'tenant_settings.integrations',
    },
    {
        id: 'notifications',
        label: 'الإشعارات',
        permission: 'tenant_settings.notifications',
    },
    {
        id: 'landing-page',
        label: 'الصفحة المقصودة',
        permission: 'tenant_settings.landing_pages',
    },
    {
        id: 'products',
        label: 'المنتجات',
        permission: 'tenant_settings.products',
    },
    {
        id: 'services',
        label: 'كتالوج الخدمات',
        permission: 'tenant_settings.categories',
    },
    {
        id: 'districts',
        label: 'المديريات',
        permission: 'tenant_settings.districts',
    },
    {
        id: 'settings',
        label: 'إعدادات العمل',
        permission: 'tenant_settings.business_settings',
    },
    {
        id: 'escalation',
        label: 'التصعيد',
        permission: 'tenant_settings.escalations',
    },
]

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { TenantStatusBadge } from "@/components/tenants/tenant-status-badge"
import { TenantActions } from "@/components/tenants/tenant-actions"
import { EditTenantModal } from "@/components/tenants/edit-tenant-modal"

// Lazy load tab components for better performance
const UserManagementTab = lazy(() => import("@/components/tenants/tabs/user-management-tab").then(m => ({ default: m.UserManagementTab })))
const TeamManagementTab = lazy(() => import("@/components/tenants/tabs/team-management-tab").then(m => ({ default: m.TeamManagementTab })))
const TicketSettingsTab = lazy(() => import("@/components/tenants/tabs/ticket-settings-tab").then(m => ({ default: m.TicketSettingsTab })))
const KnowledgeBaseTab = lazy(() => import("@/components/tenants/tabs/knowledge-base-tab").then(m => ({ default: m.KnowledgeBaseTab })))
const IntegrationsTab = lazy(() => import("@/components/tenants/tabs/integrations-tab").then(m => ({ default: m.IntegrationsTab })))
const AIPlatformSettingsTab = lazy(() => import("@/components/tenants/tabs/ai-platform-settings-tab").then(m => ({ default: m.AIPlatformSettingsTab })))
const AILimitsTab = lazy(() => import("@/components/tenants/tabs/ai-limits-tab").then(m => ({ default: m.AILimitsTab })))
const AICredentialsTab = lazy(() => import("@/components/tenants/tabs/ai-credentials-tab").then(m => ({ default: m.AICredentialsTab })))
const NotificationSettingsTab = lazy(() => import("@/components/tenants/tabs/notification-settings-tab").then(m => ({ default: m.NotificationSettingsTab })))
const BusinessSettingsTab = lazy(() => import("@/components/tenants/tabs/business-settings-tab").then(m => ({ default: m.BusinessSettingsTab })))
const EscalationSettingsTab = lazy(() => import("@/components/tenants/tabs/escalation-settings-tab").then(m => ({ default: m.EscalationSettingsTab })))
const LandingPageTab = lazy(() => import("@/components/tenants/tabs/landing-page-tab").then(m => ({ default: m.LandingPageTab })))
const DistrictsTab = lazy(() => import("@/components/tenants/tabs/districts-tab").then(m => ({ default: m.DistrictsTab })))
const ServiceCatalogTab = lazy(() => import("@/components/tenants/tabs/service-catalog-tab").then(m => ({ default: m.ServiceCatalogTab })))
const ProductsTab = lazy(() => import("@/components/tenants/tabs/products-tab").then(m => ({ default: m.ProductsTab })))

// Loading skeleton for tab content
const TabLoadingSkeleton = () => (
    <div className="space-y-4">
        <div className="h-8 w-48 bg-muted animate-pulse rounded" />
        <div className="h-32 bg-muted animate-pulse rounded" />
        <div className="h-32 bg-muted animate-pulse rounded" />
    </div>
)

export default function TenantDetailPage() {
    const params = useParams()
    const searchParams = useSearchParams()
    const router = useRouter()
    const { toast } = useToast()
    const [tenant, setTenant] = useState<Tenant | null>(null)
    const [loading, setLoading] = useState(true)
    const [editModalOpen, setEditModalOpen] = useState(false)
    
    // Permission-based tab filtering
    const { hasPermission, isLoading: permissionsLoading } = useAdminPermissions()
    
    // Filter tabs based on permissions
    const visibleTabs = useMemo(() => {
        if (permissionsLoading) return []
        
        return TENANT_SETTINGS_TABS.filter(tab => {
            // Always show tabs without permission requirement
            if (!tab.permission) return true
            
            // Check if admin has the required permission
            return hasPermission(tab.permission)
        })
    }, [hasPermission, permissionsLoading])
    
    // Detect when only Overview tab is visible
    const showLimitedAccessMessage = useMemo(() => {
        return visibleTabs.length === 1 && visibleTabs[0].id === 'overview'
    }, [visibleTabs])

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
            <div className="flex h-[50vh] items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
        )
    }

    if (!tenant) {
        return (
            <div className="flex flex-col items-center justify-center py-12">
                <h2 className="text-xl font-semibold">المستأجر غير موجود</h2>
                <Button variant="link" onClick={() => router.push("/tenants")}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    العودة للمستأجرين
                </Button>
            </div>
        )
    }

    return (
        <>
            <div className="space-y-4 mb-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold">{tenant.name}</h1>
                        <p className="text-muted-foreground">{tenant.subdomain}.{process.env.NEXT_PUBLIC_DOMAIN || 'yourdomain.com'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <TenantActions tenant={tenant} onUpdate={fetchTenant} />
                    </div>
                </div>
            </div>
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
                        {/* Limited Access Message */}
                        {showLimitedAccessMessage && (
                            <div className="mb-4 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                                <div className="flex items-start gap-3">
                                    <Shield className="h-5 w-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                                            صلاحيات محدودة
                                        </p>
                                        <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                                            لديك وصول محدود لإعدادات المستأجر. للوصول إلى المزيد من الإعدادات، يرجى التواصل مع مسؤول النظام.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                        
                        <TabsList>
                            {visibleTabs.map(tab => (
                                <TabsTrigger key={tab.id} value={tab.id}>
                                    {tab.label}
                                </TabsTrigger>
                            ))}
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
                                    <Suspense fallback={<TabLoadingSkeleton />}>
                                        <UserManagementTab tenant={tenant} />
                                    </Suspense>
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
                                    <Suspense fallback={<TabLoadingSkeleton />}>
                                        <TeamManagementTab tenant={tenant} />
                                    </Suspense>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="tickets">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <TicketSettingsTab tenant={tenant} />
                            </Suspense>
                        </TabsContent>

                        <TabsContent value="knowledge">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <KnowledgeBaseTab tenant={tenant} />
                            </Suspense>
                        </TabsContent>

                        <TabsContent value="integrations">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <IntegrationsTab tenant={tenant} />
                            </Suspense>
                        </TabsContent>

                        <TabsContent value="ai-settings">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <AIPlatformSettingsTab tenant={tenant} />
                            </Suspense>
                        </TabsContent>

                        <TabsContent value="ai-limits">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <AILimitsTab tenant={tenant} />
                            </Suspense>
                        </TabsContent>

                        <TabsContent value="ai-credentials">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <AICredentialsTab tenant={tenant} />
                            </Suspense>
                        </TabsContent>

                        <TabsContent value="notifications">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <NotificationSettingsTab tenantId={tenant.id} />
                            </Suspense>
                        </TabsContent>

                        <TabsContent value="escalation">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <EscalationSettingsTab tenantId={tenant.id} />
                            </Suspense>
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
                                    <Suspense fallback={<TabLoadingSkeleton />}>
                                        <BusinessSettingsTab tenant={tenant} />
                                    </Suspense>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="landing-page">
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <LandingPageTab tenant={tenant} />
                            </Suspense>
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
                                    <Suspense fallback={<TabLoadingSkeleton />}>
                                        <DistrictsTab tenant={tenant} />
                                    </Suspense>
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
                                    <Suspense fallback={<TabLoadingSkeleton />}>
                                        <ServiceCatalogTab tenant={tenant} />
                                    </Suspense>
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
                                    <Suspense fallback={<TabLoadingSkeleton />}>
                                        <ProductsTab tenant={tenant} />
                                    </Suspense>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>
                </div>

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
