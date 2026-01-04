# AI Chatbot Enhancement Tracker

> **Feature:** AI-Powered Support Chatbot with Automatic Ticket Creation
> **Status:** ✅ Core Implementation Complete
> **Last Updated:** 2026-01-03

---

## Current Implementation Summary

### What's Working ✅

- RAG-based chat with knowledge base search
- Category-aware AI responses
- AI analyzes conversations and suggests tickets
- Ticket preview card with create/cancel actions
- Session management and message history
- Streaming responses via SSE
- Human handoff request
- Manual ticket creation dialog

### Architecture

```
Frontend (chat-widget.tsx)
    ↓ SSE Stream
API Route (/api/chat/rag/stream)
    ↓ invoke
Edge Function (ai-chat-rag)
    ↓ RPC calls
Database (chat_sessions, chat_messages, ticket_categories, etc.)
```

---

## Enhancement Categories

### 🔴 Priority 1: Critical Improvements ✅ COMPLETED

| ID    | Task                                                                                     | Status  | Complexity | Notes                                   |
| ----- | ---------------------------------------------------------------------------------------- | ------- | ---------- | --------------------------------------- |
| P1-01 | **Editable Ticket Preview** - Allow customer to edit subject/description before creation | ✅ Done | Medium     | Edit button, inline editing, validation |
| P1-02 | **Error Recovery** - Retry logic for Gemini API failures with exponential backoff        | ✅ Done | Medium     | fetchWithRetry with 3 attempts          |
| P1-03 | **Input Validation** - Sanitize and validate all user inputs                             | ✅ Done | Low        | Client + server-side validation         |
| P1-04 | **Session Persistence** - Store sessionId in localStorage to resume conversations        | ✅ Done | Low        | Auto-restore + New Conversation button  |
| P1-05 | **Loading States** - Better feedback during ticket creation                              | ✅ Done | Low        | Character counter, status text, spinner |

### 🟠 Priority 2: Robustness & Edge Cases ✅ COMPLETED

| ID    | Task                                                                         | Status  | Complexity | Notes                                        |
| ----- | ---------------------------------------------------------------------------- | ------- | ---------- | -------------------------------------------- |
| P2-01 | **Empty Categories Handling** - Graceful fallback when no categories exist   | ✅ Done | Low        | Fallback message + skip ticket analysis      |
| P2-02 | **Long Message Handling** - Truncate/summarize very long user messages       | ✅ Done | Medium     | truncateMessage() + limits per message       |
| P2-03 | **Network Failure Recovery** - Offline detection and reconnection logic      | ✅ Done | Medium     | Online/offline events + retry logic          |
| P2-04 | **Session Timeout Handling** - Detect expired sessions and recreate          | ✅ Done | Medium     | Session validation + auto-recreate           |
| P2-05 | **Duplicate Ticket Detection** - Check if similar ticket already exists      | ✅ Done | High       | RPC similarity check, blocks <2hr duplicates |
| P2-06 | **Rate Limiting** - Prevent abuse with request throttling                    | ✅ Done | Medium     | Frontend (10/min) + Edge function (20/min)   |
| P2-07 | **Message Length Limits** - Cap input length with character counter          | ✅ Done | Low        | Done in P1-05                                |
| P2-08 | **Conversation Summarization** - Summarize long conversations to fit context | ✅ Done | High       | Auto-summarize when >6 messages, cached 5min |

### 🟡 Priority 3: Context Preservation ✅ COMPLETED

| ID    | Task                                                                                      | Status  | Complexity | Notes                                   |
| ----- | ----------------------------------------------------------------------------------------- | ------- | ---------- | --------------------------------------- |
| P3-01 | **Smart Context Window** - Prioritize recent + relevant messages                          | ✅ Done | High       | Embedding-based relevance scoring       |
| P3-02 | **Entity Extraction** - Track mentioned room numbers, names, dates                        | ✅ Done | High       | Pattern-based extraction, 30min cache   |
| P3-03 | **Conversation State Machine** - Track conversation phase (greeting, problem, resolution) | ✅ Done | High       | 7 phases, pattern-based, 30min TTL      |
| P3-04 | **Customer Profile Context** - Include customer's previous tickets in context             | ✅ Done | Medium     | RPC + 10min cache, shows last 5 tickets |
| P3-05 | **Multi-turn Problem Refinement** - Remember and refine problem details                   | ✅ Done | Medium     | Tracks clarifications, severity, timing |

### 🟢 Priority 4: UI/UX Improvements (10/25 COMPLETED)

| ID    | Task                                                                         | Status     | Complexity | Notes                                        |
| ----- | ---------------------------------------------------------------------------- | ---------- | ---------- | -------------------------------------------- |
| P4-01 | **Smooth Animations** - Add transitions for card appearance                  | ✅ Done    | Low        | Tailwind animate-in, slide-in                |
| P4-02 | **Mobile Optimization** - Better touch targets and responsive layout         | ✅ Done    | Medium     | Full-screen on mobile, positioned on desktop |
| P4-03 | **Keyboard Shortcuts** - Escape to close, Ctrl+Shift+C to toggle             | ✅ Done    | Low        | Global keyboard listeners                    |
| P4-04 | **Message Timestamps** - Show relative time for each message                 | ✅ Done    | Low        | Arabic relative time + tooltip               |
| P4-05 | **Typing Indicator Improvement** - Show "جاري التحليل..." status text        | ✅ Done    | Low        | Already implemented in P1-05                 |
| P4-06 | **Quick Action Buttons** - Predefined actions below messages                 | ⬜ Pending | Medium     | DEFERRED - "Create Ticket", "Talk to Human"  |
| P4-07 | **Message Copy** - Click to copy message content                             | ✅ Done    | Low        | Copy button with confirmation                |
| P4-08 | **Dark Mode Support** - Proper theming for dark mode                         | ✅ Done    | Low        | Already supported via Tailwind               |
| P4-09 | **Accessibility (a11y)** - Screen reader support, ARIA labels                | ⬜ Pending | Medium     | DEFERRED - Compliance requirement            |
| P4-10 | **File Attachment Support** - Allow attaching images/files to chat           | ⬜ Pending | High       | DEFERRED - Upload to storage                 |
| P4-11 | **Rich Message Formatting** - Support for lists, bold, links in AI responses | ✅ Done    | Low        | Already uses ReactMarkdown + GFM             |
| P4-12 | **Minimized State** - Show unread count when minimized                       | ✅ Done    | Medium     | Red badge with count (9+ max)                |
| P4-13 | **Language Toggle** - Switch between AR/EN in chat                           | ⬜ Pending | Medium     | DEFERRED - Bilingual support                 |
| P4-14 | **Message Reactions** - Quick emoji reactions to AI responses                | ⬜ Pending | Low        | 👍👎😊 quick feedback                        |
| P4-15 | **Chat History Search** - Search through previous messages                   | ⬜ Pending | Medium     | Filter/find in conversation                  |
| P4-16 | **Expandable Messages** - Collapse/expand long AI responses                  | ⬜ Pending | Low        | Show "Read more" for long messages           |
| P4-17 | **Voice Input** - Speech-to-text for message input                           | ⬜ Pending | High       | Web Speech API                               |
| P4-18 | **Message Threading** - Reply to specific messages                           | ⬜ Pending | High       | Visual thread indicators                     |
| P4-19 | **Persistent Position** - Remember chat window position                      | ⬜ Pending | Low        | localStorage for position                    |
| P4-20 | **Image Preview** - Preview images in chat (from KB articles)                | ⬜ Pending | Medium     | Lightbox component                           |
| P4-21 | **Connection Status** - Show real-time connection indicator                  | ⬜ Pending | Low        | Green/red dot for online/offline             |
| P4-22 | **Welcome Animation** - Animated greeting on first open                      | ⬜ Pending | Low        | Engaging first impression                    |
| P4-23 | **Satisfaction Survey** - Quick rating after resolution                      | ⬜ Pending | Medium     | 1-5 stars or emoji scale                     |
| P4-24 | **Chat Bubble Customization** - Allow tenant to customize colors             | ⬜ Pending | Medium     | Tenant settings integration                  |
| P4-25 | **Smart Suggestions** - Show contextual quick replies based on conversation  | ⬜ Pending | High       | AI-generated quick actions                   |

### 🔵 Priority 5: Advanced Features (1/10 COMPLETED)

| ID    | Task                                                                   | Status     | Complexity | Notes                                         | Progress |
| ----- | ---------------------------------------------------------------------- | ---------- | ---------- | --------------------------------------------- | -------- |
| P5-01 | **Sentiment Analysis** - Detect frustrated/angry customers             | ⬜ Pending | Medium     | Escalate priority                             | 0%       |
| P5-02 | **Proactive Suggestions** - AI suggests actions based on context       | ⬜ Pending | High       | Smart recommendations                         | 0%       |
| P5-03 | **Multi-Problem Detection** - Detect when customer has multiple issues | ✅ Done    | High       | 7 categories, keyword-based, confidence score | 100%     |
| P5-04 | **Urgency Detection** - Identify emergency situations                  | ⬜ Pending | Medium     | Auto-escalate                                 | 0%       |
| P5-05 | **Follow-up Scheduling** - AI offers to schedule follow-up             | ⬜ Pending | High       | Calendar integration                          | 0%       |
| P5-06 | **Knowledge Gap Detection** - Log questions AI couldn't answer         | ⬜ Pending | Medium     | Improve KB                                    | 0%       |
| P5-07 | **Conversation Analytics** - Track resolution rates, satisfaction      | ⬜ Pending | Medium     | Dashboard metrics                             | 0%       |
| P5-08 | **A/B Testing Framework** - Test different AI prompts                  | ⬜ Pending | High       | Optimization                                  | 0%       |
| P5-09 | **Canned Responses** - Quick replies for common scenarios              | ⬜ Pending | Medium     | Agent efficiency                              | 0%       |
| P5-10 | **Chat Export** - Download conversation transcript                     | ⬜ Pending | Low        | Customer request                              |

### ⚪ Priority 6: Performance & Security (4/7 COMPLETED)

| ID    | Task                                                            | Status     | Complexity | Notes                               | Progress |
| ----- | --------------------------------------------------------------- | ---------- | ---------- | ----------------------------------- | -------- |
| P6-01 | **Category Caching** - Cache categories to reduce RPC calls     | ✅ Done    | Low        | 15min TTL, stale-on-error fallback  |
| P6-02 | **Optimistic UI Updates** - Show message before server confirms | ✅ Done    | Medium     | Status: sending/sent/error + retry  |
| P6-03 | **Connection Pooling** - Reuse Supabase connections             | ⬜ Pending | Medium     | Edge function optimization          | 0%       |
| P6-04 | **Request Deduplication** - Prevent double submissions          | ✅ Done    | Low        | Debounce 300ms + 5s duplicate check |
| P6-05 | **XSS Prevention** - Sanitize AI responses before render        | ⬜ Pending | Medium     | Security critical                   | 0%       |
| P6-06 | **Audit Logging** - Log all ticket creations with AI metadata   | ⬜ Pending | Low        | Compliance                          | 0%       |
| P6-07 | **API Key Rotation** - Support for rotating Gemini API keys     | ✅ Done    | Medium     | 2 keys, round-robin, 5min cooldown  |

---

## Implementation Phases

### Phase 1: Stability (Week 1-2)

Focus: Make the feature rock-solid

- P1-01 to P1-05
- P2-01 to P2-04
- P6-04, P6-05

### Phase 2: UX Polish (Week 3-4)

Focus: Improve customer experience

- P4-01 to P4-08
- P2-07
- P3-05

### Phase 3: Intelligence (Week 5-6)

Focus: Make AI smarter

- P3-01 to P3-04
- P5-01, P5-04
- P2-08

### Phase 4: Advanced (Week 7-8)

Focus: Power features

- P4-09 to P4-13
- P5-02 to P5-10
- P2-05, P2-06

---

## Detailed Task Specifications

### P1-01: Editable Ticket Preview

**Current State:**

- `TicketPreviewCard` shows read-only subject and description
- Customer can only Create or Cancel

**Enhancement:**

```tsx
// Add edit mode to TicketPreviewCard
const [isEditing, setIsEditing] = useState(false)
const [editedSubject, setEditedSubject] = useState(suggestion.subject)
const [editedDescription, setEditedDescription] = useState(suggestion.description)

// Add Edit button and inline editing
{isEditing ? (
  <Input value={editedSubject} onChange={...} />
) : (
  <p>{suggestion.subject}</p>
)}
```

**Files to Modify:**

- `apps/admin/components/chat/ticket-preview-card.tsx`

---

### P1-02: Error Recovery with Retry

**Current State:**

- Single attempt to Gemini API
- Generic error message on failure

**Enhancement:**

```typescript
// Add retry logic with exponential backoff
async function callGeminiWithRetry(body: any, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await fetch(GEMINI_URL, { body });
      if (response.ok) return response;
      if (response.status >= 500) {
        await sleep(Math.pow(2, i) * 1000); // 1s, 2s, 4s
        continue;
      }
      throw new Error(`Gemini error: ${response.status}`);
    } catch (e) {
      if (i === maxRetries - 1) throw e;
    }
  }
}
```

**Files to Modify:**

- `supabase/functions/ai-chat-rag/index.ts`

---

### P1-04: Session Persistence

**Current State:**

- sessionId stored in React state only
- Lost on page refresh or tab close

**Enhancement:**

```typescript
// Load session from localStorage on mount
useEffect(() => {
  const savedSession = localStorage.getItem("chat-session-id");
  if (savedSession) {
    setSessionId(savedSession);
    // Optionally load previous messages
    loadChatHistory(savedSession);
  }
}, []);

// Save session when created
if (newSessionId && !sessionId) {
  setSessionId(newSessionId);
  localStorage.setItem("chat-session-id", newSessionId);
}
```

**Files to Modify:**

- `apps/admin/components/chat/chat-widget.tsx`

---

### P2-05: Duplicate Ticket Detection

**New RPC Function:**

```sql
CREATE FUNCTION check_similar_tickets(
  p_tenant_id UUID,
  p_user_id UUID,
  p_subject TEXT,
  p_category_id UUID,
  p_hours_back INTEGER DEFAULT 24
) RETURNS TABLE(ticket_id UUID, similarity FLOAT, subject TEXT)
```

**Edge Function Enhancement:**

- Before suggesting ticket, check for recent similar tickets
- Include in response: `existing_similar_tickets: []`

---

### P3-02: Entity Extraction

**Enhancement to AI Prompt:**

```typescript
const entityExtractionPrompt = `
Also extract and track these entities from the conversation:
- room_number: string | null
- customer_name: string | null
- date_mentioned: string | null
- location: string | null
- urgency_indicators: string[]

Return in ticket_suggestion as 'extracted_entities'
`;
```

**Store in Session Metadata:**

```sql
ALTER TABLE chat_sessions ADD COLUMN extracted_entities JSONB;
```

---

### P4-06: Quick Action Buttons

**New Component:**

```tsx
interface QuickAction {
  id: string;
  label: string;
  icon: LucideIcon;
  action: () => void;
}

function QuickActions({ actions }: { actions: QuickAction[] }) {
  return (
    <div className="flex gap-2 mt-2">
      {actions.map((action) => (
        <Button
          key={action.id}
          variant="outline"
          size="sm"
          onClick={action.action}
        >
          <action.icon className="h-3 w-3 mr-1" />
          {action.label}
        </Button>
      ))}
    </div>
  );
}
```

**Usage:**

- Show after AI identifies a problem
- Actions: "Create Ticket", "Talk to Human", "Not My Issue"

---

### P5-01: Sentiment Analysis

**Enhancement to analyzeForTicket:**

```typescript
interface TicketSuggestion {
  // ... existing fields
  sentiment: "positive" | "neutral" | "frustrated" | "angry";
  sentiment_indicators: string[];
  recommended_priority_boost: boolean;
}
```

**Auto-escalate:**

- If sentiment is 'angry' or 'frustrated', boost priority
- Alert support team immediately

---

## Testing Checklist

### Functional Tests

- [ ] Create ticket from AI suggestion
- [ ] Edit ticket before creation
- [ ] Cancel ticket suggestion
- [ ] Resume conversation after page refresh
- [ ] Handle very long messages
- [ ] Handle special characters (Arabic, emojis)
- [ ] Handle no categories scenario
- [ ] Handle API timeout
- [ ] Handle network disconnect

### Edge Case Tests

- [ ] Empty message submission
- [ ] Rapid message sending (spam)
- [ ] Session expired mid-conversation
- [ ] Category deleted during conversation
- [ ] Concurrent tab sessions
- [ ] Very slow network (3G simulation)

### Accessibility Tests

- [ ] Screen reader navigation
- [ ] Keyboard-only operation
- [ ] High contrast mode
- [ ] Text scaling (200%)

---

## Metrics to Track

| Metric                       | Target | Current |
| ---------------------------- | ------ | ------- |
| Ticket creation success rate | >95%   | TBD     |
| AI category accuracy         | >85%   | TBD     |
| Avg time to ticket creation  | <2 min | TBD     |
| Customer satisfaction (CSAT) | >4.0/5 | TBD     |
| Session completion rate      | >70%   | TBD     |
| Handoff escalation rate      | <20%   | TBD     |

---

## Notes & Decisions

### 2026-01-03

- Core implementation complete
- Fixed ambiguous `id` column in `get_chat_history` RPC
- Reduced category context size to preserve conversation history
- Increased history limit from 10 to 20 messages

### Open Questions

1. Should we show ticket preview automatically or only when user asks?
2. What confidence threshold for showing ticket preview? (Currently 60%)
3. Should canceled suggestions be logged for analytics?
4. Multi-language: Should AI detect language or follow user preference?

---

## Quick Commands

```bash
# Deploy edge function
supabase functions deploy ai-chat-rag

# Run migration
supabase db push

# View edge function logs
supabase functions logs ai-chat-rag --tail

# Test locally
supabase functions serve ai-chat-rag
```
