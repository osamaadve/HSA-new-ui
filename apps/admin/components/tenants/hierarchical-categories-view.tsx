"use client"

import { useState } from "react"
import { ChevronDown, ChevronLeft, MoreHorizontal, FolderTree, Folder, Clock } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

interface TenantCategory {
    id: string
    name: string
    description: string
    parent_id: string | null
    parent_name: string | null
    is_active: boolean
    child_count: number
    ticket_count: number
    created_at: string
    default_priority_id?: string | null
    default_priority_name?: string | null
    default_team_id?: string | null
    default_team_name?: string | null
    priority_color?: string | null
    response_time_hours?: number | null
    resolution_time_hours?: number | null
    // Phase 3: Category-level SLA
    sla_response_hours?: number | null
    sla_resolution_hours?: number | null
    icon?: string | null
    section_code?: string | null
}

interface HierarchicalCategoriesViewProps {
    categories: TenantCategory[]
    onEdit: (category: TenantCategory) => void
    onDelete: (categoryId: string) => void
    loading?: boolean
}

export function HierarchicalCategoriesView({
    categories,
    onEdit,
    onDelete,
    loading = false
}: HierarchicalCategoriesViewProps) {
    const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

    // Separate root categories and subcategories
    const rootCategories = categories.filter(cat => !cat.parent_id)
    const subcategoriesMap = categories.reduce((acc, cat) => {
        if (cat.parent_id) {
            if (!acc[cat.parent_id]) {
                acc[cat.parent_id] = []
            }
            acc[cat.parent_id].push(cat)
        }
        return acc
    }, {} as Record<string, TenantCategory[]>)

    const toggleExpand = (id: string) => {
        const newExpanded = new Set(expandedIds)
        if (newExpanded.has(id)) {
            newExpanded.delete(id)
        } else {
            newExpanded.add(id)
        }
        setExpandedIds(newExpanded)
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
                <div className="flex items-center gap-2">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    <span>جاري تحميل الفئات...</span>
                </div>
            </div>
        )
    }

    if (categories.length === 0) {
        return (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
                لا توجد فئات
            </div>
        )
    }

    return (
        <div className="space-y-2">
            {rootCategories.map((rootCategory) => {
                const isExpanded = expandedIds.has(rootCategory.id)
                const subcategories = subcategoriesMap[rootCategory.id] || []
                const hasChildren = subcategories.length > 0

                return (
                    <div key={rootCategory.id} className="rounded-lg border bg-card">
                        {/* Root Category Row */}
                        <div
                            className={cn(
                                "flex items-center gap-3 p-4 cursor-pointer hover:bg-accent/50 transition-colors",
                                hasChildren && "border-b"
                            )}
                            onClick={() => hasChildren && toggleExpand(rootCategory.id)}
                        >
                            {/* Expand/Collapse Icon */}
                            <div className="flex-shrink-0">
                                {hasChildren ? (
                                    isExpanded ? (
                                        <ChevronDown className="h-5 w-5 text-muted-foreground" />
                                    ) : (
                                        <ChevronLeft className="h-5 w-5 text-muted-foreground" />
                                    )
                                ) : (
                                    <div className="h-5 w-5" />
                                )}
                            </div>

                            {/* Folder Icon */}
                            <Folder className="h-5 w-5 text-blue-600 dark:text-blue-400 flex-shrink-0" />

                            {/* Name & Description */}
                            <div className="flex-1 min-w-0">
                                <div className="font-medium text-sm">{rootCategory.name}</div>
                                {rootCategory.description && (
                                    <div className="text-xs text-muted-foreground truncate">
                                        {rootCategory.description}
                                    </div>
                                )}
                            </div>

                            {/* Subcategory Count */}
                            <div className="flex-shrink-0">
                                <Badge variant="secondary" className="text-xs">
                                    {subcategories.length} فئة فرعية
                                </Badge>
                            </div>

                            {/* Ticket Count */}
                            <div className="flex-shrink-0 text-xs text-muted-foreground">
                                {rootCategory.ticket_count} تذاكر
                            </div>

                            {/* Status Badge */}
                            <Badge variant={rootCategory.is_active ? "default" : "secondary"} className="flex-shrink-0">
                                {rootCategory.is_active ? "نشط" : "غير نشط"}
                            </Badge>

                            {/* Actions Menu */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                    <Button variant="ghost" className="h-8 w-8 p-0 flex-shrink-0">
                                        <span className="sr-only">فتح القائمة</span>
                                        <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>الإجراءات</DropdownMenuLabel>
                                    <DropdownMenuItem onClick={(e) => {
                                        e.stopPropagation()
                                        navigator.clipboard.writeText(rootCategory.id)
                                    }}>
                                        نسخ المعرف
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={(e) => {
                                        e.stopPropagation()
                                        onEdit(rootCategory)
                                    }}>
                                        تعديل الفئة
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        className="text-red-600"
                                        onClick={(e) => {
                                            e.stopPropagation()
                                            onDelete(rootCategory.id)
                                        }}
                                    >
                                        حذف الفئة
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>

                        {/* Subcategories (Expanded) */}
                        {isExpanded && subcategories.length > 0 && (
                            <div className="bg-muted/30">
                                {subcategories.map((subCategory, index) => (
                                    <div
                                        key={subCategory.id}
                                        className={cn(
                                            "flex items-center gap-3 p-3 pr-12 hover:bg-accent/50 transition-colors",
                                            index < subcategories.length - 1 && "border-b border-border/50"
                                        )}
                                    >
                                        {/* Indent + Icon */}
                                        <div className="w-8 flex-shrink-0" />
                                        <FolderTree className="h-4 w-4 text-purple-600 dark:text-purple-400 flex-shrink-0" />

                                        {/* Name */}
                                        <div className="flex-1 min-w-0">
                                            <div className="font-medium text-sm truncate">{subCategory.name}</div>
                                            {subCategory.description && (
                                                <div className="text-xs text-muted-foreground truncate">
                                                    {subCategory.description}
                                                </div>
                                            )}
                                        </div>

                                        {/* Priority Badge */}
                                        {subCategory.default_priority_name && (
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                <div
                                                    className="h-3 w-3 rounded-full"
                                                    style={{ backgroundColor: subCategory.priority_color || '#ccc' }}
                                                />
                                                <Badge variant="outline" className="text-xs">
                                                    {subCategory.default_priority_name}
                                                </Badge>
                                            </div>
                                        )}

                                        {/* Category SLA (overrides priority SLA) */}
                                        {(subCategory.sla_response_hours || subCategory.sla_resolution_hours) ? (
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                {subCategory.sla_response_hours && (
                                                    <div className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
                                                        <Clock className="h-3 w-3" />
                                                        <span>{subCategory.sla_response_hours}س استجابة</span>
                                                    </div>
                                                )}
                                                {subCategory.sla_resolution_hours && (
                                                    <div className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                                                        <Clock className="h-3 w-3" />
                                                        <span>{subCategory.sla_resolution_hours}س حل</span>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            /* Fallback to priority SLA */
                                            (subCategory.response_time_hours || subCategory.resolution_time_hours) && (
                                                <div className="flex items-center gap-2 flex-shrink-0 opacity-60">
                                                    {subCategory.response_time_hours && (
                                                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                                            <Clock className="h-3 w-3" />
                                                            <span>{subCategory.response_time_hours}س</span>
                                                        </div>
                                                    )}
                                                    {subCategory.resolution_time_hours && (
                                                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                                            <Clock className="h-3 w-3" />
                                                            <span>{subCategory.resolution_time_hours}س</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        )}

                                        {/* Status Badge */}
                                        <Badge variant={subCategory.is_active ? "default" : "secondary"} className="flex-shrink-0 text-xs">
                                            {subCategory.is_active ? "نشط" : "غير نشط"}
                                        </Badge>

                                        {/* Actions Menu */}
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" className="h-8 w-8 p-0 flex-shrink-0">
                                                    <span className="sr-only">فتح القائمة</span>
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>الإجراءات</DropdownMenuLabel>
                                                <DropdownMenuItem onClick={() => navigator.clipboard.writeText(subCategory.id)}>
                                                    نسخ المعرف
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => onEdit(subCategory)}>
                                                    تعديل الفئة الفرعية
                                                </DropdownMenuItem>
                                                <DropdownMenuItem
                                                    className="text-red-600"
                                                    onClick={() => onDelete(subCategory.id)}
                                                >
                                                    حذف الفئة الفرعية
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )
            })}
        </div>
    )
}
