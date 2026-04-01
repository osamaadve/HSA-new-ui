"use client"

import { useState } from "react"
import {
    ShoppingCart,
    Heart,
    Share2,
    X,
    ChevronLeft,
    ChevronRight,
    Star,
    Tag,
    Package,
    Play,
    Minus,
    Plus,
    Check,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

export interface ProductDetailData {
    id: string
    name_ar: string
    name_en?: string
    category_id?: string
    category_name_ar?: string
    description_ar?: string
    description_en?: string
    short_description_ar?: string
    price?: number
    sale_price?: number
    currency?: string
    primary_image_url?: string
    media?: { id: string; file_path?: string; external_url?: string; source_type: string; file_name: string; mime_type: string; usage_type: string; display_order: number }[]
    sku?: string
    stock_quantity?: number
    track_inventory?: boolean
    tags?: string[]
    specifications?: { key_ar: string; value_ar: string }[]
    is_featured?: boolean
    is_active?: boolean
}

interface ProductDetailProps {
    product: ProductDetailData
    onClose?: () => void
    onFavorite?: (product: ProductDetailData) => void
    onAddToCart?: (product: ProductDetailData, quantity: number) => void
    isFavorite?: boolean
    className?: string
}

export function ProductDetail({
    product,
    onClose,
    onFavorite,
    onAddToCart,
    isFavorite = false,
    className,
}: ProductDetailProps) {
    const [lightboxOpen, setLightboxOpen] = useState(false)
    const [lightboxIndex, setLightboxIndex] = useState(0)
    const [selectedImageIndex, setSelectedImageIndex] = useState(0)
    const [quantity, setQuantity] = useState(1)

    const hasDiscount = product.sale_price && product.price && product.sale_price < product.price
    const displayPrice = hasDiscount ? product.sale_price : product.price
    const currency = product.currency || "SAR"
    const isOutOfStock = product.track_inventory && product.stock_quantity === 0

    const discountPercentage = hasDiscount
        ? Math.round(((product.price! - product.sale_price!) / product.price!) * 100)
        : 0

    const getMediaUrl = (item: { source_type: string; external_url?: string; file_path?: string }) => {
        if (item.source_type === 'external_url') return item.external_url || ''
        if (item.file_path) {
            const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
            return `${supabaseUrl}/storage/v1/object/public/tenant-media/${item.file_path}`
        }
        return ''
    }

    const imageMedia = (product.media || []).filter(m => m.usage_type === 'thumbnail' || m.usage_type === 'gallery')
    const videoMedia = (product.media || []).find(m => m.usage_type === 'video')

    const allImages = imageMedia.length > 0
        ? imageMedia.map(m => ({ url: getMediaUrl(m), alt_ar: m.file_name }))
        : product.primary_image_url
        ? [{ url: product.primary_image_url, alt_ar: product.name_ar }]
        : []

    const handleShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: product.name_ar,
                    text: product.short_description_ar || "",
                    url: window.location.href,
                })
            } catch (error) {
                // User cancelled or share failed
            }
        }
    }

    const openLightbox = (index: number) => {
        setLightboxIndex(index)
        setLightboxOpen(true)
    }

    const nextImage = () => {
        setLightboxIndex((prev) => (prev + 1) % allImages.length)
    }

    const prevImage = () => {
        setLightboxIndex((prev) => (prev - 1 + allImages.length) % allImages.length)
    }

    const incrementQuantity = () => {
        if (!product.track_inventory || quantity < (product.stock_quantity || 99)) {
            setQuantity((prev) => prev + 1)
        }
    }

    const decrementQuantity = () => {
        if (quantity > 1) {
            setQuantity((prev) => prev - 1)
        }
    }

    return (
        <div className={cn("space-y-6", className)}>
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                        {product.category_name_ar && (
                            <Badge variant="outline">
                                <Tag className="h-3 w-3 ms-1" />
                                {product.category_name_ar}
                            </Badge>
                        )}
                        {product.is_featured && (
                            <Badge className="bg-warning">
                                <Star className="h-3 w-3 ms-1 fill-white" />
                                مميز
                            </Badge>
                        )}
                        {hasDiscount && (
                            <Badge className="bg-destructive">
                                خصم {discountPercentage}%
                            </Badge>
                        )}
                    </div>
                    <h1 className="text-2xl font-bold">{product.name_ar}</h1>
                    {product.sku && (
                        <p className="text-sm text-muted-foreground mt-1">
                            رمز المنتج: {product.sku}
                        </p>
                    )}
                </div>
                <div className="flex gap-2">
                    {onFavorite && (
                        <Button
                            variant="outline"
                            size="icon"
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
                    <Button variant="outline" size="icon" onClick={handleShare}>
                        <Share2 className="h-4 w-4" />
                    </Button>
                    {onClose && (
                        <Button variant="ghost" size="icon" onClick={onClose}>
                            <X className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            </div>

            {/* Image Gallery */}
            {allImages.length > 0 && (
                <div className="grid md:grid-cols-[1fr_120px] gap-4">
                    {/* Main Image */}
                    <div
                        className="relative aspect-square rounded-lg overflow-hidden bg-muted cursor-pointer"
                        onClick={() => openLightbox(selectedImageIndex)}
                    >
                        <img
                            src={allImages[selectedImageIndex].url}
                            alt={allImages[selectedImageIndex].alt_ar || product.name_ar}
                            className="w-full h-full object-contain"
                        />
                        {videoMedia && selectedImageIndex === 0 && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                                <Button
                                    size="lg"
                                    className="rounded-full h-16 w-16"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        window.open(getMediaUrl(videoMedia), "_blank")
                                    }}
                                >
                                    <Play className="h-8 w-8" />
                                </Button>
                            </div>
                        )}
                        {isOutOfStock && (
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                <Badge variant="destructive" className="text-lg px-4 py-2">
                                    غير متوفر
                                </Badge>
                            </div>
                        )}
                    </div>

                    {/* Thumbnails */}
                    {allImages.length > 1 && (
                        <div className="flex md:flex-col gap-2 overflow-auto">
                            {allImages.map((img, index) => (
                                <button
                                    key={index}
                                    className={cn(
                                        "w-20 h-20 md:w-full md:h-auto md:aspect-square rounded-lg overflow-hidden flex-shrink-0 border-2 transition-colors",
                                        selectedImageIndex === index
                                            ? "border-primary"
                                            : "border-transparent hover:border-primary/50"
                                    )}
                                    onClick={() => setSelectedImageIndex(index)}
                                >
                                    <img
                                        src={img.url}
                                        alt={img.alt_ar || ""}
                                        className="w-full h-full object-cover"
                                    />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Price & Purchase */}
            <Card>
                <CardContent className="p-6">
                    <div className="flex items-end gap-3 mb-4">
                        {displayPrice ? (
                            <>
                                <span className="text-3xl font-heading font-bold text-primary">
                                    {displayPrice} {currency}
                                </span>
                                {hasDiscount && (
                                    <span className="text-xl text-muted-foreground line-through">
                                        {product.price} {currency}
                                    </span>
                                )}
                            </>
                        ) : (
                            <span className="text-xl text-muted-foreground">السعر غير محدد</span>
                        )}
                    </div>

                    {/* Stock Status */}
                    {product.track_inventory && (
                        <div className="flex items-center gap-2 mb-4">
                            {product.stock_quantity && product.stock_quantity > 0 ? (
                                <>
                                    <Check className="h-4 w-4 text-success" />
                                    <span className="text-success">
                                        متوفر ({product.stock_quantity} قطعة)
                                    </span>
                                </>
                            ) : (
                                <>
                                    <X className="h-4 w-4 text-destructive" />
                                    <span className="text-destructive">غير متوفر</span>
                                </>
                            )}
                        </div>
                    )}

                    {/* Quantity & Add to Cart */}
                    {onAddToCart && !isOutOfStock && (
                        <div className="flex items-center gap-4">
                            <div className="flex items-center border rounded-lg">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={decrementQuantity}
                                    disabled={quantity <= 1}
                                >
                                    <Minus className="h-4 w-4" />
                                </Button>
                                <span className="w-12 text-center font-medium">{quantity}</span>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={incrementQuantity}
                                    disabled={
                                        product.track_inventory &&
                                        quantity >= (product.stock_quantity || 0)
                                    }
                                >
                                    <Plus className="h-4 w-4" />
                                </Button>
                            </div>
                            <Button
                                className="flex-1"
                                size="lg"
                                onClick={() => onAddToCart(product, quantity)}
                            >
                                <ShoppingCart className="h-5 w-5 ms-2" />
                                أضف للسلة
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Description */}
            {(product.short_description_ar || product.description_ar) && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Package className="h-5 w-5" />
                            وصف المنتج
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {product.short_description_ar && (
                            <p className="font-medium">{product.short_description_ar}</p>
                        )}
                        {product.description_ar && (
                            <p className="text-muted-foreground whitespace-pre-wrap">
                                {product.description_ar}
                            </p>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Specifications */}
            {product.specifications && product.specifications.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">المواصفات</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {product.specifications.map((spec, index) => (
                                <div
                                    key={index}
                                    className="flex justify-between py-2 border-b last:border-0"
                                >
                                    <span className="text-muted-foreground">{spec.key_ar}</span>
                                    <span className="font-medium">{spec.value_ar}</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Tags */}
            {product.tags && product.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {product.tags.map((tag, index) => (
                        <Badge key={index} variant="secondary">
                            {tag}
                        </Badge>
                    ))}
                </div>
            )}

            {/* Lightbox */}
            <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
                <DialogContent className="max-w-4xl p-0 overflow-hidden">
                    <DialogHeader className="sr-only">
                        <DialogTitle>معرض الصور</DialogTitle>
                    </DialogHeader>
                    <div className="relative">
                        <img
                            src={allImages[lightboxIndex]?.url}
                            alt={allImages[lightboxIndex]?.alt_ar || ""}
                            className="w-full max-h-[80vh] object-contain"
                        />
                        {allImages.length > 1 && (
                            <>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="absolute start-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-primary-foreground"
                                    onClick={prevImage}
                                >
                                    <ChevronLeft className="h-6 w-6" />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="absolute end-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-primary-foreground"
                                    onClick={nextImage}
                                >
                                    <ChevronRight className="h-6 w-6" />
                                </Button>
                                <div className="absolute bottom-4 start-1/2 -translate-x-1/2 bg-black/50 px-3 py-1 rounded-full text-primary-foreground text-sm">
                                    {lightboxIndex + 1} / {allImages.length}
                                </div>
                            </>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
