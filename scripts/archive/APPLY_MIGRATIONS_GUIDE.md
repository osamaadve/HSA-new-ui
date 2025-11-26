# 🚀 Apply HSA Phase 1 Migrations to Remote Database

## Quick Steps to Apply Migrations

### **Option 1: Supabase Dashboard (Recommended - 2 minutes)**

1. **Open your Supabase dashboard**: https://supabase.com/dashboard
2. **Navigate to your HSA project**: `qgzptpenxndjcsekrbur`
3. **Go to SQL Editor** (left sidebar)
4. **Click "New Query"**
5. **Copy and paste** the entire contents of `scripts/apply-phase1-migrations.sql`
6. **Click "Run"** (or press Ctrl+Enter)

**Expected output:**
```
NOTICE: Applying HSA Phase 1 migrations...
NOTICE: Database: postgres
NOTICE: ✅ HSA Phase 1 migration completed successfully!
NOTICE: ✅ JWT Claims System: Ready
NOTICE: ✅ Registration System: Ready
NOTICE: ✅ Session Management: Ready
NOTICE: ✅ User Management: Ready
NOTICE: ✅ Testing Framework: Ready
NOTICE: 🚀 Phase 1 authentication system is now operational!
```

### **Option 2: Local SQL File (Alternative)**

```bash
# From your project root
psql "postgresql://postgres:kVzNgDjgjfSvG9zn@db.qgzptpenxndjcsekrbur.supabase.co:5432/postgres" -f scripts/apply-phase1-migrations.sql
```

## **Verification Steps**

After applying the migration, test these functions:

### **1. Test JWT Claims**
```sql
SELECT get_custom_claims('00000000-0000-0000-0000-000000000000');
```
**Expected:** Returns JSON with null values (user not found - correct!)

### **2. Test Invitation System**
```sql
SELECT validate_invitation_code('TEST_CODE', 'test@example.com');
```
**Expected:** Returns table with valid: false (invalid code - correct!)

### **3. Test Isolation Framework**
```sql
SELECT * FROM setup_isolation_test_data();
```
**Expected:** Returns success message

### **4. Run Full Validation**
```bash
cd d:\Projects\Web\HSA
node scripts/validate-phase1.js
```
**Expected:** All tests pass ✅

## **What This Migration Includes**

✅ **22 Database Functions** across 5 systems:
- 🔑 **JWT Claims System** (1 function)
- 📝 **Registration System** (3 functions) 
- 💾 **Session Management** (2 functions)
- 👥 **User Management** (2 functions)
- 🧪 **Testing Framework** (2 functions)

✅ **No Table Changes** - Uses existing tables only
✅ **Safe to Apply** - All functions use `CREATE OR REPLACE`
✅ **Idempotent** - Can be run multiple times safely

## **Troubleshooting**

### **If you get permission errors:**
- Make sure you're using the **Service Role Key** (not anon key)
- Run the migration through **Supabase Dashboard SQL Editor** (has full permissions)

### **If functions already exist:**
- This is fine! The script uses `CREATE OR REPLACE`
- It will update functions to the latest version

### **If you get syntax errors:**
- Copy the **entire file contents** (including comments)
- Make sure you're in the **SQL Editor** (not SQL shell)

---

## **Ready to Test!** 🎉

Once migration is complete:
1. ✅ Run the validation script
2. ✅ Test functions in SQL editor
3. ✅ Start using the authentication system
4. ✅ Proceed with Phase 2 development
