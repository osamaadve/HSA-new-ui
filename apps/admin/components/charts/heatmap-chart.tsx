"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

interface HeatmapChartProps {
    title?: string
    description?: string
    data: Array<{
        category: string
        priority: string
        count: number
    }>
    height?: number
    loading?: boolean
    showCard?: boolean
}

// Color scale for heatmap
function getHeatColor(value: number, max: number): string {
    if (max === 0) return "hsl(var(--muted))"
    const intensity = value / max

    if (intensity === 0) return "hsl(var(--muted))"
    if (intensity < 0.2) return "#dbeafe" // blue-100
    if (intensity < 0.4) return "#93c5fd" // blue-300
    if (intensity < 0.6) return "#60a5fa" // blue-400
    if (intensity < 0.8) return "#3b82f6" // blue-500
    return "#2563eb" // blue-600
}

export function HeatmapChart({
    title,
    description,
    data,
    height = 300,
    loading = false,
    showCard = true
}: HeatmapChartProps) {
    // Get unique categories and priorities
    const categories = [...new Set(data.map(d => d.category))]
    const priorities = [...new Set(data.map(d => d.priority))]

    // Find max value for color scaling
    const maxValue = Math.max(...data.map(d => d.count), 1)

    // Create matrix lookup
    const getValue = (category: string, priority: string): number => {
        const item = data.find(d => d.category === category && d.priority === priority)
        return item?.count || 0
    }

    const chartContent = (
        <>
            {loading ? (
                <div className="flex items-center justify-center" style={{ height }}>
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
            ) : data.length === 0 ? (
                <div className="flex items-center justify-center text-muted-foreground" style={{ height }}>
                    No data available
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr>
                                <th className="p-2 text-start text-sm font-medium text-muted-foreground border-b">
                                    Category / Priority
                                </th>
                                {priorities.map(priority => (
                                    <th
                                        key={priority}
                                        className="p-2 text-center text-sm font-medium text-muted-foreground border-b capitalize"
                                    >
                                        {priority}
                                    </th>
                                ))}
                                <th className="p-2 text-center text-sm font-medium text-muted-foreground border-b">
                                    Total
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {categories.map(category => {
                                const rowTotal = priorities.reduce((sum, p) => sum + getValue(category, p), 0)
                                return (
                                    <tr key={category} className="border-b last:border-b-0">
                                        <td className="p-2 text-sm font-medium capitalize">
                                            {category}
                                        </td>
                                        {priorities.map(priority => {
                                            const value = getValue(category, priority)
                                            return (
                                                <td
                                                    key={priority}
                                                    className="p-2 text-center"
                                                >
                                                    <div
                                                        className="mx-auto flex items-center justify-center rounded-md text-sm font-medium transition-colors"
                                                        style={{
                                                            width: 48,
                                                            height: 32,
                                                            backgroundColor: getHeatColor(value, maxValue),
                                                            color: value > maxValue * 0.5 ? "white" : "hsl(var(--foreground))"
                                                        }}
                                                    >
                                                        {value}
                                                    </div>
                                                </td>
                                            )
                                        })}
                                        <td className="p-2 text-center font-semibold">
                                            {rowTotal}
                                        </td>
                                    </tr>
                                )
                            })}
                            {/* Column totals */}
                            <tr className="bg-muted/50">
                                <td className="p-2 text-sm font-semibold">Total</td>
                                {priorities.map(priority => {
                                    const colTotal = categories.reduce((sum, c) => sum + getValue(c, priority), 0)
                                    return (
                                        <td key={priority} className="p-2 text-center font-semibold">
                                            {colTotal}
                                        </td>
                                    )
                                })}
                                <td className="p-2 text-center font-bold text-primary">
                                    {data.reduce((sum, d) => sum + d.count, 0)}
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    {/* Legend */}
                    <div className="mt-4 flex items-center justify-end gap-2 text-xs text-muted-foreground">
                        <span>Low</span>
                        <div className="flex gap-0.5">
                            {[0, 0.2, 0.4, 0.6, 0.8, 1].map((intensity, i) => (
                                <div
                                    key={i}
                                    className="w-4 h-4 rounded"
                                    style={{ backgroundColor: getHeatColor(intensity * 100, 100) }}
                                />
                            ))}
                        </div>
                        <span>High</span>
                    </div>
                </div>
            )}
        </>
    )

    if (!showCard) {
        return chartContent
    }

    return (
        <Card>
            {(title || description) && (
                <CardHeader>
                    {title && <CardTitle>{title}</CardTitle>}
                    {description && <CardDescription>{description}</CardDescription>}
                </CardHeader>
            )}
            <CardContent>{chartContent}</CardContent>
        </Card>
    )
}

export default HeatmapChart
