"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
    Loader2,
    Building2,
    Plus,
    Trash2,
    ExternalLink,
    Search,
    RefreshCw,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
} from "@/components/ui/modal"
import type { TenantAssignment } from "@/lib/types/system-admin"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

interface AdminTenantAssignmentsProps {
    adminId: string
    adminLevel: string
    onRefresh?: () => void
}

interface UnassignedTenant {
    id: string
    name: string
    subdomain: string
    subscription_tier: string
    status: string
}

const PLAN_COLORS: Record<string, string> = {
    free: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
    starter: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    professional: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
    enterprise: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
}

const STATUS_COLORS: Record<string, string> = {
    active: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
    suspended: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
    archived: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
}

export function AdminTenantAssignments({ adminId, adminLevel, onRefresh }: AdminTenantAssignmentsProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canManageAssignments = hasPermission('system_admins.manage_tenant_assignments')

    const [loading, setLoading] = useState(true)
    const [assignments, setAssignments] = useState<TenantAssignment[]>([])
    const [total, setTotal] = useState(0)

    // Assign modal state
    const [showAssignModal, setShowAssignModal] = useState(false)
    const [assignLoading, setAssignLoading] = useState(false)
    const [availableTenants, setAvailableTenants] = useState<UnassignedTenant[]>([])
    const [tenantsLoading, setTenantsLoading] = useState(false)
    const [selectedTenantIds, setSelectedTenantIds] = useState<string[]>([])
    const [tenantSearch, setTenantSearch] = useState("")

    // Unassign state
    const [unassignLoading, setUnassignLoading] = useState<string | null>(null)

    const isSuperAdmin = adminLevel === 'super_admin'

    const fetchAssignments = useCallback(async () => {
        try {
            setLoading(true)
            const res = await fetch(`/api/admin/system-admins/${adminId}/tenants`)
            if (!res.ok) throw new Error('Failed to fetch')
            const data = await res.json()
            setAssignments(data.assignments || [])
            setTotal(data.total || 0)
        } catch {
            toast({ variant: "destructive", title: "خطأ", description: "فشل في تحميل المستأجرين المعينين" })
        } finally {
            setLoading(false)
        }
    }, [adminId, toast])

    useEffect(() => {
        fetchAssignments()
    }, [fetchAssignments])

    const fetchAvailableTenants = useCallback(async () => {
        try {
            setTenantsLoading(true)
            const params = new URLSearchParams({ limit: '100' })
            if (tenantSearch.trim()) params.set('search', tenantSearch.trim())
            const res = await fetch(`/api/admin/tenants?${params}`)
            if (!res.ok) throw new Error('Failed to fetch')
            const data = await res.json()
            const allTenants: UnassignedTenant[] = data.tenants || []
            // Filter out already assigned tenants
            const assignedIds = new Set(assignments.map(a => a.tenant_id))
            setAvailableTenants(allTenants.filter(t => !assignedIds.has(t.id)))
        } catch {
            toast({ variant: "destructive", title: "خطأ", description: "فشل في تحميل قائمة المستأجرين" })
        } finally {
            setTenantsLoading(false)
        }
    }, [tenantSearch, assignments, toast])

    useEffect(() => {
        if (showAssignModal) {
            fetchAvailableTenants()
        }
    }, [showAssignModal, fetchAvailableTenants])

    const handleAssign = async () => {
        if (selectedTenantIds.length === 0) return

        try {
            setAssignLoading(true)
            const res = await fetch(`/api/admin/system-admins/${adminId}/tenants`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tenant_ids: selectedTenantIds }),
            })

            if (!res.ok) {
                const data = await res.json()
                throw new Error(data.error || 'Failed to assign')
            }

            const data = await res.json()
            toast({
                title: "تم بنجاح",
                description: `تم تعيين ${data.assigned_count} مستأجر`,
            })

            setShowAssignModal(false)
            setSelectedTenantIds([])
            setTenantSearch("")
            await fetchAssignments()
            onRefresh?.()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تعيين المستأجرين",
            })
        } finally {
            setAssignLoading(false)
        }
    }

    const handleUnassign = async (tenantId: string) => {
        try {
            setUnassignLoading(tenantId)
            const res = await fetch(`/api/admin/system-admins/${adminId}/tenants`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tenant_ids: [tenantId] }),
            })

            if (!res.ok) {
                const data = await res.json()
                throw new Error(data.error || 'Failed to unassign')
            }

            toast({
                title: "تم بنجاح",
                description: "تم إلغاء تعيين المستأجر",
            })

            await fetchAssignments()
            onRefresh?.()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في إلغاء التعيين",
            })
        } finally {
            setUnassignLoading(null)
        }
    }

    const toggleTenantSelection = (tenantId: string) => {
        setSelectedTenantIds(prev =>
            prev.includes(tenantId)
                ? prev.filter(id => id !== tenantId)
                : [...prev, tenantId]
        )
    }

    if (isSuperAdmin) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                        <Building2 className="h-5 w-5" />
                        المستأجرين المعينين
                    </CardTitle>
                    <CardDescription>
                        المسؤول الأعلى لديه وصول تلقائي لجميع المستأجرين في النظام
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                        وصول كامل لجميع المستأجرين
                    </Badge>
                </CardContent>
            </Card>
        )
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Building2 className="h-5 w-5" />
                                المستأجرين المعينين ({total})
                            </CardTitle>
                            <CardDescription>
                                المستأجرين الذين يمكن لهذا المسؤول الوصول إليهم وإدارتهم
                            </CardDescription>
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline" size="sm" onClick={fetchAssignments}>
                                <RefreshCw className="h-4 w-4" />
                            </Button>
                            {canManageAssignments && (
                                <Button size="sm" onClick={() => setShowAssignModal(true)}>
                                    <Plus className="h-4 w-4 ml-1" />
                                    تعيين مستأجرين
                                </Button>
                            )}
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {assignments.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                            <Building2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
                            <p>لا يوجد مستأجرين معينين لهذا المسؤول</p>
                            {canManageAssignments && (
                                <Button
                                    variant="outline"
                                    className="mt-3"
                                    onClick={() => setShowAssignModal(true)}
                                >
                                    <Plus className="h-4 w-4 ml-1" />
                                    تعيين مستأجرين الآن
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {assignments.map((assignment) => (
                                <div
                                    key={assignment.id}
                                    className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="p-2 rounded-md bg-primary/10">
                                            <Building2 className="h-4 w-4 text-primary" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-medium truncate">
                                                {assignment.tenant_name}
                                            </div>
                                            <div className="text-sm text-muted-foreground truncate">
                                                {assignment.tenant_subdomain}
                                            </div>
                                        </div>
                                        <Badge className={PLAN_COLORS[assignment.tenant_plan] || PLAN_COLORS.free}>
                                            {assignment.tenant_plan}
                                        </Badge>
                                        <Badge className={STATUS_COLORS[assignment.tenant_status] || STATUS_COLORS.active}>
                                            {assignment.tenant_status === 'active' ? 'نشط' : assignment.tenant_status}
                                        </Badge>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <Link href={`/tenants/${assignment.tenant_id}`}>
                                            <Button variant="ghost" size="sm">
                                                <ExternalLink className="h-4 w-4" />
                                            </Button>
                                        </Link>
                                        {canManageAssignments && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => handleUnassign(assignment.tenant_id)}
                                                disabled={unassignLoading === assignment.tenant_id}
                                            >
                                                {unassignLoading === assignment.tenant_id ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : (
                                                    <Trash2 className="h-4 w-4" />
                                                )}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Assign Tenants Modal */}
            <Modal open={showAssignModal} onOpenChange={setShowAssignModal}>
                <ModalContent className="max-w-lg">
                    <ModalHeader>
                        <ModalTitle>تعيين مستأجرين</ModalTitle>
                        <ModalDescription>
                            اختر المستأجرين لتعيينهم لهذا المسؤول
                        </ModalDescription>
                    </ModalHeader>

                    <div className="px-6 pb-2">
                        <div className="relative">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث عن مستأجر..."
                                value={tenantSearch}
                                onChange={(e) => setTenantSearch(e.target.value)}
                                className="pr-9"
                            />
                        </div>
                    </div>

                    <div className="px-6 max-h-80 overflow-y-auto space-y-1">
                        {tenantsLoading ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                            </div>
                        ) : availableTenants.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                                لا يوجد مستأجرين متاحين للتعيين
                            </div>
                        ) : (
                            availableTenants.map((tenant) => (
                                <label
                                    key={tenant.id}
                                    className="flex items-center gap-3 p-2.5 rounded-md hover:bg-accent cursor-pointer"
                                >
                                    <Checkbox
                                        checked={selectedTenantIds.includes(tenant.id)}
                                        onCheckedChange={() => toggleTenantSelection(tenant.id)}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium text-sm truncate">{tenant.name}</div>
                                        <div className="text-xs text-muted-foreground">{tenant.subdomain}</div>
                                    </div>
                                    <Badge variant="outline" className="text-xs shrink-0">
                                        {tenant.subscription_tier}
                                    </Badge>
                                </label>
                            ))
                        )}
                    </div>

                    <ModalFooter>
                        <Button variant="outline" onClick={() => setShowAssignModal(false)}>
                            إلغاء
                        </Button>
                        <Button
                            onClick={handleAssign}
                            disabled={selectedTenantIds.length === 0 || assignLoading}
                        >
                            {assignLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin ml-1" />
                            ) : (
                                <Plus className="h-4 w-4 ml-1" />
                            )}
                            تعيين ({selectedTenantIds.length})
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    )
}
