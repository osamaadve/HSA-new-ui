"use client"

import { useState } from "react"
import { Ticket, Check, X, Loader2, AlertCircle, Tag, Clock, Pencil, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

export interface TicketSuggestion {
  should_create_ticket: boolean
  confidence: number
  subject: string
  description: string
  category_id: string
  category_name: string
  subcategory_id: string
  subcategory_name: string
  priority_id: string | null
  priority_name: string | null
  problem_summary: string
  reasoning: string
}

interface TicketPreviewCardProps {
  suggestion: TicketSuggestion
  sessionId: string
  onCreateTicket: (suggestion: TicketSuggestion) => Promise<void>
  onCancel: () => void
  className?: string
}

export function TicketPreviewCard({
  suggestion,
  sessionId,
  onCreateTicket,
  onCancel,
  className,
}: TicketPreviewCardProps) {
  const [isCreating, setIsCreating] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editedSubject, setEditedSubject] = useState(suggestion.subject)
  const [editedDescription, setEditedDescription] = useState(suggestion.problem_summary)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async () => {
    // Validate edited fields
    if (!editedSubject.trim()) {
      setError("الموضوع مطلوب")
      return
    }
    if (!editedDescription.trim()) {
      setError("وصف المشكلة مطلوب")
      return
    }

    setIsCreating(true)
    setError(null)
    try {
      // Create modified suggestion with edited values
      const modifiedSuggestion: TicketSuggestion = {
        ...suggestion,
        subject: editedSubject.trim(),
        problem_summary: editedDescription.trim(),
        description: editedDescription.trim(),
      }
      await onCreateTicket(modifiedSuggestion)
    } catch (err: any) {
      setError(err.message || "Failed to create ticket")
    } finally {
      setIsCreating(false)
    }
  }

  const handleToggleEdit = () => {
    if (isEditing) {
      // Save changes - just exit edit mode
      setIsEditing(false)
    } else {
      // Enter edit mode
      setIsEditing(true)
    }
  }

  const handleCancelEdit = () => {
    // Reset to original values
    setEditedSubject(suggestion.subject)
    setEditedDescription(suggestion.problem_summary)
    setIsEditing(false)
  }

  // Confidence indicator color
  const confidenceColor = 
    suggestion.confidence >= 0.8 ? "text-green-600" :
    suggestion.confidence >= 0.5 ? "text-yellow-600" : "text-orange-600"

  return (
    <Card className={cn("border-primary/20 bg-primary/5 animate-in fade-in-0 slide-in-from-bottom-2 duration-300", className)}>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
            <Ticket className="h-4 w-4 text-primary" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-semibold">
              {isEditing ? "تعديل التذكرة" : "إنشاء تذكرة دعم؟"}
            </h4>
            <p className="text-xs text-muted-foreground">
              {isEditing 
                ? "قم بتعديل الموضوع والوصف حسب الحاجة" 
                : "بناءً على محادثتك، يمكنني إنشاء تذكرة دعم"}
            </p>
          </div>
          {/* Edit toggle button */}
          {!isCreating && (
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={isEditing ? handleCancelEdit : handleToggleEdit}
              title={isEditing ? "إلغاء التعديل" : "تعديل"}
            >
              {isEditing ? (
                <X className="h-4 w-4" />
              ) : (
                <Pencil className="h-4 w-4" />
              )}
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-0">
        {/* Subject - Editable */}
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">الموضوع</label>
          {isEditing ? (
            <Input
              value={editedSubject}
              onChange={(e) => setEditedSubject(e.target.value)}
              placeholder="أدخل موضوع التذكرة"
              className="h-8 text-sm"
              maxLength={100}
            />
          ) : (
            <p className="text-sm font-medium">{editedSubject}</p>
          )}
        </div>

        {/* Problem Summary - Editable */}
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">ملخص المشكلة</label>
          {isEditing ? (
            <Textarea
              value={editedDescription}
              onChange={(e) => setEditedDescription(e.target.value)}
              placeholder="أدخل وصف المشكلة"
              className="min-h-[60px] text-sm resize-none"
              rows={3}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{editedDescription}</p>
          )}
        </div>

        {/* Category & Priority */}
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary" className="gap-1">
            <Tag className="h-3 w-3" />
            {suggestion.category_name} → {suggestion.subcategory_name}
          </Badge>
          {suggestion.priority_name && (
            <Badge variant="outline" className="gap-1">
              <Clock className="h-3 w-3" />
              {suggestion.priority_name}
            </Badge>
          )}
        </div>

        {/* Confidence */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">نسبة الثقة:</span>
          <span className={cn("font-medium", confidenceColor)}>
            {Math.round(suggestion.confidence * 100)}%
          </span>
        </div>

        {/* Error message */}
        {error && (
          <div className="flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        )}
      </CardContent>

      <CardFooter className="gap-2 pt-0">
        <Button
          size="sm"
          onClick={handleCreate}
          disabled={isCreating}
          className="flex-1 gap-2"
        >
          {isCreating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              جارٍ الإنشاء...
            </>
          ) : (
            <>
              <Check className="h-4 w-4" />
              إنشاء التذكرة
            </>
          )}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onCancel}
          disabled={isCreating}
          className="gap-2"
        >
          <X className="h-4 w-4" />
          إلغاء
        </Button>
      </CardFooter>
    </Card>
  )
}
