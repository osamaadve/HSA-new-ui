"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PieChart as RechartsPieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from "recharts"

interface PieChartProps {
    title?: string
    description?: string
    data: Array<{
        name: string
        value: number
        color?: string
    }>
    height?: number
    loading?: boolean
    showCard?: boolean
    showLegend?: boolean
    showLabels?: boolean
    innerRadius?: number
    outerRadius?: number
    colors?: string[]
}

export function PieChart({
    title,
    description,
    data,
    height = 300,
    loading = false,
    showCard = true,
    showLegend = true,
    showLabels = true,
    innerRadius = 0,
    outerRadius = 80,
    colors
}: PieChartProps) {
    // Default color palette
    const defaultColors = [
        "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
        "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#6366f1"
    ]

    const colorPalette = colors || defaultColors

    // Calculate total for percentage
    const total = data.reduce((sum, item) => sum + item.value, 0)

    // Custom label renderer
    const renderLabel = ({ percent }: { name: string; value: number; percent: number }) => {
        if (!showLabels || percent < 0.05) return null
        return `${(percent * 100).toFixed(0)}%`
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
                <ResponsiveContainer width="100%" height={height}>
                    <RechartsPieChart>
                        <Pie
                            data={data}
                            cx="50%"
                            cy="50%"
                            innerRadius={innerRadius}
                            outerRadius={outerRadius}
                            dataKey="value"
                            nameKey="name"
                            label={showLabels ? renderLabel : false}
                            labelLine={showLabels}
                        >
                            {data.map((entry, index) => (
                                <Cell
                                    key={`cell-${index}`}
                                    fill={entry.color || colorPalette[index % colorPalette.length]}
                                />
                            ))}
                        </Pie>
                        <Tooltip
                            contentStyle={{
                                backgroundColor: "hsl(var(--background))",
                                border: "1px solid hsl(var(--border))",
                                borderRadius: "var(--radius)",
                            }}
                            formatter={(value: number, name: string) => [
                                `${value} (${((value / total) * 100).toFixed(1)}%)`,
                                name
                            ]}
                        />
                        {showLegend && (
                            <Legend
                            formatter={(value: string) => (
                                    <span style={{ color: "hsl(var(--foreground))" }}>{value}</span>
                                )}
                            />
                        )}
                    </RechartsPieChart>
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

// Donut chart is just a PieChart with innerRadius
export function DonutChart(props: Omit<PieChartProps, 'innerRadius'> & { innerRadius?: number }) {
    return <PieChart {...props} innerRadius={props.innerRadius ?? 50} />
}

export default PieChart
