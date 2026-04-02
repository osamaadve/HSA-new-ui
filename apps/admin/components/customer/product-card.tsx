"use client"

import { Heart, ShoppingCart, Eye, Star, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export interface ProductCardData {
    id: string
    name_ar: string
    name_en?: string
    category_id?: string
    category_name_ar?: string
    description_ar?: string
    short_description_ar?: string
    price?: number
    sale_price?: number
    currency?: string
    primary_image_url?: string
    is_featured?: boolean
    is_active?: boolean
    stock_quantity?: number
    sku?: string
}

interface ProductCardProps {
    product: ProductCardData
    onView?: (product: ProductCardData) => void
    onFavorite?: (product: ProductCardData) => void
    onAddToCart?: (product: ProductCardData) => void
    isFavorite?: boolean
    className?: string
    variant?: "default" | "compact" | "horizontal"
}

export function ProductCard({
    product,
    onView,
    onFavorite,
    onAddToCart,
    isFavorite = false,
    className,
    variant = "default",
}: ProductCardProps) {
    const hasDiscount = product.sale_price && product.price && product.sale_price < product.price
    const displayPrice = hasDiscount ? product.sale_price : product.price
    const currency = product.currency || "SAR"
    const isOutOfStock = product.stock_quantity === 0

    const discountPercentage = hasDiscount
        ? Math.round(((product.price! - product.sale_price!) / product.price!) * 100)
        : 0

    if (variant === "compact") {
        return (
            <div
                className={cn(
                    "rounded-lg border p-3 hover:shadow-card-soft transition-shadow cursor-pointer bg-card",
                    isOutOfStock && "opacity-60",
                    className
                )}
                onClick={() => onView?.(product)}
            >
                <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                        {product.primary_image_url ? (
                            <img
                                src={product.primary_image_url}
                                alt={product.name_ar}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <ShoppingCart className="h-6 w-6 text-muted-foreground" />
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-sm truncate text-end">
                            {product.name_ar}
                        </h3>
                        <div className="flex items-center gap-2 mt-1">
                            {displayPrice && (
                                <span className="text-primary font-bold text-sm">
                                    {displayPrice} {currency}
                                </span>
                            )}
                            {hasDiscount && (
                                <span className="text-xs text-muted-foreground line-through">
                                    {product.price} {currency}
                                </span>
                            )}
                        </div>
                    </div>
                    {product.is_featured && (
                        <Star className="h-4 w-4 text-warning fill-warning flex-shrink-0" />
                    )}
                </div>
            </div>
        )
    }

    if (variant === "horizontal") {
        return (
            <div
                className={cn(
                    "rounded-lg border p-4 hover:shadow-card-soft transition-shadow bg-card",
                    isOutOfStock && "opacity-60",
                    className
                )}
            >
                <div className="flex gap-4">
                    <div className="relative w-28 h-28 rounded-lg overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                        {product.primary_image_url ? (
                            <img
                                src={product.primary_image_url}
                                alt={product.name_ar}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <ShoppingCart className="h-8 w-8 text-muted-foreground" />
                        )}
                        {hasDiscount && (
                            <Badge className="absolute top-1 end-1 bg-destructive text-xs">
                                -{discountPercentage}%
                            </Badge>
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                            {product.category_name_ar && (
                                <Badge variant="outline" className="text-xs">
                                    <Tag className="h-3 w-3 ms-1" />
                                    {product.category_name_ar}
                                </Badge>
                            )}
                            {product.is_featured && (
                                <Star className="h-4 w-4 text-warning fill-warning" />
                            )}
                        </div>
                        <h3 className="font-semibold mt-2 text-end">
                            {product.name_ar}
                        </h3>
                        {product.short_description_ar && (
                            <p className="text-sm text-muted-foreground mt-1 line-clamp-2 text-end">
                                {product.short_description_ar}
                            </p>
                        )}
                        <div className="flex items-center justify-between mt-3">
                            <div className="flex items-baseline gap-2">
                                {displayPrice ? (
                                    <>
                                        <span className="text-lg font-bold text-primary">
                                            {displayPrice} {currency}
                                        </span>
                                        {hasDiscount && (
                                            <span className="text-sm text-muted-foreground line-through">
                                                {product.price} {currency}
                                            </span>
                                        )}
                                    </>
                                ) : (
                                    <span className="text-muted-foreground">السعر غير محدد</span>
                                )}
                            </div>
                            <div className="flex gap-2">
                                <Button size="sm" onClick={() => onView?.(product)}>
                                    <Eye className="h-4 w-4 ms-1" />
                                    عرض
                                </Button>
                                {onAddToCart && !isOutOfStock && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => onAddToCart(product)}
                                    >
                                        <ShoppingCart className="h-4 w-4" />
                                    </Button>
                                )}
                                {onFavorite && (
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => onFavorite(product)}
                                    >
                                        <Heart
                                            className={cn(
                                                "h-4 w-4",
                                                isFavorite && "fill-destructive text-destructive"
                                            )}
                                        />
                                    </Button>
                                )}
                            </div>
                        </div>
                        {isOutOfStock && (
                            <Badge variant="destructive" className="mt-2">
                                غير متوفر
                            </Badge>
                        )}
                    </div>
                </div>
            </div>
        )
    }

    // Default card variant
    return (
        <div
            className={cn(
                "rounded-lg border p-4 hover:shadow-card-soft transition-shadow bg-card",
                isOutOfStock && "opacity-60",
                className
            )}
        >
            {/* Thumbnail */}
            <div className="relative h-40 mb-3 rounded-lg overflow-hidden bg-muted">
                {product.primary_image_url ? (
                    <img
                        src={product.primary_image_url}
                        alt={product.name_ar}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <div className="flex items-center justify-center h-full">
                        <ShoppingCart className="h-12 w-12 text-muted-foreground" />
                    </div>
                )}
                
                {/* Badges */}
                <div className="absolute top-2 end-2 flex flex-col gap-1">
                    {product.is_featured && (
                        <Badge className="bg-warning">
                            <Star className="h-3 w-3 ms-1 fill-white" />
                            مميز
                        </Badge>
                    )}
                    {hasDiscount && (
                        <Badge className="bg-destructive">
                            -{discountPercentage}%
                        </Badge>
                    )}
                </div>

                {onFavorite && (
                    <Button
                        size="icon"
                        variant="ghost"
                        className="absolute top-2 start-2 bg-card text-card-foreground/80 hover:bg-card text-card-foreground h-8 w-8"
                        onClick={(e) => {
                            e.stopPropagation()
                            onFavorite(product)
                        }}
                    >
                        <Heart
                            className={cn(
                                "h-4 w-4",
                                isFavorite && "fill-destructive text-destructive"
                            )}
                        />
                    </Button>
                )}

                {isOutOfStock && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                        <Badge variant="destructive" className="text-lg">
                            غير متوفر
                        </Badge>
                    </div>
                )}
            </div>

            {/* Content */}
            {product.category_name_ar && (
                <Badge variant="outline" className="mb-2 text-xs">
                    {product.category_name_ar}
                </Badge>
            )}
            <h3 className="font-semibold text-end line-clamp-2 min-h-[3rem]">
                {product.name_ar}
            </h3>

            {/* Price */}
            <div className="flex items-baseline gap-2 mt-2">
                {displayPrice ? (
                    <>
                        <span className="text-lg font-bold text-primary">
                            {displayPrice} {currency}
                        </span>
                        {hasDiscount && (
                            <span className="text-sm text-muted-foreground line-through">
                                {product.price} {currency}
                            </span>
                        )}
                    </>
                ) : (
                    <span className="text-muted-foreground">السعر غير محدد</span>
                )}
            </div>

            {/* Actions */}
            <div className="flex gap-2 mt-3">
                <Button
                    className="flex-1"
                    onClick={() => onView?.(product)}
                >
                    <Eye className="h-4 w-4 ms-2" />
                    عرض التفاصيل
                </Button>
                {onAddToCart && !isOutOfStock && (
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={() => onAddToCart(product)}
                    >
                        <ShoppingCart className="h-4 w-4" />
                    </Button>
                )}
            </div>
        </div>
    )
}
