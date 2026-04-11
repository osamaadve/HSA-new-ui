"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Pencil, Trash2, BookOpen, Filter, Star, Image } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { CreateServiceModal } from "../create-service-modal"
import { EditServiceModal } from "../edit-service-modal"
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
import { type ServiceCatalogEntry as BaseServiceCatalogEntry } from "@/lib/validations/service-catalog"

// Extended with category_name from API response
interface ServiceCatalogEntry extends BaseServiceCatalogEntry {
    category_name?: string | null
}

interface ServiceCatalogTabProps {
    tenant: Tenant
}

export function ServiceCatalogTab({ tenant }: ServiceCatalogTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canDeleteCategories = hasPermission('tenant_settings.categories_delete')
    
    const [services, setServices] = useState<ServiceCatalogEntry[]>([])
    const [allServices, setAllServices] = useState<ServiceCatalogEntry[]>([]) // For deriving sections
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState("")
    const [sectionFilter, setSectionFilter] = useState("all")
    
    // Derive unique sections from all services
    const availableSections = [
        { value: "all", label: "جميع الأقسام" },
        ...Array.from(
            new Map(
                allServices.map(s => [s.section_code, { value: s.section_code, label: s.section_name_ar }])
            ).values()
        )
    ]
    const [createModalOpen, setCreateModalOpen] = useState(false)
    const [editModalOpen, setEditModalOpen] = useState(false)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [selectedService, setSelectedService] = useState<ServiceCatalogEntry | null>(null)
    const [generatingArticle, setGeneratingArticle] = useState<string | null>(null)

    // Fetch all services once for section list
    const fetchAllServices = async () => {
        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/services`)
            if (response.ok) {
                const data = await response.json()
                if (data.success) {
                    setAllServices(data.data || [])
                }
            }
        } catch (error) {
            console.error("Error fetching all services for sections:", error)
        }
    }

    const fetchServices = async () => {
        try {
            setLoading(true)
            const params = new URLSearchParams()
            if (search) params.set("search", search)
            if (sectionFilter && sectionFilter !== "all") params.set("section_code", sectionFilter)

            const response = await fetch(`/api/admin/tenants/${tenant.id}/services?${params}`)
            if (!response.ok) throw new Error("Failed to fetch services")
            const data = await response.json()
            if (data.success) {
                setServices(data.data || [])
                // If no filter, also update allServices for section derivation
                if (!sectionFilter || sectionFilter === "all") {
                    setAllServices(data.data || [])
                }
            } else {
                throw new Error(data.error || "Failed to fetch services")
            }
        } catch (error) {
            console.error("Error fetching services:", error)
            toast({
                title: "خطأ",
                description: "فشل في تحميل كتالوج الخدمات",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchAllServices() // Fetch once to get all sections
        fetchServices()
    }, [tenant.id])

    useEffect(() => {
        fetchServices()
    }, [sectionFilter])

    // Debounced search
    useEffect(() => {
        const timer = setTimeout(() => {
            fetchServices()
        }, 300)
        return () => clearTimeout(timer)
    }, [search])

    const handleDelete = async () => {
        if (!selectedService) return
        try {
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/services/${selectedService.id}`,
                { method: "DELETE" }
            )
            if (!response.ok) throw new Error("Failed to delete service")
            const data = await response.json()
            if (data.success) {
                toast({ title: "تم الحذف", description: "تم حذف الخدمة بنجاح" })
                fetchServices()
            } else {
                throw new Error(data.error)
            }
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في حذف الخدمة",
                variant: "destructive",
            })
        } finally {
            setDeleteDialogOpen(false)
            setSelectedService(null)
        }
    }

    const handleGenerateArticle = async (service: ServiceCatalogEntry) => {
        try {
            setGeneratingArticle(service.id)
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/services/${service.id}/generate-article`,
                { method: "POST" }
            )
            if (!response.ok) throw new Error("Failed to generate article")
            const data = await response.json()
            if (data.success) {
                toast({
                    title: "تم إنشاء المقالة",
                    description: "تم إنشاء مقالة قاعدة المعرفة بنجاح",
                })
            } else {
                throw new Error(data.error)
            }
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في إنشاء المقالة",
                variant: "destructive",
            })
        } finally {
            setGeneratingArticle(null)
        }
    }

    const columns: ColumnDef<ServiceCatalogEntry>[] = [
        {
            accessorKey: "primary_image_url",
            header: "",
            cell: ({ row }) => (
                <div className="w-10 h-10 rounded overflow-hidden bg-muted flex items-center justify-center">
                    {row.original.primary_image_url ? (
                        <img
                            src={row.original.primary_image_url}
                            alt={row.original.service_name_ar}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                                e.currentTarget.style.display = 'none'
                                e.currentTarget.parentElement!.innerHTML = '<svg class="h-4 w-4 text-muted-foreground" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>'
                            }}
                        />
                    ) : (
                        <Image className="h-4 w-4 text-muted-foreground" />
                    )}
                </div>
            ),
        },
        {
            accessorKey: "section_name_ar",
            header: "القسم",
            cell: ({ row }) => (
                <Badge variant="outline">{row.original.section_name_ar}</Badge>
            ),
        },
        {
            accessorKey: "service_name_ar",
            header: "اسم الخدمة",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    {row.original.is_featured && (
                        <Star className="h-4 w-4 text-warning fill-warning" />
                    )}
                    <span className="font-medium max-w-[250px] truncate">
                        {row.original.service_name_ar}
                    </span>
                </div>
            ),
        },
        {
            accessorKey: "fees_text",
            header: "الرسوم",
            cell: ({ row }) => row.original.fees_text || "-",
        },
        {
            accessorKey: "duration_text",
            header: "المدة",
            cell: ({ row }) => row.original.duration_text || "-",
        },
        {
            accessorKey: "category_name",
            header: "الفئة المرتبطة",
            cell: ({ row }) => row.original.category_name || (
                <span className="text-muted-foreground">غير مرتبط</span>
            ),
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
                            setSelectedService(row.original)
                            setEditModalOpen(true)
                        }}>
                            <Pencil className="ms-2 h-4 w-4" />
                            تعديل
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            onClick={() => handleGenerateArticle(row.original)}
                            disabled={generatingArticle === row.original.id}
                        >
                            <BookOpen className="ms-2 h-4 w-4" />
                            {generatingArticle === row.original.id ? "جاري الإنشاء..." : "إنشاء مقالة KB"}
                        </DropdownMenuItem>
                        {canDeleteCategories && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    className="text-destructive"
                                    onClick={() => {
                                        setSelectedService(row.original)
                                        setDeleteDialogOpen(true)
                                    }}
                                >
                                    <Trash2 className="ms-2 h-4 w-4" />
                                    حذف
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            ),
        },
    ]

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-4">
                <Input
                    placeholder="بحث في الخدمات..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="max-w-sm"
                />
                <Select value={sectionFilter} onValueChange={setSectionFilter}>
                    <SelectTrigger className="w-[200px]">
                        <Filter className="h-4 w-4 ms-2" />
                        <SelectValue placeholder="القسم" />
                    </SelectTrigger>
                    <SelectContent>
                        {availableSections.map((section) => (
                            <SelectItem key={section.value} value={section.value}>
                                {section.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <div className="flex-1" />
                <Button onClick={() => setCreateModalOpen(true)}>
                    <Plus className="ms-2 h-4 w-4" />
                    إضافة خدمة
                </Button>
            </div>

            <DataTable
                columns={columns}
                data={services}
                loading={loading}
            />

            <CreateServiceModal
                tenantId={tenant.id}
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                onSuccess={() => { fetchAllServices(); fetchServices(); }}
            />

            {selectedService && (
                <EditServiceModal
                    tenantId={tenant.id}
                    service={selectedService}
                    open={editModalOpen}
                    onOpenChange={setEditModalOpen}
                    onSuccess={() => { fetchAllServices(); fetchServices(); }}
                />
            )}

            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>حذف الخدمة</AlertDialogTitle>
                        <AlertDialogDescription>
                            هل أنت متأكد من حذف &quot;{selectedService?.service_name_ar}&quot;؟ لا يمكن التراجع عن هذا الإجراء.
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
