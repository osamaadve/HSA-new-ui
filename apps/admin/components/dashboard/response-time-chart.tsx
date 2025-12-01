"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"

interface ResponseTimeChartProps {
    data: Array<{
        priority: string
        avgResponseTime: number
        slaTarget: number
    }>
    loading?: boolean
}

export function ResponseTimeChart({ data, loading = false }: ResponseTimeChartProps) {
    if (loading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Avg Response Time</CardTitle>
                    <CardDescription>By ticket priority (in hours)</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex h-[300px] items-center justify-center">
                        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    </div>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>Avg Response Time</CardTitle>
                <CardDescription>By ticket priority (in hours)</CardDescription>
            </CardHeader>
            <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis
                            dataKey="priority"
                            className="text-xs"
                            tick={{ fill: "hsl(var(--muted-foreground))" }}
                        />
                        <YAxis
                            className="text-xs"
                            tick={{ fill: "hsl(var(--muted-foreground))" }}
                            label={{
                                value: "Hours",
                                angle: -90,
                                position: "insideLeft",
                                style: { fill: "hsl(var(--muted-foreground))" },
                            }}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: "hsl(var(--background))",
                                border: "1px solid hsl(var(--border))",
                                borderRadius: "var(--radius)",
                            }}
                        />
                        <Legend />
                        <Bar dataKey="avgResponseTime" fill="#3b82f6" name="Actual" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="slaTarget" fill="#10b981" name="SLA Target" radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </CardContent>
        </Card>
    )
}
