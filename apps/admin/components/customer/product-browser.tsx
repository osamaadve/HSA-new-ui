"use client"

import { useState, useEffect } from "react"
import { Search, Filter, Grid, List, Loader2, ChevronDown, Tag } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ProductCard, ProductCardData } from "./product-card"
import { cn } from "@/lib/utils"

interface Category {
    id: string
    name_ar: string
    product_count: number
    icon?: string
    color?: string
}

interface ProductBrowserProps {
    tenantSlug: string
    onProductSelect?: (product: ProductCardData) => void
    onFavorite?: (product: ProductCardData) => void
    onAddToCart?: (product: ProductCardData) => void
    favorites?: string[]
    className?: string
    showSearch?: boolean
    showFilters?: boolean
    featuredOnly?: boolean
    limit?: number
    title?: string
}

export function ProductBrowser({
    tenantSlug,
    onProductSelect,
    onFavorite,
    onAddToCart,
    favorites = [],
    className,
    showSearch = true,
    showFilters = true,
    featuredOnly = false,
    limit = 20,
    title = "المنتجات",
}: ProductBrowserProps) {
    const [products, setProducts] = useState<ProductCardData[]>([])
    const [categories, setCategories] = useState<Category[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState("")
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
    const [viewMode, setViewMode] = useState<"grid" | "list">("grid")
    const [sortBy, setSortBy] = useState<"default" | "price_asc" | "price_desc">("default")

    const fetchProducts = async () => {
        try {
            setLoading(true)
            const params = new URLSearchParams({
                type: "products",
                limit: limit.toString(),
            })
            if (search) params.set("search", search)
            if (selectedCategory) params.set("category_id", selectedCategory)
            if (featuredOnly) params.set("featured_only", "true")

            const response = await fetch(`/api/public/catalog/${tenantSlug}?${params}`)
            if (!response.ok) throw new Error("Failed to fetch products")
            
            const data = await response.json()
            if (data.success) {
                let productList = data.data || []
                
                // Client-side sorting
                if (sortBy === "price_asc") {
                    productList = [...productList].sort((a, b) => 
                        (a.sale_price || a.price || 0) - (b.sale_price || b.price || 0)
                    )
                } else if (sortBy === "price_desc") {
                    productList = [...productList].sort((a, b) => 
                        (b.sale_price || b.price || 0) - (a.sale_price || a.price || 0)
                    )
                }
                
                setProducts(productList)
                setCategories(data.categories || [])
            }
        } catch (error) {
            console.error("Error fetching products:", error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchProducts()
    }, [tenantSlug, selectedCategory, featuredOnly, sortBy])

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== undefined) {
                fetchProducts()
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [search])

    return (
        <div className={cn("space-y-6", className)}>
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <h2 className="text-2xl font-bold">{title}</h2>
                
                <div className="flex items-center gap-2 flex-wrap">
                    {showSearch && (
                        <div className="relative flex-1 sm:w-64">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث في المنتجات..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="pr-9"
                            />
                        </div>
                    )}

                    {showFilters && categories.length > 0 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-2">
                                    <Tag className="h-4 w-4" />
                                    {selectedCategory
                                        ? categories.find(c => c.id === selectedCategory)?.name_ar
                                        : "جميع الفئات"}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem onClick={() => setSelectedCategory(null)}>
                                    جميع الفئات
                                </DropdownMenuItem>
                                {categories.map((category) => (
                                    <DropdownMenuItem
                                        key={category.id}
                                        onClick={() => setSelectedCategory(category.id)}
                                    >
                                        <span className="flex items-center gap-2 flex-1">
                                            {category.icon && <span>{category.icon}</span>}
                                            {category.name_ar}
                                        </span>
                                        <Badge variant="secondary" className="text-xs">
                                            {category.product_count}
                                        </Badge>
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}

                    {/* Sort */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="gap-2">
                                <Filter className="h-4 w-4" />
                                ترتيب
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setSortBy("default")}>
                                الافتراضي
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setSortBy("price_asc")}>
                                السعر: من الأقل للأعلى
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setSortBy("price_desc")}>
                                السعر: من الأعلى للأقل
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <div className="flex border rounded-md">
                        <Button
                            variant={viewMode === "grid" ? "secondary" : "ghost"}
                            size="icon"
                            className="rounded-r-none"
                            onClick={() => setViewMode("grid")}
                        >
                            <Grid className="h-4 w-4" />
                        </Button>
                        <Button
                            variant={viewMode === "list" ? "secondary" : "ghost"}
                            size="icon"
                            className="rounded-l-none"
                            onClick={() => setViewMode("list")}
                        >
                            <List className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Category Pills */}
            {showFilters && categories.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    <Badge
                        variant={selectedCategory === null ? "default" : "outline"}
                        className="cursor-pointer"
                        onClick={() => setSelectedCategory(null)}
                    >
                        الكل
                    </Badge>
                    {categories.map((category) => (
                        <Badge
                            key={category.id}
                            variant={selectedCategory === category.id ? "default" : "outline"}
                            className="cursor-pointer"
                            onClick={() => setSelectedCategory(category.id)}
                            style={category.color && selectedCategory !== category.id ? {
                                borderColor: category.color,
                                color: category.color,
                            } : undefined}
                        >
                            {category.icon && <span className="ml-1">{category.icon}</span>}
                            {category.name_ar}
                        </Badge>
                    ))}
                </div>
            )}

            {/* Content */}
            {loading ? (
                <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            ) : products.length === 0 ? (
                <div className="text-center py-12">
                    <p className="text-muted-foreground">لا توجد منتجات متاحة</p>
                </div>
            ) : viewMode === "grid" ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {products.map((product) => (
                        <ProductCard
                            key={product.id}
                            product={product}
                            onView={onProductSelect}
                            onFavorite={onFavorite}
                            onAddToCart={onAddToCart}
                            isFavorite={favorites.includes(product.id)}
                        />
                    ))}
                </div>
            ) : (
                <div className="space-y-3">
                    {products.map((product) => (
                        <ProductCard
                            key={product.id}
                            product={product}
                            variant="horizontal"
                            onView={onProductSelect}
                            onFavorite={onFavorite}
                            onAddToCart={onAddToCart}
                            isFavorite={favorites.includes(product.id)}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}
