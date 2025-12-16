"use client"

import { cn } from "@/lib/utils"
import { Sparkles } from "lucide-react"

interface Suggestion {
  id: string
  question: string
}

interface SuggestionChipsProps {
  suggestions: Suggestion[]
  onSelect: (question: string) => void
  className?: string
  loading?: boolean
}

export function SuggestionChips({
  suggestions,
  onSelect,
  className,
  loading = false,
}: SuggestionChipsProps) {
  if (loading) {
    return (
      <div className={cn("flex gap-2 flex-wrap", className)}>
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-8 w-32 rounded-full bg-muted animate-pulse"
          />
        ))}
      </div>
    )
  }

  if (suggestions.length === 0) return null

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <Sparkles className="h-3 w-3" />
        <span>Suggested questions</span>
      </div>
      <div className="flex gap-2 flex-wrap">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion.id}
            onClick={() => onSelect(suggestion.question)}
            className={cn(
              "inline-flex items-center px-3 py-1.5 rounded-full text-sm",
              "bg-primary/10 hover:bg-primary/20 text-primary",
              "transition-colors duration-200",
              "border border-primary/20 hover:border-primary/40"
            )}
          >
            {suggestion.question}
          </button>
        ))}
      </div>
    </div>
  )
}
