# Customer-In-Teams (team_members Junction Table) — Integration Guide

## Goal
Enable customers to be members of a team via the `{tenant_schema}.team_members` junction table to support project/account collaboration teams (customers + assigned agents/managers).

## Current State (Baseline)
- `team_members.role_in_team` is restricted to:
  - `manager`
  - `agent`
- `admin_add_team_member` validates `role_in_team_param IN ('manager','agent')`.
- Admin create/edit user flows currently treat `customer` as **not eligible** for junction membership.

## Proposed Change
Extend `team_members.role_in_team` to include:
- `customer`

This allows a customer to participate in a team without implying any manager/primary-manager semantics.

## Database Changes (Migration)
### 1) Expand CHECK constraint
Update `team_members.role_in_team` CHECK constraint to allow:
- `manager | agent | customer`

Apply to:
- `template.team_members`
- All existing tenant schemas (loop through `public.tenants.schema_name`)

### 2) Optional (Recommended): Team type
To avoid mixing internal support teams with customer-facing collaboration teams, add one of:
- `teams.type` (`internal | project | account`)
- or `teams.is_customer_facing boolean`

This becomes important once customer visibility rules are introduced.

## RPC Changes (Supabase)
### `admin_add_team_member(tenant_id_param, team_id_param, user_id_param, role_in_team_param, is_primary_manager_param)`
Update validation to allow `customer`.

Rules:
- If `role_in_team_param = 'customer'`:
  - `is_primary_manager_param` must be treated as `false`
  - Do **not** update `teams.manager_id`
  - Do **not** demote/promote primary managers

### `admin_remove_team_member(tenant_id_param, team_id_param, user_id_param)`
No functional change expected (role-agnostic), but verify any “active tickets” checks are still correct.

### `admin_get_team_members(tenant_id_param, team_id_param)`
Should continue returning all members including customers.
If the UI needs filtering, consider returning role counts.

## Admin API Route Impact (Next.js)
### `apps/admin/app/api/admin/tenants/[id]/users/route.ts` (POST)
- Update role→`role_in_team` mapping:
  - `support_manager` → `manager`
  - `support_agent` → `agent`
  - `customer` → `customer`
- Remove/adjust any guard that skips junction sync for customers.

### `apps/admin/app/api/admin/tenants/[id]/users/[userId]/route.ts` (PATCH)
- Update sync logic to treat `customer` as a valid team role.
- Remove logic that automatically clears `users.team_id` when role changes to customer.
- Ensure transitions are supported:
  - customer team A → team B
  - customer team A → null
  - customer null → team A
  - customer ↔ agent/manager with same team (update junction role)

### `apps/admin/app/api/admin/tenants/[id]/teams/[teamId]/members/route.ts`
- Allow adding customers via `admin_add_team_member(role_in_team_param='customer')`.

## Admin UI Impact
### User Modals
- `apps/admin/components/tenants/create-user-modal.tsx`
- `apps/admin/components/tenants/edit-user-modal.tsx`

Update UX so team assignment is supported for customers:
- Show team selection for customer (or only for customer-facing team types).
- Remove UI auto-clear of `team_id` when switching to customer.
- Update validations:
  - Decide whether customers must have a team (depends on product rules).

### Teams Tab
- Team members list should display customers distinctly.
- Add filters:
  - All
  - Managers
  - Agents
  - Customers

## Security / RBAC & Data Visibility (High Impact)
Adding customers to team membership often implies new access rules.

Before enabling any customer-facing features that use team membership, decide:
- Whether customers can see:
  - team tickets
  - team members
  - team projects
  - shared conversations
- How to scope customer access:
  - Only teams they are members of
  - Only teams that are customer-facing (via `teams.type`)

Audit all queries/endpoints that are team-scoped to ensure customers do not gain unintended access.

## Implementation Phases (Recommended)
### Phase A — Minimal Support (Admin-only)
- DB: allow `customer` in `role_in_team`
- RPC: update `admin_add_team_member` validation + keep manager logic isolated
- Admin UI/routes: allow assigning customers to teams
- No customer-facing visibility changes

### Phase B — Customer Collaboration Features
- Introduce `teams.type` / project metadata
- Implement customer-facing permissions and UI based on team membership

## Test Checklist
- Create customer with team_id → row exists in `team_members` with `role_in_team='customer'`
- Update customer team A→B → old membership removed, new added
- Remove customer from team → membership removed
- Change agent↔customer with same team → membership role updates (upsert)
- Ensure manager primary-manager behavior is unchanged

## Files to Touch (Reference)
- DB migration: `supabase/migrations/*_customer_in_team_members.sql`
- RPC definition source: `supabase/migrations/20260325_team_members_junction_table.sql`
- Routes:
  - `apps/admin/app/api/admin/tenants/[id]/users/route.ts`
  - `apps/admin/app/api/admin/tenants/[id]/users/[userId]/route.ts`
  - `apps/admin/app/api/admin/tenants/[id]/teams/[teamId]/members/route.ts`
- UI:
  - `apps/admin/components/tenants/create-user-modal.tsx`
  - `apps/admin/components/tenants/edit-user-modal.tsx`
  - Teams tab member UI components
