"use client"

import dynamic from "next/dynamic"
import remarkGfm from "remark-gfm"
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism"
import { cn } from "@/lib/utils"

// Lazy load heavy markdown and syntax highlighter components
const ReactMarkdown = dynamic(() => import("react-markdown"), { ssr: false })
const SyntaxHighlighter = dynamic(
  () => import("react-syntax-highlighter").then((mod) => mod.Prism),
  { ssr: false }
)
import { ThumbsUp, ThumbsDown, Check, ExternalLink, Copy, Clock, Loader2, AlertCircle } from "lucide-react"
import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

// P4-04: Helper function for relative time
function getRelativeTime(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSecs = Math.floor(diffMs / 1000)
  const diffMins = Math.floor(diffSecs / 60)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffSecs < 60) return "الآن"
  if (diffMins < 60) return `منذ ${diffMins} د`
  if (diffHours < 24) return `منذ ${diffHours} س`
  if (diffDays === 1) return "أمس"
  if (diffDays < 7) return `منذ ${diffDays} أيام`
  
  return date.toLocaleDateString("ar", { month: "short", day: "numeric" })
}

interface Source {
  title: string
  article_id: string
  similarity: number
}

interface ChatMessageProps {
  id: string
  role: "user" | "assistant"
  content: string
  sources?: Source[]
  feedback?: "positive" | "negative" | null
  createdAt: string
  onFeedback?: (messageId: string, feedback: "positive" | "negative") => void
  isStreaming?: boolean
  // P6-02: Message status for optimistic UI
  status?: "sending" | "sent" | "error"
  onRetry?: () => void
}

export function ChatMessage({
  id,
  role,
  content,
  sources,
  feedback,
  createdAt,
  onFeedback,
  isStreaming = false,
  status,
  onRetry,
}: ChatMessageProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [copiedMessage, setCopiedMessage] = useState(false)
  
  // P4-04: Memoize relative time (updates on re-render)
  const relativeTime = useMemo(() => getRelativeTime(createdAt), [createdAt])

  const copyToClipboard = async (code: string) => {
    await navigator.clipboard.writeText(code)
    setCopiedCode(code)
    setTimeout(() => setCopiedCode(null), 2000)
  }
  
  // P4-07: Copy message content
  const copyMessageToClipboard = async () => {
    await navigator.clipboard.writeText(content)
    setCopiedMessage(true)
    setTimeout(() => setCopiedMessage(false), 2000)
  }

  return (
    <div className={cn("flex gap-3", role === "user" && "flex-row-reverse")}>
      {/* Avatar */}
      <div
        className={cn(
          "flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center text-xs font-medium",
          role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
        )}
      >
        {role === "user" ? "You" : "AI"}
      </div>

      {/* Content */}
      <div
        className={cn(
          "flex flex-col gap-1 max-w-[85%]",
          role === "user" && "items-end"
        )}
      >
        <div
          className={cn(
            "rounded-lg px-3 py-2 text-sm",
            role === "user"
              ? "bg-primary text-primary-foreground"
              : "bg-muted"
          )}
        >
          {role === "user" ? (
            <p className="whitespace-pre-wrap">{content}</p>
          ) : (
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code({ node, className, children, ...props }) {
                    const match = /language-(\w+)/.exec(className || "")
                    const codeString = String(children).replace(/\n$/, "")
                    
                    if (match) {
                      return (
                        <div className="relative group my-2">
                          <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 bg-background/80"
                              onClick={() => copyToClipboard(codeString)}
                            >
                              {copiedCode === codeString ? (
                                <Check className="h-3 w-3 text-green-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </Button>
                          </div>
                          <SyntaxHighlighter
                            style={oneDark}
                            language={match[1]}
                            PreTag="div"
                            className="rounded-md !mt-0 !mb-0"
                            customStyle={{ fontSize: "12px" }}
                          >
                            {codeString}
                          </SyntaxHighlighter>
                        </div>
                      )
                    }
                    
                    return (
                      <code
                        className="bg-muted-foreground/20 px-1 py-0.5 rounded text-xs"
                        {...props}
                      >
                        {children}
                      </code>
                    )
                  },
                  p({ children }) {
                    return <p className="mb-2 last:mb-0">{children}</p>
                  },
                  ul({ children }) {
                    return <ul className="list-disc pl-4 mb-2">{children}</ul>
                  },
                  ol({ children }) {
                    return <ol className="list-decimal pl-4 mb-2">{children}</ol>
                  },
                  li({ children }) {
                    return <li className="mb-1">{children}</li>
                  },
                  a({ href, children }) {
                    return (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        {children}
                      </a>
                    )
                  },
                  blockquote({ children }) {
                    return (
                      <blockquote className="border-l-2 border-muted-foreground/50 pl-3 italic">
                        {children}
                      </blockquote>
                    )
                  },
                  table({ children }) {
                    return (
                      <div className="overflow-x-auto my-2">
                        <table className="min-w-full divide-y divide-border">
                          {children}
                        </table>
                      </div>
                    )
                  },
                  th({ children }) {
                    return (
                      <th className="px-2 py-1 text-left text-xs font-medium bg-muted">
                        {children}
                      </th>
                    )
                  },
                  td({ children }) {
                    return (
                      <td className="px-2 py-1 text-xs border-t">
                        {children}
                      </td>
                    )
                  },
                }}
              >
                {content}
              </ReactMarkdown>
              {isStreaming && (
                <span className="inline-block w-1.5 h-4 bg-foreground animate-pulse ml-0.5" />
              )}
            </div>
          )}
        </div>

        {/* Sources */}
        {sources && sources.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            <TooltipProvider>
              {sources.slice(0, 3).map((source, i) => (
                <Tooltip key={i}>
                  <TooltipTrigger asChild>
                    <button className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground bg-muted/50 px-2 py-0.5 rounded">
                      <ExternalLink className="h-3 w-3" />
                      <span className="truncate max-w-[100px]">
                        {source.title}
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{source.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {Math.round(source.similarity * 100)}% match
                    </p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </TooltipProvider>
          </div>
        )}

        {/* Feedback, Copy & Timestamp */}
        <div className="flex items-center gap-2 mt-1">
          {/* Feedback buttons for assistant messages */}
          {role === "assistant" && onFeedback && !isStreaming && (
            <div className="flex items-center gap-1">
              {feedback ? (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  {feedback === "positive" ? (
                    <>
                      <ThumbsUp className="h-3 w-3 text-green-500" />
                      شكراً!
                    </>
                  ) : (
                    <>
                      <ThumbsDown className="h-3 w-3 text-red-500" />
                      تم
                    </>
                  )}
                </span>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 hover:text-green-500"
                    onClick={() => onFeedback(id, "positive")}
                    title="مفيد"
                  >
                    <ThumbsUp className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 hover:text-red-500"
                    onClick={() => onFeedback(id, "negative")}
                    title="غير مفيد"
                  >
                    <ThumbsDown className="h-3 w-3" />
                  </Button>
                </>
              )}
            </div>
          )}
          
          {/* P4-07: Copy message button */}
          {!isStreaming && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-50 hover:opacity-100"
              onClick={copyMessageToClipboard}
              title="نسخ الرسالة"
            >
              {copiedMessage ? (
                <Check className="h-3 w-3 text-green-500" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </Button>
          )}
          
          {/* P6-02: Message status indicator for user messages */}
          {role === "user" && status && (
            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
              {status === "sending" && (
                <>
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  <span>جاري الإرسال...</span>
                </>
              )}
              {status === "sent" && (
                <>
                  <Check className="h-2.5 w-2.5 text-green-500" />
                  <span>تم</span>
                </>
              )}
              {status === "error" && (
                <>
                  <AlertCircle className="h-2.5 w-2.5 text-destructive" />
                  <span>فشل الإرسال</span>
                  {onRetry && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 px-1 text-[10px] text-primary hover:text-primary"
                      onClick={onRetry}
                    >
                      إعادة المحاولة
                    </Button>
                  )}
                </>
              )}
            </span>
          )}

          {/* P4-04: Relative Timestamp with tooltip */}
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-[10px] text-muted-foreground cursor-default flex items-center gap-1">
                  <Clock className="h-2.5 w-2.5" />
                  {relativeTime}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p className="text-xs">
                  {new Date(createdAt).toLocaleString("ar", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </div>
  )
}
