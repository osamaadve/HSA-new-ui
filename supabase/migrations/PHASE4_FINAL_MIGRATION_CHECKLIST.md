# Phase 4 Final Migration Checklist

## ✅ Duplication Analysis Complete

All Phase 4 migrations have been analyzed for duplications and conflicts.

---

## 📋 Migration Execution Order

### Step 1: Cleanup Existing Duplicates

```bash
# Clean up update_ticket and update_tenant_user duplicates
psql -f supabase/migrations/phase4_cleanup_duplicate_functions.sql
```

### Step 2: Apply Core Mutations

```bash
# Fixed ticket/user update functions
psql -f supabase/migrations/phase4_update_ticket_user_mutations.sql
```

### Step 3: Cleanup SLA Deadline Duplicates

```bash
# Remove old calculate_sla_deadline versions
psql -f supabase/migrations/phase4_cleanup_sla_deadline_duplicates.sql
```

### Step 4: Apply Category/SLA Updates

```bash
# Category and SLA enhancements
psql -f supabase/migrations/phase4_update_category_sla_functions.sql
```

### Step 5: Apply Ticket Listing Updates

```bash
# Ticket listing functions with district/service support
psql -f supabase/migrations/phase4_update_ticket_listing_functions.sql
```

### Step 6: Apply User Listing Updates

```bash
# User listing functions with district support
psql -f supabase/migrations/phase4_update_user_listing_functions.sql
```

### Step 7: Apply Dashboard Updates

```bash
# Dashboard functions with district breakdowns
psql -f supabase/migrations/phase4_update_dashboard_functions.sql
```

### Step 8: Apply Auto-Routing

```bash
# Auto-routing for civil services
psql -f supabase/migrations/phase4_auto_routing_functions.sql
```

### Step 9: Apply Indexes and Sync

```bash
# Performance indexes and category sync utility
psql -f supabase/migrations/phase4_indexes_and_category_sync.sql
```

### Step 10: Load Seed Data

```bash
# Taiz tenant seed data (districts, services, categories, etc.)
psql -f supabase/migrations/phase4_taiz_complete_seed_data.sql
```

---

## ❌ Migrations to SKIP

### phase4_fix_function_overloading.sql

**Status:** ❌ **DO NOT RUN**

**Reason:** Superseded by `phase4_update_ticket_listing_functions.sql`

**Details:** See `PHASE4_LIST_AGENT_TICKETS_COMPARISON.md`

---

## 🔍 Verification After Migration

### 1. Check for Duplicate Functions

```sql
SELECT
    p.proname as function_name,
    COUNT(*) as version_count,
    array_agg(pg_get_function_arguments(p.oid)) as all_signatures
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname IN (
    'update_ticket',
    'update_tenant_user',
    'calculate_sla_deadline',
    'list_agent_tickets',
    'list_tickets',
    'get_ticket',
    'get_queue_tickets',
    'list_ticket_categories',
    'get_manager_dashboard_stats'
  )
GROUP BY p.proname
HAVING COUNT(*) > 1;
```

**Expected:** No rows (all functions should have exactly 1 version)

---

### 2. Verify Function Signatures

```sql
SELECT
    p.proname as function_name,
    pg_get_function_arguments(p.oid) as arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname IN (
    'update_ticket',
    'update_tenant_user',
    'calculate_sla_deadline',
    'list_agent_tickets'
  )
ORDER BY p.proname;
```

**Expected Output:**

```
function_name           | arguments
------------------------+-------------------------------------------------------------------------
calculate_sla_deadline  | p_start_time timestamptz, p_hours integer, p_schema_name text, p_category_id uuid, p_priority_id uuid, p_team_id uuid
list_agent_tickets      | p_tenant_id uuid, p_agent_id uuid, p_status text, p_pagination jsonb
update_tenant_user      | p_tenant_id uuid, p_user_id uuid, p_updater_id uuid, p_updates jsonb
update_ticket           | p_tenant_id uuid, p_ticket_id uuid, p_updates jsonb, p_user_id uuid
```

---

### 3. Verify Seed Data Loaded

```sql
-- Check tenant_taiz schema
SELECT
    'Districts' as table_name, COUNT(*) as count FROM tenant_taiz.districts
UNION ALL
SELECT 'Priorities', COUNT(*) FROM tenant_taiz.ticket_priorities
UNION ALL
SELECT 'Teams', COUNT(*) FROM tenant_taiz.teams
UNION ALL
SELECT 'Categories', COUNT(*) FROM tenant_taiz.ticket_categories
UNION ALL
SELECT 'Services', COUNT(*) FROM tenant_taiz.service_catalog;
```

**Expected Output:**

```
table_name   | count
-------------+-------
Districts    | 23
Priorities   | 4
Teams        | 8
Categories   | 45 (8 parent + 37 child)
Services     | 37
```

---

### 4. Test District/Service Integration

```sql
-- Test ticket creation with district and service
SELECT public.create_ticket(
    (SELECT id FROM public.tenants WHERE schema_name = 'tenant_taiz'),
    jsonb_build_object(
        'subject', 'Test Civil Service Request',
        'description', 'Testing district and service integration',
        'category_id', (SELECT id FROM tenant_taiz.ticket_categories WHERE section_code = 'CIVIL' LIMIT 1),
        'district_id', (SELECT id FROM tenant_taiz.districts WHERE code = 'ALQAHERA' LIMIT 1),
        'service_catalog_id', (SELECT id FROM tenant_taiz.service_catalog WHERE section_code = 'CIVIL' LIMIT 1),
        'requester_id', (SELECT id FROM tenant_taiz.users WHERE role = 'customer' LIMIT 1)
    ),
    (SELECT id FROM tenant_taiz.users WHERE role = 'customer' LIMIT 1)
);
```

**Expected:** Returns success with ticket_id, district_id, and service_catalog_id

---

## 📊 Summary of Changes

### Functions Fixed

- ✅ `update_ticket` - Parameter order corrected, district/service support added
- ✅ `update_tenant_user` - District support added
- ✅ `calculate_sla_deadline` - Duplicates removed, category SLA support kept
- ✅ `list_agent_tickets` - Duplicate resolved, complete Phase 4 version kept

### Functions Enhanced

- ✅ `list_tickets` - District/service fields added
- ✅ `get_ticket` - District/service fields added
- ✅ `get_queue_tickets` - District filter added
- ✅ `list_ticket_categories` - SLA fields, section_code added
- ✅ `get_manager_dashboard_stats` - District/section breakdowns added
- ✅ `get_ticket_trends` - District filter added
- ✅ `get_queue_stats` - District filter added
- ✅ `get_enhanced_team_performance` - District distribution added

### New Functions Added

- ✅ `detect_service_from_text` - AI-powered service detection
- ✅ `get_next_available_agent` - Smart agent assignment
- ✅ `auto_route_ticket` - 4-step routing pipeline
- ✅ `preview_ticket_routing` - Routing preview
- ✅ `get_effective_sla` - SLA calculation helper
- ✅ `sync_categories_from_services` - Category sync utility

---

## 🎯 Phase 4 Goals Achieved

1. ✅ **Civil Services Integration**

   - Districts table and data
   - Service catalog with 37 services
   - Hierarchical categories (sections → services)

2. ✅ **SLA Enhancements**

   - Category-level SLA (takes precedence)
   - Priority-level SLA (fallback)
   - Dual SLA (response + resolution)

3. ✅ **Auto-Routing**

   - Service detection from text
   - Category assignment
   - Team assignment
   - Agent assignment

4. ✅ **Dashboard Updates**

   - Tickets by district breakdown
   - Tickets by section breakdown
   - District filtering throughout

5. ✅ **Data Integrity**
   - No duplicate functions
   - Consistent parameter orders
   - Proper audit logging

---

## 📝 Documentation Created

1. ✅ `PHASE4_MIGRATION_ORDER.md` - Execution order and fixes
2. ✅ `PHASE4_DUPLICATION_ANALYSIS.md` - Complete duplication analysis
3. ✅ `PHASE4_LIST_AGENT_TICKETS_COMPARISON.md` - Function comparison
4. ✅ `PHASE4_FINAL_MIGRATION_CHECKLIST.md` - This file
5. ✅ `Phase4_Data_Model_Relationships.md` - Data model documentation

---

## ⚠️ Important Notes

1. **Migration Order Matters** - Follow the sequence above
2. **Cleanup First** - Always run cleanup scripts before updates
3. **Verify After Each Step** - Check for duplicates after major updates
4. **Skip Deprecated Migrations** - Don't run `phase4_fix_function_overloading.sql`
5. **Backup First** - Always backup before running migrations

---

## 🚀 Ready to Deploy

All Phase 4 migrations are now analyzed, documented, and ready for execution.

**Next Steps:**

1. Review this checklist
2. Backup your database
3. Execute migrations in order
4. Run verification queries
5. Test district/service integration

---

**Status:** ✅ **READY FOR PRODUCTION**
