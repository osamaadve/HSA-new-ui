# Quick Fix Guide - Tenant Management

## 🔴 IMMEDIATE FIXES NEEDED (Do These Now)

### 1. Apply Database Migration

```bash
# Run this to add the missing functions
cd d:\Projects\Web\HSA
supabase db push
# Or manually run:
# supabase/migrations/20241201000000_tenant_management_functions.sql
```

### 2. Restart Dev Server

```bash
# Clear cache and restart
npm run dev
```

This should fix the **"createSupabaseAdminClient is not defined"** error.

---

## 🔧 What Was Fixed

### ✅ Already Fixed:

1. **Import Error**: Changed `createSupabaseServerClient` → `createSupabaseAdminClient` in `/api/admin/tenants/[id]/route.ts`
2. **Database Functions**: Created migration file with all required functions:
   - `get_tenant_by_id()`
   - `get_pending_invitations_count()`
   - `update_tenant()`
   - `delete_tenant()`
   - `restore_tenant()`

---

## 📋 What Still Needs Implementation

### Critical (Before Tenant Edit Works):

#### 1. Edit Tenant Modal Component

**File:** `apps/admin/components/tenants/edit-tenant-modal.tsx`

**Status:** May exist but needs verification

**Quick Check:**

```bash
# Check if file exists and view it
cat apps/admin/components/tenants/edit-tenant-modal.tsx
```

**If Missing, Create:**

```typescript
"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { Tenant } from "@/lib/types/tenant";

interface EditTenantModalProps {
  tenant: Tenant;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function EditTenantModal({
  tenant,
  open,
  onOpenChange,
  onSuccess,
}: EditTenantModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    name: tenant.name,
    status: tenant.status,
    subscription_tier: tenant.subscription_tier,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const response = await fetch(`/api/admin/tenants/${tenant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to update tenant");
      }

      toast({
        title: "Success",
        description: "Tenant updated successfully",
      });

      onSuccess();
      onOpenChange(false);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Tenant</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, name: e.target.value }))
              }
              required
            />
          </div>

          <div>
            <Label htmlFor="status">Status</Label>
            <Select
              value={formData.status}
              onValueChange={(value) =>
                setFormData((prev) => ({ ...prev, status: value as any }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="tier">Subscription Tier</Label>
            <Select
              value={formData.subscription_tier}
              onValueChange={(value) =>
                setFormData((prev) => ({
                  ...prev,
                  subscription_tier: value as any,
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="starter">Starter</SelectItem>
                <SelectItem value="professional">Professional</SelectItem>
                <SelectItem value="enterprise">Enterprise</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

---

## 🧪 Test Your Fix

### 1. Test Tenant Viewing

```bash
# Navigate to: http://localhost:3000/tenants
# Click on any tenant
# Should see tenant details without errors
```

### 2. Test Tenant Editing

```bash
# Navigate to: http://localhost:3000/tenants/[tenant-id]
# Click "Edit" button
# Modal should open
# Make changes
# Click "Save"
# Should update successfully
```

### 3. Check Console

```bash
# Should see in terminal:
✅ System admin verified in API route: [email]
GET /api/admin/tenants/[id] 200 in XXXms

# Should NOT see:
❌ createSupabaseAdminClient is not defined
❌ 500 errors
```

---

## 📊 Files Modified Summary

### ✅ Fixed:

1. `apps/admin/app/api/admin/tenants/[id]/route.ts` - Import fixed
2. `supabase/migrations/20241201000000_tenant_management_functions.sql` - Created
3. `TENANT_MANAGEMENT_PRODUCTION_READINESS.md` - Created
4. `apps/admin/components/tenants/tenants-table.tsx` - TypeScript errors fixed
5. `apps/admin/lib/types/tenant.ts` - Added index signature
6. `apps/admin/components/ui/table-primitives.tsx` - Created

### ⚠️ Needs Check:

1. `apps/admin/components/tenants/edit-tenant-modal.tsx` - May need creation

---

## 🚀 Next Actions

1. **Immediate:**

   - [ ] Apply database migration
   - [ ] Restart dev server
   - [ ] Test tenant viewing
   - [ ] Verify edit modal exists/works

2. **Short Term (Today):**

   - [ ] Add error boundaries
   - [ ] Add loading states
   - [ ] Test all CRUD operations

3. **This Week:**
   - [ ] Review full production readiness checklist
   - [ ] Implement high-priority items
   - [ ] Add comprehensive tests

---

## 📞 Support

If you still see errors after these fixes:

1. **Check the console output** - Look for specific error messages
2. **Verify database migration applied** - Run `supabase db push`
3. **Clear Next.js cache** - Delete `.next` folder
4. **Check imports** - Ensure all files import from correct paths

**For detailed production roadmap, see:** `TENANT_MANAGEMENT_PRODUCTION_READINESS.md`
