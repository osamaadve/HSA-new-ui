"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Pencil, Trash2, BookOpen, Filter, Star, Image, Briefcase } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { type ServiceCatalogEntry as BaseServiceCatalogEntry } from "@/lib/validations/service-catalog"
import { ManagerCreateServiceModal } from "./manager-create-service-modal"
import { ManagerEditServiceModal } from "./manager-edit-service-modal"

interface ServiceCatalogEntry extends BaseServiceCatalogEntry {
    category_name?: string | null
}

export default function ManagerServicesPage() {
    const { toast } = useToast()
    
    const [services, setServices] = useState<ServiceCatalogEntry[]>([])
    const [allServices, setAllServices] = useState<ServiceCatalogEntry[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState("")
    const [sectionFilter, setSectionFilter] = useState("all")
    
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

    const fetchAllServices = async () => {
        try {
            const response = await fetch(`/api/manager/services`)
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

            const response = await fetch(`/api/manager/services?${params}`)
            if (!response.ok) throw new Error("Failed to fetch services")
            const data = await response.json()
            if (data.success) {
                setServices(data.data || [])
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
        fetchAllServices()
        fetchServices()
    }, [])

    useEffect(() => {
        fetchServices()
    }, [sectionFilter])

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
                `/api/manager/services/${selectedService.id}`,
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
                `/api/manager/services/${service.id}/generate-article`,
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
                    </DropdownMenuContent>
                </DropdownMenu>
            ),
        },
    ]

    return (
        <div className="container mx-auto py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Briefcase className="h-6 w-6 text-primary" />
                        كتالوج الخدمات
                    </h1>
                    <p className="text-muted-foreground">
                        إدارة الخدمات والمنتجات المتاحة للعملاء
                    </p>
                </div>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="pt-6">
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
                </CardContent>
            </Card>

            {/* Services Table */}
            <Card>
                <CardHeader>
                    <CardTitle>الخدمات ({services.length})</CardTitle>
                </CardHeader>
                <CardContent>
                    <DataTable
                        columns={columns}
                        data={services}
                        loading={loading}
                    />
                </CardContent>
            </Card>

            <ManagerCreateServiceModal
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                onSuccess={() => { fetchAllServices(); fetchServices(); }}
            />

            {selectedService && (
                <ManagerEditServiceModal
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
