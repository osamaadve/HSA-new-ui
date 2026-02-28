"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, MapPin, Pencil, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { CreateDistrictModal } from "../create-district-modal"
import { EditDistrictModal } from "../edit-district-modal"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

interface District {
    id: string
    code: string
    name_ar: string
    name_en: string | null
    display_order: number
    is_active: boolean
    created_at: string
}

interface DistrictsTabProps {
    tenant: Tenant
}

export function DistrictsTab({ tenant }: DistrictsTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canDeleteDistricts = hasPermission('tenant_settings.districts_delete')
    
    const [districts, setDistricts] = useState<District[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState("")
    const [createModalOpen, setCreateModalOpen] = useState(false)
    const [editModalOpen, setEditModalOpen] = useState(false)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [selectedDistrict, setSelectedDistrict] = useState<District | null>(null)

    const fetchDistricts = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/districts`)
            if (!response.ok) throw new Error("Failed to fetch districts")
            const data = await response.json()
            if (data.success) {
                setDistricts(data.data || [])
            } else {
                throw new Error(data.error || "Failed to fetch districts")
            }
        } catch (error) {
            console.error("Error fetching districts:", error)
            toast({
                title: "خطأ",
                description: "فشل في تحميل المديريات",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchDistricts()
    }, [tenant.id])

    const handleDelete = async () => {
        if (!selectedDistrict) return
        try {
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/districts/${selectedDistrict.id}`,
                { method: "DELETE" }
            )
            if (!response.ok) throw new Error("Failed to delete district")
            const data = await response.json()
            if (data.success) {
                toast({ title: "تم الحذف", description: "تم حذف المديرية بنجاح" })
                fetchDistricts()
            } else {
                throw new Error(data.error)
            }
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في حذف المديرية",
                variant: "destructive",
            })
        } finally {
            setDeleteDialogOpen(false)
            setSelectedDistrict(null)
        }
    }

    const columns: ColumnDef<District>[] = [
        {
            accessorKey: "code",
            header: "الرمز",
            cell: ({ row }) => (
                <code className="text-xs bg-muted px-2 py-1 rounded">
                    {row.original.code}
                </code>
            ),
        },
        {
            accessorKey: "name_ar",
            header: "الاسم بالعربي",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{row.original.name_ar}</span>
                </div>
            ),
        },
        {
            accessorKey: "name_en",
            header: "الاسم بالإنجليزي",
            cell: ({ row }) => row.original.name_en || "-",
        },
        {
            accessorKey: "display_order",
            header: "الترتيب",
        },
        {
            accessorKey: "is_active",
            header: "الحالة",
            cell: ({ row }) => (
                <Badge variant={row.original.is_active ? "default" : "secondary"}>
                    {row.original.is_active ? "نشط" : "غير نشط"}
                </Badge>
            ),
        },
        {
            id: "actions",
            cell: ({ row }) => (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => {
                            setSelectedDistrict(row.original)
                            setEditModalOpen(true)
                        }}>
                            <Pencil className="ml-2 h-4 w-4" />
                            تعديل
                        </DropdownMenuItem>
                        {canDeleteDistricts && (
                            <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => {
                                    setSelectedDistrict(row.original)
                                    setDeleteDialogOpen(true)
                                }}
                            >
                                <Trash2 className="ml-2 h-4 w-4" />
                                حذف
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            ),
        },
    ]

    const filteredDistricts = districts.filter(d =>
        d.name_ar.includes(search) ||
        d.name_en?.toLowerCase().includes(search.toLowerCase()) ||
        d.code.toLowerCase().includes(search.toLowerCase())
    )

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Input
                    placeholder="بحث في المديريات..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="max-w-sm"
                />
                <Button onClick={() => setCreateModalOpen(true)}>
                    <Plus className="ml-2 h-4 w-4" />
                    إضافة مديرية
                </Button>
            </div>

            <DataTable
                columns={columns}
                data={filteredDistricts}
                loading={loading}
            />

            <CreateDistrictModal
                tenantId={tenant.id}
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                onSuccess={fetchDistricts}
            />

            {selectedDistrict && (
                <EditDistrictModal
                    tenantId={tenant.id}
                    district={selectedDistrict}
                    open={editModalOpen}
                    onOpenChange={setEditModalOpen}
                    onSuccess={fetchDistricts}
                />
            )}

            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>حذف المديرية</AlertDialogTitle>
                        <AlertDialogDescription>
                            هل أنت متأكد من حذف "{selectedDistrict?.name_ar}"؟ لا يمكن التراجع عن هذا الإجراء.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive">
                            حذف
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
