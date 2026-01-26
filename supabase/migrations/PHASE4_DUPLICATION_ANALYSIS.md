# Phase 4 Migration Duplication Analysis

## Overview

This document analyzes all Phase 4 migrations for potential function duplications and conflicts.

---

## Migration Files Analyzed

1. `phase4_auto_routing_functions.sql` - Auto-routing for civil services
2. `phase4_cleanup_duplicate_functions.sql` - Cleanup script (already created)
3. `phase4_cleanup_sla_deadline_duplicates.sql` - Cleanup script (already created)
4. `phase4_fix_function_overloading.sql` - Fixes list_agent_tickets overloading
5. `phase4_indexes_and_category_sync.sql` - Indexes and sync functions
6. `phase4_taiz_complete_seed_data.sql` - Seed data (no functions)
7. `phase4_update_category_sla_functions.sql` - Category/SLA updates
8. `phase4_update_dashboard_functions.sql` - Dashboard functions
9. `phase4_update_ticket_listing_functions.sql` - Ticket listing functions
10. `phase4_update_ticket_user_mutations.sql` - Ticket/user mutations
11. `phase4_update_user_listing_functions.sql` - User listing functions

---

## Functions Created/Modified by Each Migration

### 1. phase4_auto_routing_functions.sql

- ✅ `detect_service_from_text(TEXT, TEXT, TEXT, FLOAT)`
- ✅ `get_next_available_agent(TEXT, UUID, UUID)`
- ✅ `auto_route_ticket(UUID, UUID)`
- ✅ `preview_ticket_routing(UUID, TEXT, TEXT)`
- ✅ `trigger_auto_route_new_ticket()`

**Status:** ✅ No duplicates - All unique functions

---

### 2. phase4_update_category_sla_functions.sql

- ⚠️ `list_ticket_categories(UUID, JSONB, JSONB)` - **POTENTIAL DUPLICATE**
- ⚠️ `calculate_sla_deadline(TIMESTAMPTZ, INTEGER, TEXT, UUID, UUID, UUID)` - **DUPLICATE FOUND** (cleaned up)
- ✅ `reset_sla_on_reassignment()` - Tenant-specific trigger
- ✅ `get_effective_sla(TEXT, UUID, UUID)`

**Status:** ⚠️ Needs verification for `list_ticket_categories`

---

### 3. phase4_update_dashboard_functions.sql

- ⚠️ `get_manager_dashboard_stats(UUID)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_ticket_trends(UUID, INTEGER, UUID)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_ticket_stats_comparison(UUID, INTEGER, UUID)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_queue_stats(UUID, UUID, UUID)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_enhanced_team_performance(UUID, INTEGER, UUID)` - **POTENTIAL DUPLICATE**

**Status:** ⚠️ Need to check if these exist in other migrations

---

### 4. phase4_update_ticket_listing_functions.sql

- ⚠️ `list_tickets(UUID, UUID, VARCHAR, JSONB, JSONB)` - **POTENTIAL DUPLICATE**
- ⚠️ `list_agent_tickets(UUID, UUID, TEXT, JSONB)` - **DUPLICATE FOUND** (see phase4_fix_function_overloading.sql)
- ⚠️ `get_ticket(UUID, UUID, UUID, VARCHAR)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_queue_tickets(UUID, UUID, UUID, INTEGER)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_customer_all_tickets(UUID, UUID, UUID, TEXT, JSONB)` - **POTENTIAL DUPLICATE**

**Status:** ⚠️ Multiple potential duplicates

---

### 5. phase4_update_ticket_user_mutations.sql

- ✅ `update_ticket(UUID, UUID, JSONB, UUID)` - Fixed parameter order
- ✅ `update_tenant_user(UUID, UUID, UUID, JSONB)` - Correct

**Status:** ✅ Fixed by cleanup script

---

### 6. phase4_update_user_listing_functions.sql

- ⚠️ `list_tenant_users(UUID, JSONB, JSONB)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_user_by_id(UUID, UUID)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_user_with_team(UUID, UUID)` - **POTENTIAL DUPLICATE**
- ⚠️ `get_tenant_user(UUID, UUID)` - **POTENTIAL DUPLICATE**
- ✅ `get_users_with_details(TEXT)` - Tenant-specific

**Status:** ⚠️ Multiple potential duplicates

---

### 7. phase4_fix_function_overloading.sql

- ⚠️ `list_agent_tickets(UUID, UUID, CHARACTER VARYING, JSONB)` - **CONFLICTS WITH phase4_update_ticket_listing_functions.sql**

**Status:** 🔴 **CONFIRMED DUPLICATE** - This creates the same function as phase4_update_ticket_listing_functions.sql

---

### 8. phase4_indexes_and_category_sync.sql

- ✅ `sync_categories_from_services(TEXT, BOOLEAN)` - Utility function

**Status:** ✅ No duplicates

---

## 🔴 CRITICAL ISSUES FOUND

### Issue 1: `list_agent_tickets` Duplicate

**Files:**

- `phase4_update_ticket_listing_functions.sql` (line 230)
- `phase4_fix_function_overloading.sql` (line 14)

**Problem:** Both files create the same function with slightly different implementations.

**Signature:**

```sql
list_agent_tickets(p_tenant_id UUID, p_agent_id UUID, p_status TEXT/VARCHAR, p_pagination JSONB)
```

**Resolution Needed:**

- Determine which version is correct
- Drop one of the migrations OR
- Ensure they have identical implementations

---

### Issue 2: Potential Signature Conflicts

Several functions may have multiple versions with different signatures:

1. **`list_tickets`** - Check if multiple signatures exist
2. **`get_ticket`** - Check if multiple signatures exist
3. **`get_queue_tickets`** - Check if multiple signatures exist
4. **`list_ticket_categories`** - Check if multiple signatures exist

---

## ⚠️ RECOMMENDATIONS

### Immediate Actions Required:

1. **Check `list_agent_tickets` conflict:**

   ```sql
   SELECT
       p.proname,
       pg_get_function_arguments(p.oid) as arguments,
       pg_get_functiondef(p.oid) as definition
   FROM pg_proc p
   JOIN pg_namespace n ON p.pronamespace = n.oid
   WHERE n.nspname = 'public'
     AND p.proname = 'list_agent_tickets';
   ```

2. **Verify all Phase 4 functions:**

   ```sql
   SELECT
       p.proname as function_name,
       COUNT(*) as version_count,
       array_agg(pg_get_function_arguments(p.oid)) as all_signatures
   FROM pg_proc p
   JOIN pg_namespace n ON p.pronamespace = n.oid
   WHERE n.nspname = 'public'
     AND p.proname IN (
       'list_tickets', 'list_agent_tickets', 'get_ticket',
       'get_queue_tickets', 'list_ticket_categories',
       'get_manager_dashboard_stats', 'get_ticket_trends',
       'update_ticket', 'update_tenant_user'
     )
   GROUP BY p.proname
   HAVING COUNT(*) > 1;
   ```

3. **Compare function definitions:**
   - Need to compare the actual SQL code in both `list_agent_tickets` versions
   - Determine which has the correct Phase 4 enhancements

---

## 📋 Next Steps

1. **Provide function definitions for comparison:**

   - `list_agent_tickets` from both migrations
   - Any other functions showing duplicates in the verification query

2. **Create consolidated cleanup script:**

   - Drop all incorrect/old versions
   - Keep only the Phase 4 enhanced versions
   - Ensure parameter orders match API routes

3. **Update migration order documentation:**
   - Add new cleanup steps
   - Document which migrations to skip if duplicates exist

---

## Migration Execution Strategy

### Option A: Sequential (Current Approach)

Run migrations in order, with cleanup scripts between:

1. Cleanup duplicates
2. Run Phase 4 updates
3. Verify no duplicates remain

### Option B: Consolidated (Recommended)

Create a single comprehensive Phase 4 migration that:

1. Drops all old versions
2. Creates all Phase 4 functions in correct order
3. Includes all enhancements
4. Avoids any duplication

---

## Status Summary

| Function                 | Duplicates Found | Action Required               |
| ------------------------ | ---------------- | ----------------------------- |
| `update_ticket`          | ✅ Fixed         | None - cleanup script created |
| `update_tenant_user`     | ✅ Fixed         | None - cleanup script created |
| `calculate_sla_deadline` | ✅ Fixed         | None - cleanup script created |
| `list_agent_tickets`     | 🔴 Yes           | **NEEDS COMPARISON**          |
| `list_tickets`           | ⚠️ Unknown       | Needs verification            |
| `get_ticket`             | ⚠️ Unknown       | Needs verification            |
| `get_queue_tickets`      | ⚠️ Unknown       | Needs verification            |
| `list_ticket_categories` | ⚠️ Unknown       | Needs verification            |
| Dashboard functions      | ⚠️ Unknown       | Needs verification            |

---

**Next Action:** Please run the verification queries above and provide the results so I can create appropriate cleanup scripts.
