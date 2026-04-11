import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { TrendingUp, TrendingDown } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"

interface MetricCardProps {
    title: string
    value: string | number
    icon: React.ReactNode
    trend?: {
        value: number
        direction: "up" | "down"
        isPositive: boolean
    }
    description?: string
    loading?: boolean
}

export function MetricCard({
    title,
    value,
    icon,
    trend,
    description,
    loading = false,
}: MetricCardProps) {
    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{title}</CardTitle>
                <div className="text-muted-foreground">{icon}</div>
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className="space-y-2">
                        <Skeleton className="h-8 w-24" />
                        <Skeleton className="h-4 w-32" />
                    </div>
                ) : (
                    <>
                        <div className="text-2xl font-bold">{value}</div>
                        {trend && (
                            <div
                                className={`flex items-center text-xs mt-1 ${trend.isPositive ? "text-success dark:text-success" : "text-destructive dark:text-destructive"
                                    }`}
                            >
                                {trend.direction === "up" ? (
                                    <TrendingUp className="h-3 w-3 me-1" />
                                ) : (
                                    <TrendingDown className="h-3 w-3 me-1" />
                                )}
                                <span className="font-medium">{Math.abs(trend.value)}%</span>
                                <span className="text-muted-foreground ms-1">vs last period</span>
                            </div>
                        )}
                        {description && (
                            <p className="text-xs text-muted-foreground mt-1">{description}</p>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    )
}
