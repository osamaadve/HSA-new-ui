"use client"

import { useState, useEffect, useRef } from "react"
import { Search, X, Clock, TrendingUp, FileText, Package, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface SearchResult {
    id: string
    type: "service" | "product"
    name_ar: string
    section_name_ar?: string
    category_name_ar?: string
    primary_image_url?: string
    fees_text?: string
    price?: number
    currency?: string
}

interface CatalogSearchProps {
    tenantSlug: string
    onSelect: (item: SearchResult) => void
    placeholder?: string
    className?: string
    searchType?: "all" | "services" | "products"
    autoFocus?: boolean
}

export function CatalogSearch({
    tenantSlug,
    onSelect,
    placeholder = "بحث في الخدمات والمنتجات...",
    className,
    searchType = "all",
    autoFocus = false,
}: CatalogSearchProps) {
    const [query, setQuery] = useState("")
    const [results, setResults] = useState<SearchResult[]>([])
    const [loading, setLoading] = useState(false)
    const [isOpen, setIsOpen] = useState(false)
    const [recentSearches, setRecentSearches] = useState<string[]>([])
    const [selectedIndex, setSelectedIndex] = useState(-1)
    const inputRef = useRef<HTMLInputElement>(null)
    const containerRef = useRef<HTMLDivElement>(null)

    // Load recent searches from localStorage
    useEffect(() => {
        const stored = localStorage.getItem(`catalog-search-${tenantSlug}`)
        if (stored) {
            setRecentSearches(JSON.parse(stored))
        }
    }, [tenantSlug])

    // Save search to recent
    const saveToRecent = (searchTerm: string) => {
        const updated = [searchTerm, ...recentSearches.filter(s => s !== searchTerm)].slice(0, 5)
        setRecentSearches(updated)
        localStorage.setItem(`catalog-search-${tenantSlug}`, JSON.stringify(updated))
    }

    // Search API call
    const performSearch = async (searchQuery: string) => {
        if (!searchQuery.trim()) {
            setResults([])
            return
        }

        try {
            setLoading(true)
            const params = new URLSearchParams({
                search: searchQuery,
                limit: "10",
            })
            
            if (searchType !== "all") {
                params.set("type", searchType)
            }

            const response = await fetch(`/api/public/catalog/${tenantSlug}?${params}`)
            if (!response.ok) throw new Error("Search failed")
            
            const data = await response.json()
            if (data.success) {
                setResults(data.data || [])
            }
        } catch (error) {
            console.error("Search error:", error)
            setResults([])
        } finally {
            setLoading(false)
        }
    }

    // Debounced search
    useEffect(() => {
        const timer = setTimeout(() => {
            performSearch(query)
        }, 200)
        return () => clearTimeout(timer)
    }, [query])

    // Handle click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [])

    // Keyboard navigation
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (!isOpen) return

        const items = query ? results : recentSearches
        const maxIndex = items.length - 1

        switch (e.key) {
            case "ArrowDown":
                e.preventDefault()
                setSelectedIndex(prev => Math.min(prev + 1, maxIndex))
                break
            case "ArrowUp":
                e.preventDefault()
                setSelectedIndex(prev => Math.max(prev - 1, -1))
                break
            case "Enter":
                e.preventDefault()
                if (selectedIndex >= 0) {
                    if (query && results[selectedIndex]) {
                        handleSelect(results[selectedIndex])
                    } else if (!query && recentSearches[selectedIndex]) {
                        setQuery(recentSearches[selectedIndex])
                    }
                }
                break
            case "Escape":
                setIsOpen(false)
                inputRef.current?.blur()
                break
        }
    }

    const handleSelect = (item: SearchResult) => {
        saveToRecent(item.name_ar)
        setQuery("")
        setIsOpen(false)
        onSelect(item)
    }

    const handleRecentClick = (term: string) => {
        setQuery(term)
        inputRef.current?.focus()
    }

    const clearRecent = () => {
        setRecentSearches([])
        localStorage.removeItem(`catalog-search-${tenantSlug}`)
    }

    return (
        <div ref={containerRef} className={cn("relative", className)}>
            <div className="relative">
                <Search className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    className="pe-9 ps-9"
                    autoFocus={autoFocus}
                />
                {query && (
                    <Button
                        variant="ghost"
                        size="icon"
                        className="absolute start-1 top-1/2 -translate-y-1/2 h-7 w-7"
                        onClick={() => {
                            setQuery("")
                            inputRef.current?.focus()
                        }}
                    >
                        <X className="h-4 w-4" />
                    </Button>
                )}
            </div>

            {/* Dropdown */}
            {isOpen && (
                <div className="absolute top-full mt-1 w-full bg-popover border rounded-lg shadow-card-soft z-50 overflow-hidden">
                    {loading ? (
                        <div className="p-4 flex items-center justify-center">
                            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                        </div>
                    ) : query ? (
                        // Search Results
                        results.length > 0 ? (
                            <div className="max-h-80 overflow-y-auto">
                                {results.map((item, index) => (
                                    <button
                                        key={`${item.type}-${item.id}`}
                                        className={cn(
                                            "w-full p-3 flex items-center gap-3 hover:bg-muted text-end transition-colors",
                                            selectedIndex === index && "bg-muted"
                                        )}
                                        onClick={() => handleSelect(item)}
                                    >
                                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                                            {item.primary_image_url ? (
                                                <img
                                                    src={item.primary_image_url}
                                                    alt=""
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : item.type === "service" ? (
                                                <FileText className="h-5 w-5 text-muted-foreground" />
                                            ) : (
                                                <Package className="h-5 w-5 text-muted-foreground" />
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium truncate">{item.name_ar}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {item.type === "service" 
                                                    ? item.section_name_ar 
                                                    : item.category_name_ar}
                                            </p>
                                        </div>
                                        {item.type === "service" && item.fees_text && (
                                            <span className="text-sm text-primary font-medium">
                                                {item.fees_text}
                                            </span>
                                        )}
                                        {item.type === "product" && item.price && (
                                            <span className="text-sm text-primary font-medium">
                                                {item.price} {item.currency || "SAR"}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="p-4 text-center text-muted-foreground">
                                لا توجد نتائج لـ &quot;{query}&quot;
                            </div>
                        )
                    ) : (
                        // Recent Searches & Trending
                        <div>
                            {recentSearches.length > 0 && (
                                <div className="p-2">
                                    <div className="flex items-center justify-between px-2 py-1">
                                        <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                            <Clock className="h-3 w-3" />
                                            عمليات البحث الأخيرة
                                        </span>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-6 text-xs"
                                            onClick={clearRecent}
                                        >
                                            مسح
                                        </Button>
                                    </div>
                                    {recentSearches.map((term, index) => (
                                        <button
                                            key={term}
                                            className={cn(
                                                "w-full px-3 py-2 text-end hover:bg-muted rounded-md transition-colors flex items-center gap-2",
                                                selectedIndex === index && "bg-muted"
                                            )}
                                            onClick={() => handleRecentClick(term)}
                                        >
                                            <Clock className="h-4 w-4 text-muted-foreground" />
                                            <span>{term}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                            
                            {/* Trending section placeholder */}
                            <div className="p-2 border-t">
                                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1 px-2 py-1">
                                    <TrendingUp className="h-3 w-3" />
                                    الأكثر بحثاً
                                </span>
                                <div className="px-3 py-2 text-sm text-muted-foreground">
                                    ابدأ بالكتابة للبحث...
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}
