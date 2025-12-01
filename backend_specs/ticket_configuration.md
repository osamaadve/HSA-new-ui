# Required Backend Changes for Ticket Configuration

**Date:** 2025-12-01  
**Status:** Pending Implementation by Backend Admin

## Overview
The frontend requires API endpoints to manage **Ticket Priorities** and **Ticket Categories**. These tables exist in the `template` schema but lack PostgreSQL functions for CRUD operations.

## Required Database Functions

### Ticket Priorities
- `list_ticket_priorities(p_tenant_id UUID)` - List all priorities ordered by level
- `create_ticket_priority(p_tenant_id UUID, p_name VARCHAR, p_level INTEGER, p_color VARCHAR, p_sla_hours INTEGER, p_user_id UUID)` - Create new priority
- `update_ticket_priority(p_tenant_id UUID, p_priority_id UUID, p_updates JSONB, p_user_id UUID)` - Update existing priority
- `delete_ticket_priority(p_tenant_id UUID, p_priority_id UUID, p_user_id UUID)` - Delete priority

### Ticket Categories
- `list_ticket_categories(p_tenant_id UUID)` - List all categories
- `create_ticket_category(p_tenant_id UUID, p_name VARCHAR, p_description TEXT, p_parent_id UUID, p_user_id UUID)` - Create new category
- `update_ticket_category(p_tenant_id UUID, p_category_id UUID, p_updates JSONB, p_user_id UUID)` - Update existing category
- `delete_ticket_category(p_tenant_id UUID, p_category_id UUID, p_user_id UUID)` - Delete category

## Implementation Notes
- Use `set_tenant_context_schema()` and `clear_tenant_context()` for multi-tenancy
- Add audit logging for all mutations
- Grant `EXECUTE` permissions to `authenticated` role
- Follow existing patterns from `users_functions.sql` and `teams_functions.sql`

## Frontend API Routes Needed
- `GET/POST /api/admin/tenants/[id]/priorities`
- `GET/PATCH/DELETE /api/admin/tenants/[id]/priorities/[priorityId]`
- `GET/POST /api/admin/tenants/[id]/categories`
- `GET/PATCH/DELETE /api/admin/tenants/[id]/categories/[categoryId]`
