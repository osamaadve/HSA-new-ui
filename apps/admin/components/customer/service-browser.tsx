"use client"

import { useState, useEffect } from "react"
import { Search, Filter, Grid, List, Loader2, ChevronDown } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ServiceCard, ServiceCardData } from "./service-card"
import { cn } from "@/lib/utils"

interface Section {
    code: string
    name_ar: string
    service_count: number
}

interface ServiceBrowserProps {
    tenantSlug: string
    onServiceSelect?: (service: ServiceCardData) => void
    onFavorite?: (service: ServiceCardData) => void
    favorites?: string[]
    className?: string
    showSearch?: boolean
    showFilters?: boolean
    featuredOnly?: boolean
    limit?: number
    title?: string
}

export function ServiceBrowser({
    tenantSlug,
    onServiceSelect,
    onFavorite,
    favorites = [],
    className,
    showSearch = true,
    showFilters = true,
    featuredOnly = false,
    limit = 20,
    title = "الخدمات",
}: ServiceBrowserProps) {
    const [services, setServices] = useState<ServiceCardData[]>([])
    const [sections, setSections] = useState<Section[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState("")
    const [selectedSection, setSelectedSection] = useState<string | null>(null)
    const [viewMode, setViewMode] = useState<"grid" | "list">("grid")

    const fetchServices = async () => {
        try {
            setLoading(true)
            const params = new URLSearchParams({
                type: "services",
                limit: limit.toString(),
            })
            if (search) params.set("search", search)
            if (selectedSection) params.set("section_code", selectedSection)
            if (featuredOnly) params.set("featured_only", "true")

            const response = await fetch(`/api/public/catalog/${tenantSlug}?${params}`)
            if (!response.ok) throw new Error("Failed to fetch services")
            
            const data = await response.json()
            if (data.success) {
                setServices(data.data || [])
                setSections(data.sections || [])
            }
        } catch (error) {
            console.error("Error fetching services:", error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchServices()
    }, [tenantSlug, selectedSection, featuredOnly])

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== undefined) {
                fetchServices()
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [search])

    const filteredServices = services

    return (
        <div className={cn("space-y-6", className)}>
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <h2 className="text-2xl font-bold">{title}</h2>
                
                <div className="flex items-center gap-2">
                    {showSearch && (
                        <div className="relative flex-1 sm:w-64">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث في الخدمات..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="pr-9"
                            />
                        </div>
                    )}

                    {showFilters && sections.length > 0 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-2">
                                    <Filter className="h-4 w-4" />
                                    {selectedSection
                                        ? sections.find(s => s.code === selectedSection)?.name_ar
                                        : "جميع الأقسام"}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem onClick={() => setSelectedSection(null)}>
                                    جميع الأقسام
                                </DropdownMenuItem>
                                {sections.map((section) => (
                                    <DropdownMenuItem
                                        key={section.code}
                                        onClick={() => setSelectedSection(section.code)}
                                    >
                                        <span className="flex-1">{section.name_ar}</span>
                                        <Badge variant="secondary" className="text-xs">
                                            {section.service_count}
                                        </Badge>
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}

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

            {/* Section Pills */}
            {showFilters && sections.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    <Badge
                        variant={selectedSection === null ? "default" : "outline"}
                        className="cursor-pointer"
                        onClick={() => setSelectedSection(null)}
                    >
                        الكل ({services.length})
                    </Badge>
                    {sections.map((section) => (
                        <Badge
                            key={section.code}
                            variant={selectedSection === section.code ? "default" : "outline"}
                            className="cursor-pointer"
                            onClick={() => setSelectedSection(section.code)}
                        >
                            {section.name_ar} ({section.service_count})
                        </Badge>
                    ))}
                </div>
            )}

            {/* Content */}
            {loading ? (
                <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            ) : filteredServices.length === 0 ? (
                <div className="text-center py-12">
                    <p className="text-muted-foreground">لا توجد خدمات متاحة</p>
                </div>
            ) : viewMode === "grid" ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {filteredServices.map((service) => (
                        <ServiceCard
                            key={service.id}
                            service={service}
                            onView={onServiceSelect}
                            onFavorite={onFavorite}
                            isFavorite={favorites.includes(service.id)}
                        />
                    ))}
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredServices.map((service) => (
                        <ServiceCard
                            key={service.id}
                            service={service}
                            variant="horizontal"
                            onView={onServiceSelect}
                            onFavorite={onFavorite}
                            isFavorite={favorites.includes(service.id)}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}
