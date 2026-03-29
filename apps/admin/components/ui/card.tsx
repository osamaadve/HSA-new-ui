import * as React from "react"
import { cn } from "@/lib/utils"

const paddingMap = {
  none: "p-0",
  sm: "p-4",
  md: "p-6",
  lg: "p-8",
}

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hover?: boolean
  padding?: keyof typeof paddingMap
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, hover, padding = "md", ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "rounded-2xl border border-border bg-card text-card-foreground shadow-card-soft transition-all",
        paddingMap[padding],
        hover && "hover:-translate-y-0.5 hover:shadow-card-soft",
        className,
      )}
      {...props}
    />
  ),
)
Card.displayName = "Card"

export const CardHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("mb-4 flex flex-col gap-1", className)} {...props} />
)

export const CardTitle = ({
  className,
  as: Component = "h3",
  ...props
}: React.HTMLAttributes<HTMLHeadingElement> & { as?: React.ElementType }) => (
  <Component
    className={cn("text-lg font-semibold tracking-tight", className)}
    {...props}
  />
)

export const CardDescription = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) => (
  <p className={cn("text-sm text-muted-foreground", className)} {...props} />
)

export const CardContent = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col gap-4", className)} {...props} />
)

export const CardFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("mt-4 flex items-center justify-between gap-3", className)} {...props} />
)

interface StatCardProps {
  title: string
  value: string | number
  description?: string
  icon?: React.ReactNode
  trend?: { value: number; isPositive: boolean }
  color?: "blue" | "green" | "orange" | "violet"
}

export const StatCard = ({
  title,
  value,
  description,
  icon,
  trend,
  color = "blue",
}: StatCardProps) => {
  const colorMap: Record<NonNullable<StatCardProps["color"]>, { text: string; bg: string }> = {
    blue: { text: "text-primary", bg: "bg-primary/10" },
    green: { text: "text-success", bg: "bg-success/10" },
    orange: { text: "text-warning", bg: "bg-warning/10" },
    violet: { text: "text-accent", bg: "bg-accent/10" },
  }

  const colors = colorMap[color]

  return (
    <Card padding="lg" hover className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="text-3xl font-semibold">{value}</p>
        </div>
        {icon ? (
          <div className={cn("rounded-full p-3", colors.bg, colors.text)}>{icon}</div>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {trend ? (
          <span
            className={cn(
              "text-sm font-semibold",
              trend.isPositive ? "text-success" : "text-destructive",
            )}
          >
            {trend.isPositive ? "+" : "-"}
            {Math.abs(trend.value)}%
          </span>
        ) : null}
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className={cn("h-1 rounded-full bg-muted")}>
        <span className={cn("block h-1 rounded-full", colors.text)} />
      </div>
    </Card>
  )
}

