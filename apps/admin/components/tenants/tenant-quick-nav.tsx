"use client"

import { useEffect, useState, useRef } from "react"
import { cn } from "@/lib/utils"
import { Building2, ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"

export interface TenantSummary {
    id: string
    name: string
    subdomain: string
    status: string
}

interface TenantQuickNavProps {
    currentTenantId: string
    activeTab: string
    onSwitch?: (tenant: TenantSummary) => void
}

export function TenantQuickNav({ currentTenantId, activeTab: _activeTab, onSwitch }: TenantQuickNavProps) {
    void _activeTab
    const [tenants, setTenants] = useState<TenantSummary[]>([])
    const [loading, setLoading] = useState(true)
    const scrollRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        fetch('/api/admin/tenants?limit=50')
            .then(res => res.json())
            .then(data => {
                if (data.tenants) {
                    setTenants(data.tenants.map((t: Record<string, unknown>) => ({
                        id: t.id as string,
                        name: t.name as string,
                        subdomain: t.subdomain as string,
                        status: t.status as string,
                    })))
                }
            })
            .catch(() => { /* silent */ })
            .finally(() => setLoading(false))
    }, [])

    const handleNavigate = (tenant: TenantSummary) => {
        if (tenant.id === currentTenantId) return
        onSwitch?.(tenant)
    }

    const scroll = (direction: 'left' | 'right') => {
        if (scrollRef.current) {
            const amount = direction === 'left' ? -200 : 200
            scrollRef.current.scrollBy({ left: amount, behavior: 'smooth' })
        }
    }

    if (loading) {
        return (
            <div className="flex items-center gap-2 py-1">
                {[1, 2, 3, 4].map(i => (
                    <div key={i} className="h-7 w-20 rounded-full skeleton" />
                ))}
            </div>
        )
    }

    if (tenants.length <= 1) return null

    return (
        <div className="flex items-center gap-1">
            <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 hidden sm:flex"
                onClick={() => scroll('right')}
            >
                <ChevronRight className="h-3.5 w-3.5" />
            </Button>

            <div className="relative flex-1 min-w-0 overflow-hidden">
                <div
                    ref={scrollRef}
                    className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1 px-0.5"
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                >
                    {tenants.map((t) => {
                        const isCurrent = t.id === currentTenantId
                        return (
                            <button
                                key={t.id}
                                onClick={() => handleNavigate(t)}
                                className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-all shrink-0",
                                    isCurrent
                                        ? "bg-primary text-primary-foreground shadow-sm"
                                        : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                                    t.status === 'suspended' && !isCurrent && "opacity-60"
                                )}
                                title={`${t.name} (${t.subdomain})`}
                            >
                                {isCurrent && <Building2 className="h-3 w-3" />}
                                {t.name}
                            </button>
                        )
                    })}
                </div>
            </div>

            <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 hidden sm:flex"
                onClick={() => scroll('left')}
            >
                <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
        </div>
    )
}
