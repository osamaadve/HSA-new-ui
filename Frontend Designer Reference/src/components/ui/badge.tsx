import * as React from "react"
import { X } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive: "border-transparent bg-error-500 text-white",
        outline: "border-border text-foreground",
        success: "border-transparent bg-success-500 text-white",
        warning: "border-transparent bg-warning-500 text-white",
        info: "border-transparent bg-primary-100 text-primary-700",
      },
      size: {
        default: "text-xs",
        sm: "text-[11px] px-2.5 py-0.5",
        lg: "text-sm px-3.5 py-1.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  icon?: React.ReactNode
  removable?: boolean
  onRemove?: () => void
}

export const Badge = ({
  className,
  variant,
  size,
  icon,
  removable,
  onRemove,
  children,
  ...props
}: BadgeProps) => {
  return (
    <div
      className={cn(badgeVariants({ variant, size }), className)}
      role="status"
      aria-live="polite"
      {...props}
    >
      {icon ? <span aria-hidden>{icon}</span> : null}
      <span>{children}</span>
      {removable ? (
        <button
          type="button"
          onClick={onRemove}
          className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-white/20 focus-visible:outline-none"
          aria-label="Remove badge"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  )
}

