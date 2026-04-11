"use client"

import { useState, useMemo } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { useAdminPermissions, PermissionKey } from "@/lib/hooks/use-admin-permissions"
import {
    ChevronDown,
    LayoutDashboard,
    Users,
    UserCog,
    MapPin,
    Ticket,
    AlertTriangle,
    FolderTree,
    Package,
    BookOpen,
    Globe,
    MessageSquare,
    Bot,
    Gauge,
    Key,
    Clock,
    Bell,
    ImageIcon,
    LucideIcon,
} from "lucide-react"

export interface TenantSettingsTab {
    id: string
    label: string
    icon: LucideIcon
    permission: PermissionKey | null
}

export interface TenantSettingsCategory {
    id: string
    label: string
    icon: LucideIcon
    tabs: TenantSettingsTab[]
    defaultExpanded?: boolean
}

export const TENANT_SETTINGS_CATEGORIES: TenantSettingsCategory[] = [
    {
        id: "overview",
        label: "نظرة عامة",
        icon: LayoutDashboard,
        defaultExpanded: true,
        tabs: [
            { id: "overview", label: "نظرة عامة", icon: LayoutDashboard, permission: null },
        ],
    },
    {
        id: "organization",
        label: "الهيكل التنظيمي",
        icon: Users,
        defaultExpanded: true,
        tabs: [
            { id: "users", label: "المستخدمون", icon: UserCog, permission: "tenant_settings.users" },
            { id: "teams", label: "الفرق", icon: Users, permission: "tenant_settings.teams" },
            { id: "districts", label: "المناطق", icon: MapPin, permission: "tenant_settings.districts" },
        ],
    },
    {
        id: "tickets",
        label: "إدارة التذاكر",
        icon: Ticket,
        tabs: [
            { id: "tickets", label: "إعدادات التذاكر", icon: Ticket, permission: "tenant_settings.tickets" },
            { id: "escalation", label: "التصعيد", icon: AlertTriangle, permission: "tenant_settings.escalations" },
        ],
    },
    {
        id: "catalog",
        label: "الكتالوج والمحتوى",
        icon: FolderTree,
        tabs: [
            { id: "services", label: "كتالوج الخدمات", icon: FolderTree, permission: "tenant_settings.categories" },
            { id: "products", label: "المنتجات", icon: Package, permission: "tenant_settings.products" },
            { id: "knowledge", label: "قاعدة المعرفة", icon: BookOpen, permission: "tenant_settings.knowledge_base" },
            { id: "media", label: "الوسائط", icon: ImageIcon, permission: "tenant_settings.media" },
            { id: "landing-page", label: "الموقع الإلكتروني", icon: Globe, permission: "tenant_settings.landing_pages" },
        ],
    },
    {
        id: "ai-integrations",
        label: "الذكاء الاصطناعي والتكاملات",
        icon: Bot,
        tabs: [
            { id: "integrations", label: "تكامل القنوات", icon: MessageSquare, permission: "tenant_settings.integrations" },
            { id: "ai-settings", label: "إعدادات قنوات AI", icon: Bot, permission: "tenant_settings.ai_channels" },
            { id: "ai-limits", label: "حدود AI", icon: Gauge, permission: "tenant_settings.ai_limits" },
            { id: "ai-credentials", label: "مفاتيح API", icon: Key, permission: "tenant_settings.ai_credentials" },
        ],
    },
    {
        id: "business",
        label: "إعدادات العمل",
        icon: Clock,
        tabs: [
            { id: "settings", label: "ساعات العمل والعطلات", icon: Clock, permission: "tenant_settings.business_settings" },
            { id: "notifications", label: "الإشعارات", icon: Bell, permission: "tenant_settings.notifications" },
        ],
    },
]

interface TenantSettingsSidebarProps {
    activeTab: string
    onTabChange: (tabId: string) => void
    className?: string
}

export function TenantSettingsSidebar({
    activeTab,
    onTabChange,
    className,
}: TenantSettingsSidebarProps) {
    const { hasPermission, isLoading: permissionsLoading } = useAdminPermissions()

    // Track expanded categories
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(() => {
        const initial = new Set<string>()
        TENANT_SETTINGS_CATEGORIES.forEach(cat => {
            if (cat.defaultExpanded) initial.add(cat.id)
        })
        return initial
    })

    // Filter categories and tabs based on permissions
    const visibleCategories = useMemo(() => {
        if (permissionsLoading) return []

        return TENANT_SETTINGS_CATEGORIES.map(category => {
            const visibleTabs = category.tabs.filter(tab => {
                if (!tab.permission) return true
                return hasPermission(tab.permission)
            })

            return { ...category, tabs: visibleTabs }
        }).filter(category => category.tabs.length > 0)
    }, [hasPermission, permissionsLoading])

    const toggleCategory = (categoryId: string) => {
        setExpandedCategories(prev => {
            const next = new Set(prev)
            if (next.has(categoryId)) {
                next.delete(categoryId)
            } else {
                next.add(categoryId)
            }
            return next
        })
    }

    // Auto-expand category when its tab is active
    useMemo(() => {
        const activeCategory = visibleCategories.find(cat =>
            cat.tabs.some(tab => tab.id === activeTab)
        )
        if (activeCategory && !expandedCategories.has(activeCategory.id)) {
            setExpandedCategories(prev => new Set(prev).add(activeCategory.id))
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab, visibleCategories])

    if (permissionsLoading) {
        return (
            <div className={cn("w-64 border-s bg-muted/30", className)}>
                <div className="p-4 space-y-4">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="space-y-2">
                            <div className="h-8 skeleton" />
                            <div className="h-6 skeleton me-4" />
                            <div className="h-6 skeleton me-4" />
                        </div>
                    ))}
                </div>
            </div>
        )
    }

    return (
        <div className={cn("w-64 border-e bg-muted/30 flex flex-col", className)}>
            <div className="p-4 border-b">
                <h3 className="font-semibold text-sm text-muted-foreground">إعدادات المستأجر</h3>
            </div>
            <ScrollArea className="flex-1">
                <div className="p-2 space-y-1">
                    {visibleCategories.map((category) => {
                        const isExpanded = expandedCategories.has(category.id)
                        const hasActiveTab = category.tabs.some(tab => tab.id === activeTab)
                        const CategoryIcon = category.icon

                        // Single-item category (like Overview) - render as button directly
                        if (category.tabs.length === 1 && category.tabs[0].id === category.id) {
                            const tab = category.tabs[0]
                            const TabIcon = tab.icon
                            return (
                                <Button
                                    key={category.id}
                                    variant="ghost"
                                    className={cn(
                                        "w-full justify-start gap-2 h-10",
                                        activeTab === tab.id && "bg-primary/10 text-primary font-medium hover:bg-primary/15"
                                    )}
                                    onClick={() => onTabChange(tab.id)}
                                >
                                    <TabIcon className="h-4 w-4" />
                                    <span>{tab.label}</span>
                                </Button>
                            )
                        }

                        // Multi-item category - render as collapsible
                        return (
                            <Collapsible
                                key={category.id}
                                open={isExpanded}
                                onOpenChange={() => toggleCategory(category.id)}
                            >
                                <CollapsibleTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        className={cn(
                                            "w-full justify-between gap-2 h-10 font-medium",
                                            hasActiveTab && "text-primary"
                                        )}
                                    >
                                        <div className="flex items-center gap-2">
                                            <CategoryIcon className="h-4 w-4" />
                                            <span>{category.label}</span>
                                        </div>
                                        <ChevronDown
                                            className={cn(
                                                "h-4 w-4 transition-transform",
                                                isExpanded && "rotate-180"
                                            )}
                                        />
                                    </Button>
                                </CollapsibleTrigger>
                                <CollapsibleContent className="pe-4 space-y-0.5 mt-1">
                                    {category.tabs.map((tab) => {
                                        const TabIcon = tab.icon
                                        const isActive = activeTab === tab.id

                                        return (
                                            <Button
                                                key={tab.id}
                                                variant="ghost"
                                                size="sm"
                                                className={cn(
                                                    "w-full justify-start gap-2 h-9",
                                                    isActive && "bg-primary/10 text-primary font-medium hover:bg-primary/15"
                                                )}
                                                onClick={() => onTabChange(tab.id)}
                                            >
                                                <TabIcon className="h-4 w-4" />
                                                <span className="text-sm">{tab.label}</span>
                                            </Button>
                                        )
                                    })}
                                </CollapsibleContent>
                            </Collapsible>
                        )
                    })}
                </div>
            </ScrollArea>
        </div>
    )
}

// Helper to get all visible tabs (flat list) for permission checking
export function getVisibleTabs(hasPermission: (key: PermissionKey) => boolean): TenantSettingsTab[] {
    return TENANT_SETTINGS_CATEGORIES.flatMap(category =>
        category.tabs.filter(tab => !tab.permission || hasPermission(tab.permission))
    )
}
