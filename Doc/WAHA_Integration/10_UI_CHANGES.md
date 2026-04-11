# 10 — UI Changes

> Admin panel UI updates required for full WAHA feature support.

---

## 1. WhatsApp Config Dialog (`whatsapp-config-dialog.tsx`)

### 1.1 WAHA Engine Selector

Add engine selection (NOWEB/WEBJS/GOWS) to the WAHA settings section:

```tsx
{
  /* Engine Selection — under WAHA Config section */
}
{
  config.provider_type === "waha" && (
    <div className="space-y-2">
      <Label>محرك WAHA</Label>
      <Select
        value={config.config.waha_engine || "NOWEB"}
        onValueChange={(value) =>
          setConfig({
            ...config,
            config: { ...config.config, waha_engine: value },
          })
        }
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="NOWEB">NOWEB (موصى به — الأخف)</SelectItem>
          <SelectItem value="WEBJS">WEBJS (أقل خطر حظر)</SelectItem>
          <SelectItem value="GOWS">GOWS (أداء عالي)</SelectItem>
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        NOWEB: الأخف والأكثر ميزات. WEBJS: يحاكي المتصفح (أقل حظر).
      </p>
    </div>
  );
}
```

### 1.2 Webhook URL Display

Show the auto-generated webhook URL for reference:

```tsx
{
  config.provider_type === "waha" && config.is_enabled && (
    <div className="space-y-2">
      <Label>عنوان Webhook (تلقائي)</Label>
      <div className="flex gap-2">
        <Input
          dir="ltr"
          readOnly
          value={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/whatsapp-webhook`}
          className="text-xs bg-muted"
        />
        <Button
          variant="outline"
          size="icon"
          onClick={() => {
            navigator.clipboard.writeText(
              `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/whatsapp-webhook`,
            );
            toast({ title: "تم النسخ" });
          }}
        >
          <Copy className="h-4 w-4" />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        يتم تعيين هذا العنوان تلقائيًا عند بدء الجلسة
      </p>
    </div>
  );
}
```

### 1.3 WAHA Server Health Display

In the Status tab, show WAHA server health:

```tsx
{
  /* WAHA Server Health */
}
{
  sessionStatus?.providerType === "waha" && (
    <div className="p-3 bg-muted/50 rounded-lg space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">حالة خادم WAHA</span>
        <Badge variant={wahaHealth ? "default" : "destructive"}>
          {wahaHealth ? "متصل" : "غير متصل"}
        </Badge>
      </div>
      {wahaVersion && (
        <p className="text-xs text-muted-foreground">
          الإصدار: <span dir="ltr">{wahaVersion}</span>
        </p>
      )}
    </div>
  );
}
```

### 1.4 Humanization Settings

Add humanization toggle and delay configuration:

```tsx
{
  config.provider_type === "waha" && (
    <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
      <div className="flex items-center justify-between">
        <div>
          <Label>تفعيل المحاكاة البشرية</Label>
          <p className="text-xs text-muted-foreground">
            محاكاة سلوك بشري (قراءة + كتابة) لتقليل خطر الحظر
          </p>
        </div>
        <Switch
          checked={config.config.waha_humanization_enabled !== false}
          onCheckedChange={(checked) =>
            setConfig({
              ...config,
              config: { ...config.config, waha_humanization_enabled: checked },
            })
          }
        />
      </div>

      <div className="flex items-center justify-between">
        <div>
          <Label>رفض المكالمات تلقائيًا</Label>
          <p className="text-xs text-muted-foreground">
            رفض المكالمات الواردة تلقائيًا (البوت لا يجيب على المكالمات)
          </p>
        </div>
        <Switch
          checked={config.config.waha_auto_reject_calls === true}
          onCheckedChange={(checked) =>
            setConfig({
              ...config,
              config: { ...config.config, waha_auto_reject_calls: checked },
            })
          }
        />
      </div>
    </div>
  );
}
```

### 1.5 Session Logout Button

Add logout option to `whatsapp-session-controls.tsx`:

```tsx
{
  /* Logout Button (WAHA only) — different from Stop */
}
<Button
  variant="outline"
  size="sm"
  onClick={() => handleAction("logout")}
  disabled={isLoading || !isConnected}
>
  {actionLoading === "logout" ? (
    <Loader2 className="h-4 w-4 ms-2 animate-spin" />
  ) : (
    <LogOut className="h-4 w-4 ms-2" />
  )}
  تسجيل الخروج
</Button>;
```

---

## 2. Conversation Panel — Media Message Rendering

### 2.1 `whatsapp-conversation-panel.tsx`

Update the `MessageBubble` component to render media:

```tsx
function MessageBubble({ message }: { message: WhatsAppMessage }) {
  const isOutgoing = message.role === "assistant" || message.role === "agent";
  const media = message.metadata as {
    media_type?: string;
    media_url?: string;
    media_mime_type?: string;
    media_filename?: string;
    media_caption?: string;
  } | null;

  return (
    <div className={cn(/* existing classes */)}>
      {/* Avatar — existing */}

      <div className={cn(/* existing bubble classes */)}>
        {/* Media content */}
        {media?.media_type && media?.media_url && (
          <div className="mb-1">
            {media.media_type === "image" && (
              <img
                src={media.media_url}
                alt={media.media_caption || "Image"}
                className="rounded max-w-[240px] max-h-[240px] object-cover cursor-pointer"
                onClick={() => window.open(media.media_url, "_blank")}
              />
            )}
            {media.media_type === "video" && (
              <video
                src={media.media_url}
                controls
                className="rounded max-w-[240px] max-h-[180px]"
              />
            )}
            {(media.media_type === "audio" || media.media_type === "voice") && (
              <audio src={media.media_url} controls className="max-w-[220px]" />
            )}
            {media.media_type === "document" && (
              <a
                href={media.media_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 p-2 bg-background/50 rounded text-xs hover:underline"
              >
                <FileText className="h-4 w-4" />
                <span>{media.media_filename || "Document"}</span>
                <Download className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {/* Text content — existing */}
        <p className="whitespace-pre-wrap break-words">{message.content}</p>

        {/* Timestamp + delivery status — existing */}
      </div>
    </div>
  );
}
```

### 2.2 Media Send Input

Add media attachment capability to the input area:

```tsx
{/* Input Area */}
<div className="flex-shrink-0 p-4 border-t">
  <div className="flex gap-2 items-end">
    {/* Attachment Button */}
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="shrink-0">
          <Paperclip className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" dir="rtl">
        <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
          <ImageIcon className="h-4 w-4 me-2" />
          صورة
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => docInputRef.current?.click()}>
          <FileText className="h-4 w-4 me-2" />
          مستند
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => videoInputRef.current?.click()}>
          <Video className="h-4 w-4 me-2" />
          فيديو
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

    {/* Text Input — existing */}
    <Input ... />
    <Button ... />
  </div>

  {/* Hidden file inputs */}
  <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleImageSelect} />
  <input ref={docInputRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" hidden onChange={handleDocSelect} />
  <input ref={videoInputRef} type="file" accept="video/*" hidden onChange={handleVideoSelect} />

  {/* Media preview before send */}
  {pendingMedia && (
    <div className="mt-2 flex items-center gap-2 p-2 bg-muted rounded-lg">
      {pendingMedia.type === 'image' && (
        <img src={pendingMedia.preview} className="h-12 w-12 rounded object-cover" />
      )}
      {pendingMedia.type !== 'image' && (
        <FileText className="h-8 w-8 text-muted-foreground" />
      )}
      <span className="text-xs flex-1 truncate">{pendingMedia.name}</span>
      <Button variant="ghost" size="icon" onClick={() => setPendingMedia(null)}>
        <X className="h-3 w-3" />
      </Button>
    </div>
  )}
</div>
```

---

## 3. Manager AI Conversations Page

### 3.1 Provider-Aware Messaging Window

In `manager-ai-conversations/page.tsx`, make the messaging window indicator provider-aware:

```tsx
// Fetch provider type along with conversation detail
// The get_conversation_detail RPC should return provider_type

// In the chat detail section:
{
  conv.provider_type !== "waha" && (
    <MessagingWindowIndicator
      lastUserMessageAt={selectedConversation.last_user_message_at}
      windowHours={selectedConversation.window_hours}
      windowExpiresAt={selectedConversation.window_expires_at}
    />
  );
}

// For WAHA, show a "free messaging" indicator instead:
{
  conv.provider_type === "waha" && (
    <Badge
      variant="outline"
      className="text-[10px] gap-1 bg-success/10 border-success/30"
    >
      <Wifi className="h-3 w-3" />
      WAHA — إرسال حر
    </Badge>
  );
}
```

### 3.2 Template Picker — Provider-Aware

Skip template requirement for WAHA when window is "closed":

```tsx
// In the reply/send section:
const needsTemplate = !conv.window_open && conv.provider_type !== 'waha'

{needsTemplate ? (
  <TemplatePicker ... />
) : (
  // Regular text input for WAHA (always) or Meta (within window)
  <Textarea ... />
)}
```

### 3.3 Media Message Rendering in Chat Bubbles

Same media rendering logic as conversation panel (Section 2.1 above), applied to the message bubbles in the AI conversations page.

### 3.4 Reaction Display

Show reactions under messages:

```tsx
{
  /* After message bubble content */
}
{
  message.metadata?.reactions?.length > 0 && (
    <div className="flex gap-0.5 mt-0.5">
      {message.metadata.reactions.map((r, i) => (
        <span key={i} className="text-xs bg-muted rounded-full px-1.5 py-0.5">
          {r.emoji}
        </span>
      ))}
    </div>
  );
}
```

---

## 4. Broadcasts Page

### 4.1 Provider-Aware Template Validation

In `manager-broadcasts/new/page.tsx`, adjust template requirement:

```tsx
// When creating a broadcast with WAHA channel:
// - Templates are optional (WAHA can send free-form)
// - Show info message explaining this

{
  selectedChannels.includes("whatsapp") && providerType === "waha" && (
    <Alert>
      <Info className="h-4 w-4" />
      <AlertDescription className="text-xs">
        WAHA يسمح بإرسال رسائل حرة بدون قوالب. القوالب اختيارية.
      </AlertDescription>
    </Alert>
  );
}
```

### 4.2 WAHA Broadcast Options

Add WAHA-specific options when creating a broadcast:

```tsx
{
  providerType === "waha" && (
    <div className="space-y-3 border p-3 rounded-lg">
      <h4 className="text-sm font-medium">خيارات WAHA</h4>

      <div className="flex items-center justify-between">
        <Label className="text-xs">التحقق من الأرقام قبل الإرسال</Label>
        <Switch
          checked={wahaOptions.phoneVerification}
          onCheckedChange={(v) =>
            setWahaOptions((prev) => ({ ...prev, phoneVerification: v }))
          }
        />
      </div>

      <div className="flex items-center justify-between">
        <Label className="text-xs">تفعيل المحاكاة البشرية</Label>
        <Switch
          checked={wahaOptions.humanization}
          onCheckedChange={(v) =>
            setWahaOptions((prev) => ({ ...prev, humanization: v }))
          }
        />
      </div>

      <div className="space-y-1">
        <Label className="text-xs">التأخير بين الرسائل (ثواني)</Label>
        <div className="flex gap-2 items-center">
          <Input
            type="number"
            min={3}
            max={30}
            value={wahaOptions.delayMin}
            onChange={(e) =>
              setWahaOptions((prev) => ({ ...prev, delayMin: +e.target.value }))
            }
            className="w-20"
          />
          <span className="text-xs text-muted-foreground">إلى</span>
          <Input
            type="number"
            min={5}
            max={60}
            value={wahaOptions.delayMax}
            onChange={(e) =>
              setWahaOptions((prev) => ({ ...prev, delayMax: +e.target.value }))
            }
            className="w-20"
          />
        </div>
      </div>
    </div>
  );
}
```

---

## 5. New: Provider Feature Hook

Create a reusable hook for provider-aware UI rendering:

### `apps/admin/lib/hooks/use-whatsapp-provider.ts`

```typescript
"use client";

import { useMemo } from "react";

export type ProviderType = "waha" | "meta_cloud" | "twilio";

export interface ProviderFeatures {
  textMessages: boolean;
  templateMessages: boolean;
  mediaMessages: boolean;
  sessionManagement: boolean;
  qrCodeAuth: boolean;
  messagingWindow: boolean;
  presenceControl: boolean;
  reactionSupport: boolean;
  interactiveMessages: boolean;
  labelsSupport: boolean;
  healthCheck: boolean;
}

const FEATURES: Record<ProviderType, ProviderFeatures> = {
  waha: {
    textMessages: true,
    templateMessages: false,
    mediaMessages: true,
    sessionManagement: true,
    qrCodeAuth: true,
    messagingWindow: false,
    presenceControl: true,
    reactionSupport: true,
    interactiveMessages: true,
    labelsSupport: true,
    healthCheck: true,
  },
  meta_cloud: {
    textMessages: true,
    templateMessages: true,
    mediaMessages: true,
    sessionManagement: false,
    qrCodeAuth: false,
    messagingWindow: true,
    presenceControl: false,
    reactionSupport: false,
    interactiveMessages: false,
    labelsSupport: false,
    healthCheck: false,
  },
  twilio: {
    textMessages: true,
    templateMessages: true,
    mediaMessages: true,
    sessionManagement: false,
    qrCodeAuth: false,
    messagingWindow: true,
    presenceControl: false,
    reactionSupport: false,
    interactiveMessages: false,
    labelsSupport: false,
    healthCheck: false,
  },
};

export function useWhatsAppProviderFeatures(
  providerType: string | undefined | null,
): ProviderFeatures {
  return useMemo(() => {
    const type = (providerType || "waha") as ProviderType;
    return FEATURES[type] || FEATURES.waha;
  }, [providerType]);
}
```

**Usage in components:**

```tsx
const features = useWhatsAppProviderFeatures(channelConfig?.provider_type)

{features.sessionManagement && <WhatsAppSessionControls ... />}
{features.messagingWindow && <MessagingWindowIndicator ... />}
{features.mediaMessages && <MediaAttachmentButton ... />}
```

---

## 6. Monitoring Dashboard (Phase 4)

> Full spec: `12_MONITORING_DASHBOARD.md`

A dedicated manager page at `/manager-whatsapp-monitoring` provides real-time visibility into compliance status, ban risk, health, and alerts. This is covered in full detail in `12_MONITORING_DASHBOARD.md` and is summarized here for cross-reference.

### Key UI additions:

- **New page:** `app/(manager)/manager-whatsapp-monitoring/page.tsx` — 4-tab dashboard
- **~25 new components** — score bar, category charts, ban trigger checklist, warmup tracker, health cards, alert panels
- **Sidebar link:** Add "مراقبة واتساب" with alert badge to `components/layout/sidebar.tsx`
- **Real-time:** Supabase Realtime subscriptions for live alert and health updates

### Sidebar Integration

```tsx
// In sidebar nav items for manager role:
{
    title: 'مراقبة واتساب',
    href: '/manager-whatsapp-monitoring',
    icon: Shield,  // from lucide-react
    badge: unacknowledgedAlerts > 0 ? unacknowledgedAlerts : undefined,
    badgeVariant: 'destructive',
}
```

---

## 7. Summary of New/Modified UI Files

### Phase 0-3 (WAHA Features)

| File                                                                             | Action | Description                                                 |
| -------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------- |
| `components/whatsapp/whatsapp-config-dialog.tsx`                                 | Modify | Engine selector, webhook URL, health, humanization settings |
| `components/whatsapp/whatsapp-session-controls.tsx`                              | Modify | Add logout button                                           |
| `components/whatsapp/whatsapp-conversation-panel.tsx`                            | Modify | Media rendering, media send input                           |
| `app/(manager)/manager-ai-conversations/page.tsx`                                | Modify | Provider-aware window, media rendering, reactions           |
| `app/(manager)/manager-ai-conversations/components/MessagingWindowIndicator.tsx` | Modify | Provider-aware visibility                                   |
| `app/(manager)/manager-broadcasts/new/page.tsx`                                  | Modify | WAHA broadcast options, template optional                   |
| **NEW** `lib/hooks/use-whatsapp-provider.ts`                                     | Create | Provider feature flags hook                                 |

### Phase 4 (Compliance Engine + Monitoring Dashboard)

| File                                                                        | Action | Description                                   |
| --------------------------------------------------------------------------- | ------ | --------------------------------------------- |
| **NEW** `app/(manager)/manager-whatsapp-monitoring/page.tsx`                | Create | Main monitoring dashboard with 4 tabs         |
| **NEW** `app/(manager)/manager-whatsapp-monitoring/components/` (~25 files) | Create | Dashboard UI components                       |
| **NEW** `app/(manager)/manager-whatsapp-monitoring/hooks/` (4 files)        | Create | Custom data hooks                             |
| **NEW** `app/(manager)/manager-whatsapp-monitoring/lib/monitoring-types.ts` | Create | Shared types                                  |
| **NEW** `app/api/manager/whatsapp-monitoring/` (15 routes)                  | Create | Dashboard API endpoints                       |
| `components/layout/sidebar.tsx`                                             | Modify | Add "مراقبة واتساب" nav item with alert badge |

See `12_MONITORING_DASHBOARD.md` for full component tree, API route specs, and RPC requirements.
