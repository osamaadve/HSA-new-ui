# 🧪 HSA Phase 1 Testing Suite

## Overview
Complete testing suite for Phase 1 authentication system validation. Tests database functions, integration, security, and performance.

## Test Structure

```
tests/phase1/
├── database/
│   └── test-functions.sql       # Direct SQL function tests
├── integration/
│   └── validate-phase1.js       # Automated validation script
└── README.md                    # This file
```

## Quick Start Testing

### **1. Automated Validation (Recommended)**
```bash
cd d:\Projects\Web\HSA
node tests/phase1/integration/validate-phase1.js
```

**Expected Output:**
```
🧪 HSA Phase 1 Validation Starting...
✅ Database Schema: PASS
✅ Database Functions: PASS  
✅ Security Isolation: PASS
✅ API Endpoints: PASS
✅ Performance: PASS
🎉 PHASE 1 VALIDATION SUCCESSFUL!
```

### **2. Manual Database Testing**
1. Open Supabase SQL Editor
2. Copy contents of `database/test-functions.sql`
3. Run all tests
4. Verify all functions respond correctly

## Test Categories

### **🔧 Database Functions**
- ✅ JWT Claims System (`get_custom_claims`)
- ✅ Invitation System (`create_tenant_invitation`, `validate_invitation_code`)  
- ✅ Session Management (`create_persistent_session`, `restore_persistent_session`)
- ✅ User Management (`get_tenant_users`, `get_tenant_user_statistics`)
- ✅ Testing Framework (`setup_isolation_test_data`, `run_complete_isolation_tests`)

### **🔒 Security & Isolation**
- ✅ Tenant data isolation
- ✅ Row Level Security (RLS) policies
- ✅ Cross-tenant access prevention
- ✅ JWT claims validation

### **🌐 API Integration**  
- ✅ Next.js API routes structure
- ✅ Authentication middleware
- ✅ Session management
- ✅ Error handling

### **⚡ Performance**
- ✅ Database query performance (<500ms)
- ✅ Index utilization
- ✅ Connection reliability
- ✅ Cleanup efficiency

### **📊 Project Structure**
- ✅ Migration files organization
- ✅ Configuration validation
- ✅ Dependencies verification
- ✅ File structure integrity

## Test Results Interpretation

### **✅ PASS Results**
- Function exists and responds correctly
- Security policies enforced
- Performance within acceptable limits
- All required files present

### **❌ FAIL Results**  
Common issues and solutions:

**"Function does not exist"**
- Run Phase 1 setup: `scripts/phase1/setup-phase1-complete.sql`

**"Table does not exist"**
- Apply missing table migrations first

**"Permission denied"**
- Check RLS policies
- Verify user context

**"Slow response times"**  
- Check database indexes
- Verify connection stability

## Manual Testing Scenarios

### **Scenario 1: New User Registration**
```sql
-- 1. Create invitation
SELECT create_tenant_invitation(
  'tenant-uuid',
  'user@example.com', 
  'support_agent',
  'admin-user-uuid',
  168
);

-- 2. Validate invitation
SELECT validate_invitation_code('invitation-code', 'user@example.com');

-- 3. Complete registration
SELECT complete_invited_registration(
  'invitation-code',
  'new-user-uuid', 
  'user@example.com',
  'User Name'
);
```

### **Scenario 2: Session Management**
```sql
-- 1. Create session
SELECT create_persistent_session(
  'session-id',
  'user-uuid',
  'tenant-uuid',
  '{"preferences": {}}'::jsonb
);

-- 2. Restore session
SELECT restore_persistent_session('session-id', true);
```

### **Scenario 3: Security Validation**
```sql
-- Test tenant isolation
SELECT * FROM run_complete_isolation_tests();

-- Verify JWT claims
SELECT get_custom_claims('user-uuid');
```

## Continuous Testing

### **Pre-Deployment Checklist**
- [ ] Run automated validation script
- [ ] Execute manual database tests
- [ ] Verify all API endpoints respond
- [ ] Check performance benchmarks
- [ ] Validate security policies

### **Production Monitoring**
```sql
-- Check system health
SELECT cleanup_expired_sessions();
SELECT cleanup_expired_invitations();
SELECT * FROM get_tenant_user_statistics('tenant-uuid', 'user-uuid');
```

## Troubleshooting

### **Common Commands**
```bash
# Re-run validation
node tests/phase1/integration/validate-phase1.js

# Check database connection
npx supabase status

# Reset test environment  
# (Run in Supabase SQL Editor)
SELECT * FROM setup_isolation_test_data();
```

### **Support Resources**
- 📖 Phase 1 Setup Guide: `scripts/phase1/setup-phase1-complete.sql`
- 🔧 Migration Files: `supabase/migrations/`
- 📚 Documentation: `Doc/AUTHENTICATION/`

---

**✅ Phase 1 Testing Complete = Authentication System Ready for Production** 🚀
