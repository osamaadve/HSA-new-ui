"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"

interface TicketTrendsChartProps {
    data: Array<{
        date: string
        created: number
        resolved: number
        open: number
    }>
    loading?: boolean
    districtName?: string | null  // NEW: show filtered district
}

export function TicketTrendsChart({ data, loading = false, districtName }: TicketTrendsChartProps) {
    if (loading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Ticket Trends</CardTitle>
                    <CardDescription>
                        {districtName ? `${districtName} - ` : ''}Created vs Resolved tickets over time
                    </CardDescription>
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
                <CardTitle>Ticket Trends</CardTitle>
                <CardDescription>
                    {districtName ? `${districtName} - ` : ''}Created vs Resolved tickets over time
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis
                            dataKey="date"
                            className="text-xs"
                            tick={{ fill: "hsl(var(--muted-foreground))" }}
                        />
                        <YAxis
                            className="text-xs"
                            tick={{ fill: "hsl(var(--muted-foreground))" }}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: "hsl(var(--background))",
                                border: "1px solid hsl(var(--border))",
                                borderRadius: "var(--radius)",
                            }}
                        />
                        <Legend />
                        <Line
                            type="monotone"
                            dataKey="created"
                            stroke="#3b82f6"
                            strokeWidth={2}
                            name="Created"
                            dot={{ fill: "#3b82f6" }}
                        />
                        <Line
                            type="monotone"
                            dataKey="resolved"
                            stroke="#10b981"
                            strokeWidth={2}
                            name="Resolved"
                            dot={{ fill: "#10b981" }}
                        />
                        <Line
                            type="monotone"
                            dataKey="open"
                            stroke="#f59e0b"
                            strokeWidth={2}
                            name="Open"
                            dot={{ fill: "#f59e0b" }}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </CardContent>
        </Card>
    )
}
