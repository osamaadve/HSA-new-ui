# Team Members Junction Table Implementation Report

**Date:** 2026-03-25  
**Purpose:** Support multiple teams per manager via junction table  
**Migration File:** `supabase/migrations/20260325_team_members_junction_table.sql`

---

## Table of Contents

1. [New Database Objects](#new-database-objects)
2. [Created RPC Functions](#created-rpc-functions)
3. [Updated RPC Functions](#updated-rpc-functions)
4. [Updated Frontend API Routes](#updated-frontend-api-routes)
5. [Migration Steps Summary](#migration-steps-summary)
6. [Deployment Instructions](#deployment-instructions)

---

## New Database Objects

### Table: `template.team_members`

| Column               | Type        | Constraints                                 | Description                                            |
| -------------------- | ----------- | ------------------------------------------- | ------------------------------------------------------ |
| `id`                 | UUID        | PK, DEFAULT gen_random_uuid()               | Primary key                                            |
| `team_id`            | UUID        | FK → teams(id) ON DELETE CASCADE            | Team reference                                         |
| `user_id`            | UUID        | FK → users(id) ON DELETE CASCADE            | User reference                                         |
| `role_in_team`       | VARCHAR(50) | DEFAULT 'agent', CHECK ('manager'\|'agent') | User's role within this specific team                  |
| `is_primary_manager` | BOOLEAN     | DEFAULT false                               | True if user is the primary manager (teams.manager_id) |
| `joined_at`          | TIMESTAMPTZ | DEFAULT NOW()                               | When user joined the team                              |
| `created_at`         | TIMESTAMPTZ | DEFAULT NOW()                               | Creation timestamp                                     |
| `updated_at`         | TIMESTAMPTZ | DEFAULT NOW()                               | Last update timestamp                                  |

**Unique Constraint:** `(team_id, user_id)` - Prevents duplicate memberships

**Indexes:**

- `idx_team_members_team_id` (btree on team_id)
- `idx_team_members_user_id` (btree on user_id)
- `idx_team_members_role` (btree on role_in_team)

---

## Created RPC Functions

### 1. `admin_get_team_members`

| Property       | Value                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Purpose**    | Fetch all members of a specific team using the junction table                                                    |
| **Parameters** | `tenant_id_param UUID`, `team_id_param UUID`, `limit_param INTEGER DEFAULT 50`, `offset_param INTEGER DEFAULT 0` |
| **Returns**    | `JSONB` - `{ success: boolean, members: array, total: number, page: object }`                                    |
| **Used By**    | `members/route.ts` (GET endpoint)                                                                                |

**Key Features:**

- Returns user details joined with team_members data
- Includes `role_in_team` and `is_primary_manager` flags
- Ordered by `is_primary_manager DESC, joined_at ASC`

---

### 2. `admin_add_team_member`

| Property       | Value                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Purpose**    | Add a user to a team via the junction table                                                                                                                  |
| **Parameters** | `tenant_id_param UUID`, `team_id_param UUID`, `user_id_param UUID`, `role_in_team_param VARCHAR DEFAULT 'agent'`                                             |
| **Validation** | Role must be 'manager' or 'agent'. Only support_manager users can be assigned 'manager' role.                                                                |
| **Returns**    | `JSONB` - Success/error with member details                                                                                                                  |
| **Used By**    | `members/route.ts` (POST endpoint), `teams/[teamId]/route.ts` (PATCH endpoint), `users/route.ts` (POST endpoint), `users/[userId]/route.ts` (PATCH endpoint) |

**Key Features:**

- Validates user exists and is active
- Handles conflict by updating existing membership
- If role is 'manager', updates `teams.manager_id` and sets `is_primary_manager = true`
- Checks for existing primary manager before assigning new one

---

### 3. `admin_remove_team_member`

| Property       | Value                                                                            |
| -------------- | -------------------------------------------------------------------------------- |
| **Purpose**    | Remove a user from a team via the junction table                                 |
| **Parameters** | `tenant_id_param UUID`, `team_id_param UUID`, `user_id_param UUID`               |
| **Returns**    | `JSONB` - Success/error with was_primary_manager flag                            |
| **Used By**    | `members/route.ts` (DELETE endpoint), `users/[userId]/route.ts` (PATCH endpoint) |

**Key Features:**

- Prevents removal if user has active tickets (requires reassignment first)
- If removing primary manager, updates `teams.manager_id` to next available manager or NULL
- Includes audit logging

---

### 4. `migrate_existing_team_members`

| Property       | Value                                                               |
| -------------- | ------------------------------------------------------------------- |
| **Purpose**    | One-time migration of existing team relationships to junction table |
| **Parameters** | `tenant_id_param UUID`                                              |
| **Returns**    | `JSONB` - Migration statistics                                      |
| **Used By**    | Run manually after migration deployment                             |

**Migration Logic:**

1. Migrates `teams.manager_id` relationships with `is_primary_manager = true`
2. Migrates `users.team_id` relationships for remaining users
3. Assigns roles based on `users.role` (support_manager → 'manager', support_agent → 'agent', others → 'member')

---

## Updated RPC Functions

### 1. `admin_create_tenant_team` (Step 3)

| Property     | Value                                                                |
| ------------ | -------------------------------------------------------------------- |
| **Original** | Created team with `manager_id` only                                  |
| **Updated**  | Also adds manager to `team_members` with `is_primary_manager = true` |
| **Used By**  | `admin/tenants/[id]/teams/route.ts` (POST endpoint)                  |

**Changes:**

```sql
-- NEW: Add manager to team_members junction table
INSERT INTO %I.team_members (team_id, user_id, role_in_team, is_primary_manager)
VALUES ($1, $2, 'manager', true)
ON CONFLICT (team_id, user_id)
DO UPDATE SET role_in_team = 'manager', is_primary_manager = true, updated_at = NOW()
```

---

### 2. `admin_get_tenant_teams` (Step 8)

| Property     | Value                                              |
| ------------ | -------------------------------------------------- |
| **Original** | Member count from `users.team_id`                  |
| **Updated**  | Member count from `team_members` junction table    |
| **Used By**  | `admin/tenants/[id]/teams/route.ts` (GET endpoint) |

**Changes:**

```sql
-- BEFORE: Count from users.team_id
SELECT COUNT(*) FROM %I.users WHERE u.team_id = t.id AND u.is_active = true

-- AFTER: Count from team_members
SELECT COUNT(*) FROM %I.team_members tm WHERE tm.team_id = t.id
```

---

### 3. `create_team` (Step 10)

| Property     | Value                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------- |
| **Original** | Created team without manager assignment                                                  |
| **Updated**  | If creator is `support_manager`, adds them to junction table and sets as primary manager |
| **Used By**  | `teams/route.ts` (POST endpoint)                                                         |

**Changes:**

- Gets creator's role from `users` table
- If `support_manager`, adds to `team_members` with `is_primary_manager = true`
- Updates `teams.manager_id` to creator

---

### 4. `update_team` (Step 11)

| Property     | Value                                          |
| ------------ | ---------------------------------------------- |
| **Original** | Updated team fields only                       |
| **Updated**  | Syncs `manager_id` changes with junction table |
| **Used By**  | `teams/[id]/route.ts` (PATCH endpoint)         |

**Changes:**

```sql
-- NEW: Handle manager_id update via junction table
IF p_updates ? 'manager_id' THEN
    v_new_manager_id := (p_updates->>'manager_id')::UUID;

    IF v_new_manager_id IS NOT NULL THEN
        INSERT INTO %I.team_members (team_id, user_id, role_in_team, is_primary_manager)
        VALUES ($1, $2, 'manager', true)
        ON CONFLICT (team_id, user_id)
        DO UPDATE SET role_in_team = 'manager', is_primary_manager = true, updated_at = NOW()
    END IF;
END IF;
```

---

### 5. `create_get_my_managed_teams_for_schema` (Step 12)

| Property     | Value                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| **Original** | Only returned teams where `teams.manager_id = user_id`                                                              |
| **Updated**  | Returns all teams where user is in `team_members` (any role)                                                        |
| **Used By**  | Called internally; creates `get_my_managed_teams()` in tenant schemas, used by `manager/metrics/dashboard/route.ts` |

**Key Changes:**

- **BEFORE:** `WHERE t.manager_id = v_user_id`
- **AFTER:** `FROM %I.team_members tm JOIN %I.teams t ON tm.team_id = t.id WHERE tm.user_id = v_user_id`
- Now includes `is_primary_manager` and `role_in_team` in response
- Agent count now from `team_members` junction table

---

### 6. `get_team` (Step 13)

| Property     | Value                                           |
| ------------ | ----------------------------------------------- |
| **Original** | Members data from `users.team_id`               |
| **Updated**  | Members data from `team_members` junction table |
| **Used By**  | `teams/[id]/route.ts` (GET endpoint)            |

**Changes:**

- Member count from `team_members` aggregation
- Members array includes `role_in_team` and `is_primary_manager` from junction table
- Ordered by `is_primary_manager DESC, full_name ASC`

---

### 7. `list_teams` (Step 14)

| Property     | Value                                                        |
| ------------ | ------------------------------------------------------------ |
| **Original** | Member count from `users.team_id` where role='support_agent' |
| **Updated**  | Member count from `team_members` (all roles)                 |
| **Used By**  | `teams/route.ts` (GET endpoint)                              |

**Changes:**

```sql
-- BEFORE: Count only support agents from users.team_id
SELECT COUNT(*) FROM %I.users WHERE is_active = true AND role = 'support_agent' GROUP BY team_id

-- AFTER: Count all members from team_members
SELECT team_id, COUNT(*) as count FROM %I.team_members GROUP BY team_id
```

---

### 8. `admin_delete_tenant_team` (Step 15)

| Property     | Value                                                          |
| ------------ | -------------------------------------------------------------- |
| **Original** | Checked active members via `users.team_id`                     |
| **Updated**  | Checks active members via `team_members` junction table        |
| **Used By**  | `admin/tenants/[id]/teams/[teamId]/route.ts` (DELETE endpoint) |

**Changes:**

```sql
-- BEFORE: Check members from users.team_id
SELECT COUNT(*) FROM %I.users WHERE team_id = %L AND is_active = true

-- AFTER: Check members from team_members
SELECT COUNT(*)
FROM %I.team_members tm
JOIN %I.users u ON tm.user_id = u.id
WHERE tm.team_id = %L AND u.is_active = true
```

**Additional Improvements:**

- Hard delete now CASCADE removes entries from `team_members` via FK constraint
- Audit log tracks `members_removed_from_junction_table` count
- Note: Soft delete does not remove junction table entries (team remains queryable for historical purposes)

---

## Updated Frontend API Routes

### Admin Routes (System Admin Context)

| Route File                                           | Endpoint | RPC(s) Used                                                                       | Changes Made                                                        |
| ---------------------------------------------------- | -------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `admin/tenants/[id]/teams/route.ts`                  | GET      | `admin_get_tenant_teams`                                                          | Uses updated RPC with junction table counts, fixed status filtering |
| `admin/tenants/[id]/teams/[teamId]/members/route.ts` | PATCH    | `admin_update_team_member`                                                        | **NEW:** Update member role and primary manager status              |
| `admin/tenants/[id]/teams/route.ts`                  | POST     | `admin_create_tenant_team`                                                        | RPC updated to add manager to junction table                        |
| `admin/tenants/[id]/teams/[teamId]/route.ts`         | PATCH    | `admin_update_tenant_team`                                                        | Added call to `admin_add_team_member` when `manager_id` changes     |
| `admin/tenants/[id]/teams/[teamId]/route.ts`         | DELETE   | `admin_delete_tenant_team`                                                        | Uses updated RPC with junction table member check                   |
| `admin/tenants/[id]/teams/[teamId]/members/route.ts` | GET      | `admin_get_team_members`                                                          | Now uses new junction table RPC                                     |
| `admin/tenants/[id]/teams/[teamId]/members/route.ts` | POST     | `admin_add_team_member`                                                           | Now uses new junction table RPC                                     |
| `admin/tenants/[id]/teams/[teamId]/members/route.ts` | DELETE   | `admin_remove_team_member`                                                        | Now uses new junction table RPC                                     |
| `admin/tenants/[id]/users/route.ts`                  | POST     | `admin_create_tenant_user` + `admin_add_team_member`                              | Added sync to junction table when `team_id` provided                |
| `admin/tenants/[id]/users/[userId]/route.ts`         | PATCH    | `admin_update_tenant_user` + `admin_add_team_member` + `admin_remove_team_member` | Added sync logic for team_id changes                                |

### Manager/Agent Routes (Authenticated Context)

| Route File                           | Endpoint | RPC(s) Used            | Changes Made                                            |
| ------------------------------------ | -------- | ---------------------- | ------------------------------------------------------- |
| `teams/route.ts`                     | GET      | `list_teams`           | Uses updated RPC with junction table counts             |
| `teams/route.ts`                     | POST     | `create_team`          | RPC updated to add creator to junction table if manager |
| `teams/route.ts`                     | PATCH    | `update_team`          | Uses updated RPC that syncs manager with junction table |
| `teams/[id]/route.ts`                | GET      | `get_team`             | Uses updated RPC with junction table member data        |
| `teams/[id]/route.ts`                | PATCH    | `update_team`          | Uses updated RPC that syncs manager with junction table |
| `teams/[id]/route.ts`                | DELETE   | `delete_team`          | No changes (deletion cascades to junction table via FK) |
| `manager/metrics/dashboard/route.ts` | GET      | `get_my_managed_teams` | Uses updated RPC that returns all teams user belongs to |

---

## Migration Steps Summary

| Step | Object                                                | Type        | Description                                                                            |
| ---- | ----------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------- |
| 0    | Old RPC Functions                                     | Cleanup     | DROP FUNCTION IF EXISTS for all updated RPCs                                           |
| 1    | `template.team_members`                               | Table       | **UPDATED:** Removed 'member' role, DEFAULT now 'agent', CHECK only 'manager'\|'agent' |
| 1b   | `20260326_update_team_members_remove_member_role.sql` | Migration   | **NEW:** Script to update existing tables and migrate 'member' records to 'agent'      |
| 2    | `tr_update_team_members_updated_at`                   | Trigger     | Auto-update updated_at column                                                          |
| 3    | `admin_create_tenant_team`                            | RPC Update  | Add manager to junction table on team creation                                         |
| 4    | `admin_get_team_members`                              | RPC Create  | Fetch members from junction table                                                      |
| 5    | `admin_add_team_member`                               | RPC Create  | **UPDATED:** Added role validation, default 'agent', only 'manager'\|'agent' allowed   |
| 5b   | `admin_update_team_member`                            | RPC Create  | **NEW:** Update member role with validation                                            |
| 6    | `admin_remove_team_member`                            | RPC Create  | Remove member from junction table                                                      |
| 7    | `migrate_existing_team_members`                       | RPC Create  | Migration helper for existing data                                                     |
| 8    | `admin_get_tenant_teams`                              | RPC Update  | Use junction table for member counts                                                   |
| 9    | -                                                     | Permissions | Grant execute on new functions                                                         |
| 10   | `create_team`                                         | RPC Update  | Add creator to junction table if manager                                               |
| 11   | `update_team`                                         | RPC Update  | Sync manager_id changes with junction table                                            |
| 12   | `template.get_my_managed_teams()`                     | RPC Create  | Direct junction table query for template schema                                        |
| 12b  | `create_get_my_managed_teams_for_schema`              | RPC Update  | Helper for creating tenant-specific versions                                           |
| 13   | `get_team`                                            | RPC Update  | Use junction table for member data                                                     |
| 14   | `list_teams`                                          | RPC Update  | Use junction table for member counts                                                   |
| 15   | `admin_delete_tenant_team`                            | RPC Update  | Use junction table for member count check                                              |

---

## Deployment Instructions

### 1. Deploy Migration

Run the migration SQL file in Supabase SQL Editor:

```sql
\i supabase/migrations/20260325_team_members_junction_table.sql
```

Or copy-paste the entire file content and execute.

### 2. Migrate Existing Data

For each tenant, run the migration function:

```sql
-- Replace with actual tenant UUIDs
SELECT * FROM public.migrate_existing_team_members('tenant-uuid-1');
SELECT * FROM public.migrate_existing_team_members('tenant-uuid-2');
-- etc.
```

**Expected Output:**

```json
{
  "success": true,
  "message": "Migration completed successfully",
  "managers_migrated": 5,
  "members_migrated": 23,
  "total_inserted": 28
}
```

### 3. Verify Migration

Check that data was migrated correctly:

```sql
-- Check team_members table has data
SELECT tenant_id, COUNT(*)
FROM team_members
GROUP BY tenant_id;

-- Verify a specific team's members
SELECT * FROM admin_get_team_members('tenant-uuid', 'team-uuid', 50, 0);
```

### 4. Test Frontend

Test these flows in the admin panel:

1. Create a team with a manager → Manager should appear in members list immediately
2. Add a manager to another team → Should succeed (multiple teams per manager)
3. Remove a manager from one team → Should remain in other teams
4. Change team manager → Old manager should remain as regular member, new manager becomes primary

---

## Backward Compatibility Notes

### Maintained Compatibility

- `users.team_id` column still exists and is populated
- `teams.manager_id` column still exists and is the primary manager reference
- Old RPCs that read these columns will continue to work (though they may not see all members)

### Breaking Changes

None. All existing functionality continues to work. The junction table is additive.

### Deprecation Plan

Future phases may:

1. Deprecate `users.team_id` usage in favor of junction table
2. Remove old one-to-many logic after full migration period
3. Eventually drop `users.team_id` column (requires all code to use junction table)

---

## Files Modified

### SQL Migration

- `supabase/migrations/20260326_update_team_members_remove_member_role.sql` (Update script for role constraint changes)

### API Routes (TypeScript)

- `apps/admin/app/api/admin/tenants/[id]/teams/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/teams/[teamId]/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/teams/[teamId]/members/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/users/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/users/[userId]/route.ts`
- `apps/admin/app/api/teams/route.ts`
- `apps/admin/app/api/teams/[id]/route.ts`
- `apps/admin/components/tenants/update-member-role-modal.tsx` (UI for updating member role with support_manager validation)
- `apps/admin/components/tenants/add-team-members-modal.tsx` (UI for adding members with role selection)
- `apps/admin/components/tenants/tabs/team-management-tab.tsx` (Team management with filtering and refresh fixes)

### Documentation

- `docs/teams_managers_db_logic.md` (Reference for original schema/RPCs)
- `TEAM_MEMBERS_JUNCTION_TABLE_REPORT.md` (This file)

---

## Feature Support Matrix

| Feature                         | Before                  | After                                                |
| ------------------------------- | ----------------------- | ---------------------------------------------------- |
| One user in one team            | ✅                      | ✅                                                   |
| One user in multiple teams      | ❌                      | ✅                                                   |
| Per-team role assignment        | ❌                      | ✅ (**manager/agent** - member removed)              |
| Primary manager designation     | ❌                      | ✅ (is_primary_manager flag)                         |
| Manager role restriction        | ❌                      | ✅ (only support_manager users can be team managers) |
| Manager appears in team members | ❌                      | ✅                                                   |
| Team member count accuracy      | ⚠️ (from users.team_id) | ✅ (from junction table)                             |

---

**End of Report**
