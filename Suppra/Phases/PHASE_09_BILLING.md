# 💳 Phase 9: Subscription & Billing

**Status:** ❌ 0% Complete  
**Hours Remaining:** 36-50 hours  
**Required For:** All packages (for monetization)  
**Priority:** 🔴 HIGH

---

## 📋 Overview

Subscription management, usage tracking, and billing system for the SaaS platform.

---

## 🔧 Implementation Tasks

### 9.1 Database Schema (4-6 hours)

```sql
-- supabase/migrations/YYYYMMDD_subscription_billing.sql

-- Subscription Plans
CREATE TABLE public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR NOT NULL,              -- 'starter', 'basic', 'professional', 'agency'
  name_ar VARCHAR NOT NULL,           -- 'البداية', 'الأساسية', 'الاحترافية', 'الوكالات'
  slug VARCHAR UNIQUE NOT NULL,
  
  -- Pricing
  price_monthly DECIMAL(10,2) NOT NULL,
  price_yearly DECIMAL(10,2) NOT NULL,
  currency VARCHAR DEFAULT 'USD',
  
  -- Limits
  max_customers INTEGER NOT NULL,
  max_agents INTEGER NOT NULL,
  max_tickets_monthly INTEGER NOT NULL,
  max_ai_responses INTEGER DEFAULT 0,
  max_tenants INTEGER DEFAULT 1,       -- For agency plan
  
  -- Features
  has_whatsapp BOOLEAN DEFAULT false,
  has_messenger BOOLEAN DEFAULT false,
  has_instagram BOOLEAN DEFAULT false,
  has_ai BOOLEAN DEFAULT false,
  has_analytics BOOLEAN DEFAULT false,
  has_api_access BOOLEAN DEFAULT false,
  
  -- Metadata
  is_active BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tenant Subscriptions
CREATE TABLE public.tenant_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES subscription_plans(id),
  
  -- Status
  status VARCHAR NOT NULL DEFAULT 'trial',
    -- 'trial', 'active', 'past_due', 'cancelled', 'expired'
  
  -- Billing
  billing_cycle VARCHAR NOT NULL DEFAULT 'monthly',
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  trial_ends_at TIMESTAMPTZ,
  
  -- Usage (reset each period)
  usage_this_period JSONB DEFAULT '{
    "tickets": 0,
    "ai_responses": 0,
    "whatsapp_messages": 0,
    "messenger_messages": 0,
    "instagram_messages": 0
  }',
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Invoices
CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id),
  subscription_id UUID REFERENCES tenant_subscriptions(id),
  
  invoice_number VARCHAR UNIQUE NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR DEFAULT 'USD',
  status VARCHAR DEFAULT 'pending',    -- 'pending', 'paid', 'failed'
  
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  due_date TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ,
  
  line_items JSONB NOT NULL,
  notes TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default plans
INSERT INTO subscription_plans (name, name_ar, slug, price_monthly, price_yearly, 
  max_customers, max_agents, max_tickets_monthly, max_ai_responses,
  has_whatsapp, has_ai, max_tenants) VALUES
('Starter', 'البداية', 'starter', 15, 150, 50, 2, 200, 0, false, false, 1),
('Basic', 'الأساسية', 'basic', 35, 350, 200, 5, 500, 0, true, false, 1),
('Professional', 'الاحترافية', 'professional', 65, 650, 500, 10, 1500, 300, true, true, 1),
('Agency', 'الوكالات', 'agency', 120, 1200, 1000, 20, 3000, 500, true, true, 3);
```

### 9.2 Usage Tracking APIs (6-8 hours)

**Files to Create:**
```
apps/admin/app/api/billing/
├── plans/route.ts
├── subscriptions/route.ts
├── usage/route.ts
├── usage/increment/route.ts
└── invoices/route.ts
```

**Usage Tracking:**
```typescript
// Increment usage when ticket is created
async function incrementUsage(tenantId: string, metric: string) {
  await supabase.rpc('increment_subscription_usage', {
    p_tenant_id: tenantId,
    p_metric: metric,
    p_amount: 1
  });
}

// Check if limit is reached
async function checkLimit(tenantId: string, metric: string): Promise<boolean> {
  const { data } = await supabase.rpc('check_usage_limit', {
    p_tenant_id: tenantId,
    p_metric: metric
  });
  return data.allowed;
}
```

### 9.3 Billing Dashboard (8-10 hours)

**Files to Create:**
```
apps/admin/app/billing/
├── page.tsx                    # Overview
├── plans/page.tsx              # Plan management
├── subscriptions/page.tsx      # Subscription list
└── invoices/page.tsx           # Invoice history

apps/admin/components/billing/
├── plan-card.tsx
├── plan-comparison.tsx
├── usage-meter.tsx
├── usage-progress-bar.tsx
├── subscription-status-badge.tsx
├── invoice-table.tsx
└── invoice-pdf.tsx
```

### 9.4 Subscription Management UI (6-8 hours)

**Features:**
- View current plan
- Upgrade/Downgrade plan
- View usage vs limits
- Billing history
- Payment methods (future)

### 9.5 Invoice Generation (8-10 hours)

**Features:**
- Auto-generate monthly invoices
- PDF invoice generation
- Email invoice delivery
- Invoice templates (Arabic/English)

---

## 📊 Usage Meters per Package

| Metric | Starter | Basic | Professional | Agency |
|--------|---------|-------|--------------|--------|
| Customers | 50 | 200 | 500 | 1,000 |
| Agents | 2 | 5 | 10 | 20 |
| Tickets/mo | 200 | 500 | 1,500 | 3,000 |
| AI Responses | 0 | 0 | 300 | 500 |
| Tenants | 1 | 1 | 1 | 3 |

---

**Dependencies:** Phase 1, 8  
**Depended by:** None
