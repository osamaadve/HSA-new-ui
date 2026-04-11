import { Card, CardContent } from '@/components/ui/card'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  change?: number
  changeLabel?: string
  icon?: React.ReactNode
  trend?: 'up' | 'down' | 'neutral'
  /**
   * Whether "up" is positive (green) or negative (red)
   * e.g., for "open tickets", up = negative; for "resolved", up = positive
   */
  trendDirection?: 'positive' | 'negative'
  variant?: 'default' | 'compact'
  className?: string
}

export function StatCard({
  title,
  value,
  change,
  changeLabel,
  icon,
  trend,
  trendDirection = 'positive',
  variant = 'default',
  className,
}: StatCardProps) {
  const isCompact = variant === 'compact'

  // Determine color based on trend and direction
  const getTrendColor = (): string => {
    if (!trend || trend === 'neutral') return 'text-muted-foreground'
    const isPositive = (trend === 'up' && trendDirection === 'positive') ||
                      (trend === 'down' && trendDirection === 'negative')
    return isPositive ? 'text-success' : 'text-destructive'
  }

  const TrendIcon = () => {
    if (!trend || trend === 'neutral') return <Minus className="h-4 w-4" />
    return trend === 'up' 
      ? <TrendingUp className="h-4 w-4" />
      : <TrendingDown className="h-4 w-4" />
  }

  return (
    <Card className={className}>
      <CardContent className={cn("p-6", isCompact && "p-4")}>
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <p className={cn(
              "font-medium text-muted-foreground",
              isCompact ? "text-xs" : "text-sm"
            )}>
              {title}
            </p>
            <p className={cn(
              "font-bold mt-2",
              isCompact ? "text-2xl" : "text-3xl"
            )}>
              {value}
            </p>
            {change !== undefined && (
              <div className={cn(
                "flex items-center gap-1 mt-2",
                isCompact ? "text-xs" : "text-sm",
                getTrendColor()
              )}>
                <TrendIcon />
                <span>{Math.abs(change)}%</span>
                {changeLabel && (
                  <span className="text-muted-foreground">{changeLabel}</span>
                )}
              </div>
            )}
          </div>
          {icon && (
            <div className={cn(
              "rounded-full bg-primary/10 flex items-center justify-center text-primary",
              isCompact ? "h-10 w-10" : "h-12 w-12"
            )}>
              {icon}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
