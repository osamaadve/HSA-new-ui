"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { LineChart as RechartsLineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"

interface LineChartProps {
    title?: string
    description?: string
    data: Array<Record<string, string | number>>
    xKey: string
    yKeys: Array<{
        key: string
        name: string
        color: string
        dashed?: boolean
    }>
    height?: number
    loading?: boolean
    showCard?: boolean
    showLegend?: boolean
    showGrid?: boolean
    showDots?: boolean
    curved?: boolean
}

export function LineChart({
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
    showDots = true,
    curved = true
}: LineChartProps) {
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
                    <RechartsLineChart data={data}>
                        {showGrid && <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />}
                        <XAxis
                            dataKey={xKey}
                            className="text-xs"
                            tick={{ fill: "hsl(var(--muted-foreground))" }}
                            tickLine={{ stroke: "hsl(var(--muted-foreground))" }}
                        />
                        <YAxis
                            className="text-xs"
                            tick={{ fill: "hsl(var(--muted-foreground))" }}
                            tickLine={{ stroke: "hsl(var(--muted-foreground))" }}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: "hsl(var(--background))",
                                border: "1px solid hsl(var(--border))",
                                borderRadius: "var(--radius)",
                            }}
                            labelStyle={{ color: "hsl(var(--foreground))" }}
                        />
                        {showLegend && <Legend />}
                        {yKeys.map((yKey) => (
                            <Line
                                key={yKey.key}
                                type={curved ? "monotone" : "linear"}
                                dataKey={yKey.key}
                                name={yKey.name}
                                stroke={yKey.color}
                                strokeWidth={2}
                                strokeDasharray={yKey.dashed ? "5 5" : undefined}
                                dot={showDots ? { fill: yKey.color, strokeWidth: 2 } : false}
                                activeDot={{ r: 6, strokeWidth: 2 }}
                            />
                        ))}
                    </RechartsLineChart>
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

export default LineChart
