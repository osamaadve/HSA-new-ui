"use client"

import { useEffect, useState, lazy, Suspense, useCallback, useRef } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
    Building2,
    Users,
    Server,
    Activity,
    Database,
    ArrowLeft,
    Shield,
    SearchX,
    Maximize2,
    Minimize2,
} from "lucide-react"
import { format } from "date-fns"
import { LucideIcon } from "lucide-react"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

const FEATURE_CONFIG: Record<string, { label: string; icon: LucideIcon }> = {
    sso: { label: "تكامل SSO", icon: Shield },
    api_access: { label: "وصول API", icon: Server },
    custom_domain: { label: "نطاق مخصص", icon: Database },
    audit_logs: { label: "سجلات المراجعة", icon: Activity },
    white_label: { label: "العلامة البيضاء", icon: Building2 },
}

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { TenantStatusBadge } from "@/components/tenants/tenant-status-badge"
import { TenantActions } from "@/components/tenants/tenant-actions"
// EditTenantModal disabled - import removed
import { TenantSettingsSidebar, getVisibleTabs, TENANT_SETTINGS_CATEGORIES } from "@/components/tenants/tenant-settings-sidebar"
import { TenantSettingsMobileNav } from "@/components/tenants/tenant-settings-mobile-nav"
import { TenantQuickNav, type TenantSummary } from "@/components/tenants/tenant-quick-nav"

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
const MediaTab = lazy(() => import("@/components/tenants/tabs/media-tab").then(m => ({ default: m.MediaTab })))

// Loading skeleton for tab content
const TabLoadingSkeleton = () => (
    <div className="space-y-4">
        <div className="h-8 w-48 skeleton" />
        <div className="h-32 skeleton" />
        <div className="h-32 skeleton" />
    </div>
)

export default function TenantDetailPage() {
    const params = useParams()
    const searchParams = useSearchParams()
    const router = useRouter()
    const { toast } = useToast()
    const [tenant, setTenant] = useState<Tenant | null>(null)
    const [loading, setLoading] = useState(true)
    // Edit modal disabled - state removed
    const [activeTab, setActiveTab] = useState<string>("overview")
    const [isExpanded, setIsExpanded] = useState(false)
    const [tierDisplayName, setTierDisplayName] = useState<string>("")
    const [_tierColor, setTierColor] = useState<string>("")

    // Tenant switch transition
    const [switchingTo, setSwitchingTo] = useState<TenantSummary | null>(null)
    const [contentVisible, setContentVisible] = useState(true)
    const switchTimerRef = useRef<NodeJS.Timeout | null>(null)
    
    // Permission-based tab filtering
    const { hasPermission, isLoading: permissionsLoading } = useAdminPermissions()
    
    // Get visible tabs for limited access check
    const visibleTabs = getVisibleTabs(hasPermission)
    const showLimitedAccessMessage = !permissionsLoading && visibleTabs.length === 1 && visibleTabs[0].id === 'overview'

    const fetchTenant = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${params.id}`)
            
            if (response.status === 403) {
                const data = await response.json()
                if (data.code === 'TENANT_ACCESS_DENIED') {
                    toast({
                        title: "غير مصرح",
                        description: "ليس لديك صلاحية للوصول إلى هذا المستأجر",
                        variant: "destructive",
                    })
                    router.push("/tenants")
                    return
                }
            }
            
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
    }, [params.id, toast, router])

    useEffect(() => {
        if (params.id) {
            fetchTenant()
        }
    }, [params.id, fetchTenant])

    useEffect(() => {
        // Edit tenant modal is disabled - skip edit=true handling
        // Sync tab from URL
        const tab = searchParams.get("tab")
        if (tab) {
            setActiveTab(tab)
            setIsExpanded(TABS_DEFAULT_EXPANDED.has(tab))
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams])

    // Load tier metadata for colored badge
    useEffect(() => {
        if (!tenant?.subscription_tier) return
        fetch('/api/admin/ai-settings/subscription-tiers/manage')
            .then(res => res.ok ? res.json() : { tiers: [] })
            .then(data => {
                const meta = (data.tiers || []).find((t: { tier: string }) => t.tier === tenant.subscription_tier)
                if (meta) {
                    setTierDisplayName(meta.displayNameAr || meta.displayName || tenant.subscription_tier)
                    setTierColor(meta.color || '')
                }
            })
            .catch(() => {})
    }, [tenant?.subscription_tier])

    // Tabs that default to expanded (full-width) mode
    const TABS_DEFAULT_EXPANDED = new Set(['landing-page'])

    // Get active tab label from sidebar categories
    const getActiveTabLabel = () => {
        for (const cat of TENANT_SETTINGS_CATEGORIES) {
            const tab = cat.tabs.find(t => t.id === activeTab)
            if (tab) return tab.label
        }
        return activeTab
    }

    // Smooth tenant switch with animated takeover
    const handleTenantSwitch = useCallback((target: TenantSummary) => {
        if (switchTimerRef.current) return // prevent double-click
        setSwitchingTo(target)
        setContentVisible(false)

        // After content fades out, navigate
        switchTimerRef.current = setTimeout(() => {
            const tabParam = activeTab !== 'overview' ? `?tab=${activeTab}` : ''
            router.push(`/tenants/${target.id}${tabParam}`)
            switchTimerRef.current = null
        }, 400)
    }, [activeTab, router])

    // Fade content in on mount / after navigation
    useEffect(() => {
        setSwitchingTo(null)
        setContentVisible(false)
        const t = setTimeout(() => setContentVisible(true), 50)
        return () => clearTimeout(t)
    }, [params.id])

    // Update URL when tab changes
    const handleTabChange = useCallback((tabId: string) => {
        setActiveTab(tabId)
        setIsExpanded(TABS_DEFAULT_EXPANDED.has(tabId))
        const newSearchParams = new URLSearchParams(searchParams.toString())
        newSearchParams.set("tab", tabId)
        router.replace(`/tenants/${params.id}?${newSearchParams.toString()}`, { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams, router, params.id])

    if (loading || permissionsLoading) {
        return (
            <div className="space-y-6 animate-in fade-in duration-300">
                {/* Header skeleton */}
                <div className="mb-6">
                    <div className="flex items-center justify-between">
                        <div className="space-y-2">
                            <div className="h-8 w-64 skeleton" />
                            <div className="h-4 w-48 skeleton" />
                        </div>
                        <div className="flex gap-2">
                            <div className="h-9 w-24 skeleton" />
                            <div className="h-9 w-24 skeleton" />
                        </div>
                    </div>
                </div>

                {/* Stats cards skeleton */}
                <div className="grid gap-4 md:grid-cols-3">
                    {[1, 2, 3].map(i => (
                        <Card key={i}>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <div className="h-4 w-20 skeleton" />
                                <div className="h-4 w-4 skeleton" />
                            </CardHeader>
                            <CardContent>
                                <div className="h-7 w-16 skeleton" />
                            </CardContent>
                        </Card>
                    ))}
                </div>

                {/* Main layout skeleton (sidebar + content) */}
                <div className="flex flex-row-reverse gap-6 min-h-[400px]">
                    {/* Sidebar skeleton */}
                    <div className="hidden md:flex flex-col gap-1.5 w-56 flex-shrink-0 rounded-lg border p-3">
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                            <div key={i} className="h-9 skeleton" style={{ animationDelay: `${i * 75}ms` }} />
                        ))}
                    </div>
                    {/* Content skeleton */}
                    <div className="flex-1 min-w-0 space-y-4">
                        <div className="h-10 w-56 skeleton" />
                        <div className="h-40 skeleton" />
                        <div className="h-40 skeleton" />
                    </div>
                </div>
            </div>
        )
    }

    if (!tenant) {
        return (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <div className="p-4 rounded-full bg-muted">
                    <SearchX className="h-10 w-10 text-muted-foreground" />
                </div>
                <div className="text-center space-y-1">
                    <h2 className="text-xl font-semibold">المستأجر غير موجود</h2>
                    <p className="text-sm text-muted-foreground">لم يتم العثور على المستأجر المطلوب أو تم حذفه</p>
                </div>
                <Button variant="outline" onClick={() => router.push("/tenants")}>
                    <ArrowLeft className="ms-2 h-4 w-4" />
                    العودة للمستأجرين
                </Button>
            </div>
        )
    }

    // Render content based on active tab
    const renderContent = () => {
        switch (activeTab) {
            case "overview":
                return (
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
                                    <div className="text-2xl font-bold">{tierDisplayName || tenant.subscription_tier}</div>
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

                        {/* Overview Details */}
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
                                            <p className="text-sm">{tierDisplayName || tenant.subscription_tier}</p>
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
                    </div>
                )
            case "users":
                return (
                    <Card>
                        <CardHeader>
                            <CardTitle>المستخدمون</CardTitle>
                            <CardDescription>إدارة مستخدمي هذا المستأجر.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <UserManagementTab tenant={tenant} />
                            </Suspense>
                        </CardContent>
                    </Card>
                )
            case "teams":
                return (
                    <Card>
                        <CardHeader>
                            <CardTitle>الفرق</CardTitle>
                            <CardDescription>إدارة الفرق وتوزيع التذاكر.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <TeamManagementTab tenant={tenant} />
                            </Suspense>
                        </CardContent>
                    </Card>
                )
            case "districts":
                return (
                    <Card>
                        <CardHeader>
                            <CardTitle>المناطق</CardTitle>
                            <CardDescription>إدارة المناطق الجغرافية</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <DistrictsTab tenant={tenant} />
                            </Suspense>
                        </CardContent>
                    </Card>
                )
            case "tickets":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <TicketSettingsTab tenant={tenant} />
                    </Suspense>
                )
            case "escalation":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <EscalationSettingsTab tenantId={tenant.id} />
                    </Suspense>
                )
            case "services":
                return (
                    <Card>
                        <CardHeader>
                            <CardTitle>كتالوج الخدمات</CardTitle>
                            <CardDescription>إدارة كتالوج الخدمات</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <ServiceCatalogTab tenant={tenant} />
                            </Suspense>
                        </CardContent>
                    </Card>
                )
            case "products":
                return (
                    <Card>
                        <CardHeader>
                            <CardTitle>المنتجات والفئات</CardTitle>
                            <CardDescription>إدارة المنتجات وفئات المنتجات</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <ProductsTab tenant={tenant} />
                            </Suspense>
                        </CardContent>
                    </Card>
                )
            case "knowledge":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <KnowledgeBaseTab tenant={tenant} />
                    </Suspense>
                )
            case "media":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <MediaTab tenant={tenant} />
                    </Suspense>
                )
            case "landing-page":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <LandingPageTab tenant={tenant} />
                    </Suspense>
                )
            case "integrations":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <IntegrationsTab tenant={tenant} />
                    </Suspense>
                )
            case "ai-settings":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <AIPlatformSettingsTab tenant={tenant} />
                    </Suspense>
                )
            case "ai-limits":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <AILimitsTab tenant={tenant} />
                    </Suspense>
                )
            case "ai-credentials":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <AICredentialsTab tenant={tenant} />
                    </Suspense>
                )
            case "settings":
                return (
                    <Card>
                        <CardHeader>
                            <CardTitle>إعدادات العمل</CardTitle>
                            <CardDescription>إدارة ساعات العمل والعطلات</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Suspense fallback={<TabLoadingSkeleton />}>
                                <BusinessSettingsTab tenant={tenant} />
                            </Suspense>
                        </CardContent>
                    </Card>
                )
            case "notifications":
                return (
                    <Suspense fallback={<TabLoadingSkeleton />}>
                        <NotificationSettingsTab tenantId={tenant.id} />
                    </Suspense>
                )
            default:
                return <div className="text-muted-foreground">اختر قسماً من القائمة الجانبية</div>
        }
    }

    return (
        <>
            {/* ═══ Tenant Switch Transition Overlay ═══ */}
            {switchingTo && (
                <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none"
                     style={{ animation: 'tenant-overlay-in 400ms cubic-bezier(0.16,1,0.3,1) forwards' }}>
                    <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" />
                    <div className="relative flex flex-col items-center gap-3"
                         style={{ animation: 'tenant-name-in 400ms cubic-bezier(0.16,1,0.3,1) forwards' }}>
                        <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                            <Building2 className="h-6 w-6 text-primary" />
                        </div>
                        <span className="text-lg font-bold text-foreground">{switchingTo.name}</span>
                        <span className="text-xs text-muted-foreground">{switchingTo.subdomain}</span>
                    </div>
                </div>
            )}

            {/* ═══ Page Content with transition ═══ */}
            <div
                className="transition-all duration-300 ease-out"
                style={{
                    opacity: contentVisible ? 1 : 0,
                    transform: contentVisible ? 'translateY(0)' : 'translateY(6px)',
                }}
            >

            {/* Header — compact when expanded, full when normal */}
            {isExpanded ? (
                <div className="mb-4 space-y-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setIsExpanded(false)}
                                className="gap-1.5"
                                title="تصغير"
                            >
                                <Minimize2 className="h-4 w-4" />
                                {tenant.name}
                            </Button>
                            <div className="h-5 w-px bg-border" />
                            <span className="text-sm font-semibold text-muted-foreground">{getActiveTabLabel()}</span>
                        </div>
                    </div>
                    <TenantQuickNav currentTenantId={tenant.id} activeTab={activeTab} onSwitch={handleTenantSwitch} />
                </div>
            ) : (
                <div className="mb-6 space-y-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-3xl font-heading font-bold">{tenant.name}</h1>
                            <p className="text-muted-foreground">{process.env.NEXT_PUBLIC_DOMAIN || 'yourdomain.com'}/{tenant.subdomain}</p>
                        </div>
                        <div className="flex items-center gap-2">
                            {activeTab !== 'overview' && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsExpanded(true)}
                                    className="gap-1.5 hidden md:flex"
                                    title="توسيع العرض"
                                >
                                    <Maximize2 className="h-3.5 w-3.5" />
                                    توسيع
                                </Button>
                            )}
                            <TenantActions tenant={tenant} onUpdate={fetchTenant} />
                        </div>
                    </div>
                    <TenantQuickNav currentTenantId={tenant.id} activeTab={activeTab} onSwitch={handleTenantSwitch} />
                </div>
            )}

            {/* Limited Access Message */}
            {showLimitedAccessMessage && (
                <div className="mb-4 p-4 bg-warning/10 dark:bg-warning/30 border border-warning/30 dark:border-warning rounded-lg">
                    <div className="flex items-start gap-3">
                        <Shield className="h-5 w-5 text-warning dark:text-warning flex-shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-medium text-warning dark:text-warning">
                                صلاحيات محدودة
                            </p>
                            <p className="text-sm text-warning dark:text-warning mt-1">
                                لديك وصول محدود لإعدادات المستأجر. للوصول إلى المزيد من الإعدادات، يرجى التواصل مع مسؤول النظام.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Mobile Navigation (visible on small screens) */}
            <div className="md:hidden mb-4">
                <TenantSettingsMobileNav
                    activeTab={activeTab}
                    onTabChange={handleTabChange}
                />
            </div>

            {/* Main Layout with Sidebar - RTL: sidebar on right */}
            <div className={`flex flex-row-reverse min-h-[calc(100vh-200px)] ${isExpanded ? '' : 'gap-6'}`}>
                {/* Sidebar Navigation (hidden on mobile or expanded mode) */}
                {!isExpanded && (
                    <TenantSettingsSidebar
                        activeTab={activeTab}
                        onTabChange={handleTabChange}
                        className="hidden md:flex flex-shrink-0 rounded-lg border"
                    />
                )}

                {/* Content Area */}
                <div className="flex-1 min-w-0">
                    {renderContent()}
                </div>
            </div>

            </div>{/* end transition wrapper */}

            {/* Edit Tenant Modal - Disabled */}
        </>
    )
}
