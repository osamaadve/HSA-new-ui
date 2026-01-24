"use client"

import { useState, useEffect } from "react"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { MapPin } from "lucide-react"

interface District {
    id: string
    code: string
    name_ar: string
    name_en: string | null
}

interface DistrictSelectProps {
    tenantId: string
    value?: string | null
    onValueChange: (value: string | null) => void
    placeholder?: string
    disabled?: boolean
    className?: string
}

export function DistrictSelect({
    tenantId,
    value,
    onValueChange,
    placeholder = "اختر المديرية",
    disabled = false,
    className,
}: DistrictSelectProps) {
    const [districts, setDistricts] = useState<District[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchDistricts = async () => {
            try {
                const response = await fetch(
                    `/api/admin/tenants/${tenantId}/districts?active_only=true`
                )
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

        if (tenantId) {
            fetchDistricts()
        }
    }, [tenantId])

    return (
        <Select
            value={value || "none"}
            onValueChange={(v) => onValueChange(v === "none" ? null : v)}
            disabled={disabled || loading}
        >
            <SelectTrigger className={className}>
                <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <SelectValue placeholder={loading ? "جاري التحميل..." : placeholder} />
                </div>
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="none">
                    <span className="text-muted-foreground">-- بدون مديرية --</span>
                </SelectItem>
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
