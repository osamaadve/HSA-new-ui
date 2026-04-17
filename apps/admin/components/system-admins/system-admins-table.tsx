"use client"

import { useState } from "react"
import { MoreHorizontal, Pencil, Trash, Ban, CheckCircle, History, Eye, Building2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"

import { DataTable, TableColumn } from "@/components/ui/table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { SystemAdmin } from "@/lib/types/system-admin"
import { EditAdminModal } from "./edit-admin-modal"
import { AdminActivityLog } from "./admin-activity-log"
import { BulkActionsToolbar } from "./bulk-actions-toolbar"
import { Checkbox } from "@/components/ui/checkbox"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { Lock } from "lucide-react"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
} from "@/components/ui/modal"

interface SystemAdminsTableProps {
    data: SystemAdmin[]
    onRefresh: () => void
    enableBulkActions?: boolean
}

export function SystemAdminsTable({ data, onRefresh, enableBulkActions = true }: SystemAdminsTableProps) {
    const router = useRouter()
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const [loading, setLoading] = useState<string | null>(null)
    const [deleteId, setDeleteId] = useState<string | null>(null)
    const [editAdmin, setEditAdmin] = useState<SystemAdmin | null>(null)
    const [activityAdmin, setActivityAdmin] = useState<SystemAdmin | null>(null)
    const [selectedIds, setSelectedIds] = useState<string[]>([])

    // Permission checks
    const canEdit = hasPermission('system_admins.edit')
    const canDelete = hasPermission('system_admins.delete')

    const toggleSelection = (id: string) => {
        setSelectedIds(prev =>
            prev.includes(id)
                ? prev.filter(i => i !== id)
                : [...prev, id]
        )
    }

    const toggleSelectAll = () => {
        if (selectedIds.length === data.length) {
            setSelectedIds([])
        } else {
            setSelectedIds(data.map(a => a.id))
        }
    }

    const clearSelection = () => setSelectedIds([])

    const handleStatusChange = async (id: string, isActive: boolean) => {
        try {
            setLoading(id)
            const response = await fetch(`/api/admin/system-admins/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    is_active: isActive,
                    status: isActive ? "active" : "suspended",
                }),
            })

            if (!response.ok) {
                throw new Error("Failed to update status")
            }

            toast({
                title: "تم بنجاح",
                description: `تم ${isActive ? "تفعيل" : "تعليق"} المسؤول بنجاح`,
            })
            onRefresh()
        } catch {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحديث حالة المسؤول",
            })
        } finally {
            setLoading(null)
        }
    }

    const handleDelete = async () => {
        if (!deleteId) return

        try {
            const response = await fetch(`/api/admin/system-admins/${deleteId}`, {
                method: "DELETE",
            })

            if (!response.ok) {
                throw new Error("Failed to delete admin")
            }

            toast({
                title: "تم بنجاح",
                description: "تم حذف المسؤول بنجاح",
            })
            onRefresh()
        } catch {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في حذف المسؤول",
            })
        } finally {
            setDeleteId(null)
        }
    }

    const columns: TableColumn<SystemAdmin & Record<string, unknown>>[] = [
        ...(enableBulkActions ? [{
            key: "select" as const,
            label: (
                <Checkbox
                    checked={selectedIds.length === data.length && data.length > 0}
                    onCheckedChange={toggleSelectAll}
                    aria-label="تحديد الكل"
                />
            ) as unknown as string,
            resizable: false,
            width: "48",
            minWidth: 40,
            maxWidth: 56,
            render: (_: unknown, admin: SystemAdmin & Record<string, unknown>) => (
                <Checkbox
                    checked={selectedIds.includes(admin.id)}
                    onCheckedChange={() => toggleSelection(admin.id)}
                    aria-label={`تحديد ${admin.full_name}`}
                />
            ),
        }] : []),
        {
            key: "full_name",
            label: "الاسم",
            sortable: true,
            minWidth: 120,
            maxWidth: 300,
            render: (value) => <span className="font-medium">{value as string}</span>,
        },
        {
            key: "email",
            label: "البريد الإلكتروني",
            sortable: true,
            minWidth: 150,
            maxWidth: 350,
        },
        {
            key: "admin_level",
            label: "الدور",
            minWidth: 80,
            maxWidth: 180,
            render: (value) => (
                <Badge variant="outline" className="capitalize">
                    {(value as string).replace("_", " ")}
                </Badge>
            ),
        },
        {
            key: "status",
            label: "الحالة",
            minWidth: 70,
            maxWidth: 130,
            render: (value, row) => (
                <Badge variant={row.is_active ? "default" : "destructive"}>
                    {value as string}
                </Badge>
            ),
        },
        {
            key: "assigned_tenant_count",
            label: "المستأجرين",
            minWidth: 80,
            maxWidth: 160,
            render: (value, row) => {
                if (row.admin_level === 'super_admin') {
                    return (
                        <Badge variant="outline" className="gap-1">
                            <Building2 className="h-3 w-3" />
                            الكل
                        </Badge>
                    )
                }
                const count = (value as number) ?? 0
                return (
                    <Badge variant={count > 0 ? "default" : "secondary"} className="gap-1">
                        <Building2 className="h-3 w-3" />
                        {count}
                    </Badge>
                )
            },
        },
        {
            key: "last_login",
            label: "آخر دخول",
            minWidth: 120,
            maxWidth: 250,
            render: (value) => (
                <span>
                    {value ? format(new Date(value as string), "PP p") : "لم يسجل دخول"}
                </span>
            ),
        },
        {
            key: "actions",
            label: "الإجراءات",
            align: "right",
            resizable: false,
            width: "56",
            minWidth: 48,
            maxWidth: 72,
            render: (_, admin) => (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">فتح القائمة</span>
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>الإجراءات</DropdownMenuLabel>
                        <DropdownMenuItem
                            onClick={() => router.push(`/system-admins/${admin.id}`)}
                        >
                            <Eye className="ms-2 h-4 w-4" />
                            عرض التفاصيل
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            onClick={() => navigator.clipboard.writeText(admin.email)}
                        >
                            نسخ البريد
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />

                        {/* Edit action with permission check */}
                        {canEdit ? (
                            <DropdownMenuItem onClick={() => setEditAdmin(admin as SystemAdmin)}>
                                <Pencil className="ms-2 h-4 w-4" />
                                تعديل التفاصيل
                            </DropdownMenuItem>
                        ) : (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <div>
                                            <DropdownMenuItem disabled className="opacity-50">
                                                <Lock className="ms-2 h-3 w-3" />
                                                <Pencil className="ms-2 h-4 w-4" />
                                                تعديل التفاصيل
                                            </DropdownMenuItem>
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        لا تملك صلاحية التعديل
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}

                        <DropdownMenuItem onClick={() => setActivityAdmin(admin as SystemAdmin)}>
                            <History className="ms-2 h-4 w-4" />
                            سجل النشاط
                        </DropdownMenuItem>
                        {admin.is_active ? (
                            <DropdownMenuItem
                                onClick={() => handleStatusChange(admin.id, false)}
                                disabled={loading === admin.id}
                            >
                                <Ban className="ms-2 h-4 w-4" />
                                تعليق
                            </DropdownMenuItem>
                        ) : (
                            <DropdownMenuItem
                                onClick={() => handleStatusChange(admin.id, true)}
                                disabled={loading === admin.id}
                            >
                                <CheckCircle className="ms-2 h-4 w-4" />
                                تفعيل
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />

                        {/* Delete action with permission check */}
                        {canDelete ? (
                            <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => setDeleteId(admin.id)}
                            >
                                <Trash className="ms-2 h-4 w-4" />
                                حذف
                            </DropdownMenuItem>
                        ) : (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <div>
                                            <DropdownMenuItem disabled className="opacity-50">
                                                <Lock className="ms-2 h-3 w-3" />
                                                <Trash className="ms-2 h-4 w-4" />
                                                حذف
                                            </DropdownMenuItem>
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        لا تملك صلاحية الحذف
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            ),
        },
    ]

    return (
        <div className="space-y-4">
            {enableBulkActions && selectedIds.length > 0 && (
                <BulkActionsToolbar
                    selectedIds={selectedIds}
                    onClearSelection={clearSelection}
                    onActionComplete={onRefresh}
                />
            )}

            <DataTable
                columns={columns}
                data={data as (SystemAdmin & Record<string, unknown>)[]}
                resizable
                resizeStorageKey="admin-system-admins-col-widths"
                emptyState={
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                        <p className="text-muted-foreground">لا يوجد مسؤولو نظام.</p>
                    </div>
                }
            />

            {editAdmin && (
                <EditAdminModal
                    admin={editAdmin}
                    open={!!editAdmin}
                    onOpenChange={(open) => !open && setEditAdmin(null)}
                    onSuccess={onRefresh}
                />
            )}

            <Modal open={!!activityAdmin} onOpenChange={(open) => !open && setActivityAdmin(null)}>
                <ModalContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
                    <ModalHeader>
                        <ModalTitle>سجل نشاط {activityAdmin?.full_name}</ModalTitle>
                        <ModalDescription>
                            عرض جميع الأنشطة والإجراءات لهذا المسؤول
                        </ModalDescription>
                    </ModalHeader>
                    {activityAdmin && (
                        <AdminActivityLog
                            adminId={activityAdmin.id}
                            showFilters={true}
                            limit={10}
                            title=""
                            description=""
                        />
                    )}
                </ModalContent>
            </Modal>

            <Modal open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
                <ModalContent>
                    <ModalHeader>
                        <ModalTitle>هل أنت متأكد تماماً؟</ModalTitle>
                        <ModalDescription>
                            لا يمكن التراجع عن هذا الإجراء. سيتم حذف حساب مسؤول
                            النظام نهائياً وإزالة صلاحياته للوصول للنظام.
                        </ModalDescription>
                    </ModalHeader>
                    <ModalFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleteId(null)}
                        >
                            إلغاء
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                        >
                            حذف
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    )
}
