# list_agent_tickets Function Comparison

## Problem

Two Phase 4 migrations create the same `list_agent_tickets` function with different implementations.

---

## Version 1: phase4_fix_function_overloading.sql (Lines 14-158)

**Purpose:** Fix PGRST203 overloading error

**District JSON Structure:**

```sql
json_build_object(
    'id', d.id,
    'name', d.name_ar  -- ❌ Only name_ar
)
```

**Service JSON Structure:**

```sql
json_build_object(
    'id', sc.id,
    'name', sc.service_name_ar  -- ❌ Only service_name_ar
)
```

**Parameter Type:** `CHARACTER VARYING`

---

## Version 2: phase4_update_ticket_listing_functions.sql (Lines 230-381)

**Purpose:** Add Phase 4 district/service support to all listing functions

**District JSON Structure:**

```sql
json_build_object(
    'id', d.id,
    'name_ar', d.name_ar,  -- ✅ Full structure
    'name_en', d.name_en,
    'code', d.code
)
```

**Service JSON Structure:**

```sql
json_build_object(
    'id', sc.id,
    'service_name_ar', sc.service_name_ar,  -- ✅ Full structure
    'section_code', sc.section_code
)
```

**Parameter Type:** `TEXT`

---

## Key Differences

| Aspect              | Version 1 (fix_overloading) | Version 2 (update_listing)        |
| ------------------- | --------------------------- | --------------------------------- |
| **District fields** | Only `name`                 | `name_ar`, `name_en`, `code`      |
| **Service fields**  | Only `name`                 | `service_name_ar`, `section_code` |
| **Parameter type**  | CHARACTER VARYING           | TEXT                              |
| **Completeness**    | ❌ Minimal                  | ✅ Complete Phase 4               |

---

## Decision

**KEEP:** Version 2 from `phase4_update_ticket_listing_functions.sql`

**REASON:**

1. ✅ More complete district/service information
2. ✅ Consistent with other Phase 4 listing functions
3. ✅ Returns structured data with all necessary fields
4. ✅ TEXT parameter type is more standard than CHARACTER VARYING

**DROP:** Version 1 from `phase4_fix_function_overloading.sql`

**ACTION:**

- Skip running `phase4_fix_function_overloading.sql` entirely
- OR create a cleanup script to ensure Version 2 is the final version

---

## Recommended Migration Order

1. ❌ **SKIP** `phase4_fix_function_overloading.sql` - Superseded by Version 2
2. ✅ **RUN** `phase4_update_ticket_listing_functions.sql` - Contains correct implementation

---

## Verification Query

After migration, verify only one version exists:

```sql
SELECT
    p.proname,
    pg_get_function_arguments(p.oid) as arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'list_agent_tickets';
```

**Expected Result:**

```
proname             | arguments
--------------------+----------------------------------------------------------
list_agent_tickets  | p_tenant_id uuid, p_agent_id uuid, p_status text, p_pagination jsonb
```

Should return exactly **1 row**.
