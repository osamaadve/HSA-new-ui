# Resizable Table Columns — Development Guide

> **Last updated:** April 2026  
> **Scope:** Admin UI — `apps/admin/`  
> **Audience:** Developers migrating remaining tables

---

## Quick Start — Enable Resizable Columns on Any Table

### Step 1: Import from the correct module

```tsx
// ✅ Use this DataTable (custom, supports resizable)
import { DataTable, TableColumn } from "@/components/ui/table"

// ❌ NOT this one (@tanstack/react-table, no resize support)
// import { DataTable } from "@/components/ui/data-table"
```

> **There are two DataTable components in the codebase.** Only `components/ui/table.tsx` supports
> resizable columns. Tables currently using `components/ui/data-table.tsx` (the @tanstack version)
> need to be rewritten to use `components/ui/table.tsx` first — see the Migration Guide below.

### Step 2: Add width constraints to every column

```tsx
const columns: TableColumn<MyData>[] = [
  {
    key: "name",
    label: "الاسم",
    sortable: true,
    minWidth: 120,     // minimum drag/auto-fit width (px)
    maxWidth: 300,     // maximum drag/auto-fit width (px)
    // resizable: true  ← implicit when table is resizable
  },
  {
    key: "email",
    label: "البريد الإلكتروني",
    minWidth: 150,
    maxWidth: 350,
  },
  {
    key: "select",               // checkbox column
    label: "...",
    resizable: false,            // ← disable resize
    width: "48",                 // ← fixed width string (parsed as default px)
    minWidth: 40,
    maxWidth: 56,
  },
  {
    key: "actions",
    label: "الإجراءات",
    align: "right",
    resizable: false,
    width: "56",
    minWidth: 48,
    maxWidth: 72,
  },
]
```

### Step 3: Pass resizable props to DataTable

```tsx
<DataTable
  columns={columns}
  data={data}
  resizable                                   // ← enables resize mode
  resizeStorageKey="my-page-col-widths"       // ← persists widths in localStorage
/>
```

### Step 4: Remove redundant card wrappers

If the page wraps your table in its own `<div className="border bg-card ..."><div className="p-6">`,
**remove it**. The DataTable renders its own card with border, background, and rounded corners.
Leaving the wrapper wastes horizontal space and creates double borders.

```diff
  {/* ❌ Before — double wrapper */}
- <div className="rounded-md border bg-card shadow-sm">
-   <div className="p-6">
-     <MyTable data={data} />
-   </div>
- </div>

  {/* ✅ After — DataTable is its own card */}
+ <MyTable data={data} />
```

### Step 5: Clear stale localStorage

After changing column definitions, old cached widths will be stale.  
Tell testers to **clear the storage key** or click the **"ملاءمة تلقائية"** toolbar button.

DevTools → Application → Local Storage → delete the `resizeStorageKey` entry.

---

## Width Guidelines by Column Type

Use these as defaults. Adjust based on actual content.

| Column Type | `minWidth` | `maxWidth` | `resizable` | Notes |
|-------------|-----------|-----------|-------------|-------|
| **Checkbox / Select** | 40 | 56 | `false` | Fixed. Set `width: "48"` |
| **Actions (⋯ menu)** | 48 | 72 | `false` | Fixed. Set `width: "56"` |
| **Short text** (status, role) | 70 | 160 | `true` | Badges, single words |
| **Medium text** (name, date) | 100 | 300 | `true` | Names, formatted dates |
| **Long text** (email, URL) | 150 | 400 | `true` | May need auto-fit |
| **Number / Count** | 60 | 130 | `true` | Compact |
| **Multi-line / Rich** (name + subtitle) | 180 | 450 | `true` | Stacked content |

**Rule of thumb:** Every column MUST have `minWidth` and `maxWidth`. Columns without them
default to 60–800px and will create uneven gaps.

---

## Table Inventory

### ✅ Already migrated (uses `components/ui/table.tsx` + resizable)

| Table | Storage Key | File |
|-------|------------|------|
| Tenants | `admin-tenants-col-widths` | `components/tenants/tenants-table.tsx` |
| System Admins | `admin-system-admins-col-widths` | `components/system-admins/system-admins-table.tsx` |
| Audit Logs | `admin-audit-logs-col-widths` | `app/(admin)/audit-logs/audit-logs-content.tsx` |
| Users | `admin-users-col-widths` | `app/(admin)/users/page.tsx` |

### 🔄 Pending — uses `components/ui/table.tsx` but not yet resizable

These tables already import from `table.tsx`. They only need **Step 2–4** above.

| File | Suggested Storage Key |
|------|-----------------------|
| `components/tenants/tabs/products-tab.tsx` | `admin-tenant-products-col-widths` |
| `components/tenants/tabs/districts-tab.tsx` | `admin-tenant-districts-col-widths` |
| `components/tenants/tabs/knowledge-base-tab.tsx` | `admin-tenant-kb-col-widths` |
| `components/tenants/tabs/service-catalog-tab.tsx` | `admin-tenant-services-col-widths` |
| `components/tenants/tabs/ticket-management-tab.tsx` | `admin-tenant-tickets-col-widths` |
| `components/tenants/tabs/ticket-settings-tab.tsx` | `admin-tenant-ticket-settings-col-widths` |
| `components/tenants/tabs/user-management-tab.tsx` | `admin-tenant-users-col-widths` |

### ⚠️ Requires rewrite — uses `components/ui/data-table.tsx` (@tanstack)

These tables use `@tanstack/react-table`'s `ColumnDef` API. They need to be **rewritten** to use
`TableColumn` from `components/ui/table.tsx` before resizable can be enabled.

| File | Current Import |
|------|---------------|
| `components/tickets/tickets-table.tsx` | `import { DataTable } from "@/components/ui/data-table"` |
| `app/(manager)/manager-products/page.tsx` | `import { DataTable } from "@/components/ui/data-table"` |
| `app/(manager)/manager-services/page.tsx` | `import { DataTable } from "@/components/ui/data-table"` |

---

## Migration Guide: @tanstack `data-table.tsx` → `table.tsx`

For tables in the **⚠️ Requires rewrite** list:

### 1. Change the import

```diff
- import { DataTable } from "@/components/ui/data-table"
- import { ColumnDef } from "@tanstack/react-table"
+ import { DataTable, TableColumn } from "@/components/ui/table"
```

### 2. Rewrite column definitions

```diff
- const columns: ColumnDef<MyType>[] = [
-   {
-     accessorKey: "name",
-     header: "الاسم",
-     cell: ({ row }) => <span>{row.getValue("name")}</span>,
-   },
- ]
+ const columns: TableColumn<MyType>[] = [
+   {
+     key: "name",
+     label: "الاسم",
+     sortable: true,
+     minWidth: 120,
+     maxWidth: 300,
+     render: (value) => <span>{value as string}</span>,
+   },
+ ]
```

**Key differences:**

| @tanstack (`ColumnDef`) | Custom (`TableColumn`) |
|------------------------|----------------------|
| `accessorKey: "field"` | `key: "field"` |
| `header: "Label"` | `label: "Label"` |
| `cell: ({ row }) => ...` | `render: (value, row) => ...` |
| Sorting via `useReactTable` config | `sortable: true` + `sorting` prop |
| No width control | `minWidth`, `maxWidth`, `width` |

### 3. Update the DataTable JSX

```diff
  <DataTable
    columns={columns}
    data={data}
-   searchKey="name"
+   resizable
+   resizeStorageKey="my-table-col-widths"
+   pagination={{ page, limit, total, onPageChange }}
  />
```

> **Note:** The `searchKey` prop doesn't exist on `table.tsx`'s DataTable. Search/filter
> should be handled by the parent component (this is already the pattern in most pages).

---

## Architecture Reference

### Files

| File | Purpose |
|------|---------|
| `components/ui/use-resizable-columns.ts` | Core hook — drag logic, measurement, persistence, RTL detection |
| `components/ui/table.tsx` | `DataTable` component — rendering, scroll container, resize handles |
| `components/ui/data-table.tsx` | Legacy @tanstack DataTable — **does NOT support resizable** |

### Render structure

```
┌─ div.overflow-clip.rounded-2xl.border ──────────────────┐
│                                                          │
│  ┌─ Auto-fit toolbar ("ملاءمة تلقائية") ──────────────┐  │
│  └────────────────────────────────────────────────────┘  │
│                                                          │
│  ┌─ div.overflow-x-auto (scroll container) ───────────┐  │
│  │                                                     │  │
│  │  ┌─ table.table-fixed (width = Σ column widths) ─┐ │  │
│  │  │                                                │ │  │
│  │  │  ┌──────┬─handle─┬──────┬─handle─┬──────┐     │ │  │
│  │  │  │  th  │   ▐    │  th  │   ▐    │  th  │     │ │  │
│  │  │  ├──────┼────────┼──────┼────────┼──────┤     │ │  │
│  │  │  │  td  │        │  td  │        │  td  │     │ │  │
│  │  │  └──────┴────────┴──────┴────────┴──────┘     │ │  │
│  │  └────────────────────────────────────────────────┘ │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                          │
│  ┌─ Pagination ────────────────────────────────────────┐  │
│  └─────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
```

### Table width calculation

The table width is computed as `max(sum of all column pixel widths, 100%)`:
- If columns fit within the container → table fills the container with no gaps
- If columns exceed the container → horizontal scroll activates
- The outer wrapper uses `overflow-clip` (not `overflow-hidden`) to preserve border-radius
  clipping without blocking the inner scrollbar

### `useResizableColumns` hook API

**Input:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `columns` | `ResizableColumnConfig[]` | Yes | `{ key, minWidth?, maxWidth?, defaultWidth? }` |
| `storageKey` | `string` | No | localStorage key for persistence |
| `tableRef` | `RefObject<HTMLTableElement>` | Yes | Ref to the `<table>` element |
| `containerRef` | `RefObject<HTMLElement>` | No | Ref to the scroll container (for auto-fit) |

**Output:**

| Property | Type | Description |
|----------|------|-------------|
| `widths` | `Record<string, number>` | Current column widths in px |
| `isResizing` | `boolean` | Whether a drag is in progress |
| `resizingColumn` | `string \| null` | Key of the column being dragged |
| `handleMouseDown` | `(key, event) => void` | Attach to resize handle |
| `handleTouchStart` | `(key, event) => void` | Attach to resize handle (touch) |
| `autoFitColumn` | `(key) => void` | Measure and fit a single column |
| `autoFitAll` | `() => void` | Measure all columns, scale to fit container |
| `resetWidths` | `() => void` | Reset to defaults, clear localStorage |

### `TableColumn` interface

```tsx
export interface TableColumn<T> {
  key: keyof T | string
  label: string
  sortable?: boolean
  width?: string             // static width (non-resizable tables)
  align?: "left" | "center" | "right"
  render?: (value: T[keyof T] | undefined, row: T) => React.ReactNode
  resizable?: boolean        // default: true (when table resizable=true)
  minWidth?: number          // default: 60
  maxWidth?: number          // default: 800
}
```

### Auto-fit algorithm

1. Temporarily remove width constraints on all cells in each column
2. Measure `scrollWidth` of every cell to find the natural (widest) content width
3. Clamp each measured width between `minWidth` and `maxWidth`
4. If total clamped widths > container `clientWidth`:
   - Scale all proportionally: `newWidth = clamped × (containerWidth / totalClamped)`
   - Enforce `minWidth` floor after scaling
5. Apply final widths and persist to localStorage

---

## Design Decisions & Pitfalls

### `overflow-clip` vs `overflow-hidden`
The outer card uses `overflow-clip`. Both clip for `border-radius`, but `overflow-hidden` creates
a scroll context that blocks the inner `overflow-x-auto`. `overflow-clip` only clips paint.
Requires Tailwind v3.3+ / CSS `overflow: clip`.

### RTL support
Drag direction auto-detects via `getComputedStyle(table).direction`. The resize handle uses
`-end-1.5` (CSS logical property) so it sits on the correct edge in both LTR and RTL.

### Text alignment
All `<th>` and `<td>` default to `text-right` for RTL. Override per-column with `align: "center"` or `align: "left"`.

### Common mistakes

1. **Missing `minWidth`/`maxWidth`** → Column defaults to 60–800px range, looks inconsistent
2. **Wrapping DataTable in a card** → Double border, wasted padding. DataTable IS a card.
3. **Using wrong DataTable import** → `data-table.tsx` does NOT support resizable
4. **Stale localStorage** → After changing column defs, old cached widths persist. Clear storage or click "ملاءمة تلقائية"
5. **`table-fixed` without explicit widths** → Extra space is distributed unevenly

---

## Checklist for Adding Resizable to a Table

- [ ] Import `DataTable` and `TableColumn` from `@/components/ui/table`
- [ ] Define `minWidth` and `maxWidth` on **every** column
- [ ] Set `resizable: false` + fixed `width` on checkbox/action columns
- [ ] Pass `resizable` and `resizeStorageKey` to `<DataTable>`
- [ ] Remove any outer `<div className="border bg-card ..."><div className="p-6">` wrapper
- [ ] Clear the `resizeStorageKey` from localStorage after making changes
- [ ] Test at multiple viewport widths (desktop, tablet, mobile)
- [ ] Verify horizontal scroll appears when columns exceed viewport
- [ ] Verify auto-fit ("ملاءمة تلقائية") doesn't push table off-screen

---

## Future Improvements

- [ ] Double-click resize handle to auto-fit that single column
- [ ] Keyboard resizing (← → with resize handle focused)
- [ ] Column reordering via drag-and-drop
- [ ] Column visibility toggle (show/hide columns)
- [ ] Server-side persistence (replace localStorage for cross-device sync)
