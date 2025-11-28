# Remaining API Routes to Update

**Status:** 4 Core Routes Complete, 8 Routes Remaining

---

## ✅ **COMPLETED** (4 routes)

1. `/api/tickets/route.ts` - ✅ Updated
2. `/api/teams/route.ts` - ✅ Updated
3. `/api/users/route.ts` - ✅ Updated
4. `/api/admin/tenants/route.ts` - ✅ Updated

---

## ⏳ **IN PROGRESS** (1 route - needs params fix)

5. `/api/tickets/[id]/route.ts` - ⚠️ Updated but params signature needs fix

---

## 🔄 **REMAINING TO UPDATE** (7 routes)

6. `/api/users/[id]/route.ts` - Individual user operations
7. `/api/invitations/route.ts` - Invitation management
8. `/api/upload/route.ts` - File uploads
9. `/api/admin/users/[id]/route.ts` - Admin user detail
10. `/api/admin/users/bulk/route.ts` - Admin bulk operations
11. `/api/admin/users/route.ts` - Admin user list
12. `/api/admin/users/statistics/route.ts` - Admin statistics

---

## ❌ **SKIP** (Auth routes - public)

- `/api/auth/*` - All auth routes remain public without tenant context

---

## 📝 **UPDATE PATTERN**

### **For Standard Routes:**

```typescript
// BEFORE
import { getAuthService } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const supabase = createSupabaseServerClient();
  const authService = getAuthService();

  const { user } = await authService.getSession();
  if (!user) return error;
  if (!hasPermission) return error;

  // ... handler logic
}

// AFTER
import { withManagerContext } from "@/lib/api/with-schema-context";

export const GET = withManagerContext(async (request, context) => {
  const supabase = createSupabaseServerClient();
  // context.userId, context.userRole, context.tenantId available

  // ... handler logic
});
```

### **For Dynamic Routes (with [id]):**

**⚠️ ISSUE:** Current wrappers don't support Next.js params pattern

**Needs Fix in `/lib/api/with-schema-context.ts`:**

```typescript
// Current ApiHandler type (2 params)
export type ApiHandler = (
  request: NextRequest,
  context: {
    tenantId: string;
    schemaName: string;
    userId?: string;
    userRole?: string;
    params?: any; // ← This doesn't work for Next.js dynamic routes
  }
) => Promise<NextResponse> | NextResponse;

// Should be (3 params to match Next.js):
export type ApiHandler = (
  request: NextRequest,
  context: {
    tenantId: string;
    schemaName: string;
    userId?: string;
    userRole?: string;
  },
  params?: any // ← Separate params argument
) => Promise<NextResponse> | NextResponse;
```

---

## 🎯 **RECOMMENDATION**

### **Option 1: Fix Params Support First** ⭐

1. Update `ApiHandler` type to support params as 3rd argument
2. Update all wrappers to pass params correctly
3. Then update remaining dynamic routes

### **Option 2: Update Remaining Standard Routes Now**

1. Update the 4 standard routes (invitations, upload, admin/users/\*)
2. Fix params support
3. Update the 3 dynamic routes

### **Option 3: Batch Approach**

1. I complete all remaining routes with current pattern
2. We fix params issue in one go afterward
3. Test everything together

---

## ⚡ **QUICK WIN**

**We can immediately update these 4 routes (no params issue):**

1. `/api/invitations/route.ts`
2. `/api/upload/route.ts`
3. `/api/admin/users/route.ts`
4. `/api/admin/users/statistics/route.ts`

**Then fix params for:**

1. `/api/tickets/[id]/route.ts`
2. `/api/users/[id]/route.ts`
3. `/api/admin/users/[id]/route.ts`

---

## 📊 **PROGRESS**

- Routes Updated: 4/12 (33%)
- With Params Issues: 1
- Remaining: 7
- To Skip: 10+ (auth routes)

---

**What would you like to do?**

1. Fix params support first, then finish updating?
2. Continue updating remaining standard routes now?
3. Or take a different approach?
