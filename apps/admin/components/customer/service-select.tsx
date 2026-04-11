"use client"

import { useState, useEffect } from "react"
import { FileText } from "lucide-react"

interface ServiceCatalogEntry {
    id: string
    section_code: string
    section_name_ar: string
    service_name_ar: string
    category_id?: string
}

interface CustomerServiceSelectProps {
    value?: string | null
    onValueChange: (value: string | null, categoryId?: string | null) => void
    categoryId?: string | null // Optional: filter by category
    placeholder?: string
    disabled?: boolean
    className?: string
}

export function CustomerServiceSelect({
    value,
    onValueChange,
    categoryId,
    placeholder = "اختر الخدمة (اختياري)",
    disabled = false,
    className = "",
}: CustomerServiceSelectProps) {
    const [services, setServices] = useState<ServiceCatalogEntry[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchServices = async () => {
            try {
                const url = categoryId 
                    ? `/api/customer/services?category_id=${categoryId}`
                    : '/api/customer/services'
                const response = await fetch(url)
                if (response.ok) {
                    const data = await response.json()
                    if (data.success) {
                        setServices(data.data || [])
                    }
                }
            } catch (error) {
                console.error("Failed to fetch services:", error)
            } finally {
                setLoading(false)
            }
        }

        fetchServices()
    }, [categoryId])

    // Group services by section
    const groupedServices = services.reduce((acc, service) => {
        if (!acc[service.section_code]) {
            acc[service.section_code] = {
                name: service.section_name_ar,
                services: [],
            }
        }
        acc[service.section_code].services.push(service)
        return acc
    }, {} as Record<string, { name: string; services: ServiceCatalogEntry[] }>)

    if (services.length === 0 && !loading) {
        return null // Don't show if no services available
    }

    const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const serviceId = e.target.value || null
        const selectedService = services.find(s => s.id === serviceId)
        onValueChange(serviceId, selectedService?.category_id || null)
    }

    return (
        <div className={`space-y-1.5 ${className}`}>
            <label className="text-sm flex items-center gap-1 text-foreground">
                <FileText className="h-3.5 w-3.5" />
                الخدمة المرتبطة
            </label>
            <select
                value={value || ""}
                onChange={handleChange}
                disabled={disabled || loading}
                className="w-full h-9 rounded-md border border-input text-sm px-3 bg-background text-foreground disabled:opacity-50"
            >
                <option value="">
                    {loading ? "جاري التحميل..." : placeholder}
                </option>
                {Object.entries(groupedServices).map(([code, group]) => (
                    <optgroup key={code} label={group.name}>
                        {group.services.map((service) => (
                            <option key={service.id} value={service.id}>
                                {service.service_name_ar}
                            </option>
                        ))}
                    </optgroup>
                ))}
            </select>
            <p className="text-[10px] text-muted-foreground">
                اختياري - ربط التذكرة بخدمة محددة
            </p>
        </div>
    )
}
