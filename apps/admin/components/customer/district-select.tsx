"use client"

import { useState, useEffect } from "react"
import { MapPin } from "lucide-react"

interface District {
    id: string
    code: string
    name_ar: string
    name_en: string | null
}

interface CustomerDistrictSelectProps {
    value?: string | null
    onValueChange: (value: string | null) => void
    placeholder?: string
    disabled?: boolean
    className?: string
}

export function CustomerDistrictSelect({
    value,
    onValueChange,
    placeholder = "اختر المديرية",
    disabled = false,
    className = "",
}: CustomerDistrictSelectProps) {
    const [districts, setDistricts] = useState<District[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchDistricts = async () => {
            try {
                const response = await fetch('/api/customer/districts')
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
        return null // Don't show if no districts available
    }

    return (
        <div className={`space-y-1.5 ${className}`}>
            <label className="text-sm flex items-center gap-1 text-foreground">
                <MapPin className="h-3.5 w-3.5" />
                المديرية
            </label>
            <select
                value={value || ""}
                onChange={(e) => onValueChange(e.target.value || null)}
                disabled={disabled || loading}
                className="w-full h-9 rounded-md border border-input text-sm px-3 bg-background text-foreground disabled:opacity-50"
            >
                <option value="">
                    {loading ? "جاري التحميل..." : placeholder}
                </option>
                {districts.map((district) => (
                    <option key={district.id} value={district.id}>
                        {district.name_ar}
                        {district.name_en && ` (${district.name_en})`}
                    </option>
                ))}
            </select>
        </div>
    )
}
