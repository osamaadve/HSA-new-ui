"use client"

import { useState, useEffect } from "react"
import { MapPin } from "lucide-react"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"

interface District {
    id: string
    code: string
    name_ar: string
    name_en: string | null
}

interface DistrictFilterProps {
    value?: string
    onValueChange: (value: string) => void
    placeholder?: string
    className?: string
    showIcon?: boolean
    includeAll?: boolean
    allLabel?: string
}

export function DistrictFilter({
    value = "",
    onValueChange,
    placeholder = "جميع المديريات",
    className,
    showIcon = true,
    includeAll = true,
    allLabel = "جميع المديريات",
}: DistrictFilterProps) {
    const [districts, setDistricts] = useState<District[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchDistricts = async () => {
            try {
                // Try support portal endpoint first, fallback to customer endpoint
                let response = await fetch('/api/support/districts')
                if (!response.ok) {
                    response = await fetch('/api/customer/districts')
                }
                if (response.ok) {
                    const data = await response.json()
                    if (data.success) {
                        setDistricts(data.data || [])
                    }
                }
            } catch (error) {
                console.error("Failed to fetch districts:", error)
            } finally {
                setLoading(false)
            }
        }

        fetchDistricts()
    }, [])

    if (districts.length === 0 && !loading) {
        return null // Don't show filter if no districts
    }

    return (
        <Select
            value={value || "all"}
            onValueChange={(v) => onValueChange(v === "all" ? "" : v)}
            disabled={loading}
        >
            <SelectTrigger className={className}>
                <div className="flex items-center gap-2">
                    {showIcon && <MapPin className="h-4 w-4 text-muted-foreground" />}
                    <SelectValue placeholder={loading ? "جاري التحميل..." : placeholder} />
                </div>
            </SelectTrigger>
            <SelectContent>
                {includeAll && (
                    <SelectItem value="all">
                        <span className="text-muted-foreground">{allLabel}</span>
                    </SelectItem>
                )}
                {districts.map((district) => (
                    <SelectItem key={district.id} value={district.id}>
                        {district.name_ar}
                        {district.name_en && (
                            <span className="text-muted-foreground mr-2">
                                ({district.name_en})
                            </span>
                        )}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    )
}
