# 💬 Customer Chat Widget

**Step 6 of 7** | Estimated Time: 3-4 hours

---

## Overview

A floating chat widget for customers to interact with the AI chatbot powered by RAG.

```
┌─────────────────────┐
│ 💬 Chat Widget      │
│                     │
│ Floating bubble →   │
│ Opens chat window   │
│ Shows sources       │
│ Real-time messages  │
└─────────────────────┘
```

---

## Component Structure

```
apps/admin/components/chat/
├── chat-widget.tsx       # Main floating widget
├── chat-window.tsx       # Chat conversation UI
├── chat-message.tsx      # Single message component
└── chat-sources.tsx      # Source citations
```

---

## 1. Chat Widget (Main Component)

Create: `apps/admin/components/chat/chat-widget.tsx`

```typescript
"use client";

import { useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatWindow } from "./chat-window";
import { cn } from "@/lib/utils";

interface ChatWidgetProps {
  tenantId: string;
  ticketId?: string;
  position?: "bottom-right" | "bottom-left";
}

export function ChatWidget({
  tenantId,
  ticketId,
  position = "bottom-right",
}: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);

  const positionClasses = {
    "bottom-right": "bottom-6 right-6",
    "bottom-left": "bottom-6 left-6",
  };

  return (
    <>
      {/* Chat Window */}
      {isOpen && (
        <div
          className={cn(
            "fixed z-50",
            position === "bottom-right"
              ? "bottom-24 right-6"
              : "bottom-24 left-6"
          )}
        >
          <ChatWindow
            tenantId={tenantId}
            ticketId={ticketId}
            onClose={() => setIsOpen(false)}
          />
        </div>
      )}

      {/* Floating Button */}
      <Button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "fixed z-50 h-14 w-14 rounded-full shadow-lg",
          "hover:scale-105 transition-transform",
          positionClasses[position],
          isOpen && "bg-destructive hover:bg-destructive/90"
        )}
      >
        {isOpen ? (
          <X className="h-6 w-6" />
        ) : (
          <MessageCircle className="h-6 w-6" />
        )}
      </Button>
    </>
  );
}
```

---

## 2. Chat Window

Create: `apps/admin/components/chat/chat-window.tsx`

```typescript
"use client";

import { useState, useRef, useEffect } from "react";
import { Send, Loader2, Bot, X, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChatMessage } from "./chat-message";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: { title: string; article_id: string; similarity: number }[];
  created_at: string;
}

interface ChatWindowProps {
  tenantId: string;
  ticketId?: string;
  onClose: () => void;
}

export function ChatWindow({ tenantId, ticketId, onClose }: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string>();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Focus input on open
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput("");

    // Add user message immediately
    const tempUserMsg: Message = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: userMessage,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage,
          session_id: sessionId,
          ticket_id: ticketId,
        }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      // Update session ID
      if (!sessionId && data.session_id) {
        setSessionId(data.session_id);
      }

      // Add assistant response
      const assistantMsg: Message = {
        id: `msg-${Date.now()}`,
        role: "assistant",
        content: data.message,
        sources: data.sources,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (error: any) {
      // Add error message
      const errorMsg: Message = {
        id: `error-${Date.now()}`,
        role: "assistant",
        content: "Sorry, I encountered an error. Please try again.",
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="w-[380px] h-[500px] bg-background border rounded-lg shadow-2xl flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b bg-primary text-primary-foreground flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5" />
          <div>
            <h3 className="font-semibold text-sm">AI Support</h3>
            <p className="text-xs opacity-80">Powered by Knowledge Base</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Messages */}
      <ScrollArea ref={scrollRef} className="flex-1 p-4">
        {messages.length === 0 ? (
          <div className="text-center py-8">
            <Bot className="h-12 w-12 mx-auto mb-3 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Hi! How can I help you today?
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => (
              <ChatMessage key={msg.id} message={msg} />
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Thinking...</span>
              </div>
            )}
          </div>
        )}
      </ScrollArea>

      {/* Input */}
      <div className="p-3 border-t bg-muted/30">
        <div className="flex gap-2">
          <Input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your message..."
            disabled={loading}
            className="flex-1"
          />
          <Button
            onClick={sendMessage}
            disabled={!input.trim() || loading}
            size="icon"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
```

---

## 3. Chat Message Component

Create: `apps/admin/components/chat/chat-message.tsx`

```typescript
"use client";

import { Bot, User, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface Source {
  title: string;
  article_id: string;
  similarity: number;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  created_at: string;
}

interface ChatMessageProps {
  message: Message;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === "user";

  return (
    <div className={cn("flex gap-3", isUser && "flex-row-reverse")}>
      {/* Avatar */}
      <div
        className={cn(
          "flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center",
          isUser ? "bg-primary text-primary-foreground" : "bg-muted"
        )}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      {/* Content */}
      <div
        className={cn("flex flex-col gap-1 max-w-[80%]", isUser && "items-end")}
      >
        <div
          className={cn(
            "rounded-lg px-3 py-2 text-sm",
            isUser ? "bg-primary text-primary-foreground" : "bg-muted"
          )}
        >
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>

        {/* Sources */}
        {message.sources && message.sources.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            <TooltipProvider>
              {message.sources.slice(0, 3).map((source, i) => (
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

        {/* Timestamp */}
        <span className="text-[10px] text-muted-foreground">
          {new Date(message.created_at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
    </div>
  );
}
```

---

## 4. Usage Example

Add to customer layout or ticket page:

```typescript
// apps/admin/app/(customer)/layout.tsx

import { ChatWidget } from "@/components/chat/chat-widget";

export default function CustomerLayout({ children }) {
  const tenantId = "get-from-context"; // Your tenant context

  return (
    <div>
      {children}
      <ChatWidget tenantId={tenantId} />
    </div>
  );
}
```

Or on a specific ticket page:

```typescript
// apps/admin/app/(customer)/my-tickets/[id]/page.tsx

import { ChatWidget } from "@/components/chat/chat-widget";

export default function TicketDetailPage({ params }) {
  return (
    <div>
      {/* Ticket content */}
      <ChatWidget
        tenantId={tenantId}
        ticketId={params.id} // Context for this ticket
      />
    </div>
  );
}
```

---

## 5. Styling Customization

### RTL Support (Arabic)

```typescript
// Add RTL classes
<div className={cn(
  'flex gap-3',
  isUser && 'flex-row-reverse',
  'rtl:flex-row-reverse' // RTL support
)}>
```

### Custom Colors

```typescript
// Use your theme colors
className = "bg-primary text-primary-foreground";

// Or custom brand colors
className = "bg-[#0066CC] text-white";
```

### Mobile Responsive

```typescript
// Full screen on mobile
<div className="w-[380px] h-[500px] sm:w-[380px] sm:h-[500px]
               w-full h-full sm:rounded-lg rounded-none">
```

---

## Features Included

### Original Features ✅

- Floating chat bubble
- Expandable chat window
- Real-time message display
- Source citations from KB
- Loading states
- Session persistence
- Ticket context support
- Keyboard shortcuts (Enter to send)
- Auto-scroll to latest message
- Mobile responsive

### New Enhancements (Dec 2025) ✅

| Feature                 | File                                   |
| ----------------------- | -------------------------------------- |
| **Streaming Responses** | `api/chat/rag/stream/route.ts`         |
| **Markdown Rendering**  | `chat-message.tsx`                     |
| **Syntax Highlighting** | Uses `react-syntax-highlighter`        |
| **Message Feedback**    | 👍/👎 buttons with `api/chat/feedback` |
| **Suggested Questions** | `suggestion-chips.tsx`                 |
| **Typing Indicator**    | `typing-indicator.tsx`                 |
| **Talk to Human**       | Handoff with `api/chat/handoff`        |
| **Create Ticket**       | `create-ticket-dialog.tsx`             |
| **File Attachments**    | `file-upload.tsx`                      |
| **Sound Notifications** | Toggle in widget header                |

### Dependencies Added

```bash
npm install react-markdown remark-gfm react-syntax-highlighter @radix-ui/react-tooltip
npm install -D @types/react-syntax-highlighter
```

---

## 📁 Current Component Structure

```
apps/admin/components/chat/
├── chat-widget.tsx         # Main widget (streaming, handoff, tickets)
├── chat-message.tsx        # Markdown rendering + feedback
├── typing-indicator.tsx    # Animated dots
├── suggestion-chips.tsx    # Clickable questions
├── file-upload.tsx         # Attachments
├── create-ticket-dialog.tsx # Create ticket from chat
└── agent-kb-search.tsx     # Agent KB search panel
```

---

**Next:** [07_DEPLOYMENT.md](./07_DEPLOYMENT.md) - Deployment and testing guide
