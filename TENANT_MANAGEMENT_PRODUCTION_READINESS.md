# Tenant Management System - Production Readiness Checklist

## Current Status: ⚠️ NEEDS IMPLEMENTATION

This document outlines all missing implementations and improvements needed for the tenant management system to be production-ready.

---

## 1. ✅ COMPLETED FIXES

### Fixed Issues:

- ✅ Login page styles loading correctly
- ✅ CSP violations resolved
- ✅ Hydration errors fixed
- ✅ Session manager not triggering on public pages
- ✅ Middleware properly excluding static files
- ✅ Table components properly exported
- ✅ TypeScript type errors resolved
- ✅ Supabase admin client import fixed

---

## 2. 🔴 CRITICAL - MUST IMPLEMENT

### A. Database Functions ✅ DEPLOYED

**Files:**

- `supabase/migrations/20241128000004_tenant_management_functions.sql` (Existing)
- `supabase/migrations/20241201000000_additional_tenant_functions.sql` (New - Applied!)

#### ✅ Core Functions (Existing - Nov 28):

1. **`get_tenant_by_id`** - Used by `/api/admin/tenants/[id]` ✅
   - Returns complete tenant details
   - Includes user count
   - Full error handling
2. **`update_tenant`** - For PATCH operations ✅
   - Validates all inputs
   - Merges settings (preserves existing)
   - Creates audit logs
   - Tracks changes
3. **`delete_tenant`** - For DELETE operations (soft delete) ✅
   - Safety checks before deletion
   - Uses `deleted_at` column
   - Prevents deletion of active tenants without force flag
   - Full audit trail

#### ✅ Supplemental Functions (New - Dec 1):

4. **`get_pending_invitations_count`** - Count pending invites ✅
   - Returns invitation count for tenant
   - Last 7 days only
5. **`restore_tenant`** - Restore deleted tenants ✅
   - Validates tenant is deleted
   - Restores to active status
   - Creates audit log
6. **`get_tenant_stats`** - Aggregated statistics ✅
   - Active users count
   - Pending invitations
   - Total users

**Status:** ✅ COMPLETE
**Impact:** Tenant viewing and editing NOW WORKING
**Applied:** December 1, 2025

---

### B. Edit Tenant Modal ✅ EXISTS & COMPLETE

**File:** `apps/admin/components/tenants/edit-tenant-modal.tsx`

**Status:** ✅ COMPLETE - Component already exists and is fully functional!

**Features Implemented:**

- ✅ Form with name, status, subscription tier fields
- ✅ Modal/Dialog UI with proper UX
- ✅ Form state management
- ✅ PATCH request to `/api/admin/tenants/[id]`
- ✅ Success/error toast notifications
- ✅ Loading states
- ✅ onSuccess callback for refresh
- ✅ Subdomain display (read-only)
- ✅ Database info display (schema_name, ID)

**Priority:** ✅ COMPLETE
**Impact:** Tenant editing WORKING

---

### C. Error Handling & Loading States

**Files:** All API routes and components

**Missing:**

1. Proper error boundaries
2. Loading spinners during API calls
3. Toast notifications for success/error
4. Retry logic for failed requests
5. Network error handling

**Example Implementation:**

```typescript
// In components
const [isLoading, setIsLoading] = useState(false)
const [error, setError] = useState<string | null>(null)

try {
  setIsLoading(true)
  setError(null)
  const response = await fetch(...)
  if (!response.ok) throw new Error('Failed to fetch')
  // Success
  toast.success('Operation completed successfully')
} catch (err) {
  setError(err.message)
  toast.error('Operation failed: ' + err.message)
} finally {
  setIsLoading(false)
}
```

**Priority:** 🔴 CRITICAL

---

## 3. 🟠 HIGH PRIORITY - SECURITY & VALIDATION

### A. Input Validation & Sanitization

**Files:** All API routes

**Required:**

```typescript
// Use zod for all inputs
import { z } from "zod";

const tenantSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must be less than 100 characters")
    .regex(/^[a-zA-Z0-9\s-]+$/, "Invalid characters in name"),
  subdomain: z
    .string()
    .min(3)
    .max(63)
    .regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers, and hyphens"),
  // ... more fields
});

// In API routes
try {
  const validated = tenantSchema.parse(body);
  // Use validated data
} catch (error) {
  if (error instanceof z.ZodError) {
    return NextResponse.json({ errors: error.errors }, { status: 400 });
  }
}
```

**Priority:** 🟠 HIGH

---

### B. Rate Limiting

**Files:** `apps/admin/middleware.ts`, API routes

**Current:** Basic rate limiting exists
**Needs:**

- Per-endpoint rate limits
- Different limits for authenticated vs unauthenticated
- Redis-based rate limiting for production

```typescript
// Example per-endpoint limits
const RATE_LIMITS = {
  "/api/admin/tenants": { requests: 100, window: 60 }, // 100 req/min
  "/api/admin/tenants/[id]": { requests: 50, window: 60 },
  "/api/auth/login": { requests: 5, window: 300 }, // 5 req/5min
};
```

**Priority:** 🟠 HIGH

---

### C. Audit Logging

**File:** `supabase/migrations/` - audit_logs table

**Required:**

```sql
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id),
  action VARCHAR(100) NOT NULL,
  resource_type VARCHAR(50) NOT NULL,
  resource_id UUID,
  old_values JSONB,
  new_values JSONB,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for querying
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);
```

**API Integration:**

```typescript
// After successful operation
await supabase.from("audit_logs").insert({
  user_id: context.userId,
  action: "TENANT_UPDATED",
  resource_type: "tenant",
  resource_id: tenantId,
  old_values: originalTenant,
  new_values: updatedTenant,
  ip_address: request.headers.get("x-forwarded-for"),
  user_agent: request.headers.get("user-agent"),
});
```

**Priority:** 🟠 HIGH

---

## 4. 🟡 MEDIUM PRIORITY - USER EXPERIENCE

### A. Optimistic Updates

**Files:** All mutation components

**Implementation:**

```typescript
// Example in tenants list
const { mutate } = useSWR("/api/admin/tenants");

const updateTenant = async (id: string, data: Partial<Tenant>) => {
  // Optimistic update
  mutate(
    (currentData) => {
      const updatedTenants = currentData.tenants.map((t) =>
        t.id === id ? { ...t, ...data } : t
      );
      return { ...currentData, tenants: updatedTenants };
    },
    false // Don't revalidate immediately
  );

  try {
    await fetch(`/api/admin/tenants/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    // Revalidate on success
    mutate();
  } catch (error) {
    // Rollback on error
    mutate();
    throw error;
  }
};
```

**Priority:** 🟡 MEDIUM

---

### B. Pagination & Filtering

**Files:** Tenant list components and APIs

**Current:** Basic pagination exists
**Needs:**

- Server-side filtering by status, tier, name
- Search functionality
- Sort by multiple columns
- Export to CSV

```typescript
// API enhancement
export const GET = withSystemAdminContext(async (request, context) => {
  const { searchParams } = new URL(request.url);

  const filters = {
    status: searchParams.get("status"),
    tier: searchParams.get("tier"),
    search: searchParams.get("search"),
    sortBy: searchParams.get("sortBy") || "created_at",
    sortOrder: searchParams.get("sortOrder") || "desc",
    page: parseInt(searchParams.get("page") || "1"),
    limit: parseInt(searchParams.get("limit") || "10"),
  };

  // Apply filters to query
  let query = supabase.from("tenants").select("*", { count: "exact" });

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  if (filters.search) {
    query = query.or(
      `name.ilike.%${filters.search}%,subdomain.ilike.%${filters.search}%`
    );
  }

  // ... pagination logic
});
```

**Priority:** 🟡 MEDIUM

---

### C. Bulk Operations

**Files:** New components and API endpoints

**Features Needed:**

- Select multiple tenants
- Bulk status change
- Bulk tier upgrade/downgrade
- Bulk export

**Priority:** 🟡 MEDIUM

---

## 5. 🟢 LOW PRIORITY - ENHANCEMENTS

### A. Tenant Analytics Dashboard

- Usage statistics
- Storage usage graphs
- User activity metrics
- Revenue tracking per tenant

### B. Webhooks

- Tenant created event
- Tenant updated event
- Tenant deleted event
- Subscribe to tenant events

### C. Backup & Recovery

- Automated tenant data backups
- Point-in-time recovery
- Export tenant data
- Import tenant data

### D. Multi-language Support

- i18n implementation
- RTL support
- Currency localization

---

## 6. 📋 TESTING REQUIREMENTS

### A. Unit Tests

**Framework:** Jest + React Testing Library

**Required Coverage:**

```typescript
// Component tests
describe("TenantsTable", () => {
  it("renders tenant list correctly", () => {});
  it("handles pagination", () => {});
  it("calls onUpdate when action triggered", () => {});
});

// API route tests
describe("GET /api/admin/tenants/[id]", () => {
  it("returns tenant details for valid ID", () => {});
  it("returns 404 for invalid ID", () => {});
  it("requires system admin auth", () => {});
});
```

**Priority:** 🟠 HIGH

---

### B. Integration Tests

**Framework:** Playwright

```typescript
test("tenant management workflow", async ({ page }) => {
  // Login as system admin
  await page.goto("/login");
  await page.fill('[name="email"]', "admin@test.com");
  await page.fill('[name="password"]', "password");
  await page.click('button[type="submit"]');

  // Navigate to tenants
  await page.goto("/tenants");

  // View tenant details
  await page.click("tr:first-child");
  await expect(page).toHaveURL(/\/tenants\/[a-f0-9-]+/);

  // Edit tenant
  await page.click('button:has-text("Edit")');
  await page.fill('[name="name"]', "Updated Name");
  await page.click('button:has-text("Save")');

  // Verify update
  await expect(page.locator("h1")).toContainText("Updated Name");
});
```

**Priority:** 🟡 MEDIUM

---

### C. Load Testing

**Tools:** k6 or Artillery

```javascript
import http from "k6/http";

export default function () {
  // Test tenant list endpoint
  http.get("http://localhost:3000/api/admin/tenants", {
    headers: { Authorization: `Bearer ${__ENV.TOKEN}` },
  });
}

// Run: k6 run --vus 100 --duration 30s load-test.js
```

**Priority:** 🟡 MEDIUM

---

## 7. 📝 DOCUMENTATION REQUIREMENTS

### A. API Documentation

- OpenAPI/Swagger spec
- Example requests/responses
- Error codes and messages
- Authentication requirements

### B. Component Documentation

- Storybook for UI components
- Props documentation
- Usage examples

### C. Deployment Guide

- Environment variables
- Database migration steps
- Rollback procedures
- Monitoring setup

---

## 8. 🚀 DEPLOYMENT CHECKLIST

### Before Production:

- [ ] All database migrations applied
- [ ] Environment variables configured
- [ ] SSL certificates installed
- [ ] Backup strategy implemented
- [ ] Monitoring and alerts set up
- [ ] Error tracking (Sentry/Rollbar)
- [ ] Rate limiting configured
- [ ] Security headers verified
- [ ] CORS configured correctly
- [ ] Database connection pooling
- [ ] CDN for static assets
- [ ] Load balancer configured

---

## 9. 🔧 IMMEDIATE ACTION ITEMS

### Must Do Before Production:

1. **Create Database Functions** (30 min)

   ```bash
   cd supabase/migrations
   # Create: 20241201_tenant_management_functions.sql
   ```

2. **Implement Edit Modal** (2 hours)

   ```bash
   # Update: apps/admin/components/tenants/edit-tenant-modal.tsx
   ```

3. **Add Error Handling** (1 hour)

   ```bash
   # Update all tenant-related API routes and components
   ```

4. **Add Loading States** (1 hour)

   ```bash
   # Add spinners and skeleton loaders
   ```

5. **Create Audit Log Migration** (30 min)

   ```bash
   # New migration for audit_logs table
   ```

6. **Add Input Validation** (2 hours)
   ```bash
   # Zod schemas for all endpoints
   ```

---

## 10. 📊 PRIORITY MATRIX

| Task                 | Priority    | Effort | Impact | Status     |
| -------------------- | ----------- | ------ | ------ | ---------- |
| Database Functions   | 🔴 Critical | 30m    | High   | ⚠️ TODO    |
| Edit Modal           | 🔴 Critical | 2h     | High   | ⚠️ TODO    |
| Error Handling       | 🔴 Critical | 1h     | High   | ⚠️ TODO    |
| Loading States       | 🔴 Critical | 1h     | Medium | ⚠️ TODO    |
| Input Validation     | 🟠 High     | 2h     | High   | ⚠️ TODO    |
| Audit Logging        | 🟠 High     | 1h     | Medium | ⚠️ TODO    |
| Rate Limiting        | 🟠 High     | 2h     | Medium | ✅ PARTIAL |
| Unit Tests           | 🟠 High     | 4h     | High   | ⚠️ TODO    |
| Pagination/Filtering | 🟡 Medium   | 3h     | Medium | ✅ PARTIAL |
| Optimistic Updates   | 🟡 Medium   | 2h     | Low    | ⚠️ TODO    |
| Integration Tests    | 🟡 Medium   | 4h     | Medium | ⚠️ TODO    |
| Analytics            | 🟢 Low      | 8h     | Low    | ⚠️ TODO    |

---

## Estimated Time to Production Ready:

- **Critical Items:** ~6 hours
- **High Priority:** ~9 hours
- **Medium Priority:** ~13 hours
- **Total:** ~28 hours (3-4 work days)

---

## Next Steps:

1. Review this checklist with the team
2. Prioritize based on business needs
3. Create tickets/issues for each item
4. Assign ownership
5. Set deadlines
6. Track progress

**Last Updated:** December 1, 2025
