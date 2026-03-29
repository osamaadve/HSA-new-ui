"use client"

import { useState, useEffect, useCallback } from "react"
import { format } from "date-fns"
import { ar } from "date-fns/locale"
import { Loader2, RefreshCw, CheckCircle, XCircle, Filter, ChevronLeft, ChevronRight, Download } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import {
    AdminActivityLogEntry,
    ActivityLogResponse,
    ACTION_LABELS,
} from "@/lib/types/system-admin"

interface AdminActivityLogProps {
    adminId?: string
    showFilters?: boolean
    showExport?: boolean
    limit?: number
    title?: string
    description?: string
}

const ACTION_OPTIONS = Object.entries(ACTION_LABELS).map(([value, labels]) => ({
    value,
    label: labels.ar,
}))

export function AdminActivityLog({
    adminId,
    showFilters = true,
    showExport = true,
    limit = 10,
    title = "سجل النشاط",
    description = "عرض جميع الأنشطة والإجراءات"
}: AdminActivityLogProps) {
    const [exporting, setExporting] = useState(false)
    const [loading, setLoading] = useState(true)
    const [activities, setActivities] = useState<AdminActivityLogEntry[]>([])
    const [pagination, setPagination] = useState({
        total: 0,
        limit,
        offset: 0,
        hasMore: false
    })

    const [filters, setFilters] = useState({
        action: "",
        fromDate: "",
        toDate: "",
    })

    const fetchActivities = useCallback(async (offset = 0) => {
        try {
            setLoading(true)

            const params = new URLSearchParams()
            if (adminId) params.append('admin_id', adminId)
            if (filters.action) params.append('action', filters.action)
            if (filters.fromDate) params.append('from_date', filters.fromDate)
            if (filters.toDate) params.append('to_date', filters.toDate)
            params.append('limit', limit.toString())
            params.append('offset', offset.toString())

            const url = adminId
                ? `/api/admin/system-admins/${adminId}/activity?${params.toString()}`
                : `/api/admin/system-admins/activity?${params.toString()}`

            const response = await fetch(url)
            const data: ActivityLogResponse = await response.json()

            if (data.success) {
                setActivities(data.data)
                setPagination(data.pagination)
            }
        } catch (error) {
            console.error('Error fetching activity log:', error)
        } finally {
            setLoading(false)
        }
    }, [adminId, filters, limit])

    useEffect(() => {
        fetchActivities(0)
    }, [fetchActivities])

    const handleNextPage = () => {
        if (pagination.hasMore) {
            fetchActivities(pagination.offset + pagination.limit)
        }
    }

    const handlePrevPage = () => {
        if (pagination.offset > 0) {
            fetchActivities(Math.max(0, pagination.offset - pagination.limit))
        }
    }

    const handleFilterChange = (key: string, value: string) => {
        setFilters(prev => ({ ...prev, [key]: value }))
    }

    const clearFilters = () => {
        setFilters({ action: "", fromDate: "", toDate: "" })
    }

    const getActionLabel = (action: string) => {
        return ACTION_LABELS[action]?.ar || action
    }

    const handleExport = async (format: 'csv' | 'json') => {
        try {
            setExporting(true)
            const params = new URLSearchParams()
            if (adminId) params.append('admin_id', adminId)
            if (filters.action) params.append('action', filters.action)
            if (filters.fromDate) params.append('from_date', filters.fromDate)
            if (filters.toDate) params.append('to_date', filters.toDate)
            params.append('format', format)
            params.append('limit', '1000')

            const response = await fetch(`/api/admin/system-admins/activity/export?${params.toString()}`)
            
            if (!response.ok) {
                throw new Error('Failed to export')
            }

            const blob = await response.blob()
            const url = window.URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `activity_log_${new Date().toISOString().split('T')[0]}.${format}`
            document.body.appendChild(a)
            a.click()
            window.URL.revokeObjectURL(url)
            document.body.removeChild(a)
        } catch (error) {
            console.error('Export error:', error)
        } finally {
            setExporting(false)
        }
    }

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle className="text-lg">{title}</CardTitle>
                        <CardDescription>{description}</CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        {showExport && (
                            <>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleExport('csv')}
                                    disabled={exporting || loading}
                                >
                                    {exporting ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Download className="h-4 w-4" />
                                    )}
                                    <span className="me-1 hidden sm:inline">CSV</span>
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleExport('json')}
                                    disabled={exporting || loading}
                                >
                                    {exporting ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Download className="h-4 w-4" />
                                    )}
                                    <span className="me-1 hidden sm:inline">JSON</span>
                                </Button>
                            </>
                        )}
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => fetchActivities(pagination.offset)}
                            disabled={loading}
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                        </Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                {showFilters && (
                    <div className="flex flex-wrap gap-3 p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-2">
                            <Filter className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium">فلترة:</span>
                        </div>
                        <Select
                            value={filters.action}
                            onValueChange={(value) => handleFilterChange('action', value)}
                        >
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="نوع الإجراء" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="">الكل</SelectItem>
                                {ACTION_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Input
                            type="date"
                            placeholder="من تاريخ"
                            value={filters.fromDate}
                            onChange={(e) => handleFilterChange('fromDate', e.target.value)}
                            className="w-[150px]"
                        />
                        <Input
                            type="date"
                            placeholder="إلى تاريخ"
                            value={filters.toDate}
                            onChange={(e) => handleFilterChange('toDate', e.target.value)}
                            className="w-[150px]"
                        />
                        {(filters.action || filters.fromDate || filters.toDate) && (
                            <Button variant="ghost" size="sm" onClick={clearFilters}>
                                مسح الفلاتر
                            </Button>
                        )}
                    </div>
                )}

                {loading ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                ) : activities.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                        <p className="text-muted-foreground">لا يوجد سجل نشاط</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {activities.map((activity) => (
                            <div
                                key={activity.id}
                                className="flex items-start gap-3 p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                            >
                                <div className="mt-0.5">
                                    {activity.success ? (
                                        <CheckCircle className="h-5 w-5 text-success" />
                                    ) : (
                                        <XCircle className="h-5 w-5 text-destructive" />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <Badge variant="secondary">
                                            {getActionLabel(activity.action)}
                                        </Badge>
                                        {!adminId && activity.admin_name && (
                                            <span className="text-sm font-medium">
                                                {activity.admin_name}
                                            </span>
                                        )}
                                        {activity.resource_type && (
                                            <span className="text-xs text-muted-foreground">
                                                • {activity.resource_type}
                                            </span>
                                        )}
                                    </div>
                                    {activity.error_message && (
                                        <p className="text-sm text-destructive mt-1">
                                            {activity.error_message}
                                        </p>
                                    )}
                                    {activity.details && Object.keys(activity.details).length > 0 && (
                                        <div className="mt-2 text-xs text-muted-foreground bg-muted p-2 rounded">
                                            <pre className="whitespace-pre-wrap break-all">
                                                {JSON.stringify(activity.details, null, 2)}
                                            </pre>
                                        </div>
                                    )}
                                </div>
                                <div className="text-xs text-muted-foreground whitespace-nowrap">
                                    {format(new Date(activity.created_at), "PP p", { locale: ar })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {pagination.total > pagination.limit && (
                    <div className="flex items-center justify-between pt-4 border-t">
                        <div className="text-sm text-muted-foreground">
                            عرض {pagination.offset + 1} - {Math.min(pagination.offset + pagination.limit, pagination.total)} من {pagination.total}
                        </div>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handlePrevPage}
                                disabled={pagination.offset === 0 || loading}
                            >
                                <ChevronRight className="h-4 w-4" />
                                السابق
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleNextPage}
                                disabled={!pagination.hasMore || loading}
                            >
                                التالي
                                <ChevronLeft className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
