# 🚀 Admin Dashboard Integration - Quick Start Guide

**Goal:** Wire up beautiful UI with working APIs  
**Time:** Start with Dashboard (2h), then Tenants (3h)

---

## 📋 **Step 1: Copy Essential UI Components** (30 min)

### **From Reference → Our System:**

Copy these files from `Frontend Designer Reference/src/components/ui/` to `apps/admin/components/ui/`:

1. **✅ card.tsx** - StatCard component for metrics
2. **✅ table.tsx** - DataTable with sorting/pagination
3. **✅ modal.tsx** - Dialog modals
4. **✅ use-toast.ts** + **toast.tsx** + **toaster.tsx** - Notifications

**Command:**

```bash
# From project root
cp "Frontend Designer Reference/src/components/ui/card.tsx" "apps/admin/components/ui/"
cp "Frontend Designer Reference/src/components/ui/table.tsx" "apps/admin/components/ui/"
cp "Frontend Designer Reference/src/components/ui/modal.tsx" "apps/admin/components/ui/"
cp "Frontend Designer Reference/src/components/ui/toast.tsx" "apps/admin/components/ui/"
cp "Frontend Designer Reference/src/components/ui/toaster.tsx" "apps/admin/components/ui/"
cp "Frontend Designer Reference/src/components/ui/use-toast.ts" "apps/admin/components/ui/"
```

### **Copy Layout Components:**

From `Frontend Designer Reference/src/components/layout/` to `apps/admin/components/layout/`:

1. **✅ app-shell.tsx** - Main layout wrapper
2. **✅ sidebar.tsx** - Navigation sidebar
3. **✅ breadcrumb.tsx** - Breadcrumb navigation

```bash
cp "Frontend Designer Reference/src/components/layout/app-shell.tsx" "apps/admin/components/layout/"
cp "Frontend Designer Reference/src/components/layout/sidebar.tsx" "apps/admin/components/layout/"
cp "Frontend Designer Reference/src/components/layout/breadcrumb.tsx" "apps/admin/components/layout/"
```

---

## 📋 **Step 2: Create Navigation Config** (15 min)

**File:** `apps/admin/lib/navigation.tsx`

```typescript
import {
  LayoutDashboard,
  Building2,
  Users,
  Ticket,
  Upload,
  Settings,
  Shield,
  BarChart3,
} from "lucide-react";
import type { NavigationItem } from "@/components/layout/sidebar";

export const systemAdminNavigation: NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "Tenants",
    href: "/tenants",
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    label: "System Admins",
    href: "/system-admins",
    icon: <Shield className="h-4 w-4" />,
  },
  {
    label: "Settings",
    href: "/settings",
    icon: <Settings className="h-4 w-4" />,
  },
];

export const supportManagerNavigation: NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "Tickets",
    href: "/tickets",
    icon: <Ticket className="h-4 w-4" />,
  },
  {
    label: "Teams",
    href: "/teams",
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: "Users",
    href: "/users",
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: "Analytics",
    href: "/analytics",
    icon: <BarChart3 className="h-4 w-4" />,
  },
];

export const supportAgentNavigation: NavigationItem[] = [
  {
    label: "My Tickets",
    href: "/tickets",
    icon: <Ticket className="h-4 w-4" />,
  },
  {
    label: "Teams",
    href: "/teams",
    icon: <Users className="h-4 w-4" />,
  },
];

export function getNavigationForRole(role: string): NavigationItem[] {
  switch (role) {
    case "system_admin":
      return systemAdminNavigation;
    case "support_manager":
      return supportManagerNavigation;
    case "support_agent":
      return supportAgentNavigation;
    default:
      return [];
  }
}
```

---

## 📋 **Step 3: Dashboard Page with Real APIs** (1h)

**File:** `apps/admin/app/dashboard/page.tsx`

```typescript
"use client";

import { useEffect, useState } from "react";
import { LayoutDashboard, Users, Ticket, TrendingUp } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { StatCard } from "@/components/ui/card";
import { DataTable, type TableColumn } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface DashboardMetrics {
  totalTenants: number;
  activeTenants: number;
  totalTickets: number;
  openTickets: number;
}

interface RecentTenant {
  id: string;
  name: string;
  subdomain: string;
  status: string;
  created_at: string;
  user_count?: number;
}

export default function DashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [recentTenants, setRecentTenants] = useState<RecentTenant[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchDashboardData() {
      try {
        // Fetch tenants (for system admin)
        const tenantsRes = await fetch("/api/tenants?limit=10");
        const tenantsData = await tenantsRes.json();

        if (tenantsData.data) {
          const tenants = tenantsData.data;
          setRecentTenants(tenants.slice(0, 5));

          // Calculate metrics
          setMetrics({
            totalTenants: tenantsData.meta?.total || tenants.length,
            activeTenants: tenants.filter(
              (t: RecentTenant) => t.status === "active"
            ).length,
            totalTickets: 0, // TODO: Add tickets count API
            openTickets: 0,
          });
        }
      } catch (error) {
        console.error("Failed to fetch dashboard data:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchDashboardData();
  }, []);

  const columns: TableColumn<RecentTenant>[] = [
    {
      key: "name",
      label: "Tenant Name",
      render: (_, row) => (
        <div>
          <p className="font-semibold">{row.name}</p>
          <p className="text-xs text-muted-foreground">{row.subdomain}</p>
        </div>
      ),
    },
    {
      key: "user_count",
      label: "Users",
      render: (value) => value || "0",
    },
    {
      key: "status",
      label: "Status",
      render: (value) => (
        <Badge variant={value === "active" ? "success" : "warning"} size="sm">
          {value}
        </Badge>
      ),
    },
    {
      key: "created_at",
      label: "Created",
      render: (value) => new Date(value).toLocaleDateString(),
    },
  ];

  if (loading) {
    return (
      <AppShell title="Dashboard" description="Loading...">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Dashboard"
      description="Overview of all tenants, tickets, and system performance"
      breadcrumbs={[
        { label: "Home", href: "/dashboard" },
        { label: "Dashboard" },
      ]}
      activeHref="/dashboard"
    >
      {/* Metrics Cards */}
      <section className="grid gap-4 lg:grid-cols-4">
        <StatCard
          title="Total Tenants"
          value={metrics?.totalTenants || 0}
          description="All registered tenants"
          icon={<Building2 className="h-5 w-5" />}
          trend={{ value: 12, isPositive: true }}
          color="blue"
        />
        <StatCard
          title="Active Tenants"
          value={metrics?.activeTenants || 0}
          description="Currently active"
          icon={<TrendingUp className="h-5 w-5" />}
          color="green"
        />
        <StatCard
          title="Total Tickets"
          value={metrics?.totalTickets || 0}
          description="All time tickets"
          icon={<Ticket className="h-5 w-5" />}
          color="violet"
        />
        <StatCard
          title="Open Tickets"
          value={metrics?.openTickets || 0}
          description="Need attention"
          icon={<Ticket className="h-5 w-5" />}
          color="orange"
        />
      </section>

      {/* Recent Tenants Table */}
      <section className="mt-6 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-lg font-semibold">Recent Tenants</p>
            <p className="text-sm text-muted-foreground">
              Latest registered tenants
            </p>
          </div>
          <Button variant="link" className="px-0" asChild>
            <a href="/tenants">View All</a>
          </Button>
        </div>
        <DataTable
          columns={columns}
          data={recentTenants}
          sorting={{
            column: "created_at",
            direction: "desc",
            onSort: () => {},
          }}
        />
      </section>
    </AppShell>
  );
}
```

---

## 📋 **Step 4: Update Root Layout** (15 min)

**File:** `apps/admin/app/layout.tsx`

Add the Toaster for notifications:

```typescript
import { Toaster } from "@/components/ui/toaster";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
```

---

## 📋 **Step 5: Test Dashboard** (15 min)

1. **Run the app:**

   ```bash
   cd apps/admin
   npm run dev
   ```

2. **Visit:** `http://localhost:3000/dashboard`

3. **Verify:**
   - ✅ Metrics cards show
   - ✅ Recent tenants table loads
   - ✅ Data comes from `/api/tenants`
   - ✅ Sidebar navigation works
   - ✅ Layout looks good

---

## 📋 **Step 6: Tenants Page (Next Priority)** (2-3h)

**File:** `apps/admin/app/tenants/page.tsx`

Similar structure to reference `companies/page.tsx` but using our `/api/tenants` endpoints:

```typescript
"use client";

import { useState, useEffect } from "react";
import { Building2, Eye, Pencil, Plus, Search } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { StatCard } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/components/ui/table";
import { Modal, ModalContent } from "@/components/ui/modal";
import { toast } from "@/components/ui/use-toast";

export default function TenantsPage() {
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetchTenants();
  }, []);

  async function fetchTenants() {
    try {
      const res = await fetch("/api/tenants");
      const data = await res.json();
      setTenants(data.data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch tenants",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  // ... rest of implementation similar to companies/page.tsx
  // But using our API endpoints!
}
```

---

## 🎯 **Success Checklist**

### **Phase 1 Complete:**

- [ ] UI components copied
- [ ] Layout components copied
- [ ] Navigation configured
- [ ] Dashboard page working
- [ ] Data loads from real APIs
- [ ] Toast notifications work

### **Phase 2 Next:**

- [ ] Tenants page with full CRUD
- [ ] Modals for create/edit/view
- [ ] Search and filters
- [ ] Pagination working

---

## 💡 **Key Integration Points**

### **1. API Calls:**

```typescript
// List with RPC
const res = await fetch("/api/tenants");
// Returns: { data: [...], meta: { total, page, limit } }

// Create
await fetch("/api/tenants", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(tenantData),
});

// Update
await fetch(`/api/tenants/${id}`, {
  method: "PATCH",
  body: JSON.stringify(updates),
});
```

### **2. Toast Notifications:**

```typescript
import { toast } from "@/components/ui/use-toast";

toast({
  title: "Success",
  description: "Tenant created successfully",
  variant: "success",
});
```

### **3. Modal Usage:**

```typescript
const [isOpen, setIsOpen] = useState(false)

<Modal open={isOpen} onOpenChange={setIsOpen}>
  <ModalContent>
    {/* Your form here */}
  </ModalContent>
</Modal>
```

---

## 🚀 **Next Steps**

1. **Copy components** (30 min)
2. **Create navigation** (15 min)
3. **Implement dashboard** (1h)
4. **Test thoroughly** (15 min)
5. **Move to Tenants page** (2-3h)

**Total Time:** ~5 hours for Dashboard + Tenants with full CRUD

---

**Ready to start?** Begin with copying the UI components, then we'll wire up the Dashboard page! 🎉
