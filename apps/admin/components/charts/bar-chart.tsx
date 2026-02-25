"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart as RechartsBarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from "recharts"

interface BarChartProps {
    title?: string
    description?: string
    data: Array<Record<string, string | number>>
    xKey: string
    yKeys: Array<{
        key: string
        name: string
        color: string
    }>
    height?: number
    loading?: boolean
    showCard?: boolean
    showLegend?: boolean
    showGrid?: boolean
    stacked?: boolean
    horizontal?: boolean
    colors?: string[]
}

export function BarChart({
    title,
    description,
    data,
    xKey,
    yKeys,
    height = 300,
    loading = false,
    showCard = true,
    showLegend = true,
    showGrid = true,
    stacked = false,
    horizontal = false,
    colors
}: BarChartProps) {
    // Default color palette
    const defaultColors = [
        "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
        "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#6366f1"
    ]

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
                <ResponsiveContainer width="100%" height={height}>
                    <RechartsBarChart
                        data={data}
                        layout={horizontal ? "vertical" : "horizontal"}
                    >
                        {showGrid && <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />}
                        {horizontal ? (
                            <>
                                <XAxis
                                    type="number"
                                    className="text-xs"
                                    tick={{ fill: "hsl(var(--muted-foreground))" }}
                                />
                                <YAxis
                                    type="category"
                                    dataKey={xKey}
                                    className="text-xs"
                                    tick={{ fill: "hsl(var(--muted-foreground))" }}
                                    width={100}
                                />
                            </>
                        ) : (
                            <>
                                <XAxis
                                    dataKey={xKey}
                                    className="text-xs"
                                    tick={{ fill: "hsl(var(--muted-foreground))" }}
                                />
                                <YAxis
                                    className="text-xs"
                                    tick={{ fill: "hsl(var(--muted-foreground))" }}
                                />
                            </>
                        )}
                        <Tooltip
                            contentStyle={{
                                backgroundColor: "hsl(var(--background))",
                                border: "1px solid hsl(var(--border))",
                                borderRadius: "var(--radius)",
                            }}
                            labelStyle={{ color: "hsl(var(--foreground))" }}
                            cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }}
                        />
                        {showLegend && <Legend />}
                        {yKeys.map((yKey, index) => (
                            <Bar
                                key={yKey.key}
                                dataKey={yKey.key}
                                name={yKey.name}
                                fill={yKey.color || colors?.[index] || defaultColors[index % defaultColors.length]}
                                radius={[4, 4, 0, 0]}
                                stackId={stacked ? "stack" : undefined}
                            />
                        ))}
                    </RechartsBarChart>
                </ResponsiveContainer>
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

export default BarChart
