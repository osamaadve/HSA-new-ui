"use client"

import { useState, useRef } from "react"
import { Search, Copy, Check, Loader2, X, BookOpen, ClipboardPaste } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/use-toast"

interface Source {
  title: string
  article_id: string
  similarity: number
}

interface SearchResult {
  message: string
  sources: Source[]
}

interface AgentKbSearchProps {
  className?: string
  onInsertToReply?: (text: string) => void
}

export function AgentKbSearch({ className, onInsertToReply }: AgentKbSearchProps) {
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<SearchResult | null>(null)
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  const handleSearch = async () => {
    if (!query.trim() || loading) return

    setLoading(true)
    setResult(null)

    try {
      const res = await fetch("/api/chat/rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query.trim(),
          // Don't create a session for agent searches
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Search failed")
      }

      setResult({
        message: data.message,
        sources: data.sources || [],
      })
    } catch (error: unknown) {
      toast({
        title: "Search failed",
        description: error instanceof Error ? error.message : "Search failed",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault()
      handleSearch()
    }
  }

  const handleCopy = async () => {
    if (!result?.message) return
    await navigator.clipboard.writeText(result.message)
    setCopied(true)
    toast({
      title: "Copied!",
      description: "Response copied to clipboard",
    })
    setTimeout(() => setCopied(false), 2000)
  }

  const handleInsert = () => {
    if (!result?.message || !onInsertToReply) return
    onInsertToReply(result.message)
    toast({
      title: "Inserted!",
      description: "Response inserted into reply",
    })
  }

  const handleClear = () => {
    setQuery("")
    setResult(null)
    inputRef.current?.focus()
  }

  return (
    <div className={cn("flex flex-col", className)}>
      {/* Search Header */}
      <div className="flex items-center gap-2 pb-2 border-b">
        <BookOpen className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-medium">Knowledge Base Search</span>
      </div>

      {/* Search Input */}
      <div className="flex gap-2 py-3">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search knowledge base..."
            className="pl-8 pr-8"
            disabled={loading}
          />
          {query && (
            <button
              onClick={handleClear}
              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Button size="icon" onClick={handleSearch} disabled={!query.trim() || loading}>
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-3">
          <ScrollArea className="h-[200px] rounded-md border bg-muted/30 p-3">
            <p className="text-sm whitespace-pre-wrap">{result.message}</p>
          </ScrollArea>

          {/* Sources */}
          {result.sources.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {result.sources.slice(0, 3).map((source, i) => (
                <span
                  key={i}
                  className="text-xs bg-muted px-2 py-0.5 rounded truncate max-w-[120px]"
                  title={source.title}
                >
                  {source.title}
                </span>
              ))}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleCopy} className="flex-1">
              {copied ? (
                <>
                  <Check className="mr-1 h-3 w-3 text-green-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="mr-1 h-3 w-3" />
                  Copy
                </>
              )}
            </Button>
            {onInsertToReply && (
              <Button variant="default" size="sm" onClick={handleInsert} className="flex-1">
                <ClipboardPaste className="mr-1 h-3 w-3" />
                Insert
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!result && !loading && (
        <p className="text-xs text-muted-foreground text-center py-4">
          Search the knowledge base for quick answers
        </p>
      )}
    </div>
  )
}
