# Phase 4: Data Model Relationships & Linking

> **Tenant Schema:** `tenant_taiz`  
> **Last Updated:** January 2026

---

## Table of Contents

1. [Overview](#overview)
2. [Entity Relationship Diagram](#entity-relationship-diagram)
3. [Entity Descriptions](#entity-descriptions)
4. [Relationship Details](#relationship-details)
5. [Workflow Examples](#workflow-examples)
6. [SQL Examples](#sql-examples)

---

## Overview

The Phase 4 civil services system uses a hierarchical data model where:

- **Districts** represent geographical locations (مديريات)
- **Teams** are groups of agents handling specific service types
- **Priorities** define SLA response and resolution times
- **Categories** are organized in parent-child hierarchy (sections → subcategories)
- **Service Catalog** contains detailed service information linked to subcategories
- **Tickets** are citizen requests that reference all of the above

---

## Entity Relationship Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          TENANT_TAIZ SCHEMA                                  │
└─────────────────────────────────────────────────────────────────────────────┘

┌──────────────┐     ┌───────────────────┐     ┌─────────────────┐
│   DISTRICTS  │     │  TICKET_PRIORITIES │     │      TEAMS      │
│   (23 مديرية)  │     │    (4 مستويات)      │     │   (8 فرق عمل)    │
└──────────────┘     └─────────┬─────────┘     └────────┬────────┘
       │                       │                        │
       │                       │ default_priority_id    │ default_team_id
       │                       │                        │
       │              ┌────────▼────────────────────────▼────────┐
       │              │         TICKET_CATEGORIES                 │
       │              │  ┌─────────────────────────────────────┐ │
       │              │  │     PARENT CATEGORIES (8 أقسام)       │ │
       │              │  │  - section_code (local_gov, civil_id) │ │
       │              │  │  - icon, description                  │ │
       │              │  └─────────────┬───────────────────────┘ │
       │              │                │ parent_id               │
       │              │  ┌─────────────▼───────────────────────┐ │
       │              │  │    SUBCATEGORIES (37 خدمة فرعية)      │ │
       │              │  │  - default_priority_id → Priorities  │ │
       │              │  │  - default_team_id → Teams            │ │
       │              │  │  - sla_response_time, sla_resolve_time│ │
       │              │  └─────────────┬───────────────────────┘ │
       │              └────────────────┼─────────────────────────┘
       │                               │ category_id
       │                    ┌──────────▼──────────┐
       │                    │   SERVICE_CATALOG   │
       │                    │    (37 خدمة تفصيلية)  │
       │                    │  - conditions (JSONB)│
       │                    │  - required_documents│
       │                    │  - fees, duration    │
       │                    │  - workflow steps    │
       │                    └─────────────────────┘
       │
       │ district_id
       ▼
┌─────────────────────────────────────────────────────────────────┐
│                          TICKETS                                 │
│  - requester_id → Users                                         │
│  - assignee_id → Users (agent)                                  │
│  - category_id → Subcategory                                    │
│  - priority_id → Ticket_Priorities                              │
│  - district_id → Districts                                      │
│  - service_id → Service_Catalog                                 │
│  - team_id → Teams                                              │
│  - sla_deadline (calculated from priority SLA hours)            │
└─────────────────────────────────────────────────────────────────┘
```

---

## Entity Descriptions

### 1. Districts (المديريات)

Geographical administrative divisions of Taiz Governorate.

| Field           | Type    | Description                              |
| --------------- | ------- | ---------------------------------------- |
| `id`            | UUID    | Primary key                              |
| `code`          | VARCHAR | Unique district code (e.g., `TAIZ-MUDH`) |
| `name_ar`       | VARCHAR | Arabic name (e.g., المظفر)               |
| `name_en`       | VARCHAR | English name (e.g., Al-Mudhaffar)        |
| `type`          | VARCHAR | `city` or `rural`                        |
| `display_order` | INTEGER | Sort order for UI                        |

**Count:** 23 districts

---

### 2. Ticket Priorities (أولويات التذاكر)

Define SLA times and urgency levels.

| Field                   | Type    | Description                              |
| ----------------------- | ------- | ---------------------------------------- |
| `id`                    | UUID    | Primary key                              |
| `name`                  | VARCHAR | Priority name (عاجل، مرتفع، متوسط، عادي) |
| `level`                 | INTEGER | 1 (highest) to 4 (lowest)                |
| `response_time_hours`   | INTEGER | Max hours to first response              |
| `resolution_time_hours` | INTEGER | Max hours to resolve                     |
| `color`                 | VARCHAR | Hex color for UI                         |
| `is_default`            | BOOLEAN | Default priority for new tickets         |

**Seed Data:**

| Name  | Level | Response | Resolution | Color      |
| ----- | ----- | -------- | ---------- | ---------- |
| عاجل  | 1     | 1 hour   | 8 hours    | 🔴 #dc2626 |
| مرتفع | 2     | 4 hours  | 24 hours   | 🟠 #ea580c |
| متوسط | 3     | 8 hours  | 48 hours   | 🟡 #ca8a04 |
| عادي  | 4     | 24 hours | 72 hours   | 🟢 #16a34a |

---

### 3. Teams (فرق العمل)

Groups of agents specialized in handling specific service types.

| Field         | Type    | Description                  |
| ------------- | ------- | ---------------------------- |
| `id`          | UUID    | Primary key                  |
| `name`        | VARCHAR | Team name                    |
| `description` | TEXT    | Team responsibilities        |
| `is_active`   | BOOLEAN | Whether team accepts tickets |
| `settings`    | JSONB   | Auto-assign configuration    |

**Settings JSONB Structure:**

```json
{
  "auto_assign": true,
  "distribution_method": "round_robin" | "least_busy",
  "max_tickets_per_agent": 15
}
```

**Seed Data (8 Teams):**

| Team                       | Section    | Max Tickets |
| -------------------------- | ---------- | ----------- |
| فريق الشكاوى والحكم المحلي | local_gov  | 15          |
| فريق الأحوال المدنية       | civil_id   | 20          |
| فريق الجوازات والهجرة      | passport   | 12          |
| فريق المرور والنقل         | traffic    | 18          |
| فريق الضرائب والجمارك      | tax        | 10          |
| فريق الخدمات العامة        | utilities  | 25          |
| فريق الخدمات الاجتماعية    | social     | 15          |
| فريق السجل التجاري         | commercial | 12          |

---

### 4. Ticket Categories (تصنيفات التذاكر)

Hierarchical structure: Parent Categories → Subcategories

#### Parent Categories (الأقسام الرئيسية)

| Field          | Type    | Description                   |
| -------------- | ------- | ----------------------------- |
| `id`           | UUID    | Primary key                   |
| `name`         | VARCHAR | Category name                 |
| `description`  | TEXT    | Category description          |
| `icon`         | VARCHAR | Emoji icon                    |
| `section_code` | VARCHAR | Unique section identifier     |
| `parent_id`    | UUID    | NULL for parent categories    |
| `is_active`    | BOOLEAN | Whether category is available |

**Seed Data (8 Parent Categories):**

| Name               | Section Code | Icon |
| ------------------ | ------------ | ---- |
| الحكم المحلي       | local_gov    | 🏛️   |
| الأحوال المدنية    | civil_id     | 🪪    |
| الجوازات والهجرة   | passport     | 🛂   |
| المرور والنقل      | traffic      | 🚗   |
| الضرائب والجمارك   | tax          | 💰   |
| الخدمات العامة     | utilities    | ⚡   |
| الخدمات الاجتماعية | social       | 🏥   |
| السجل التجاري      | commercial   | 🏢   |

#### Subcategories (الخدمات الفرعية)

| Field                 | Type    | Description                      |
| --------------------- | ------- | -------------------------------- |
| `id`                  | UUID    | Primary key                      |
| `name`                | VARCHAR | Subcategory name                 |
| `description`         | TEXT    | Service description              |
| `parent_id`           | UUID    | **FK → Parent Category**         |
| `default_priority_id` | UUID    | **FK → Ticket Priorities**       |
| `default_team_id`     | UUID    | **FK → Teams**                   |
| `sla_response_time`   | INTEGER | Override SLA response (hours)    |
| `sla_resolve_time`    | INTEGER | Override SLA resolution (hours)  |
| `is_active`           | BOOLEAN | Whether subcategory is available |

**Seed Data (37 Subcategories):**

| Parent           | Subcategory       | Default Priority | Default Team          |
| ---------------- | ----------------- | ---------------- | --------------------- |
| الأحوال المدنية  | إصدار بطاقة شخصية | متوسط            | فريق الأحوال المدنية  |
| الأحوال المدنية  | تجديد بطاقة شخصية | عادي             | فريق الأحوال المدنية  |
| المرور والنقل    | إصدار رخصة قيادة  | متوسط            | فريق المرور والنقل    |
| الجوازات والهجرة | إصدار جواز سفر    | مرتفع            | فريق الجوازات والهجرة |
| ...              | ...               | ...              | ...                   |

---

### 5. Service Catalog (دليل الخدمات)

Detailed service information with requirements, documents, fees, and workflows.

| Field                | Type    | Description                    |
| -------------------- | ------- | ------------------------------ |
| `id`                 | UUID    | Primary key                    |
| `section_code`       | VARCHAR | Service section identifier     |
| `section_name_ar`    | VARCHAR | Section name in Arabic         |
| `agency_name_ar`     | VARCHAR | Providing agency name          |
| `service_name_ar`    | VARCHAR | Service name                   |
| `description_ar`     | TEXT    | Full service description       |
| `conditions`         | JSONB   | Array of requirements          |
| `required_documents` | JSONB   | Array of required documents    |
| `fees_text`          | VARCHAR | Human-readable fee description |
| `fees_amount`        | DECIMAL | Numeric fee amount (YER)       |
| `duration_text`      | VARCHAR | Human-readable duration        |
| `duration_hours`     | INTEGER | Numeric duration in hours      |
| `workflow`           | JSONB   | Array of process steps         |
| `category_id`        | UUID    | **FK → Subcategory**           |
| `is_active`          | BOOLEAN | Whether service is available   |

**JSONB Structures:**

```json
// conditions
["بلوغ 16 سنة", "شهادة ميلاد مسجلة", "موافقة ولي الأمر لمن هم دون 18"]

// required_documents
["شهادة الميلاد الأصلية", "صورتان شخصيتان حديثتان", "إثبات السكن"]

// workflow
[
  {"step": 1, "text": "تقديم الطلب والوثائق"},
  {"step": 2, "text": "تدقيق الوثائق"},
  {"step": 3, "text": "التصوير وأخذ البصمة"},
  {"step": 4, "text": "دفع الرسوم"},
  {"step": 5, "text": "طباعة البطاقة"},
  {"step": 6, "text": "تسليم البطاقة"}
]
```

**Count:** 37 service catalog entries

---

### 6. Tickets (التذاكر)

Citizen service requests that reference all entities.

| Field           | Type      | Description                         |
| --------------- | --------- | ----------------------------------- |
| `id`            | UUID      | Primary key                         |
| `ticket_number` | SERIAL    | Auto-incremented number             |
| `subject`       | VARCHAR   | Ticket title                        |
| `description`   | TEXT      | Ticket details                      |
| `status`        | VARCHAR   | open, in_progress, resolved, closed |
| `requester_id`  | UUID      | **FK → Users** (citizen)            |
| `assignee_id`   | UUID      | **FK → Users** (agent)              |
| `category_id`   | UUID      | **FK → Subcategory**                |
| `priority_id`   | UUID      | **FK → Ticket Priorities**          |
| `district_id`   | UUID      | **FK → Districts**                  |
| `service_id`    | UUID      | **FK → Service Catalog**            |
| `team_id`       | UUID      | **FK → Teams**                      |
| `sla_deadline`  | TIMESTAMP | Calculated deadline                 |
| `created_at`    | TIMESTAMP | Creation time                       |
| `updated_at`    | TIMESTAMP | Last update time                    |

---

## Relationship Details

### Key Foreign Key Relationships

| From Table          | From Field            | To Table            | To Field | Relationship                 |
| ------------------- | --------------------- | ------------------- | -------- | ---------------------------- |
| `ticket_categories` | `parent_id`           | `ticket_categories` | `id`     | Self-referential (hierarchy) |
| `ticket_categories` | `default_team_id`     | `teams`             | `id`     | Many-to-One                  |
| `ticket_categories` | `default_priority_id` | `ticket_priorities` | `id`     | Many-to-One                  |
| `service_catalog`   | `category_id`         | `ticket_categories` | `id`     | Many-to-One                  |
| `tickets`           | `category_id`         | `ticket_categories` | `id`     | Many-to-One                  |
| `tickets`           | `priority_id`         | `ticket_priorities` | `id`     | Many-to-One                  |
| `tickets`           | `district_id`         | `districts`         | `id`     | Many-to-One                  |
| `tickets`           | `service_id`          | `service_catalog`   | `id`     | Many-to-One                  |
| `tickets`           | `team_id`             | `teams`             | `id`     | Many-to-One                  |

### Inheritance & Defaults

When a ticket is created:

1. **User selects a Subcategory** → System looks up:

   - `default_priority_id` → Sets ticket priority
   - `default_team_id` → Sets ticket team assignment
   - `sla_response_time` / `sla_resolve_time` → Calculates SLA deadline

2. **Priority determines SLA** → `sla_deadline = created_at + resolution_time_hours`

3. **Team determines assignment** → Ticket auto-assigned to agent in team based on `settings.distribution_method`

---

## Workflow Examples

### Example 1: Citizen Requests New ID Card

```
👤 مواطن يريد إصدار بطاقة شخصية جديدة

┌─────────────────────────────────────────────────────────────┐
│ STEP 1: Select District                                     │
│ User selects: "المظفر" (Al-Mudhaffar)                        │
│ → district_id = UUID of المظفر                              │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 2: Select Parent Category                              │
│ User selects: "الأحوال المدنية" 🪪                           │
│ → Shows subcategories under this parent                     │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 3: Select Subcategory (Service)                        │
│ User selects: "إصدار بطاقة شخصية"                            │
│ → category_id = UUID of this subcategory                    │
│                                                             │
│ System automatically determines:                            │
│ • priority_id → "متوسط" (level 3)                           │
│ • team_id → "فريق الأحوال المدنية"                           │
│ • sla_deadline → now() + 48 hours                           │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 4: Display Service Details (from service_catalog)     │
│                                                             │
│ 📋 الشروط:                                                  │
│    • بلوغ 16 سنة                                            │
│    • شهادة ميلاد مسجلة                                      │
│    • موافقة ولي الأمر لمن هم دون 18                         │
│                                                             │
│ 📄 الوثائق المطلوبة:                                         │
│    • شهادة الميلاد الأصلية                                  │
│    • صورتان شخصيتان حديثتان 4×6                             │
│    • إثبات السكن (فاتورة كهرباء/ماء)                        │
│    • شهادة من المختار                                       │
│                                                             │
│ 💰 الرسوم: 3,000 ريال يمني                                  │
│ ⏱️ المدة: 3-5 أيام عمل                                      │
│                                                             │
│ 📝 خطوات الإجراء:                                           │
│    1. تقديم الطلب والوثائق                                  │
│    2. تدقيق الوثائق من الموظف المختص                        │
│    3. التصوير وأخذ البصمة                                   │
│    4. دفع الرسوم                                            │
│    5. طباعة البطاقة                                         │
│    6. تسليم البطاقة                                         │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 5: Create Ticket                                       │
│                                                             │
│ INSERT INTO tickets (                                       │
│   subject: "طلب إصدار بطاقة شخصية جديدة",                   │
│   district_id: [المظفر],                                    │
│   category_id: [إصدار بطاقة شخصية],                         │
│   service_id: [Service catalog entry],                      │
│   priority_id: [متوسط] (inherited),                         │
│   team_id: [فريق الأحوال المدنية] (inherited),               │
│   sla_deadline: now() + 48 hours                            │
│ )                                                           │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 6: Auto-Assignment                                     │
│                                                             │
│ Team settings: {                                            │
│   "auto_assign": true,                                      │
│   "distribution_method": "round_robin",                     │
│   "max_tickets_per_agent": 20                               │
│ }                                                           │
│                                                             │
│ → Ticket assigned to next available agent in team           │
└─────────────────────────────────────────────────────────────┘
```

---

### Example 2: Urgent Passport Request

```
👤 مواطن يريد إصدار جواز سفر عاجل

District: صبر الموادم
Category: الجوازات والهجرة → إصدار جواز سفر
Priority: مرتفع (level 2) - inherited from subcategory
Team: فريق الجوازات والهجرة

┌─────────────────────────────────────────────────────────────┐
│ Service Catalog Details:                                    │
│                                                             │
│ Agency: مصلحة الجوازات والجنسية                              │
│                                                             │
│ Conditions:                                                 │
│ • بلوغ 18 سنة أو موافقة ولي الأمر                           │
│ • البطاقة الشخصية سارية المفعول                              │
│ • عدم وجود موانع قانونية                                    │
│ • اجتياز الخدمة الوطنية للذكور                              │
│                                                             │
│ Required Documents:                                         │
│ • البطاقة الشخصية + صورة                                    │
│ • 6 صور شخصية حديثة 4×6                                     │
│ • شهادة الخدمة الوطنية للذكور                                │
│ • شهادة الميلاد                                             │
│ • شهادة من المختار                                          │
│                                                             │
│ Fees: 30,000 ريال يمني                                      │
│ Duration: 1-2 أسبوع                                         │
│ SLA: 24 hours to resolve (مرتفع priority)                   │
│                                                             │
│ Workflow:                                                   │
│ 1. تقديم الطلب والوثائق                                     │
│ 2. تدقيق الوثائق                                            │
│ 3. التصوير وأخذ البصمات                                     │
│ 4. دفع الرسوم                                               │
│ 5. إرسال للطباعة المركزية                                   │
│ 6. استلام الجواز                                            │
└─────────────────────────────────────────────────────────────┘
```

---

### Example 3: Business Registration

```
👤 تاجر يريد تسجيل شركة محدودة

District: التعزية
Category: السجل التجاري → تسجيل شركة محدودة
Priority: متوسط (level 3)
Team: فريق السجل التجاري

┌─────────────────────────────────────────────────────────────┐
│ Service Catalog Details:                                    │
│                                                             │
│ Agency: وزارة الصناعة والتجارة                               │
│                                                             │
│ Conditions:                                                 │
│ • شريكان على الأقل                                          │
│ • رأس مال لا يقل عن 500,000 ريال                            │
│ • عقد تأسيس موثق                                            │
│                                                             │
│ Required Documents:                                         │
│ • عقد التأسيس الموثق                                        │
│ • النظام الأساسي                                            │
│ • بطاقات الشركاء                                            │
│ • إثبات إيداع رأس المال                                     │
│ • عقد إيجار المقر                                           │
│ • موافقة الجهات المختصة للأنشطة المقيدة                      │
│                                                             │
│ Fees: 100,000 ريال يمني                                     │
│ Duration: 1-2 أسبوع (168 hours)                             │
│ SLA: 48 hours to resolve (متوسط priority)                   │
│                                                             │
│ Workflow:                                                   │
│ 1. توثيق عقد التأسيس                                        │
│ 2. إيداع رأس المال                                          │
│ 3. تقديم طلب التسجيل                                        │
│ 4. مراجعة المستندات                                         │
│ 5. دفع الرسوم                                               │
│ 6. إصدار السجل التجاري                                      │
└─────────────────────────────────────────────────────────────┘
```

---

## SQL Examples

### Query 1: Get Full Service Details with Category and Team

```sql
SELECT
    sc.service_name_ar,
    sc.description_ar,
    sc.conditions,
    sc.required_documents,
    sc.fees_text,
    sc.duration_text,
    sc.workflow,
    c.name AS subcategory_name,
    pc.name AS parent_category_name,
    pc.icon,
    t.name AS team_name,
    p.name AS default_priority,
    p.resolution_time_hours AS sla_hours
FROM tenant_taiz.service_catalog sc
JOIN tenant_taiz.ticket_categories c ON sc.category_id = c.id
JOIN tenant_taiz.ticket_categories pc ON c.parent_id = pc.id
LEFT JOIN tenant_taiz.teams t ON c.default_team_id = t.id
LEFT JOIN tenant_taiz.ticket_priorities p ON c.default_priority_id = p.id
WHERE sc.is_active = true
ORDER BY pc.name, c.name;
```

### Query 2: Get All Subcategories with Their Defaults

```sql
SELECT
    pc.name AS section,
    pc.icon,
    c.name AS service,
    c.description,
    t.name AS assigned_team,
    p.name AS default_priority,
    c.sla_response_time,
    c.sla_resolve_time
FROM tenant_taiz.ticket_categories c
JOIN tenant_taiz.ticket_categories pc ON c.parent_id = pc.id
LEFT JOIN tenant_taiz.teams t ON c.default_team_id = t.id
LEFT JOIN tenant_taiz.ticket_priorities p ON c.default_priority_id = p.id
WHERE c.parent_id IS NOT NULL AND c.is_active = true
ORDER BY pc.name, c.name;
```

### Query 3: Create Ticket with Auto-Inherited Values

```sql
-- Get defaults from subcategory
WITH defaults AS (
    SELECT
        c.default_priority_id,
        c.default_team_id,
        COALESCE(c.sla_resolve_time, p.resolution_time_hours) AS sla_hours
    FROM tenant_taiz.ticket_categories c
    LEFT JOIN tenant_taiz.ticket_priorities p ON c.default_priority_id = p.id
    WHERE c.id = :selected_subcategory_id
)
INSERT INTO tenant_taiz.tickets (
    subject,
    description,
    requester_id,
    district_id,
    category_id,
    service_id,
    priority_id,
    team_id,
    sla_deadline,
    status
)
SELECT
    :subject,
    :description,
    :requester_id,
    :district_id,
    :category_id,
    :service_id,
    d.default_priority_id,
    d.default_team_id,
    NOW() + (d.sla_hours || ' hours')::INTERVAL,
    'open'
FROM defaults d;
```

### Query 4: Get Services by District Statistics

```sql
SELECT
    d.name_ar AS district,
    pc.name AS section,
    COUNT(t.id) AS ticket_count,
    AVG(EXTRACT(EPOCH FROM (t.updated_at - t.created_at))/3600)::INTEGER AS avg_hours_to_resolve
FROM tenant_taiz.tickets t
JOIN tenant_taiz.districts d ON t.district_id = d.id
JOIN tenant_taiz.ticket_categories c ON t.category_id = c.id
JOIN tenant_taiz.ticket_categories pc ON c.parent_id = pc.id
WHERE t.status = 'closed'
GROUP BY d.name_ar, pc.name
ORDER BY ticket_count DESC;
```

---

## Summary Table

| Entity            | Count | Links To                                         |
| ----------------- | ----- | ------------------------------------------------ |
| Districts         | 23    | Tickets                                          |
| Priorities        | 4     | Subcategories, Tickets                           |
| Teams             | 8     | Subcategories, Tickets                           |
| Parent Categories | 8     | Subcategories                                    |
| Subcategories     | 37    | Parent, Team, Priority, Service Catalog, Tickets |
| Service Catalog   | 37    | Subcategories                                    |
| Tickets           | N/A   | All of the above                                 |

---

## Related Files

- **Migration:** `supabase/migrations/phase4_taiz_complete_seed_data.sql`
- **Gap Analysis:** `Doc/New System Design/Phase4_Gap_Analysis.md`
- **AI RAG Integration:** `supabase/functions/ai-chat-rag/index.ts`
