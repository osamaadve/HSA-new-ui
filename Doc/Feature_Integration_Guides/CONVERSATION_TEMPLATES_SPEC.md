# Conversation Templates — Comprehensive Specification

## 1. Overview

**Conversation Templates** provide managers and agents with pre-written response templates that can be used during conversation takeover from the AI assistant. When a manager takes over a conversation from the AI, they can select from a library of templates to respond quickly and consistently across all social media platforms (WhatsApp, Messenger, Instagram, Telegram, TikTok).

### 1.1 Goals

- Reduce response time during manual takeover by 50%+
- Ensure consistent messaging tone and accuracy across agents
- Support multi-language templates (Arabic primary, English secondary)
- Allow per-platform template customization (e.g., shorter for TikTok)
- Enable category-based organization for fast template discovery

### 1.2 Prerequisite Features (Must Be Completed First)

| Prerequisite | Status | Location |
|---|---|---|
| Unified conversation view + RPC functions | ✅ Done | `create_unified_chat_management.sql` |
| Social conversations API endpoints | ✅ Done | `/api/manager/social-conversations/*` |
| Main AI conversations page | ✅ Done | `manager-ai-conversations/page.tsx` |
| Conversation detail modal with messages | ✅ Done | Integrated in main page |
| Internal notes feature | ✅ Done | `/api/.../note/route.ts` |
| Escalate to ticket | ✅ Done | `/api/.../escalate/route.ts` |
| Real-time updates hook | ✅ Done | `useAIConversationsRealtime` |
| CSV export | ✅ Done | `/api/.../export/route.ts` |
| AI quality scoring (thumbs up/down) | ✅ Done | Integrated in main page |
| Bulk selection | ✅ Done | Integrated in main page |
| Analytics dashboard | ✅ Done | `manager-ai-conversations/analytics/page.tsx` |
| Channel status API | ✅ Done | `/api/manager/channel-status/route.ts` |

---

## 2. Data Model

### 2.1 New Table: `conversation_templates`

```sql
CREATE TABLE IF NOT EXISTS template.conversation_templates (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    
    -- Content
    name character varying(200) NOT NULL,
    content text NOT NULL,
    content_en text,                              -- Optional English version
    
    -- Organization
    category_id uuid,                             -- FK to conversation_template_categories
    tags text[] DEFAULT '{}',                     -- Searchable tags
    
    -- Platform targeting
    platforms text[] DEFAULT '{whatsapp,messenger,instagram,telegram,tiktok}',
    -- Which platforms this template is suitable for
    
    -- Usage tracking
    use_count integer DEFAULT 0,
    last_used_at timestamp with time zone,
    
    -- Metadata
    shortcut character varying(50),               -- Quick-type shortcut e.g. "/greeting"
    variables text[] DEFAULT '{}',                -- Placeholder variables e.g. '{customer_name, ticket_number}'
    is_active boolean DEFAULT true,
    sort_order integer DEFAULT 0,
    
    -- Audit
    created_by uuid,                              -- Manager who created it
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    
    CONSTRAINT conversation_templates_pkey PRIMARY KEY (id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_conversation_templates_category 
    ON template.conversation_templates(category_id);
CREATE INDEX IF NOT EXISTS idx_conversation_templates_active 
    ON template.conversation_templates(is_active);
CREATE INDEX IF NOT EXISTS idx_conversation_templates_shortcut 
    ON template.conversation_templates(shortcut);
CREATE INDEX IF NOT EXISTS idx_conversation_templates_platforms 
    ON template.conversation_templates USING gin(platforms);
CREATE INDEX IF NOT EXISTS idx_conversation_templates_tags 
    ON template.conversation_templates USING gin(tags);
```

### 2.2 New Table: `conversation_template_categories`

```sql
CREATE TABLE IF NOT EXISTS template.conversation_template_categories (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name character varying(100) NOT NULL,
    name_en character varying(100),
    icon character varying(50),                   -- Lucide icon name
    color character varying(20),                  -- Tailwind color class
    sort_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    
    CONSTRAINT conversation_template_categories_pkey PRIMARY KEY (id)
);
```

### 2.3 Template Variables System

Templates support placeholder variables that are auto-replaced at send time:

| Variable | Replaced With | Example |
|---|---|---|
| `{{customer_name}}` | Contact display name | أحمد محمد |
| `{{platform}}` | Channel label (Arabic) | واتساب |
| `{{agent_name}}` | Current manager/agent name | سارة |
| `{{ticket_number}}` | Related ticket number (if any) | #1234 |
| `{{date}}` | Current date (Arabic format) | 3 مارس 2026 |

---

## 3. RPC Functions

### 3.1 Template CRUD Functions

```sql
-- List templates with filtering
CREATE OR REPLACE FUNCTION template.list_conversation_templates(
    p_category_id uuid DEFAULT NULL,
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_active_only boolean DEFAULT true,
    p_limit integer DEFAULT 50
) RETURNS TABLE(
    id uuid,
    name text,
    content text,
    content_en text,
    category_id uuid,
    category_name text,
    category_icon text,
    category_color text,
    tags text[],
    platforms text[],
    shortcut text,
    variables text[],
    use_count integer,
    last_used_at timestamptz,
    is_active boolean,
    sort_order integer,
    created_at timestamptz
);

-- Get single template by ID
CREATE OR REPLACE FUNCTION template.get_conversation_template(
    p_template_id uuid
) RETURNS TABLE(...);

-- Create template
CREATE OR REPLACE FUNCTION template.create_conversation_template(
    p_name text,
    p_content text,
    p_content_en text DEFAULT NULL,
    p_category_id uuid DEFAULT NULL,
    p_tags text[] DEFAULT '{}',
    p_platforms text[] DEFAULT '{whatsapp,messenger,instagram,telegram,tiktok}',
    p_shortcut text DEFAULT NULL,
    p_variables text[] DEFAULT '{}',
    p_created_by uuid DEFAULT NULL
) RETURNS uuid;

-- Update template
CREATE OR REPLACE FUNCTION template.update_conversation_template(
    p_template_id uuid,
    p_name text DEFAULT NULL,
    p_content text DEFAULT NULL,
    p_content_en text DEFAULT NULL,
    p_category_id uuid DEFAULT NULL,
    p_tags text[] DEFAULT NULL,
    p_platforms text[] DEFAULT NULL,
    p_shortcut text DEFAULT NULL,
    p_variables text[] DEFAULT NULL,
    p_is_active boolean DEFAULT NULL,
    p_sort_order integer DEFAULT NULL,
    p_updated_by uuid DEFAULT NULL
) RETURNS boolean;

-- Delete template (soft delete)
CREATE OR REPLACE FUNCTION template.delete_conversation_template(
    p_template_id uuid
) RETURNS boolean;

-- Increment usage counter
CREATE OR REPLACE FUNCTION template.use_conversation_template(
    p_template_id uuid
) RETURNS text;  -- Returns the template content

-- Category CRUD
CREATE OR REPLACE FUNCTION template.list_template_categories() RETURNS TABLE(...);
CREATE OR REPLACE FUNCTION template.create_template_category(...) RETURNS uuid;
CREATE OR REPLACE FUNCTION template.update_template_category(...) RETURNS boolean;
CREATE OR REPLACE FUNCTION template.delete_template_category(...) RETURNS boolean;
```

### 3.2 Public Wrappers

All functions get standard `public.xxx(p_tenant_id uuid, ...)` wrappers following the existing pattern.

---

## 4. API Endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/manager/conversation-templates` | GET | List templates (with filters) |
| `/api/manager/conversation-templates` | POST | Create template |
| `/api/manager/conversation-templates/[id]` | GET | Get single template |
| `/api/manager/conversation-templates/[id]` | PATCH | Update template |
| `/api/manager/conversation-templates/[id]` | DELETE | Delete template |
| `/api/manager/conversation-templates/[id]/use` | POST | Use template (increment counter, return rendered content) |
| `/api/manager/conversation-templates/categories` | GET | List categories |
| `/api/manager/conversation-templates/categories` | POST | Create category |
| `/api/manager/conversation-templates/categories/[id]` | PATCH | Update category |
| `/api/manager/conversation-templates/categories/[id]` | DELETE | Delete category |

---

## 5. UI Components

### 5.1 Template Management Page

Route: `/manager-ai-conversations/templates`

```
┌─────────────────────────────────────────────────────────────┐
│ ← رجوع     📋 قوالب الردود                    [+ قالب جديد]  │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│ ┌──────────────┐  ┌───────────────────────────────────────┐  │
│ │ الفئات       │  │ 🔍 [بحث...]     [المنصة ▾] [الحالة ▾] │  │
│ │              │  ├───────────────────────────────────────┤  │
│ │ ○ الكل (24) │  │                                       │  │
│ │ ● ترحيب (6) │  │ ┌─────────────────────────────────┐  │  │
│ │ ○ دعم (8)   │  │ │ 🟢 رسالة ترحيب                  │  │  │
│ │ ○ إغلاق (5) │  │ │ مرحباً {{customer_name}}! أنا   │  │  │
│ │ ○ تصعيد (5) │  │ │ {{agent_name}} سأتولى...        │  │  │
│ │              │  │ │ 📱💬📸✈️🎵  #ترحيب /hello     │  │  │
│ │ [+ فئة]     │  │ │ استخدم 45 مرة  [تعديل] [حذف]   │  │  │
│ │              │  │ └─────────────────────────────────┘  │  │
│ │              │  │                                       │  │
│ │              │  │ ┌─────────────────────────────────┐  │  │
│ │              │  │ │ 🟢 اعتذار عن التأخير            │  │  │
│ │              │  │ │ نعتذر عن التأخير في الرد. نحن   │  │  │
│ │              │  │ │ نعمل على حل مشكلتك...           │  │  │
│ │              │  │ │ 📱💬📸  #دعم /sorry             │  │  │
│ │              │  │ │ استخدم 23 مرة  [تعديل] [حذف]   │  │  │
│ │              │  │ └─────────────────────────────────┘  │  │
│ └──────────────┘  └───────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Template Picker (In Conversation Modal)

When the manager opens a conversation and wants to respond, a template picker appears:

```
┌──────────────────────────────────────────────┐
│  Messages area...                            │
│  ...                                         │
├──────────────────────────────────────────────┤
│ 📝 ملاحظة داخلية  │  📋 استخدام قالب         │
├──────────────────────────────────────────────┤
│ [Tab: ملاحظة | قالب رد]                      │
│                                              │
│ 🔍 [بحث أو اكتب اختصار /...]               │
│                                              │
│ ┌────────────────────────────────────────┐  │
│ │ ترحيب                                  │  │
│ │ ├─ 👋 رسالة ترحيب          [إدراج]    │  │
│ │ ├─ 🙏 شكر على التواصل       [إدراج]    │  │
│ │ └─ ⏰ إبلاغ بوقت الانتظار   [إدراج]    │  │
│ │                                        │  │
│ │ دعم فني                                │  │
│ │ ├─ 🔧 طلب معلومات إضافية    [إدراج]    │  │
│ │ └─ 📋 تأكيد استلام الطلب    [إدراج]    │  │
│ └────────────────────────────────────────┘  │
│                                              │
│ [الرسالة المعدلة بعد إدراج القالب...]       │
│                                     [إرسال]  │
└──────────────────────────────────────────────┘
```

### 5.3 Template Create/Edit Dialog

```
┌─────────────────────────────────────────────────────────┐
│ 📋 إنشاء قالب جديد                                      │
├─────────────────────────────────────────────────────────┤
│                                                           │
│ الاسم *                                                   │
│ ┌───────────────────────────────────────────────────┐   │
│ │ رسالة ترحيب                                       │   │
│ └───────────────────────────────────────────────────┘   │
│                                                           │
│ الاختصار                                                  │
│ ┌───────────────────────────────────────────────────┐   │
│ │ /hello                                             │   │
│ └───────────────────────────────────────────────────┘   │
│                                                           │
│ المحتوى (عربي) *                                          │
│ ┌───────────────────────────────────────────────────┐   │
│ │ مرحباً {{customer_name}}! أنا {{agent_name}}      │   │
│ │ من فريق الدعم. سأتولى محادثتك من هنا.            │   │
│ │ كيف يمكنني مساعدتك؟                               │   │
│ └───────────────────────────────────────────────────┘   │
│                                                           │
│ المحتوى (إنجليزي) - اختياري                               │
│ ┌───────────────────────────────────────────────────┐   │
│ │ Hello {{customer_name}}! I'm {{agent_name}} from  │   │
│ │ the support team. How can I help you?              │   │
│ └───────────────────────────────────────────────────┘   │
│                                                           │
│ الفئة          المنصات المستهدفة                          │
│ [ترحيب ▾]      ☑ واتساب ☑ ماسنجر ☑ انستغرام             │
│                 ☑ تليجرام ☑ تيك توك                       │
│                                                           │
│ الوسوم                                                    │
│ ┌───────────────────────────────────────────────────┐   │
│ │ [ترحيب] [جديد] [+]                                │   │
│ └───────────────────────────────────────────────────┘   │
│                                                           │
│ المتغيرات المستخدمة:                                      │
│ 🏷️ {{customer_name}}  🏷️ {{agent_name}}                  │
│                                                           │
│ معاينة (واتساب):                                          │
│ ┌───────────────────────────────────────────────────┐   │
│ │ مرحباً أحمد! أنا سارة من فريق الدعم.             │   │
│ │ سأتولى محادثتك من هنا. كيف يمكنني مساعدتك؟       │   │
│ └───────────────────────────────────────────────────┘   │
│                                                           │
│                              [إلغاء]  [حفظ القالب]        │
└─────────────────────────────────────────────────────────┘
```

---

## 6. Component Architecture

```
apps/admin/app/(manager)/
├── manager-ai-conversations/
│   ├── page.tsx                          # Main page (existing)
│   ├── analytics/page.tsx                # Analytics (existing)
│   └── templates/
│       └── page.tsx                      # Template management page (NEW)
├── components/  (or co-located)
│   ├── TemplatePicker.tsx                # Inline picker for conversation modal (NEW)
│   ├── TemplateCard.tsx                  # Template list item card (NEW)
│   ├── TemplateFormDialog.tsx            # Create/Edit dialog (NEW)
│   └── CategorySidebar.tsx              # Category filter sidebar (NEW)
```

---

## 7. Implementation Phases

### Phase A: Database & Backend (2-3 days)

1. Create SQL migration with tables + RPC functions
2. Create public wrapper functions
3. Implement all API endpoints
4. Seed default template categories

### Phase B: Template Management UI (2-3 days)

1. Build template management page at `/manager-ai-conversations/templates`
2. Category sidebar with CRUD
3. Template cards with search/filter
4. Create/Edit dialog with variable detection and preview
5. Add navigation link

### Phase C: Template Picker Integration (1-2 days)

1. Build `TemplatePicker` component
2. Integrate into conversation detail modal
3. Variable substitution engine
4. Shortcut detection (type `/` to trigger)
5. Platform filtering (only show templates for current conversation's platform)

### Phase D: Polish (1 day)

1. Usage analytics in template management
2. Most-used templates section
3. Template import/export
4. RTL and mobile polish

---

## 8. Default Template Categories (Seed Data)

| Category | Icon | Color | Description |
|---|---|---|---|
| ترحيب (Welcome) | `hand-wave` | `blue` | Greeting and welcome messages |
| دعم فني (Technical) | `wrench` | `amber` | Technical support responses |
| معلومات (Info) | `info` | `sky` | General information responses |
| تصعيد (Escalation) | `alert-triangle` | `red` | Escalation notifications |
| إغلاق (Closing) | `check-circle` | `green` | Conversation closing messages |
| متابعة (Follow-up) | `clock` | `purple` | Follow-up and reminder messages |

---

## 9. Default Templates (Seed Data)

### Welcome Category
```
Name: رسالة ترحيب
Shortcut: /hello
Content: مرحباً {{customer_name}}! أنا {{agent_name}} من فريق الدعم. سأتولى محادثتك من هنا. كيف يمكنني مساعدتك اليوم؟
```

```
Name: شكر على التواصل
Shortcut: /thanks
Content: شكراً لتواصلك معنا {{customer_name}}. سنقوم بمراجعة طلبك والرد عليك في أقرب وقت ممكن.
```

### Support Category
```
Name: طلب معلومات إضافية
Shortcut: /moreinfo
Content: شكراً {{customer_name}}. لنتمكن من مساعدتك بشكل أفضل، هل يمكنك تزويدنا بالمعلومات التالية:
1. وصف المشكلة بالتفصيل
2. متى بدأت المشكلة
3. أي لقطات شاشة إن وجدت
```

```
Name: تأكيد استلام
Shortcut: /received
Content: تم استلام طلبك بنجاح {{customer_name}}. سيقوم فريقنا بمعالجته وسنعلمك بالتحديثات. رقم المرجع: {{ticket_number}}
```

### Closing Category
```
Name: إغلاق المحادثة
Shortcut: /close
Content: شكراً لتواصلك معنا {{customer_name}}. نأمل أن نكون قد ساعدناك. لا تتردد في التواصل معنا مرة أخرى إذا احتجت أي مساعدة. نتمنى لك يوماً سعيداً! 😊
```

### Escalation Category
```
Name: تحويل لفريق متخصص
Shortcut: /transfer
Content: {{customer_name}}، سأقوم بتحويل محادثتك إلى فريق متخصص يمكنه مساعدتك بشكل أفضل في هذا الموضوع. سيتواصل معك أحد زملائنا قريباً. شكراً لصبرك.
```

---

## 10. Security & Access Control

- Only `support_manager` and `system_admin` can create/edit/delete templates
- All queries are tenant-isolated via `p_tenant_id`
- Template content is sanitized before storage (XSS prevention)
- Shortcuts must be unique per tenant

---

## 11. Success Metrics

| Metric | Target |
|---|---|
| Template usage rate | 60%+ of manual responses use templates |
| Response time reduction | 40% faster during takeover |
| Template library size | 20+ templates per tenant |
| Manager adoption | 80% of managers create at least 5 templates |

---

*Document Version: 1.0*  
*Created: 2026-03-03*  
*Depends On: CENTRAL_CHAT_MANAGEMENT_FEATURE.md (all phases 1-3 complete)*
