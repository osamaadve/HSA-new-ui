"use client"

import { useState, useCallback } from "react"
import { Ticket, Check, X, Loader2, AlertCircle, Tag, Clock, Pencil, RefreshCw } from "lucide-react"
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
  onSuggestionUpdated?: (suggestion: TicketSuggestion) => void
  className?: string
}

export function TicketPreviewCard({
  suggestion,
  sessionId,
  onCreateTicket,
  onCancel,
  onSuggestionUpdated,
  className,
}: TicketPreviewCardProps) {
  const [isCreating, setIsCreating] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [isReanalyzing, setIsReanalyzing] = useState(false)
  const [editedSubject, setEditedSubject] = useState(suggestion.subject)
  const [editedDescription, setEditedDescription] = useState(suggestion.problem_summary)
  const [error, setError] = useState<string | null>(null)
  // Track current category/priority (can be updated after reanalysis)
  const [currentCategory, setCurrentCategory] = useState({
    category_id: suggestion.category_id,
    category_name: suggestion.category_name,
    subcategory_id: suggestion.subcategory_id,
    subcategory_name: suggestion.subcategory_name,
    priority_id: suggestion.priority_id,
    priority_name: suggestion.priority_name,
  })
  const [wasReanalyzed, setWasReanalyzed] = useState(false)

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
      // Create modified suggestion with edited values and current category/priority
      const modifiedSuggestion: TicketSuggestion = {
        ...suggestion,
        subject: editedSubject.trim(),
        problem_summary: editedDescription.trim(),
        description: editedDescription.trim(),
        // Use potentially updated category/priority from reanalysis
        category_id: currentCategory.category_id,
        category_name: currentCategory.category_name,
        subcategory_id: currentCategory.subcategory_id,
        subcategory_name: currentCategory.subcategory_name,
        priority_id: currentCategory.priority_id,
        priority_name: currentCategory.priority_name,
      }
      await onCreateTicket(modifiedSuggestion)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create ticket")
    } finally {
      setIsCreating(false)
    }
  }

  // Reanalyze the ticket with modified subject/description
  const handleReanalyze = useCallback(async () => {
    if (!editedSubject.trim() || !editedDescription.trim()) {
      setError("الموضوع والوصف مطلوبان لإعادة التحليل")
      return
    }

    setIsReanalyzing(true)
    setError(null)

    try {
      const response = await fetch("/api/chat/reanalyze-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: editedSubject.trim(),
          description: editedDescription.trim(),
          session_id: sessionId,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "فشل إعادة التحليل")
      }

      // Update category/priority with reanalyzed values
      if (data.suggestion) {
        setCurrentCategory({
          category_id: data.suggestion.category_id,
          category_name: data.suggestion.category_name,
          subcategory_id: data.suggestion.subcategory_id,
          subcategory_name: data.suggestion.subcategory_name,
          priority_id: data.suggestion.priority_id,
          priority_name: data.suggestion.priority_name,
        })
        setWasReanalyzed(true)
        setIsEditing(false) // Exit edit mode after successful reanalysis

        // Notify parent of updated suggestion
        if (onSuggestionUpdated) {
          const updatedSuggestion: TicketSuggestion = {
            ...suggestion,
            subject: editedSubject.trim(),
            problem_summary: editedDescription.trim(),
            description: editedDescription.trim(),
            category_id: data.suggestion.category_id,
            category_name: data.suggestion.category_name,
            subcategory_id: data.suggestion.subcategory_id,
            subcategory_name: data.suggestion.subcategory_name,
            priority_id: data.suggestion.priority_id,
            priority_name: data.suggestion.priority_name,
            confidence: data.suggestion.confidence,
            reasoning: data.suggestion.reasoning,
          }
          onSuggestionUpdated(updatedSuggestion)
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "فشل إعادة التحليل")
    } finally {
      setIsReanalyzing(false)
    }
  }, [editedSubject, editedDescription, sessionId, suggestion, onSuggestionUpdated])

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
    // Reset category/priority to original if not yet saved
    if (!wasReanalyzed) {
      setCurrentCategory({
        category_id: suggestion.category_id,
        category_name: suggestion.category_name,
        subcategory_id: suggestion.subcategory_id,
        subcategory_name: suggestion.subcategory_name,
        priority_id: suggestion.priority_id,
        priority_name: suggestion.priority_name,
      })
    }
    setIsEditing(false)
  }

  // Check if content has been modified from original
  const hasModifications = 
    editedSubject.trim() !== suggestion.subject || 
    editedDescription.trim() !== suggestion.problem_summary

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

        {/* Category & Priority - Show current (potentially reanalyzed) values */}
        <div className="flex flex-wrap gap-2">
          <Badge variant={wasReanalyzed ? "default" : "secondary"} className="gap-1">
            <Tag className="h-3 w-3" />
            {currentCategory.category_name} → {currentCategory.subcategory_name}
            {wasReanalyzed && <span className="mr-1 text-[10px]">(محدّث)</span>}
          </Badge>
          {currentCategory.priority_name && (
            <Badge variant="outline" className="gap-1">
              <Clock className="h-3 w-3" />
              {currentCategory.priority_name}
            </Badge>
          )}
        </div>

        {/* Reanalyze hint when editing */}
        {isEditing && hasModifications && (
          <div className="text-xs text-muted-foreground bg-muted/50 rounded p-2">
            💡 إذا قمت بتغيير الموضوع أو الوصف بشكل كبير، اضغط "حفظ وإعادة التحليل" لتحديث الفئة والأولوية تلقائياً
          </div>
        )}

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

      <CardFooter className="flex-col gap-2 pt-0">
        {/* Reanalyze button - shown when editing and content modified */}
        {isEditing && hasModifications && (
          <Button
            size="sm"
            variant="secondary"
            onClick={handleReanalyze}
            disabled={isReanalyzing || isCreating}
            className="w-full gap-2"
          >
            {isReanalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                جارٍ إعادة التحليل...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" />
                حفظ وإعادة التحليل
              </>
            )}
          </Button>
        )}
        
        {/* Main action buttons */}
        <div className="flex w-full gap-2">
          <Button
            size="sm"
            onClick={handleCreate}
            disabled={isCreating || isReanalyzing}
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
            disabled={isCreating || isReanalyzing}
            className="gap-2"
          >
            <X className="h-4 w-4" />
            إلغاء
          </Button>
        </div>
      </CardFooter>
    </Card>
  )
}
