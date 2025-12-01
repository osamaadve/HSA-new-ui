# 🎨 Admin Dashboard Integration Plan

**Date:** November 30, 2024  
**Status:** Planning Phase  
**Objective:** Integrate beautiful reference UI with working API backend

---

## 📊 **Current State Assessment**

### **What We Have:**

#### **Backend (100% Complete)** ✅

- ✅ 25 database functions (Teams, Users, Tickets, Attachments)
- ✅ 22 API routes with RPC calls
- ✅ Complete schema isolation
- ✅ Role-based access control
- ✅ Audit logging
- ✅ 2,451 lines of production SQL

#### **Frontend Reference** ✅

- ✅ Beautiful admin dashboard design
- ✅ Modern UI components (shadcn/ui)
- ✅ Arabic/RTL support
- ✅ Responsive layout
- ✅ Professional components:
  - AppShell (layout wrapper)
  - Sidebar (collapsible navigation)
  - DataTable (with sorting/pagination)
  - StatCard (metrics display)
  - Modal (dialogs)
  - Forms (inputs, selects)
  - Toast notifications

#### **Existing Admin App** 🟡

- 🟡 Basic pages exist (dashboard, tenants, users, teams, tickets)
- 🟡 Simple UI (needs upgrade)
- 🟡 No unified layout
- 🟡 Missing many features

---

## 🎯 **Integration Strategy**

### **Phase 1: Foundation Setup** (2-3 hours)

#### **1.1 Copy UI Components**

Copy these components from reference to `apps/admin/components/ui/`:

- ✅ `card.tsx` (StatCard component)
- ✅ `table.tsx` (DataTable with sorting/pagination)
- ✅ `modal.tsx` (Dialog modals)
- ✅ `badge.tsx` (Status badges)
- ✅ `button.tsx` (Modern buttons)
- ✅ `input.tsx` (Form inputs)
- ✅ `select.tsx` (Dropdowns)
- ✅ `toast.tsx` + `toaster.tsx` + `use-toast.ts` (Notifications)
- ✅ `pagination.tsx` (Table pagination)
- ✅ `tabs.tsx` (Tab navigation)

#### **1.2 Copy Layout Components**

Copy these to `apps/admin/components/layout/`:

- ✅ `app-shell.tsx` (Main layout wrapper)
- ✅ `sidebar.tsx` (Navigation sidebar)
- ✅ `header.tsx` (Top header)
- ✅ `breadcrumb.tsx` (Breadcrumb navigation)

#### **1.3 Update Navigation**

Create `apps/admin/lib/navigation.tsx`:

```typescript
import {
  LayoutDashboard,
  Building2,
  Users,
  Ticket,
  Upload,
  Settings,
} from "lucide-react";

export const systemAdminNavigation = [
  { label: "Dashboard", href: "/dashboard", icon: <LayoutDashboard /> },
  { label: "Tenants", href: "/tenants", icon: <Building2 /> },
  { label: "System Admins", href: "/system-admins", icon: <Users /> },
  { label: "Settings", href: "/settings", icon: <Settings /> },
];

export const supportManagerNavigation = [
  { label: "Dashboard", href: "/dashboard", icon: <LayoutDashboard /> },
  { label: "Tickets", href: "/tickets", icon: <Ticket /> },
  { label: "Teams", href: "/teams", icon: <Users /> },
  { label: "Users", href: "/users", icon: <Users /> },
  { label: "Reports", href: "/reports", icon: <ChartNoAxesCombined /> },
];

export const supportAgentNavigation = [
  { label: "My Tickets", href: "/tickets", icon: <Ticket /> },
  { label: "Teams", href: "/teams", icon: <Users /> },
];

export const customerNavigation = [
  { label: "My Tickets", href: "/tickets", icon: <Ticket /> },
  { label: "Create Ticket", href: "/tickets/new", icon: <Plus /> },
];
```

---

### **Phase 2: Dashboard Page** (1-2 hours)

#### **2.1 Update Dashboard** ✨ **HIGH PRIORITY**

**File:** `apps/admin/app/dashboard/page.tsx`

**Features to Implement:**

1. **Metrics Cards** (StatCard)

   - Total Tenants (system_admin only)
   - Active Tickets
   - Response Time (avg)
   - Resolution Rate

2. **Charts**

   - Tickets trend (last 6 months)
   - Team performance

3. **Recent Activity Table**
   - Recent tickets (for managers/agents)
   - Recent tenants (for system_admin)

**API Integration:**

```typescript
// Fetch dashboard metrics
const metrics = await fetch("/api/dashboard-metrics");

// For system_admin: tenants list
const tenants = await fetch("/api/tenants?limit=5");

// For managers: tickets stats
const ticketsStats = await fetch("/api/tickets/stats");
```

---

### **Phase 3: Tenants Management** (2-3 hours)

#### **3.1 Tenants List Page** ✨ **HIGH PRIORITY**

**File:** `apps/admin/app/tenants/page.tsx`

**UI Components:**

1. **StatCards** at top:

   - Total Tenants
   - Active Tenants
   - Suspended Tenants
   - Total Users

2. **Search & Filters**

   - Search by name/subdomain
   - Filter by status (active/suspended)
   - Filter by subscription tier

3. **DataTable**

   - Columns: Name, Subdomain, Users, Teams, Status, Created Date
   - Actions: View, Edit, Suspend, Settings
   - Sorting & Pagination

4. **Modals**
   - View Modal (tenant details)
   - Edit Modal (update tenant)
   - Create Modal (new tenant)

**API Integration:**

```typescript
// List tenants
const { data, meta } = await fetch("/api/tenants?page=1&limit=50");

// Create tenant
await fetch("/api/tenants", {
  method: "POST",
  body: JSON.stringify(tenantData),
});

// Update tenant
await fetch(`/api/tenants/${id}`, {
  method: "PATCH",
  body: JSON.stringify(updates),
});

// Suspend tenant
await fetch(`/api/tenants/${id}/suspend`, { method: "POST" });
```

---

### **Phase 4: Users Management** (2-3 hours)

#### **4.1 Users List Page**

**File:** `apps/admin/app/users/page.tsx`

**UI Components:**

1. **StatCards**:

   - Total Users
   - Active Users
   - Support Agents
   - Customers

2. **DataTable**:

   - Columns: Name, Email, Role, Status, Last Login, Actions
   - Actions: View, Edit, Deactivate, Reset Password

3. **Modals**:
   - Create User (invite)
   - Edit User
   - View User Stats

**API Integration:**

```typescript
// List users (RPC)
const { data } = await fetch("/api/users");
// Uses list_tenant_users() RPC

// Create user
await fetch("/api/users", {
  method: "POST",
  body: JSON.stringify(userData),
});
// Uses create_tenant_user() RPC

// Update user
await fetch(`/api/users/${id}`, {
  method: "PATCH",
  body: JSON.stringify(updates),
});
// Uses update_tenant_user() RPC

// Deactivate user
await fetch(`/api/users/${id}`, { method: "DELETE" });
// Uses deactivate_tenant_user() RPC
```

---

### **Phase 5: Teams Management** (1-2 hours)

#### **5.1 Teams List Page**

**File:** `apps/admin/app/teams/page.tsx`

**UI Components:**

1. **StatCards**:

   - Total Teams
   - Active Members
   - Avg Team Size

2. **DataTable**:

   - Columns: Name, Description, Members, Active Tickets, Actions
   - Actions: View, Edit, Delete, Manage Members

3. **Modals**:
   - Create Team
   - Edit Team
   - Add/Remove Members

**API Integration:**

```typescript
// List teams
const { data } = await fetch("/api/teams");
// Uses list_teams() RPC

// Create team
await fetch("/api/teams", {
  method: "POST",
  body: JSON.stringify(teamData),
});
// Uses create_team() RPC

// Add member
await fetch("/api/teams/members", {
  method: "POST",
  body: JSON.stringify({ teamId, userId }),
});
// Uses add_team_member() RPC
```

---

### **Phase 6: Tickets Management** (3-4 hours)

#### **6.1 Tickets List Page**

**File:** `apps/admin/app/tickets/page.tsx`

**UI Components:**

1. **StatCards**:

   - Open Tickets
   - Pending Tickets
   - Resolved Today
   - Avg Response Time

2. **Filters**:

   - Status (open/pending/resolved/closed)
   - Priority (low/medium/high/urgent)
   - Category
   - Assignee
   - Date range

3. **DataTable** or **Kanban View**:

   - Ticket Number
   - Title
   - Customer
   - Priority Badge
   - Status Badge
   - Assigned To
   - Created Date
   - Actions: View, Edit, Assign, Close

4. **Quick Actions**:
   - Bulk assign
   - Bulk close
   - Export to CSV

**API Integration:**

```typescript
// List tickets
const { data } = await fetch("/api/tickets?status=open&priority=high");
// Uses list_tickets() RPC with role-based filtering

// Create ticket
await fetch("/api/tickets", {
  method: "POST",
  body: JSON.stringify(ticketData),
});
// Uses create_ticket() RPC with auto ticket number

// Update ticket
await fetch(`/api/tickets/${id}`, {
  method: "PATCH",
  body: JSON.stringify(updates),
});
// Uses update_ticket() RPC with status tracking

// Assign ticket
await fetch(`/api/tickets/${id}/assign`, {
  method: "POST",
  body: JSON.stringify({ assigneeId, teamId }),
});
// Uses assign_ticket() RPC
```

#### **6.2 Ticket Detail Page**

**File:** `apps/admin/app/tickets/[id]/page.tsx`

**UI Components:**

1. **Ticket Header**:

   - Ticket number badge
   - Title
   - Priority badge
   - Status badge
   - Created date
   - SLA deadline (countdown)

2. **Ticket Info**:

   - Customer details
   - Assigned to (user/team)
   - Category
   - Tags
   - Metadata

3. **Messages/Comments**:

   - Timeline of messages
   - Internal notes (agents only)
   - Add new message
   - File attachments

4. **Actions Sidebar**:
   - Change status
   - Change priority
   - Reassign
   - Add tags
   - Close ticket

**API Integration:**

```typescript
// Get ticket
const ticket = await fetch(`/api/tickets/${id}`);
// Uses get_ticket() RPC with full details

// Add message
await fetch(`/api/tickets/${id}/messages`, {
  method: "POST",
  body: JSON.stringify({ content, isInternal }),
});
// Uses add_ticket_message() RPC

// Get messages
const messages = await fetch(`/api/tickets/${id}/messages`);
// Uses get_ticket_messages() RPC
```

---

### **Phase 7: Attachments/Upload** (1 hour)

#### **7.1 File Upload Component**

**Component:** `apps/admin/components/upload/file-upload.tsx`

**Features:**

- Drag & drop
- File validation
- Progress bar
- Preview thumbnails
- Delete files

**API Integration:**

```typescript
// Upload file
const formData = new FormData();
formData.append("file", file);
formData.append("ticket_id", ticketId);

const { data } = await fetch("/api/upload", {
  method: "POST",
  body: formData,
});
// Uses create_attachment() RPC

// List attachments
const attachments = await fetch(`/api/upload?ticket_id=${ticketId}`);
// Uses list_attachments() RPC

// Delete attachment
await fetch("/api/upload", {
  method: "DELETE",
  body: JSON.stringify({ attachment_id }),
});
// Uses delete_attachment() RPC
```

---

### **Phase 8: System Admins Page** (2 hours)

#### **8.1 System Admins Management** ✨ **HIGH PRIORITY**

**File:** `apps/admin/app/system-admins/page.tsx`

**UI Components:**

1. **StatCards**:

   - Total Admins
   - Active Admins
   - Last Activity

2. **DataTable**:

   - Columns: Name, Email, Status, Last Login, Actions
   - Actions: Suspend, Reactivate, Delete

3. **Modals**:
   - Create Admin (with invite email)
   - Edit Admin

**API Integration:**

```typescript
// List system admins
const { data } = await fetch("/api/system-admins");

// Create admin
await fetch("/api/system-admins", {
  method: "POST",
  body: JSON.stringify(adminData),
});

// Suspend admin
await fetch(`/api/system-admins/${id}/suspend`, { method: "POST" });
```

---

## 📋 **Component Mapping**

### **Reference → Our System**

| Reference Component  | Our System   | Status       |
| -------------------- | ------------ | ------------ |
| `/companies`         | `/tenants`   | ✅ Adapt     |
| `/dashboard`         | `/dashboard` | ✅ Use       |
| `/teams-performance` | `/teams`     | ✅ Adapt     |
| `/reports`           | `/analytics` | 🟡 Future    |
| `/settings`          | `/settings`  | 🟡 Future    |
| AppShell             | AppShell     | ✅ Use       |
| Sidebar              | Sidebar      | ✅ Adapt nav |
| DataTable            | DataTable    | ✅ Use       |
| StatCard             | StatCard     | ✅ Use       |
| Modal                | Modal        | ✅ Use       |

---

## 🎨 **Design Adaptations Needed**

### **1. Language & RTL**

- Reference is Arabic (RTL)
- Decision: **Keep Arabic for system admins, offer English option**
- Update navigation labels to match our entities

### **2. Terminology**

- "Companies" → "Tenants"
- "Users" → keep as "Users"
- "Agents" → "Support Agents"
- "Teams" → keep as "Teams"

### **3. Colors & Branding**

- Reference uses nice blue/primary color
- Decision: **Keep color scheme, update logo/branding**

---

## ⚡ **Quick Wins (Do First)**

### **Priority 1: Core Components** (2h)

1. ✅ Copy all UI components
2. ✅ Copy layout components
3. ✅ Test components work

### **Priority 2: Dashboard** (2h)

1. ✅ Implement metrics cards
2. ✅ Wire up APIs
3. ✅ Add charts/graphs

### **Priority 3: Tenants Page** (3h)

1. ✅ Full CRUD UI
2. ✅ Wire up all APIs
3. ✅ Test thoroughly

### **Priority 4: System Admins** (2h)

1. ✅ Create management page
2. ✅ Wire up APIs
3. ✅ Add to navigation

---

## 🧪 **Testing Checklist**

### **For Each Page:**

- [ ] Components render correctly
- [ ] API calls work
- [ ] Loading states show
- [ ] Errors handled gracefully
- [ ] Toast notifications work
- [ ] Modals open/close
- [ ] Forms validate
- [ ] Tables sort/paginate
- [ ] Filters work
- [ ] Search works
- [ ] Actions work (edit, delete, etc.)
- [ ] Responsive on mobile
- [ ] RTL layout correct

---

## 📊 **Progress Tracking**

| Phase     | Task                   | Time      | Status     |
| --------- | ---------------------- | --------- | ---------- |
| 1         | Copy UI components     | 1h        | ⏳ Pending |
| 1         | Copy layout components | 1h        | ⏳ Pending |
| 1         | Setup navigation       | 0.5h      | ⏳ Pending |
| 2         | Dashboard page         | 2h        | ⏳ Pending |
| 3         | Tenants page           | 3h        | ⏳ Pending |
| 4         | Users page             | 3h        | ⏳ Pending |
| 5         | Teams page             | 2h        | ⏳ Pending |
| 6         | Tickets list           | 3h        | ⏳ Pending |
| 6         | Ticket detail          | 2h        | ⏳ Pending |
| 7         | Upload component       | 1h        | ⏳ Pending |
| 8         | System admins          | 2h        | ⏳ Pending |
| **TOTAL** | **All phases**         | **20.5h** | **0%**     |

---

## 🎯 **Success Criteria**

### **MVP (Minimum Viable Product):**

- ✅ All UI components working
- ✅ Dashboard with metrics
- ✅ Tenants full CRUD
- ✅ System admins management
- ✅ Beautiful, responsive UI
- ✅ All APIs wired up

### **Full Implementation:**

- ✅ Users management
- ✅ Teams management
- ✅ Tickets list & detail
- ✅ File uploads
- ✅ Search & filters
- ✅ Sorting & pagination
- ✅ Toast notifications
- ✅ Mobile responsive

---

## 🚀 **Next Steps**

### **Immediate (Today):**

1. Start Phase 1: Copy components
2. Test components work
3. Update navigation

### **Tomorrow:**

1. Phase 2: Dashboard
2. Phase 3: Tenants page

### **This Week:**

1. Complete Phases 1-4
2. Test thoroughly
3. Deploy to staging

---

**Created:** November 30, 2024  
**Target Completion:** December 7, 2024 (1 week)  
**Estimated Time:** 20.5 hours  
**Confidence:** 🟢 High (we have working APIs + beautiful UI)
