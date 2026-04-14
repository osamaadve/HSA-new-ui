'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface CollapsibleSectionProps {
  title: string
  children: React.ReactNode
  defaultExpanded?: boolean
  isEmpty?: boolean
  className?: string
  headerClassName?: string
  contentClassName?: string
  icon?: React.ReactNode
}

export function CollapsibleSection({
  title,
  children,
  defaultExpanded = false,
  isEmpty = false,
  className,
  headerClassName,
  contentClassName,
  icon
}: CollapsibleSectionProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)

  // Don't render if section is empty
  if (isEmpty) {
    return null
  }

  return (
    <Card className={cn("bg-card shadow-card-soft", className)}>
      <CardHeader 
        className={cn(
          "py-3 cursor-pointer transition-colors-smooth hover:bg-muted/20",
          headerClassName
        )}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {icon && (
              <div className="text-muted-foreground">
                {icon}
              </div>
            )}
            <h3 className="text-base font-medium text-foreground">
              {title}
            </h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground transition-colors-smooth"
          >
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </Button>
        </div>
      </CardHeader>
      
      {isExpanded && (
        <CardContent 
          className={cn(
            "pt-0 animate-accordion-down",
            contentClassName
          )}
        >
          {children}
        </CardContent>
      )}
    </Card>
  )
}