# Unified Publishing Integration Guide

> **Feature:** Unified Publishing / Social Media Management  
> **Priority:** Medium  
> **Status:** New Feature (Requires Full Implementation)

---

## 1. Overview

Post content once and distribute across all platforms simultaneously:

- Facebook Page posts
- Instagram posts/stories
- WhatsApp Status
- Telegram Channel
- TikTok (future)

Additionally:

- Extract customer data from social media engagement
- Track post performance across platforms
- Schedule content in advance

---

## 2. Current State Analysis

### 2.1 What Already Exists

| Component            | Status      | Notes                    |
| -------------------- | ----------- | ------------------------ |
| Meta API Integration | ✅ Partial  | Messenger webhooks exist |
| WhatsApp Integration | ✅ Complete | Message sending ready    |
| Telegram             | ✅ Complete | Bot API needed           |
| Content Management   | 🔴 Missing  | No post storage          |

### 2.2 Platform API Requirements

| Platform  | API                 | Auth             | Key Features          |
| --------- | ------------------- | ---------------- | --------------------- |
| Facebook  | Graph API v18+      | Page Token       | Posts, photos, videos |
| Instagram | Graph API           | Business Account | Feed, Stories, Reels  |
| WhatsApp  | Status API          | Business Token   | Status updates        |
| Telegram  | Bot API             | Bot Token        | Channel posts         |
| TikTok    | Content Posting API | OAuth 2.0        | Video posts           |

---

## 3. Database Schema Design

### 3.1 New Tables

#### `social_accounts` Table

```sql
CREATE TABLE tenant_{name}.social_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Platform
  platform varchar(30) NOT NULL
    CHECK (platform IN ('facebook', 'instagram', 'whatsapp_status', 'telegram', 'tiktok')),

  -- Account Info
  account_id varchar(100) NOT NULL,       -- Platform-specific ID
  account_name varchar(200),
  account_username varchar(100),
  profile_picture_url text,

  -- Credentials (encrypted)
  access_token_encrypted text NOT NULL,
  refresh_token_encrypted text,
  token_expires_at timestamptz,

  -- Meta specific
  page_id varchar(50),
  instagram_business_account_id varchar(50),

  -- Telegram specific
  bot_token_encrypted text,
  channel_id varchar(50),

  -- Status
  is_active boolean DEFAULT true,
  is_verified boolean DEFAULT false,
  last_verified_at timestamptz,

  -- Stats (cached)
  followers_count integer,
  posts_count integer,
  last_sync_at timestamptz,

  connected_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),

  CONSTRAINT social_accounts_unique UNIQUE (platform, account_id)
);
```

#### `content_posts` Table

```sql
CREATE TABLE tenant_{name}.content_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Content
  title varchar(300),
  body text NOT NULL,                      -- Main text content

  -- Media
  media_type varchar(20) DEFAULT 'none'
    CHECK (media_type IN ('none', 'image', 'video', 'carousel', 'story')),
  media_urls jsonb DEFAULT '[]',           -- [{url, type, alt}]
  thumbnail_url text,

  -- Hashtags & Mentions
  hashtags text[] DEFAULT '{}',
  mentions text[] DEFAULT '{}',

  -- Link
  link_url text,
  link_preview jsonb,                      -- {title, description, image}

  -- Targeting
  target_platforms jsonb NOT NULL DEFAULT '["facebook"]'::jsonb,
  -- Per-platform customization
  platform_content jsonb DEFAULT '{}'::jsonb,
  -- {"instagram": {"body": "Different caption"}, "twitter": {...}}

  -- Scheduling
  schedule_type varchar(20) DEFAULT 'draft'
    CHECK (schedule_type IN ('draft', 'immediate', 'scheduled')),
  scheduled_at timestamptz,
  timezone varchar(50) DEFAULT 'Asia/Riyadh',

  -- Status
  status varchar(20) DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'publishing', 'published', 'partial', 'failed')),

  -- Publishing Results
  published_at timestamptz,
  publish_results jsonb DEFAULT '{}'::jsonb,
  -- {"facebook": {"post_id": "123", "status": "published"}}

  -- Metrics (aggregated)
  total_reach integer DEFAULT 0,
  total_engagement integer DEFAULT 0,
  total_clicks integer DEFAULT 0,

  created_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `content_post_platforms` Table

```sql
CREATE TABLE tenant_{name}.content_post_platforms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES content_posts(id) ON DELETE CASCADE,
  social_account_id uuid NOT NULL REFERENCES social_accounts(id),

  -- Platform-specific content (optional override)
  custom_body text,
  custom_hashtags text[],

  -- Publishing
  status varchar(20) DEFAULT 'pending'
    CHECK (status IN ('pending', 'publishing', 'published', 'failed', 'skipped')),
  external_post_id varchar(100),          -- Platform's post ID
  external_post_url text,                 -- Link to post

  published_at timestamptz,
  error_message text,

  -- Metrics (per platform)
  reach integer DEFAULT 0,
  impressions integer DEFAULT 0,
  likes integer DEFAULT 0,
  comments integer DEFAULT 0,
  shares integer DEFAULT 0,
  saves integer DEFAULT 0,
  clicks integer DEFAULT 0,

  metrics_updated_at timestamptz,

  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_post_platforms_post ON tenant_{name}.content_post_platforms(post_id);
```

#### `social_engagement` Table

```sql
CREATE TABLE tenant_{name}.social_engagement (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Source
  social_account_id uuid REFERENCES social_accounts(id),
  platform varchar(30) NOT NULL,
  post_platform_id uuid REFERENCES content_post_platforms(id),

  -- Engagement Type
  engagement_type varchar(30) NOT NULL
    CHECK (engagement_type IN ('like', 'comment', 'share', 'save', 'click', 'reaction', 'follow')),

  -- User Info (extracted from platform)
  external_user_id varchar(100),
  external_username varchar(100),
  external_name varchar(200),
  external_profile_url text,

  -- Matched Contact
  matched_user_id uuid REFERENCES users(id),
  whatsapp_contact_id uuid REFERENCES whatsapp_contacts(id),

  -- Content
  comment_text text,
  reaction_type varchar(20),             -- 'love', 'haha', 'wow', etc.

  -- Metadata
  engaged_at timestamptz NOT NULL,
  metadata jsonb DEFAULT '{}',

  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_engagement_account ON tenant_{name}.social_engagement(social_account_id);
CREATE INDEX idx_engagement_user ON tenant_{name}.social_engagement(matched_user_id);
```

#### `content_calendar` Table

```sql
CREATE TABLE tenant_{name}.content_calendar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Calendar Entry
  title varchar(200) NOT NULL,
  description text,

  -- Type
  entry_type varchar(20) DEFAULT 'post'
    CHECK (entry_type IN ('post', 'campaign', 'event', 'holiday', 'reminder')),

  -- Timing
  scheduled_date date NOT NULL,
  scheduled_time time,

  -- Linked Content
  post_id uuid REFERENCES content_posts(id),
  campaign_id uuid REFERENCES promotional_campaigns(id),

  -- Status
  status varchar(20) DEFAULT 'planned'
    CHECK (status IN ('planned', 'in_progress', 'completed', 'cancelled')),

  -- Visual
  color varchar(20) DEFAULT '#3B82F6',

  created_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_calendar_date ON tenant_{name}.content_calendar(scheduled_date);
```

---

## 4. API Design

### 4.1 New Edge Functions

```
supabase/functions/
├── social-publisher/           # Publish to platforms
│   └── index.ts
├── social-metrics/             # Fetch engagement metrics
│   └── index.ts
└── social-oauth/               # Handle OAuth flows
    └── index.ts
```

### 4.2 Admin API Routes

```
apps/admin/app/api/
├── social/
│   ├── accounts/
│   │   ├── route.ts              # List/add accounts
│   │   ├── [accountId]/
│   │   │   ├── route.ts          # Get/update account
│   │   │   └── verify/route.ts   # Verify connection
│   │   └── connect/
│   │       ├── facebook/route.ts
│   │       ├── instagram/route.ts
│   │       └── telegram/route.ts
│   ├── posts/
│   │   ├── route.ts              # List/create posts
│   │   ├── [postId]/
│   │   │   ├── route.ts          # Get/update post
│   │   │   ├── publish/route.ts  # Publish now
│   │   │   └── metrics/route.ts  # Get metrics
│   │   └── schedule/route.ts     # Schedule post
│   ├── calendar/
│   │   └── route.ts              # Calendar view
│   └── engagement/
│       ├── route.ts              # List engagement
│       └── [id]/match/route.ts   # Match to contact
```

### 4.3 Social Publisher Edge Function

```typescript
// supabase/functions/social-publisher/index.ts

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

serve(async (req: Request) => {
  const { postId, platforms } = await req.json();

  const results: Record<string, PublishResult> = {};

  for (const platform of platforms) {
    try {
      const account = await getSocialAccount(platform);

      switch (platform) {
        case "facebook":
          results.facebook = await publishToFacebook(account, post);
          break;
        case "instagram":
          results.instagram = await publishToInstagram(account, post);
          break;
        case "telegram":
          results.telegram = await publishToTelegram(account, post);
          break;
        case "whatsapp_status":
          results.whatsapp_status = await publishToWhatsAppStatus(
            account,
            post,
          );
          break;
      }
    } catch (error) {
      results[platform] = {
        status: "failed",
        error: error.message,
      };
    }
  }

  return new Response(JSON.stringify(results));
});

async function publishToFacebook(account: SocialAccount, post: ContentPost) {
  const url = `https://graph.facebook.com/v18.0/${account.page_id}/feed`;

  const params = new URLSearchParams({
    message: post.body,
    access_token: account.access_token,
  });

  if (post.link_url) {
    params.append("link", post.link_url);
  }

  const response = await fetch(url, {
    method: "POST",
    body: params,
  });

  const data = await response.json();

  if (data.error) {
    throw new Error(data.error.message);
  }

  return {
    status: "published",
    external_post_id: data.id,
    external_post_url: `https://facebook.com/${data.id}`,
  };
}

async function publishToInstagram(account: SocialAccount, post: ContentPost) {
  // Instagram requires a two-step process:
  // 1. Create media container
  // 2. Publish the container

  if (!post.media_urls?.length) {
    throw new Error("Instagram requires media (image or video)");
  }

  // Step 1: Create container
  const containerUrl = `https://graph.facebook.com/v18.0/${account.instagram_business_account_id}/media`;
  const containerParams = new URLSearchParams({
    image_url: post.media_urls[0].url,
    caption: post.body + "\n\n" + post.hashtags.map((h) => `#${h}`).join(" "),
    access_token: account.access_token,
  });

  const containerResponse = await fetch(containerUrl, {
    method: "POST",
    body: containerParams,
  });

  const container = await containerResponse.json();

  // Step 2: Publish
  const publishUrl = `https://graph.facebook.com/v18.0/${account.instagram_business_account_id}/media_publish`;
  const publishParams = new URLSearchParams({
    creation_id: container.id,
    access_token: account.access_token,
  });

  const publishResponse = await fetch(publishUrl, {
    method: "POST",
    body: publishParams,
  });

  const published = await publishResponse.json();

  return {
    status: "published",
    external_post_id: published.id,
    external_post_url: `https://instagram.com/p/${published.id}`,
  };
}

async function publishToTelegram(account: SocialAccount, post: ContentPost) {
  const url = `https://api.telegram.org/bot${account.bot_token}/sendMessage`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: account.channel_id,
      text: post.body,
      parse_mode: "Markdown",
      disable_web_page_preview: !post.link_url,
    }),
  });

  const data = await response.json();

  if (!data.ok) {
    throw new Error(data.description);
  }

  return {
    status: "published",
    external_post_id: String(data.result.message_id),
  };
}
```

---

## 5. UI Components

### 5.1 Admin Components

| Component               | Purpose                        |
| ----------------------- | ------------------------------ |
| `SocialAccountsManager` | Connect/manage social accounts |
| `AccountConnector`      | OAuth flow UI                  |
| `PostComposer`          | Create new post                |
| `MediaUploader`         | Upload images/videos           |
| `PlatformPreview`       | Preview post on each platform  |
| `ContentCalendar`       | Visual calendar view           |
| `PublishScheduler`      | Schedule posts                 |
| `EngagementFeed`        | View social engagement         |

### 5.2 Post Composer

```tsx
// components/social/PostComposer.tsx

export function PostComposer() {
  const [post, setPost] = useState<PostDraft>({
    body: "",
    media_type: "none",
    media_urls: [],
    target_platforms: ["facebook"],
    schedule_type: "draft",
  });

  return (
    <div className="grid grid-cols-2 gap-6">
      {/* Editor Column */}
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>المحتوى</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={post.body}
              onChange={(e) => setPost({ ...post, body: e.target.value })}
              placeholder="اكتب محتوى المنشور..."
              className="min-h-[200px] text-right"
              dir="rtl"
            />
            <div className="flex gap-2 mt-2">
              <span className="text-sm text-muted-foreground">
                {post.body.length} حرف
              </span>
              {post.body.length > 280 && (
                <span className="text-sm text-yellow-600">
                  ⚠️ تجاوز الحد لتويتر
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Media Upload */}
        <Card>
          <CardHeader>
            <CardTitle>الوسائط</CardTitle>
          </CardHeader>
          <CardContent>
            <MediaUploader
              value={post.media_urls}
              onChange={(media) => setPost({ ...post, media_urls: media })}
            />
          </CardContent>
        </Card>

        {/* Platform Selection */}
        <Card>
          <CardHeader>
            <CardTitle>المنصات</CardTitle>
          </CardHeader>
          <CardContent>
            <PlatformSelector
              value={post.target_platforms}
              onChange={(platforms) =>
                setPost({ ...post, target_platforms: platforms })
              }
            />
          </CardContent>
        </Card>
      </div>

      {/* Preview Column */}
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>معاينة</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="facebook">
              <TabsList>
                {post.target_platforms.map((p) => (
                  <TabsTrigger key={p} value={p}>
                    {getPlatformIcon(p)} {getPlatformName(p)}
                  </TabsTrigger>
                ))}
              </TabsList>
              {post.target_platforms.map((p) => (
                <TabsContent key={p} value={p}>
                  <PlatformPreview platform={p} post={post} />
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
```

### 5.3 Content Calendar

```tsx
// components/social/ContentCalendar.tsx

export function ContentCalendar() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const { data: entries } = useQuery(
    ["calendar", currentMonth],
    fetchCalendarEntries,
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold">
          {format(currentMonth, "MMMM yyyy", { locale: arSA })}
        </h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => addMonths(-1)}>
            <ChevronRight />
          </Button>
          <Button variant="outline" onClick={() => addMonths(1)}>
            <ChevronLeft />
          </Button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1">
        {/* Day Headers */}
        {[
          "الأحد",
          "الإثنين",
          "الثلاثاء",
          "الأربعاء",
          "الخميس",
          "الجمعة",
          "السبت",
        ].map((day) => (
          <div key={day} className="text-center text-sm font-medium p-2">
            {day}
          </div>
        ))}

        {/* Days */}
        {getDaysInMonth(currentMonth).map((day, i) => (
          <div
            key={i}
            className={cn(
              "min-h-[100px] border rounded p-1",
              !isSameMonth(day, currentMonth) && "bg-gray-50 opacity-50",
            )}
          >
            <span className="text-sm">{format(day, "d")}</span>

            {/* Entries for this day */}
            <div className="space-y-1 mt-1">
              {entries
                ?.filter((e) => isSameDay(new Date(e.scheduled_date), day))
                .slice(0, 3)
                .map((entry) => (
                  <div
                    key={entry.id}
                    className="text-xs p-1 rounded truncate"
                    style={{
                      backgroundColor: entry.color + "20",
                      color: entry.color,
                    }}
                  >
                    {entry.title}
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
```

---

## 6. Customer Data Extraction

### 6.1 Matching Engagement to Contacts

```typescript
async function matchEngagementToContact(
  engagement: SocialEngagement,
): Promise<string | null> {
  // Try to match by username across platforms
  const { data: contacts } = await supabase
    .from("users")
    .select("id")
    .or(
      `
      metadata->social->facebook_username.eq.${engagement.external_username},
      metadata->social->instagram_username.eq.${engagement.external_username}
    `,
    )
    .limit(1);

  if (contacts?.length) {
    return contacts[0].id;
  }

  // Try to match by name similarity
  const { data: nameMatches } = await supabase
    .from("users")
    .select("id, full_name")
    .textSearch("full_name", engagement.external_name, { type: "websearch" })
    .limit(5);

  // Use fuzzy matching for best match
  const bestMatch = findBestNameMatch(engagement.external_name, nameMatches);

  return bestMatch?.id || null;
}
```

### 6.2 Lead Generation from Comments

```typescript
async function extractLeadsFromComments(comments: Comment[]): Promise<Lead[]> {
  const leads: Lead[] = [];

  for (const comment of comments) {
    // Check for purchase intent
    const intent = analyzePurchaseIntent(comment.text);

    if (intent.hasPurchaseIntent) {
      // Create or update lead
      const lead = {
        source: "social_comment",
        platform: comment.platform,
        external_user_id: comment.user_id,
        external_name: comment.user_name,
        intent: intent.type, // 'inquiry', 'purchase', 'quote_request'
        product_interest: intent.product,
        original_message: comment.text,
        post_url: comment.post_url,
      };

      leads.push(lead);

      // Optionally auto-reply
      if (intent.shouldAutoReply) {
        await sendAutoReply(comment, intent);
      }
    }
  }

  return leads;
}
```

---

## 7. Implementation Steps

### Phase 1: Account Connection (1 week)

1. Create `social_accounts` table
2. Implement Facebook OAuth flow
3. Implement Instagram connection
4. Create SocialAccountsManager UI

### Phase 2: Content Publishing (1.5 weeks)

1. Create `content_posts` table
2. Create `content_post_platforms` table
3. Build PostComposer UI
4. Implement social-publisher edge function
5. Add Facebook publishing
6. Add Instagram publishing

### Phase 3: Telegram Integration (3 days)

1. Add Telegram bot connection
2. Implement Telegram publishing
3. Create channel management

### Phase 4: Calendar & Scheduling (1 week)

1. Create `content_calendar` table
2. Build ContentCalendar UI
3. Implement scheduling logic
4. Add recurring posts

### Phase 5: Engagement Tracking (1 week)

1. Create `social_engagement` table
2. Implement metrics fetching
3. Build EngagementFeed UI
4. Add contact matching

---

## 8. Advantages

### 8.1 Marketing Benefits

| Benefit         | Description                 |
| --------------- | --------------------------- |
| **Efficiency**  | One post → all platforms    |
| **Consistency** | Same brand voice everywhere |
| **Scheduling**  | Plan content in advance     |
| **Analytics**   | Cross-platform insights     |

### 8.2 Sales Benefits

| Benefit                 | Description               |
| ----------------------- | ------------------------- |
| **Lead Capture**        | Extract interested users  |
| **Contact Building**    | Link social → CRM         |
| **Engagement Insights** | Know who interacts        |
| **Retargeting**         | Reach engaged users again |

---

## 9. Verification Plan

### 9.1 Integration Tests

- [ ] Facebook OAuth flow
- [ ] Instagram publishing
- [ ] Telegram channel post
- [ ] Metrics fetching

### 9.2 UI Tests

- [ ] PostComposer complete flow
- [ ] Calendar interactions
- [ ] Account connection

### 9.3 Manual Testing

- [ ] Connect Facebook page
- [ ] Create and publish post
- [ ] Schedule future post
- [ ] View engagement data

---

## 10. Related Documentation

- [Multi-Platform Messaging](./01_Multi_Platform_Messaging.md)
- [Mass Messaging](./06_Mass_Messaging.md)
- [Notifications](./04_Notifications_Alerts.md)
