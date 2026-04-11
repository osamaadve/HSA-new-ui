"use client"

import { useState, useCallback } from "react"
import { 
    serviceToRichCard, 
    productToRichCard,
    type RichCardData,
    type ServiceForChat,
    type ProductForChat,
} from "@/lib/chat/formatters"

interface UseRichCardsOptions {
    tenantId?: string
}

/**
 * Hook for fetching and managing rich cards for services/products
 * Used in chat components to display service/product information
 */
export function useRichCards(options: UseRichCardsOptions = {}) {
    const [cards, setCards] = useState<Map<string, RichCardData>>(new Map())
    const [loading, setLoading] = useState<Set<string>>(new Set())

    /**
     * Fetch a service by ID and convert to rich card
     */
    const fetchServiceCard = useCallback(async (serviceId: string): Promise<RichCardData | null> => {
        // Check cache first
        const cacheKey = `service:${serviceId}`
        if (cards.has(cacheKey)) {
            return cards.get(cacheKey)!
        }

        // Check if already loading
        if (loading.has(cacheKey)) {
            return null
        }

        try {
            setLoading(prev => new Set(prev).add(cacheKey))
            
            const url = options.tenantId 
                ? `/api/admin/tenants/${options.tenantId}/services/${serviceId}`
                : `/api/customer/services/${serviceId}`
            
            const response = await fetch(url)
            if (!response.ok) return null

            const data = await response.json()
            if (!data.success || !data.data) return null

            const service = data.data as ServiceForChat
            const card = serviceToRichCard(service)

            setCards(prev => new Map(prev).set(cacheKey, card))
            return card
        } catch (error) {
            console.error("Failed to fetch service card:", error)
            return null
        } finally {
            setLoading(prev => {
                const next = new Set(prev)
                next.delete(cacheKey)
                return next
            })
        }
    }, [options.tenantId, cards, loading])

    /**
     * Fetch a product by ID and convert to rich card
     */
    const fetchProductCard = useCallback(async (productId: string): Promise<RichCardData | null> => {
        // Check cache first
        const cacheKey = `product:${productId}`
        if (cards.has(cacheKey)) {
            return cards.get(cacheKey)!
        }

        // Check if already loading
        if (loading.has(cacheKey)) {
            return null
        }

        try {
            setLoading(prev => new Set(prev).add(cacheKey))
            
            const url = options.tenantId 
                ? `/api/admin/tenants/${options.tenantId}/products/${productId}`
                : `/api/customer/products/${productId}`
            
            const response = await fetch(url)
            if (!response.ok) return null

            const data = await response.json()
            if (!data.success || !data.data) return null

            const product = data.data as ProductForChat
            const card = productToRichCard(product)

            setCards(prev => new Map(prev).set(cacheKey, card))
            return card
        } catch (error) {
            console.error("Failed to fetch product card:", error)
            return null
        } finally {
            setLoading(prev => {
                const next = new Set(prev)
                next.delete(cacheKey)
                return next
            })
        }
    }, [options.tenantId, cards, loading])

    /**
     * Fetch multiple services and convert to rich cards
     */
    const fetchServiceCards = useCallback(async (serviceIds: string[]): Promise<RichCardData[]> => {
        const results = await Promise.all(serviceIds.map(id => fetchServiceCard(id)))
        return results.filter(Boolean) as RichCardData[]
    }, [fetchServiceCard])

    /**
     * Fetch multiple products and convert to rich cards
     */
    const fetchProductCards = useCallback(async (productIds: string[]): Promise<RichCardData[]> => {
        const results = await Promise.all(productIds.map(id => fetchProductCard(id)))
        return results.filter(Boolean) as RichCardData[]
    }, [fetchProductCard])

    /**
     * Get cached card by ID
     */
    const getCard = useCallback((type: "service" | "product", id: string): RichCardData | undefined => {
        return cards.get(`${type}:${id}`)
    }, [cards])

    /**
     * Check if a card is loading
     */
    const isLoading = useCallback((type: "service" | "product", id: string): boolean => {
        return loading.has(`${type}:${id}`)
    }, [loading])

    /**
     * Clear all cached cards
     */
    const clearCache = useCallback(() => {
        setCards(new Map())
    }, [])

    return {
        fetchServiceCard,
        fetchProductCard,
        fetchServiceCards,
        fetchProductCards,
        getCard,
        isLoading,
        clearCache,
        cachedCount: cards.size,
    }
}

/**
 * Convert services array to rich cards (no fetching)
 */
export function servicesToRichCards(services: ServiceForChat[]): RichCardData[] {
    return services.map(serviceToRichCard)
}

/**
 * Convert products array to rich cards (no fetching)
 */
export function productsToRichCards(products: ProductForChat[]): RichCardData[] {
    return products.map(productToRichCard)
}
