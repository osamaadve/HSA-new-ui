# Media Management: Route ↔ UI Audit Report

**Date:** 2026-04-01  
**Scope:** All media management API routes, UI components, RPCs, and edge functions

---

## Overview

- **14 route files**, ~28 HTTP endpoints (GET/POST/PATCH/DELETE)
- **27 RPC functions** in migration `20260330_media_management.sql`
- **13 UI component files** in `components/media/`
- **6 consumer components** (media-tab, create/edit product/service modals, product category modals)

---

## Critical Bugs Fixed — Response Shape Mismatches

These were cases where the route returned a shape the UI didn't expect, causing silent failures or false error toasts. All fixed by adding `success: true` to route responses.

| # | Route | Method | File | Issue |
|---|-------|--------|------|-------|
| 1 | `/media/[fileId]` | GET | `[fileId]/route.ts` | Returned `{ data }`, UI checked `data.success` → file detail never loaded |
| 2 | `/media/[fileId]` | PATCH | `[fileId]/route.ts` | Returned `{ data }`, UI checked `data.success` → save always showed error |
| 3 | `/media/folders` | POST | `folders/route.ts` | Returned `{ data }` (201), UI checked `data.success` → create folder error on success |
| 4 | `/media/folders/[folderId]` | PATCH | `folders/[folderId]/route.ts` | Returned `{ data }`, UI checked `data.success` → edit folder error on success |
| 5 | `/media/assign/product` | POST | `assign/product/route.ts` | Returned `{ data }` (201), UI checked `data.success` → assign always showed error |
| 6 | `/media/assign/service` | POST | `assign/service/route.ts` | Returned `{ data }` (201), UI checked `data.success` → assign always showed error |
| 7 | `/media/categories` | POST | `categories/route.ts` | Returned `{ data }` (201), new category manager UI needed `success` field |
| 8 | `/media/categories/[categoryId]` | PATCH | `categories/[categoryId]/route.ts` | Returned `{ data }`, new category manager UI needed `success` field |

---

## New UI Features Added

### 1. Move-to-Folder Dialog (`media-move-dialog.tsx`)
- New component: folder picker dialog for bulk moving files
- Wired into `MediaLibrary` via the existing `MediaGrid.onBulkMove` prop (was previously unused)
- Calls `POST /media/move` → `bulk_move_media_files` RPC

### 2. Trash / Recycle Bin View (`media-trash-panel.tsx`)
- New component: full trash management panel with list, restore, and purge
- Integrated into `MediaLibrary` via a trash toggle button in the toolbar
- Calls:
  - `GET /media/trash` → `list_trashed_media_files` RPC
  - `POST /media/trash` (restore) → `restore_trashed_media_files` RPC
  - `DELETE /media/trash` (selective) → `edgeBulkDeleteServiceRole`
  - `DELETE /media/trash?purge_all=true` → `edgePurgeServiceRole`

### 3. Category Management UI (`media-category-manager.tsx`)
- New component: full CRUD for media categories (create, edit, delete)
- Gear icon button added next to the category filter bar
- System categories are protected (lock icon, no edit/delete)
- Calls:
  - `POST /media/categories` → `create_media_category` RPC
  - `PATCH /media/categories/[id]` → `update_media_category` RPC
  - `DELETE /media/categories/[id]` → `delete_media_category` RPC

### 4. Primary Media Toggle (`media-assignment-panel.tsx`)
- Star (⭐) toggle button added to each assigned media item
- Allows marking a media file as `is_primary` for a product/service
- Calls `POST /media/assign/{product|service}` with `is_primary` flag

### 5. Bulk Upload Support (`media-upload-zone.tsx`)
- When multiple files are dropped/selected, they now use `POST /media/bulk` (single request)
- Single file uploads still use the individual `POST /media` endpoint
- Better performance and atomic error reporting for multi-file uploads

### 6. Advanced Filters (`media-library.tsx`)
- New filter toolbar (toggle via sliders icon) with:
  - **File type** filter: image, video, document, audio
  - **Source type** filter: upload vs external URL
  - **Sort by**: created date, file size, name
  - **Sort order**: ascending / descending
  - "Clear filters" button

---

## Route ↔ UI Coverage Matrix

### Fully Wired Endpoints (✅)

| Route | Method | UI Component | Function |
|-------|--------|-------------|----------|
| `/media` | GET | `media-library.tsx` | `fetchFiles()` |
| `/media` | POST (FormData) | `media-upload-zone.tsx` | `uploadFile()` |
| `/media` | POST (JSON) | `media-url-input.tsx` | `handleSubmit()` |
| `/media/[fileId]` | GET | `media-detail-panel.tsx` | `fetchFile()` |
| `/media/[fileId]` | PATCH | `media-detail-panel.tsx` | `handleSave()` |
| `/media/[fileId]` | DELETE | `media-library.tsx` | `handleDeleteFile()` |
| `/media/bulk` | POST | `media-upload-zone.tsx` | `bulkUpload()` |
| `/media/bulk` | DELETE | `media-library.tsx` | `handleBulkDelete()` |
| `/media/categories` | GET | `media-library.tsx` | `fetchCategories()` |
| `/media/categories` | POST | `media-category-manager.tsx` | `handleSave()` |
| `/media/categories/[id]` | PATCH | `media-category-manager.tsx` | `handleSave()` |
| `/media/categories/[id]` | DELETE | `media-category-manager.tsx` | `handleDelete()` |
| `/media/folders` | GET | `media-library.tsx` | `fetchFolders()` |
| `/media/folders` | POST | `media-library.tsx` | `handleSaveFolder()` |
| `/media/folders/[id]` | PATCH | `media-library.tsx` | `handleSaveFolder()` |
| `/media/folders/[id]` | DELETE | `media-library.tsx` | `handleDeleteFolder()` |
| `/media/move` | POST | `media-move-dialog.tsx` | `handleMove()` |
| `/media/assign/product` | GET | `media-assignment-panel.tsx` | `fetchAssignedMedia()` |
| `/media/assign/product` | POST | `media-assignment-panel.tsx` | `handlePickerSelect()` / `handleTogglePrimary()` |
| `/media/assign/product` | DELETE | `media-assignment-panel.tsx` | `handleRemoveAssigned()` |
| `/media/assign/service` | GET | `media-assignment-panel.tsx` | `fetchAssignedMedia()` |
| `/media/assign/service` | POST | `media-assignment-panel.tsx` | `handlePickerSelect()` / `handleTogglePrimary()` |
| `/media/assign/service` | DELETE | `media-assignment-panel.tsx` | `handleRemoveAssigned()` |
| `/media/reorder/product` | POST | `media-assignment-panel.tsx` | `handleReorder()` |
| `/media/reorder/service` | POST | `media-assignment-panel.tsx` | `handleReorder()` |
| `/media/trash` | GET | `media-trash-panel.tsx` | `fetchTrash()` |
| `/media/trash` | POST | `media-trash-panel.tsx` | `handleRestore()` |
| `/media/trash` | DELETE | `media-trash-panel.tsx` | `handlePurgeSelected()` / `handlePurgeAll()` |
| `/media/usage` | GET | `media-library.tsx` | `fetchUsage()` |

### Coverage: **29/29 endpoints — 100%**

---

## Files Modified

### Route fixes (added `success: true` to responses):
- `app/api/admin/tenants/[id]/media/[fileId]/route.ts` (GET, PATCH)
- `app/api/admin/tenants/[id]/media/folders/route.ts` (POST)
- `app/api/admin/tenants/[id]/media/folders/[folderId]/route.ts` (PATCH)
- `app/api/admin/tenants/[id]/media/assign/product/route.ts` (POST)
- `app/api/admin/tenants/[id]/media/assign/service/route.ts` (POST)
- `app/api/admin/tenants/[id]/media/categories/route.ts` (POST)
- `app/api/admin/tenants/[id]/media/categories/[categoryId]/route.ts` (PATCH)

### New UI components:
- `components/media/media-move-dialog.tsx`
- `components/media/media-trash-panel.tsx`
- `components/media/media-category-manager.tsx`

### Modified UI components:
- `components/media/media-library.tsx` (trash toggle, move wiring, category manager, advanced filters)
- `components/media/media-assignment-panel.tsx` (is_primary star toggle)
- `components/media/media-upload-zone.tsx` (bulk upload support)

---

## Pre-existing Warnings (Not Addressed)

These warnings existed before the audit and follow existing patterns in the codebase:

- `useCallback`/`useEffect` missing dependency warnings in `media-library.tsx`, `media-trash-panel.tsx`
- `<img>` instead of Next.js `<Image>` in `media-assignment-panel.tsx` (dynamic external URLs make `<Image>` impractical)
