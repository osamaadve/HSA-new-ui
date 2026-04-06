"use client"

import { useEffect, useState } from "react"
import { Package, Star, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { LandingTranslations } from './sections/i18n'
import { arTranslations } from './sections/i18n'

interface ProductItem {
    id: string
    name_ar: string
    name_en?: string
    category_name_ar?: string
    description_ar?: string
    short_description_ar?: string
    price?: number
    sale_price?: number
    currency?: string
    primary_image_url?: string
    stock_quantity?: number
    is_featured?: boolean
}

interface DynamicProductsSectionProps {
    tenantSlug: string
    heading?: string
    description?: string
    categoryId?: string
    featuredOnly?: boolean
    maxItems?: number
    displayStyle?: "grid" | "list" | "carousel"
    colorPrimary?: string
    colorSecondary?: string
    colorAccent?: string
    translations?: LandingTranslations
    onProductClick?: (productId: string) => void
    onAddToCart?: (productId: string) => void
}

export function DynamicProductsSection({
    tenantSlug,
    heading,
    description,
    categoryId,
    featuredOnly = false,
    maxItems = 6,
    displayStyle = "grid",
    colorPrimary,
    colorSecondary,
    colorAccent,
    translations: t = arTranslations,
    onProductClick,
    onAddToCart,
}: DynamicProductsSectionProps) {
    const [products, setProducts] = useState<ProductItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const fetchProducts = async () => {
            try {
                const params = new URLSearchParams({
                    type: "products",
                    limit: String(maxItems),
                })
                if (categoryId) params.set("category_id", categoryId)
                if (featuredOnly) params.set("featured_only", "true")

                const res = await fetch(`/api/public/catalog/${tenantSlug}?${params}`)
                if (!res.ok) throw new Error("Failed to load products")
                
                const data = await res.json()
                if (data.success) {
                    setProducts(data.data || [])
                } else {
                    throw new Error(data.error || "Failed to load products")
                }
            } catch (err) {
                setError(err instanceof Error ? err.message : "Error loading products")
            } finally {
                setLoading(false)
            }
        }

        if (tenantSlug) {
            fetchProducts()
        }
    }, [tenantSlug, categoryId, featuredOnly, maxItems])

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    if (error || products.length === 0) {
        return null
    }

    const effectiveHeading = heading || t.productsTitle
    const effectivePrimary = colorPrimary || 'var(--lp-primary-hex)'
    const effectiveSecondary = colorSecondary || 'var(--lp-secondary-hex)'
    const effectiveAccent = colorAccent || 'var(--lp-accent-hex)'

    return (
        <div className="text-center">
            <h2 className="lp-section-title lp-heading-gradient lp-title-accent mb-4">
                {effectiveHeading}
            </h2>
            {description && (
                <p className="text-muted-foreground mb-12 max-w-2xl mx-auto">{description}</p>
            )}

            <div
                className={cn(
                    displayStyle === "grid" && "grid md:grid-cols-3 gap-6 lp-stagger-premium",
                    displayStyle === "list" && "space-y-4 max-w-2xl mx-auto",
                    displayStyle === "carousel" && "flex gap-6 overflow-x-auto pb-4 -mx-4 px-4"
                )}
            >
                {products.map((product) => (
                    <ProductCard
                        key={product.id}
                        product={product}
                        displayStyle={displayStyle}
                        colorPrimary={effectivePrimary}
                        colorSecondary={effectiveSecondary}
                        colorAccent={effectiveAccent}
                        translations={t}
                        onClick={() => onProductClick?.(product.id)}
                        onAddToCart={() => onAddToCart?.(product.id)}
                    />
                ))}
            </div>
        </div>
    )
}

interface ProductCardProps {
    product: ProductItem
    displayStyle: "grid" | "list" | "carousel"
    colorPrimary: string
    colorSecondary: string
    colorAccent: string
    translations: LandingTranslations
    onClick?: () => void
    onAddToCart?: () => void
}

function ProductCard({ 
    product, 
    displayStyle, 
    colorPrimary, 
    colorSecondary, 
    colorAccent,
    translations: t,
    onClick, 
    onAddToCart 
}: ProductCardProps) {
    const currency = product.currency || t.currency
    const hasDiscount = product.sale_price && product.price && product.sale_price < product.price
    const discountPercent = hasDiscount 
        ? Math.round(((product.price! - product.sale_price!) / product.price!) * 100)
        : 0
    const displayPrice = product.sale_price || product.price
    const isOutOfStock = product.stock_quantity === 0

    if (displayStyle === "list") {
        return (
            <div
                className="flex items-center gap-4 p-4 rounded-lg bg-background hover:shadow-card-soft transition-shadow cursor-pointer text-end"
                onClick={onClick}
            >
                {product.primary_image_url ? (
                    <img
                        src={product.primary_image_url}
                        alt={product.name_ar}
                        className="w-20 h-20 rounded-lg object-cover flex-shrink-0"
                    />
                ) : (
                    <div
                        className="w-20 h-20 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: `${colorSecondary}20` }}
                    >
                        <Package className="h-10 w-10" style={{ color: colorSecondary }} />
                    </div>
                )}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        <h3 className="font-semibold truncate" style={{ color: colorSecondary }}>
                            {product.name_ar}
                        </h3>
                        {product.is_featured && (
                            <Star className="h-4 w-4 fill-current" style={{ color: colorAccent }} />
                        )}
                    </div>
                    {product.category_name_ar && (
                        <p className="text-sm text-muted-foreground">{product.category_name_ar}</p>
                    )}
                </div>
                <div className="text-start flex-shrink-0">
                    <div className="flex items-baseline gap-2">
                        {displayPrice && (
                            <span className="font-bold" style={{ color: colorPrimary }}>
                                {displayPrice} {currency}
                            </span>
                        )}
                        {hasDiscount && (
                            <span className="text-sm text-muted-foreground line-through">
                                {product.price} {currency}
                            </span>
                        )}
                    </div>
                    {isOutOfStock && (
                        <span className="text-xs text-destructive">{t.outOfStock}</span>
                    )}
                </div>
            </div>
        )
    }

    return (
        <div
            className={cn(
                "lp-card-premium lp-card-spotlight overflow-hidden p-0",
                displayStyle === "carousel" && "flex-shrink-0 w-72"
            )}
        >
            <div className="relative cursor-pointer" onClick={onClick}>
                {product.primary_image_url ? (
                    <img
                        src={product.primary_image_url}
                        alt={product.name_ar}
                        className="w-full h-48 object-cover"
                    />
                ) : (
                    <div
                        className="h-48 flex items-center justify-center"
                        style={{ backgroundColor: `${colorSecondary}10` }}
                    >
                        <Package className="h-16 w-16" style={{ color: colorSecondary }} />
                    </div>
                )}

                {/* Badges */}
                <div className="absolute top-2 end-2 flex flex-col gap-1">
                    {product.is_featured && (
                        <span className="lp-badge-premium text-xs flex items-center gap-1">
                            <Star className="h-3 w-3 fill-white" />
                            {t.featured}
                        </span>
                    )}
                    {hasDiscount && (
                        <span className="px-2 py-1 rounded-full text-xs text-primary-foreground bg-destructive font-semibold">
                            {t.discount} {discountPercent}%
                        </span>
                    )}
                </div>

                {isOutOfStock && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                        <span className="text-primary-foreground font-semibold text-lg">{t.soldOut}</span>
                    </div>
                )}
            </div>

            <div className="p-4 text-end">
                <h3 
                    className="font-semibold mb-1 cursor-pointer hover:underline" 
                    style={{ color: colorSecondary }}
                    onClick={onClick}
                >
                    {product.name_ar}
                </h3>
                {product.category_name_ar && (
                    <p className="text-sm text-muted-foreground mb-2">{product.category_name_ar}</p>
                )}
                
                {product.short_description_ar && (
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                        {product.short_description_ar}
                    </p>
                )}

                {/* Price */}
                <div className="flex items-baseline gap-2 mb-4">
                    {displayPrice && (
                        <span className="text-xl font-bold" style={{ color: colorPrimary }}>
                            {displayPrice} {currency}
                        </span>
                    )}
                    {hasDiscount && (
                        <span className="text-sm text-muted-foreground line-through">
                            {product.price} {currency}
                        </span>
                    )}
                </div>

                {/* Info badge — no action buttons since no cart/detail system exists (§12.5) */}
                {isOutOfStock && (
                    <p className="text-sm text-destructive font-medium">{t.currentlyUnavailable}</p>
                )}
            </div>
        </div>
    )
}
