"use client"

import { useState, useEffect } from "react"
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { FileText } from "lucide-react"

interface ServiceCatalogEntry {
    id: string
    section_code: string
    section_name_ar: string
    service_name_ar: string
}

interface ServiceSelectProps {
    tenantId: string
    value?: string | null
    onValueChange: (value: string | null) => void
    placeholder?: string
    disabled?: boolean
    className?: string
}

export function ServiceSelect({
    tenantId,
    value,
    onValueChange,
    placeholder = "اختر الخدمة",
    disabled = false,
    className,
}: ServiceSelectProps) {
    const [services, setServices] = useState<ServiceCatalogEntry[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchServices = async () => {
            try {
                const response = await fetch(
                    `/api/admin/tenants/${tenantId}/services?active_only=true`
                )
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

        if (tenantId) {
            fetchServices()
        }
    }, [tenantId])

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

    return (
        <Select
            value={value || "none"}
            onValueChange={(v) => onValueChange(v === "none" ? null : v)}
            disabled={disabled || loading}
        >
            <SelectTrigger className={className}>
                <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <SelectValue placeholder={loading ? "جاري التحميل..." : placeholder} />
                </div>
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="none">
                    <span className="text-muted-foreground">-- بدون خدمة --</span>
                </SelectItem>
                {Object.entries(groupedServices).map(([code, group]) => (
                    <SelectGroup key={code}>
                        <SelectLabel>{group.name}</SelectLabel>
                        {group.services.map((service) => (
                            <SelectItem key={service.id} value={service.id}>
                                {service.service_name_ar}
                            </SelectItem>
                        ))}
                    </SelectGroup>
                ))}
            </SelectContent>
        </Select>
    )
}
