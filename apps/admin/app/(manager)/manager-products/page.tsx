"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { 
    Plus, MoreHorizontal, Pencil, Trash2, Filter, Star, 
    Package, Tag, FolderTree 
} from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import { ManagerCreateProductModal } from "./manager-create-product-modal"
import { ManagerEditProductModal } from "./manager-edit-product-modal"
import { ManagerCreateProductCategoryModal } from "./manager-create-product-category-modal"
import { ManagerEditProductCategoryModal } from "./manager-edit-product-category-modal"

interface Product {
    id: string
    name_ar: string
    name_en: string | null
    category_id: string | null
    category_name_ar: string | null
    price: number | null
    sale_price: number | null
    currency: string
    primary_image_url: string | null
    is_featured: boolean
    is_active: boolean
    stock_quantity: number
    sku: string | null
}

interface ProductCategory {
    id: string
    parent_id: string | null
    name_ar: string
    name_en: string | null
    description_ar: string | null
    icon: string | null
    color: string | null
    image_url: string | null
    display_order: number
    is_featured: boolean
    is_active: boolean
    product_count: number
    children_count: number
}

export default function ManagerProductsPage() {
    const { toast } = useToast()
    
    const [activeTab, setActiveTab] = useState("products")
    
    // Products state
    const [products, setProducts] = useState<Product[]>([])
    const [loadingProducts, setLoadingProducts] = useState(true)
    const [productSearch, setProductSearch] = useState("")
    const [categoryFilter, setCategoryFilter] = useState("all")
    const [createProductModalOpen, setCreateProductModalOpen] = useState(false)
    const [editProductModalOpen, setEditProductModalOpen] = useState(false)
    const [deleteProductDialogOpen, setDeleteProductDialogOpen] = useState(false)
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
    
    // Categories state
    const [categories, setCategories] = useState<ProductCategory[]>([])
    const [loadingCategories, setLoadingCategories] = useState(true)
    const [createCategoryModalOpen, setCreateCategoryModalOpen] = useState(false)
    const [editCategoryModalOpen, setEditCategoryModalOpen] = useState(false)
    const [deleteCategoryDialogOpen, setDeleteCategoryDialogOpen] = useState(false)
    const [selectedCategory, setSelectedCategory] = useState<ProductCategory | null>(null)

    const fetchProducts = async () => {
        try {
            setLoadingProducts(true)
            const params = new URLSearchParams()
            if (productSearch) params.set("search", productSearch)
            if (categoryFilter && categoryFilter !== "all") params.set("category_id", categoryFilter)

            const response = await fetch(`/api/manager/products?${params}`)
            if (!response.ok) throw new Error("Failed to fetch products")
            const data = await response.json()
            if (data.success) {
                setProducts(data.data || [])
            } else {
                throw new Error(data.error || "Failed to fetch products")
            }
        } catch (error) {
            console.error("Error fetching products:", error)
            toast({
                title: "خطأ",
                description: "فشل في تحميل المنتجات",
                variant: "destructive",
            })
        } finally {
            setLoadingProducts(false)
        }
    }

    const fetchCategories = async () => {
        try {
            setLoadingCategories(true)
            const response = await fetch(`/api/manager/product-categories?include_inactive=true`)
            if (!response.ok) throw new Error("Failed to fetch categories")
            const data = await response.json()
            if (data.success) {
                setCategories(data.data || [])
            } else {
                throw new Error(data.error || "Failed to fetch categories")
            }
        } catch (error) {
            console.error("Error fetching categories:", error)
            toast({
                title: "خطأ",
                description: "فشل في تحميل الفئات",
                variant: "destructive",
            })
        } finally {
            setLoadingCategories(false)
        }
    }

    useEffect(() => {
        fetchProducts()
        fetchCategories()
    }, [])

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchProducts()
        }, 300)
        return () => clearTimeout(timer)
    }, [productSearch, categoryFilter])

    const handleDeleteProduct = async () => {
        if (!selectedProduct) return
        try {
            const response = await fetch(
                `/api/manager/products/${selectedProduct.id}`,
                { method: "DELETE" }
            )
            if (!response.ok) throw new Error("Failed to delete product")
            const data = await response.json()
            if (data.success) {
                toast({ title: "تم الحذف", description: "تم حذف المنتج بنجاح" })
                fetchProducts()
            } else {
                throw new Error(data.error)
            }
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في حذف المنتج",
                variant: "destructive",
            })
        } finally {
            setDeleteProductDialogOpen(false)
            setSelectedProduct(null)
        }
    }

    const handleDeleteCategory = async () => {
        if (!selectedCategory) return
        try {
            const response = await fetch(
                `/api/manager/product-categories/${selectedCategory.id}`,
                { method: "DELETE" }
            )
            if (!response.ok) throw new Error("Failed to delete category")
            const data = await response.json()
            if (data.success) {
                toast({ title: "تم الحذف", description: "تم حذف الفئة بنجاح" })
                fetchCategories()
            } else {
                throw new Error(data.error)
            }
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في حذف الفئة",
                variant: "destructive",
            })
        } finally {
            setDeleteCategoryDialogOpen(false)
            setSelectedCategory(null)
        }
    }

    const productColumns: ColumnDef<Product>[] = [
        {
            accessorKey: "primary_image_url",
            header: "",
            cell: ({ row }) => (
                <div className="w-10 h-10 rounded overflow-hidden bg-muted flex items-center justify-center">
                    {row.original.primary_image_url ? (
                        <img
                            src={row.original.primary_image_url}
                            alt={row.original.name_ar}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                                e.currentTarget.style.display = 'none'
                            }}
                        />
                    ) : (
                        <Package className="h-4 w-4 text-muted-foreground" />
                    )}
                </div>
            ),
        },
        {
            accessorKey: "name_ar",
            header: "اسم المنتج",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    {row.original.is_featured && (
                        <Star className="h-4 w-4 text-warning fill-warning" />
                    )}
                    <span className="font-medium max-w-[200px] truncate">
                        {row.original.name_ar}
                    </span>
                </div>
            ),
        },
        {
            accessorKey: "category_name_ar",
            header: "الفئة",
            cell: ({ row }) => row.original.category_name_ar || (
                <span className="text-muted-foreground">بدون فئة</span>
            ),
        },
        {
            accessorKey: "price",
            header: "السعر",
            cell: ({ row }) => {
                if (!row.original.price) return "-"
                const hasDiscount = row.original.sale_price && row.original.sale_price < row.original.price
                return (
                    <div className="flex flex-col">
                        {hasDiscount ? (
                            <>
                                <span className="text-destructive font-medium">
                                    {row.original.sale_price} {row.original.currency}
                                </span>
                                <span className="text-xs text-muted-foreground line-through">
                                    {row.original.price} {row.original.currency}
                                </span>
                            </>
                        ) : (
                            <span>{row.original.price} {row.original.currency}</span>
                        )}
                    </div>
                )
            },
        },
        {
            accessorKey: "stock_quantity",
            header: "المخزون",
            cell: ({ row }) => (
                <Badge variant={row.original.stock_quantity > 0 ? "outline" : "destructive"}>
                    {row.original.stock_quantity}
                </Badge>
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
                            setSelectedProduct(row.original)
                            setEditProductModalOpen(true)
                        }}>
                            <Pencil className="ms-2 h-4 w-4" />
                            تعديل
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => {
                                setSelectedProduct(row.original)
                                setDeleteProductDialogOpen(true)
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

    const categoryColumns: ColumnDef<ProductCategory>[] = [
        {
            accessorKey: "image_url",
            header: "",
            cell: ({ row }) => (
                <div className="w-10 h-10 rounded overflow-hidden bg-muted flex items-center justify-center"
                     style={{ backgroundColor: row.original.color || undefined }}>
                    {row.original.image_url ? (
                        <img
                            src={row.original.image_url}
                            alt={row.original.name_ar}
                            className="w-full h-full object-cover"
                        />
                    ) : row.original.icon ? (
                        <span className="text-lg">{row.original.icon}</span>
                    ) : (
                        <FolderTree className="h-4 w-4 text-muted-foreground" />
                    )}
                </div>
            ),
        },
        {
            accessorKey: "name_ar",
            header: "اسم الفئة",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    {row.original.is_featured && (
                        <Star className="h-4 w-4 text-warning fill-warning" />
                    )}
                    <span className="font-medium">{row.original.name_ar}</span>
                </div>
            ),
        },
        {
            accessorKey: "product_count",
            header: "المنتجات",
            cell: ({ row }) => (
                <Badge variant="outline">{row.original.product_count || 0}</Badge>
            ),
        },
        {
            accessorKey: "children_count",
            header: "الفئات الفرعية",
            cell: ({ row }) => (
                <Badge variant="outline">{row.original.children_count || 0}</Badge>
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
                            setSelectedCategory(row.original)
                            setEditCategoryModalOpen(true)
                        }}>
                            <Pencil className="ms-2 h-4 w-4" />
                            تعديل
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => {
                                setSelectedCategory(row.original)
                                setDeleteCategoryDialogOpen(true)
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
                        <Package className="h-6 w-6 text-primary" />
                        كتالوج المنتجات
                    </h1>
                    <p className="text-muted-foreground">
                        إدارة المنتجات والفئات المتاحة للعملاء
                    </p>
                </div>
            </div>

            {/* Tabs */}
            <Card>
                <CardContent className="pt-6">
                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                        <TabsList>
                            <TabsTrigger value="products" className="flex items-center gap-2">
                                <Package className="h-4 w-4" />
                                المنتجات
                            </TabsTrigger>
                            <TabsTrigger value="categories" className="flex items-center gap-2">
                                <Tag className="h-4 w-4" />
                                الفئات
                            </TabsTrigger>
                        </TabsList>

                        <TabsContent value="products" className="space-y-4 mt-4">
                            <div className="flex items-center gap-4">
                                <Input
                                    placeholder="بحث في المنتجات..."
                                    value={productSearch}
                                    onChange={(e) => setProductSearch(e.target.value)}
                                    className="max-w-sm"
                                />
                                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                                    <SelectTrigger className="w-[200px]">
                                        <Filter className="h-4 w-4 ms-2" />
                                        <SelectValue placeholder="الفئة" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">جميع الفئات</SelectItem>
                                        {categories.map((cat) => (
                                            <SelectItem key={cat.id} value={cat.id}>
                                                {cat.name_ar}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <div className="flex-1" />
                                <Button onClick={() => setCreateProductModalOpen(true)}>
                                    <Plus className="ms-2 h-4 w-4" />
                                    إضافة منتج
                                </Button>
                            </div>

                            <DataTable
                                columns={productColumns}
                                data={products}
                                loading={loadingProducts}
                            />
                        </TabsContent>

                        <TabsContent value="categories" className="space-y-4 mt-4">
                            <div className="flex items-center gap-4">
                                <div className="flex-1" />
                                <Button onClick={() => setCreateCategoryModalOpen(true)}>
                                    <Plus className="ms-2 h-4 w-4" />
                                    إضافة فئة
                                </Button>
                            </div>

                            <DataTable
                                columns={categoryColumns}
                                data={categories}
                                loading={loadingCategories}
                            />
                        </TabsContent>
                    </Tabs>
                </CardContent>
            </Card>

            {/* Product Modals */}
            <ManagerCreateProductModal
                categories={categories}
                open={createProductModalOpen}
                onOpenChange={setCreateProductModalOpen}
                onSuccess={() => {
                    fetchProducts()
                    setCreateProductModalOpen(false)
                }}
            />

            {selectedProduct && (
                <ManagerEditProductModal
                    product={selectedProduct}
                    categories={categories}
                    open={editProductModalOpen}
                    onOpenChange={setEditProductModalOpen}
                    onSuccess={() => {
                        fetchProducts()
                        setEditProductModalOpen(false)
                    }}
                />
            )}

            {/* Category Modals */}
            <ManagerCreateProductCategoryModal
                categories={categories}
                open={createCategoryModalOpen}
                onOpenChange={setCreateCategoryModalOpen}
                onSuccess={() => {
                    fetchCategories()
                    setCreateCategoryModalOpen(false)
                }}
            />

            {selectedCategory && (
                <ManagerEditProductCategoryModal
                    category={selectedCategory}
                    categories={categories.filter(c => c.id !== selectedCategory.id)}
                    open={editCategoryModalOpen}
                    onOpenChange={setEditCategoryModalOpen}
                    onSuccess={() => {
                        fetchCategories()
                        setEditCategoryModalOpen(false)
                    }}
                />
            )}

            {/* Delete Dialogs */}
            <AlertDialog open={deleteProductDialogOpen} onOpenChange={setDeleteProductDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>حذف المنتج</AlertDialogTitle>
                        <AlertDialogDescription>
                            هل أنت متأكد من حذف &quot;{selectedProduct?.name_ar}&quot;؟ لا يمكن التراجع عن هذا الإجراء.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteProduct} className="bg-destructive">
                            حذف
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={deleteCategoryDialogOpen} onOpenChange={setDeleteCategoryDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>حذف الفئة</AlertDialogTitle>
                        <AlertDialogDescription>
                            هل أنت متأكد من حذف &quot;{selectedCategory?.name_ar}&quot;؟ سيتم إلغاء ربط جميع المنتجات المرتبطة بهذه الفئة.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteCategory} className="bg-destructive">
                            حذف
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
