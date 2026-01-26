"use client"

import { useState, useEffect } from "react"
import { MapPin, TrendingUp, AlertCircle } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"

interface DistrictStats {
    district_id: string
    district_code: string
    district_name: string
    open_count: number
    total_count: number
}

interface TicketsByDistrictProps {
    className?: string
    onDistrictClick?: (districtId: string) => void
    activeDistrictId?: string | null  // NEW: highlight active district
}

export function TicketsByDistrict({ 
    className,
    onDistrictClick,
    activeDistrictId  // NEW: receive active district
}: TicketsByDistrictProps) {
    const [data, setData] = useState<DistrictStats[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true)
                const response = await fetch('/api/manager/metrics/dashboard?days=30')
                if (response.ok) {
                    const result = await response.json()
                    // Extract tickets_by_district from dashboard data
                    const districtData = result.data?.summary?.tickets_by_district || []
                    setData(districtData)
                } else {
                    setError('Failed to load district data')
                }
            } catch (err) {
                console.error('Error fetching district stats:', err)
                setError('Error loading data')
            } finally {
                setLoading(false)
            }
        }

        fetchData()
    }, [])

    if (loading) {
        return (
            <Card className={className}>
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <MapPin className="h-4 w-4" />
                        التذاكر حسب المديرية
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex justify-center py-4">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    </div>
                </CardContent>
            </Card>
        )
    }

    if (error || data.length === 0) {
        return (
            <Card className={className}>
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <MapPin className="h-4 w-4" />
                        التذاكر حسب المديرية
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-sm text-muted-foreground text-center py-4">
                        {error || 'لا توجد بيانات متاحة'}
                    </p>
                </CardContent>
            </Card>
        )
    }

    const maxTotal = Math.max(...data.map(d => d.total_count), 1)

    return (
        <Card className={className}>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    التذاكر حسب المديرية
                    <span className="text-xs text-muted-foreground font-normal mr-auto">
                        آخر 30 يوم
                    </span>
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                {data.slice(0, 6).map((district) => {
                    const percentage = (district.total_count / maxTotal) * 100
                    const openPercentage = district.total_count > 0 
                        ? (district.open_count / district.total_count) * 100 
                        : 0

                    return (
                        <button
                            key={district.district_id}
                            onClick={() => onDistrictClick?.(district.district_id)}
                            className={cn(
                                "w-full text-right transition-colors rounded-lg p-2 -mx-2",
                                onDistrictClick && "hover:bg-muted/50 cursor-pointer",
                                // NEW: Highlight active district
                                activeDistrictId === district.district_id && "bg-primary/10 border-l-4 border-primary"
                            )}
                        >
                            <div className="flex items-center justify-between mb-1">
                                <span className="text-sm font-medium text-foreground">
                                    {district.district_name}
                                </span>
                                <div className="flex items-center gap-2 text-xs">
                                    <span className="text-muted-foreground">
                                        {district.total_count} تذكرة
                                    </span>
                                    {district.open_count > 0 && (
                                        <span className="text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                                            <AlertCircle className="h-3 w-3" />
                                            {district.open_count} مفتوحة
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="relative h-2 bg-muted rounded-full overflow-hidden">
                                <div 
                                    className="absolute inset-y-0 right-0 bg-primary/20 transition-all"
                                    style={{ width: `${percentage}%` }}
                                />
                                {district.open_count > 0 && (
                                    <div 
                                        className="absolute inset-y-0 right-0 bg-amber-500 transition-all"
                                        style={{ width: `${(district.open_count / maxTotal) * 100}%` }}
                                    />
                                )}
                            </div>
                        </button>
                    )
                })}

                {data.length > 6 && (
                    <p className="text-xs text-muted-foreground text-center pt-2">
                        +{data.length - 6} مديريات أخرى
                    </p>
                )}
            </CardContent>
        </Card>
    )
}
