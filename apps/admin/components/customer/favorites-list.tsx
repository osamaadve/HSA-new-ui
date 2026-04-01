"use client"

import { useState, useEffect } from "react"
import { Heart, Trash2, Loader2, FileText, Package, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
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
import { useToast } from "@/components/ui/use-toast"
import { cn } from "@/lib/utils"

interface FavoriteItem {
    id: string
    item_type: "service" | "product"
    item_id: string
    item_name_ar: string
    item_primary_image_url?: string
    section_name_ar?: string
    category_name_ar?: string
    price?: number
    currency?: string
    fees_text?: string
    created_at: string
}

interface FavoritesListProps {
    className?: string
    onViewService?: (serviceId: string) => void
    onViewProduct?: (productId: string) => void
    emptyMessage?: string
}

export function FavoritesList({
    className,
    onViewService,
    onViewProduct,
    emptyMessage = "لا توجد عناصر مفضلة",
}: FavoritesListProps) {
    const { toast } = useToast()
    const [favorites, setFavorites] = useState<FavoriteItem[]>([])
    const [loading, setLoading] = useState(true)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [itemToDelete, setItemToDelete] = useState<FavoriteItem | null>(null)
    const [deleting, setDeleting] = useState(false)

    const fetchFavorites = async () => {
        try {
            setLoading(true)
            const response = await fetch("/api/customer/favorites")
            if (!response.ok) throw new Error("Failed to fetch favorites")
            
            const data = await response.json()
            if (data.success) {
                setFavorites(data.data || [])
            }
        } catch (error) {
            console.error("Error fetching favorites:", error)
            toast({
                title: "خطأ",
                description: "فشل في تحميل المفضلة",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchFavorites()
    }, [])

    const handleRemove = async () => {
        if (!itemToDelete) return

        try {
            setDeleting(true)
            const response = await fetch(`/api/customer/favorites/${itemToDelete.id}`, {
                method: "DELETE",
            })

            if (!response.ok) throw new Error("Failed to remove favorite")

            const data = await response.json()
            if (data.success) {
                setFavorites((prev) => prev.filter((f) => f.id !== itemToDelete.id))
                toast({
                    title: "تم الإزالة",
                    description: "تم إزالة العنصر من المفضلة",
                })
            }
        } catch (error) {
            toast({
                title: "خطأ",
                description: "فشل في إزالة العنصر",
                variant: "destructive",
            })
        } finally {
            setDeleting(false)
            setDeleteDialogOpen(false)
            setItemToDelete(null)
        }
    }

    const handleView = (item: FavoriteItem) => {
        if (item.item_type === "service" && onViewService) {
            onViewService(item.item_id)
        } else if (item.item_type === "product" && onViewProduct) {
            onViewProduct(item.item_id)
        }
    }

    const services = favorites.filter((f) => f.item_type === "service")
    const products = favorites.filter((f) => f.item_type === "product")

    if (loading) {
        return (
            <div className={cn("flex items-center justify-center py-12", className)}>
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        )
    }

    if (favorites.length === 0) {
        return (
            <div className={cn("text-center py-12", className)}>
                <Heart className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">{emptyMessage}</p>
            </div>
        )
    }

    return (
        <div className={cn("space-y-6", className)}>
            {/* Services */}
            {services.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <FileText className="h-5 w-5" />
                            الخدمات المفضلة
                            <Badge variant="secondary">{services.length}</Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {services.map((item) => (
                            <div
                                key={item.id}
                                className="flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                            >
                                <div className="w-12 h-12 rounded-lg overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                                    {item.item_primary_image_url ? (
                                        <img
                                            src={item.item_primary_image_url}
                                            alt={item.item_name_ar}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <FileText className="h-6 w-6 text-muted-foreground" />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="font-medium truncate">{item.item_name_ar}</h4>
                                    <p className="text-sm text-muted-foreground">
                                        {item.section_name_ar}
                                    </p>
                                    {item.fees_text && (
                                        <span className="text-sm text-primary font-medium">
                                            {item.fees_text}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    {onViewService && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleView(item)}
                                        >
                                            <ExternalLink className="h-4 w-4 ms-1" />
                                            عرض
                                        </Button>
                                    )}
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="text-destructive hover:text-destructive"
                                        onClick={() => {
                                            setItemToDelete(item)
                                            setDeleteDialogOpen(true)
                                        }}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            )}

            {/* Products */}
            {products.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Package className="h-5 w-5" />
                            المنتجات المفضلة
                            <Badge variant="secondary">{products.length}</Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {products.map((item) => (
                            <div
                                key={item.id}
                                className="flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                            >
                                <div className="w-12 h-12 rounded-lg overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                                    {item.item_primary_image_url ? (
                                        <img
                                            src={item.item_primary_image_url}
                                            alt={item.item_name_ar}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <Package className="h-6 w-6 text-muted-foreground" />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="font-medium truncate">{item.item_name_ar}</h4>
                                    <p className="text-sm text-muted-foreground">
                                        {item.category_name_ar}
                                    </p>
                                    {item.price && (
                                        <span className="text-sm text-primary font-medium">
                                            {item.price} {item.currency || "SAR"}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    {onViewProduct && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleView(item)}
                                        >
                                            <ExternalLink className="h-4 w-4 ms-1" />
                                            عرض
                                        </Button>
                                    )}
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="text-destructive hover:text-destructive"
                                        onClick={() => {
                                            setItemToDelete(item)
                                            setDeleteDialogOpen(true)
                                        }}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            )}

            {/* Delete Confirmation */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>إزالة من المفضلة</AlertDialogTitle>
                        <AlertDialogDescription>
                            هل أنت متأكد من إزالة "{itemToDelete?.item_name_ar}" من المفضلة؟
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleRemove}
                            disabled={deleting}
                            className="bg-destructive hover:bg-destructive/90"
                        >
                            {deleting ? (
                                <Loader2 className="h-4 w-4 animate-spin ms-2" />
                            ) : null}
                            إزالة
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
