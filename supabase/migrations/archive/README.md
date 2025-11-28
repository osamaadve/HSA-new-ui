# Archived Migrations

**Last Updated:** November 28, 2024

This directory contains old migration files that have been superseded by the consolidated production migration.

---

## ⚠️ Important: Do Not Use These Files

**Active Production Migration:**

- `../20241128000000_complete_reset_and_setup.sql` - **USE THIS ONLY**

**All files in this archive are superseded and for reference only.**

---

## 📋 Contents

### Phase 1 Development Migrations (Original - Nov 26)

- `20241126000002_jwt_tenant_claims.sql` - JWT claims system
- `20241126000003_tenant_registration.sql` - Registration system
- `20241126000004_session_persistence.sql` - Session management
- `20241126000005_user_management.sql` - User management
- `20241126000006_test_isolation.sql` - Testing framework

**Status:** Consolidated into production migration

### Initial Schema Migrations (Jan 1)

- `20240101000000_initial_schema.sql` - Initial schema
- `20240101000001_schema_functions.sql` - Schema functions
- `20240101000002_rls_policies.sql` - RLS policies
- `20240101000003_utility_functions.sql` - Utility functions
- `20240101000004_deployment_validation.sql` - Deployment validation

**Status:** Replaced with consolidated schema

### Interim Fixes (Nov 26)

- `20241126000000_fix_clone_functions.sql` - Function fixes
- `20241126000001_final_function_fixes.sql` - Final fixes
- `20241126000003_auth_step_by_step.sql` - Auth implementation

**Status:** All fixes incorporated into production migration

---

## 🎯 What Happened

### Before (Multiple Migrations)

```
20240101000000_initial_schema.sql
20240101000001_schema_functions.sql
20240101000002_rls_policies.sql
... (11 total migration files)
```

### After (Single Production Migration)

```
20241128000000_complete_reset_and_setup.sql  ✅ USE THIS
```

**Why:**

- **Consolidation** - Single atomic deployment
- **Consistency** - All naming standardized
- **Production fixes** - All bugs fixed
- **Clean deployment** - No dependency ordering issues

---

## 📚 Reference Only

These files are preserved for:

- Historical reference
- Understanding evolution
- Debugging if needed
- Learning purposes

**Do not apply these migrations to any database.**

---

## ✅ For Production Deployment

**Use only:**

```bash
# Apply production migration
psql -f ../20241128000000_complete_reset_and_setup.sql
```

Or via Supabase:

```bash
supabase db push
```

---

**For questions about migrations, refer to:**

- `/CURRENT_PROJECT_STATUS.md`
- `/PRODUCTION_DEPLOYMENT_GUIDE.md`
- `/Doc/Database Architecture/`

---

_Archived on: 2025-11-26_  
_Phase 1 Status: Complete and Operational_
