"use client"

import { useMemo } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
import { ChevronDown, Menu } from "lucide-react"
import { TENANT_SETTINGS_CATEGORIES } from "./tenant-settings-sidebar"

interface TenantSettingsMobileNavProps {
    activeTab: string
    onTabChange: (tabId: string) => void
    className?: string
}

export function TenantSettingsMobileNav({
    activeTab,
    onTabChange,
    className,
}: TenantSettingsMobileNavProps) {
    const { hasPermission, isLoading: permissionsLoading } = useAdminPermissions()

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

    // Get current tab label
    const currentTabLabel = useMemo(() => {
        for (const category of visibleCategories) {
            const tab = category.tabs.find(t => t.id === activeTab)
            if (tab) return tab.label
        }
        return "اختر القسم"
    }, [activeTab, visibleCategories])

    if (permissionsLoading) {
        return (
            <div className={cn("h-10 w-full bg-muted animate-pulse rounded", className)} />
        )
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="outline"
                    className={cn("w-full justify-between", className)}
                >
                    <div className="flex items-center gap-2">
                        <Menu className="h-4 w-4" />
                        <span>{currentTabLabel}</span>
                    </div>
                    <ChevronDown className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64" align="start">
                {visibleCategories.map((category, index) => {
                    const CategoryIcon = category.icon

                    return (
                        <div key={category.id}>
                            {index > 0 && <DropdownMenuSeparator />}
                            <DropdownMenuLabel className="flex items-center gap-2">
                                <CategoryIcon className="h-4 w-4" />
                                {category.label}
                            </DropdownMenuLabel>
                            <DropdownMenuGroup>
                                {category.tabs.map((tab) => {
                                    const TabIcon = tab.icon
                                    const isActive = activeTab === tab.id

                                    return (
                                        <DropdownMenuItem
                                            key={tab.id}
                                            className={cn(
                                                "cursor-pointer",
                                                isActive && "bg-primary/10 text-primary"
                                            )}
                                            onClick={() => onTabChange(tab.id)}
                                        >
                                            <TabIcon className="h-4 w-4 ml-2" />
                                            {tab.label}
                                        </DropdownMenuItem>
                                    )
                                })}
                            </DropdownMenuGroup>
                        </div>
                    )
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
